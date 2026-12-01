// The 548 Top 20 scoring engine (criteria v1). Pure: takes the in-house dataset, the
// criteria and optional outside inputs (metrics, birth dates, awards, media lists, panel
// grades, injury flags, all keyed by ESPN athlete ID) and returns every player's card:
// each component's raw value, its weighted, age-adjusted, shrunk value, its z or bounded
// score, each pillar's points, the availability factor and the final score, such that
//
//   score = base + Σ pillar points − availability cost
//
// holds exactly in hundredths (each pillar's points and the cost are rounded to 0.01 first
// and the score is computed from the rounded parts).

import type { Criteria, MetricSpec } from "@/lib/rankings/criteria";
import {
  ageAdjusted,
  ageInSeason,
  availabilityFactor,
  availabilityShare,
  boundedScore,
  evidenceWeight,
  poolStats,
  recencyFactor,
  shrink,
  weightedMean,
  zScore,
  type PoolStats,
  type Weighted,
} from "@/lib/rankings/evidence";
import { referencePool, weightedMinutes } from "@/lib/rankings/pool";
import type { ExternalInputs, InhouseDataset, InhousePlayer, MetricEntry, PanelGrades, Phase } from "@/lib/rankings/types";

export type PillarId = "impact" | "production" | "winning" | "eyeTest";
export const PILLARS: readonly PillarId[] = ["impact", "production", "winning", "eyeTest"];

export type ComponentId =
  | `impact.${string}`
  | "production.scoring"
  | "production.playmaking"
  | "winning.teamSuccess"
  | "winning.playoffResume"
  | "winning.playoffLift"
  | "eyeTest.awards"
  | "eyeTest.media"
  | "eyeTest.panel";

export type ComponentResult = {
  /** The recency-weighted, age-adjusted value before shrinkage (bounded components: the raw value). */
  raw: number | null;
  /** Evidence weight behind it (weighted minutes, or the component's own unit). */
  weight: number;
  /** After shrinkage toward the pool mean (z components); equal to raw for bounded ones. */
  shrunk: number | null;
  /** z against the pool, or the bounded direct score. Null when missing for him. */
  score: number | null;
  kind: "z" | "bounded";
  /** Why it is missing for him, when it is. */
  missing?: string;
};

export type FamilyResult = { score: number | null; metrics: string[]; weight: number };

export type PillarResult = {
  /** Points after rounding to 0.01. */
  points: number;
  /** The pillar's weight after any rescaling for missing pillars. */
  weight: number;
  /** Component (or impact family) to its effective weight within the pillar's weight for him. */
  weights: Record<string, number>;
  /** Component (or impact family) to its points, unrounded. */
  parts: Record<string, number>;
  missing: boolean;
};

export type PlayerCard = {
  athleteId: string;
  name: string;
  teamId: string;
  age: number | null;
  weightedMinutes: number;
  inPool: boolean;
  components: Record<string, ComponentResult>;
  families: Record<string, FamilyResult>;
  pillars: Record<PillarId, PillarResult>;
  /** base + Σ pillar points (rounded parts). */
  rawTotal: number;
  availability: { share: number | null; outLong: boolean; factor: number; cost: number };
  score: number;
  rank: number;
};

export type DistributionRow = { component: string; n: number; mean: number; sd: number; top: Array<{ athleteId: string; name: string; value: number }> };

export type RankingResult = {
  complete: boolean;
  /** What is absent for everyone and where its weight went. */
  missing: string[];
  pillarWeights: Record<PillarId, number>;
  c: number;
  poolSize: number;
  /** Pool distribution of each component's input to its score (shrunk value for z components, raw for bounded). */
  distribution: DistributionRow[];
  cards: PlayerCard[];
  /** Players ruled out for the whole season: scored but left off the ranking. */
  outForSeason: PlayerCard[];
};

const PHASES: readonly Phase[] = ["regular", "playoff"];
const cents = (value: number) => Math.round(value * 100);

// ---------------------------------------------------------------------------
// Entries of each recency-weighted input
// ---------------------------------------------------------------------------

/** In-house impact metric entries (season-phase values with minutes). */
export function inhouseMetricEntries(player: InhousePlayer, metric: string): MetricEntry[] {
  const entries: MetricEntry[] = [];
  if (metric === "box548") {
    for (const [seasonText, value] of Object.entries(player.score.box)) {
      for (const phase of PHASES) {
        const line = player.seasons[seasonText]?.[phase];
        if (line) entries.push({ season: Number(seasonText), phase, value, minutes: line.minutes });
      }
    }
  } else if (metric === "onCourt548") {
    // A running estimate, not a season value: today's published part, carried by all his
    // minutes in the window (criteria.json gives it no age adjustment: it is today's value).
    const value = player.score.published?.scoreOnCourt;
    if (value !== null && value !== undefined) {
      for (const [seasonText, phases] of Object.entries(player.seasons)) {
        for (const phase of PHASES) {
          const line = phases[phase];
          if (line) entries.push({ season: Number(seasonText), phase, value, minutes: line.minutes });
        }
      }
    }
  } else if (metric === "onOff") {
    for (const [seasonText, phases] of Object.entries(player.onOff)) {
      for (const phase of PHASES) {
        const onOff = phases[phase];
        const line = player.seasons[seasonText]?.[phase];
        if (!onOff || onOff.offNet === null || !line || line.games === 0) continue;
        entries.push({ season: Number(seasonText), phase, value: onOff.onNet - onOff.offNet, minutes: (line.minutes * onOff.games) / line.games });
      }
    }
  }
  return entries;
}

/** Recency × minutes weighted, age-adjusted mean of entries. */
export function weightedEntries(
  entries: readonly MetricEntry[],
  options: { criteria: Criteria; playoffFactor: boolean; ageAdjust: boolean; birthDate: string | null },
): Weighted | null {
  const { criteria } = options;
  const rows = entries.map((entry) => {
    const gap = criteria.currentSeason - entry.season;
    const age = options.ageAdjust ? ageInSeason(options.birthDate, entry.season, criteria.ageCurve.ageDate) : null;
    return {
      value: options.ageAdjust ? ageAdjusted(entry.value, age, gap, criteria.ageCurve) : entry.value,
      weight: evidenceWeight({
        recency: criteria.recency,
        season: entry.season,
        phase: entry.phase,
        minutes: entry.minutes,
        playoffFactor: options.playoffFactor ? criteria.playoffMinuteFactor : 1,
      }),
    };
  });
  return weightedMean(rows);
}

// ---------------------------------------------------------------------------
// Standardising across the pool
// ---------------------------------------------------------------------------

type Raw = { value: number; weight: number } | null;

/** Shrinks each raw value toward the pool mean and scores it as a z against the pool's shrunk values. */
export function standardize(
  raws: ReadonlyMap<string, Raw>,
  pool: ReadonlySet<string>,
  k: number,
  neutral?: (athleteId: string) => boolean,
): { results: Map<string, ComponentResult>; rawStats: PoolStats; shrunkStats: PoolStats } {
  const poolRaw = [...raws].filter(([id, raw]) => pool.has(id) && raw !== null && !neutral?.(id)).map(([, raw]) => (raw as { value: number }).value);
  const rawStats = poolStats(poolRaw);
  const shrunk = new Map<string, number>();
  for (const [id, raw] of raws) {
    if (neutral?.(id)) shrunk.set(id, rawStats.mean);
    else if (raw !== null) shrunk.set(id, shrink(raw.value, raw.weight, rawStats.mean, k));
  }
  const shrunkStats = poolStats([...shrunk].filter(([id]) => pool.has(id)).map(([, value]) => value));
  const results = new Map<string, ComponentResult>();
  for (const [id, raw] of raws) {
    const value = shrunk.get(id);
    results.set(id, {
      raw: raw?.value ?? null,
      weight: raw?.weight ?? 0,
      shrunk: value ?? null,
      score: value === undefined ? null : zScore(value, shrunkStats),
      kind: "z",
      ...(value === undefined ? { missing: "no data" } : {}),
    });
  }
  return { results, rawStats, shrunkStats };
}

// ---------------------------------------------------------------------------
// Weight redistribution
// ---------------------------------------------------------------------------

/**
 * Spreads the weights of unavailable keys over the available ones in proportion to their
 * own weights. Returns all-zero weights when nothing is available.
 */
export function redistribute(weights: Readonly<Record<string, number>>, available: ReadonlySet<string>): Record<string, number> {
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  const kept = Object.entries(weights).filter(([key]) => available.has(key));
  const keptTotal = kept.reduce((sum, [, weight]) => sum + weight, 0);
  const output: Record<string, number> = {};
  for (const key of Object.keys(weights)) output[key] = 0;
  if (keptTotal <= 0) return output;
  for (const [key, weight] of kept) output[key] = (weight * total) / keptTotal;
  return output;
}

// ---------------------------------------------------------------------------
// The ranking
// ---------------------------------------------------------------------------

export type RankingInput = {
  dataset: InhouseDataset;
  criteria: Criteria;
  external?: ExternalInputs;
  /** Panel grades; overrides `external.panel` when given. */
  panel?: Record<string, PanelGrades>;
};

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function rankPlayers(input: RankingInput): RankingResult {
  const { dataset, criteria } = input;
  const external = input.external ?? {};
  const panel = input.panel ?? external.panel;
  const players = dataset.players;
  const pool = referencePool(players, criteria);
  const birth = (id: string) => external.birthDates?.[id] ?? null;
  const missingNotes: string[] = [];
  const distribution: DistributionRow[] = [];
  const nameOf = new Map(players.map((player) => [player.athleteId, player.name]));
  const components = new Map<string, Map<string, ComponentResult>>();

  const record = (component: string, results: Map<string, ComponentResult>, statsFrom: "shrunk" | "raw") => {
    components.set(component, results);
    const rows = [...results]
      .filter(([id, result]) => pool.has(id) && (statsFrom === "shrunk" ? result.shrunk : result.raw) !== null)
      .map(([id, result]) => ({ athleteId: id, name: nameOf.get(id) ?? id, value: (statsFrom === "shrunk" ? result.shrunk : result.raw) as number }));
    const stats = poolStats(rows.map((row) => row.value));
    rows.sort((a, b) => b.value - a.value);
    distribution.push({ component, n: stats.n, mean: stats.mean, sd: stats.sd, top: rows.slice(0, 5) });
  };

  // Impact metrics.
  const metricAvailable = new Set<string>();
  for (const [metric, spec] of Object.entries(criteria.metrics) as Array<[string, MetricSpec]>) {
    const raws = new Map<string, Raw>();
    for (const player of players) {
      const entries = spec.source === "inhouse" ? inhouseMetricEntries(player, metric) : (external.metrics?.[metric]?.[player.athleteId] ?? []);
      raws.set(
        player.athleteId,
        weightedEntries(entries, { criteria, playoffFactor: spec.playoffFactor, ageAdjust: spec.ageAdjust, birthDate: birth(player.athleteId) }),
      );
    }
    if ([...raws.values()].every((raw) => raw === null)) {
      missingNotes.push(`impact metric ${metric} (${spec.label}): no input`);
      continue;
    }
    metricAvailable.add(metric);
    record(`impact.${metric}`, standardize(raws, pool, spec.shrinkK).results, "shrunk");
  }

  // Production.
  const productionRaws = (value: (line: NonNullable<InhousePlayer["seasons"][string][Phase]>) => number | null) => {
    const raws = new Map<string, Raw>();
    for (const player of players) {
      const rows: Weighted[] = [];
      for (const [seasonText, phases] of Object.entries(player.seasons)) {
        for (const phase of criteria.production.phases) {
          const line = phases[phase];
          if (!line || line.possessions <= 0) continue;
          const v = value(line);
          if (v === null) continue;
          rows.push({ value: v, weight: recencyFactor(criteria.recency, Number(seasonText)) * line.minutes });
        }
      }
      raws.set(player.athleteId, weightedMean(rows));
    }
    return raws;
  };
  record("production.scoring", standardize(productionRaws((line) => (line.rts === null ? null : line.per75.points * line.rts)), pool, criteria.shrinkK).results, "shrunk");
  record(
    "production.playmaking",
    standardize(productionRaws((line) => line.per75.assists - criteria.production.turnoverWeight * line.per75.turnovers), pool, criteria.shrinkK).results,
    "shrunk",
  );

  // Winning: credited team success.
  const ts = criteria.winning.teamSuccess;
  const bpmShare = external.creditShareBpm ?? {};
  const shareOf = (player: InhousePlayer, season: number, phase: Phase, teamId: string, share548: number | null): number | null => {
    const values = [
      share548,
      ...(bpmShare[player.athleteId] ?? []).filter((row) => row.season === season && row.phase === phase && row.teamId === teamId).map((row) => row.value),
    ].filter(
      (value): value is number => value !== null,
    );
    return values.length ? mean(values) : null;
  };
  {
    const raws = new Map<string, Raw>();
    for (const player of players) {
      const rows: Weighted[] = [];
      let minutesWeight = 0;
      for (const team of player.teamSeasons) {
        if (team.phase !== "regular") continue;
        const r = recencyFactor(criteria.recency, team.season);
        const share = shareOf(player, team.season, "regular", team.teamId, team.creditShare548);
        if (r <= 0 || share === null) continue;
        rows.push({ value: (team.adjustedNet + ts.netOffset) * share, weight: r * team.gamesPlayed });
        minutesWeight += r * team.minutes;
      }
      const value = weightedMean(rows);
      raws.set(player.athleteId, value ? { value: value.value, weight: minutesWeight } : null);
    }
    record("winning.teamSuccess", standardize(raws, pool, criteria.shrinkK).results, "shrunk");
  }

  // Winning: playoff resume (bounded).
  {
    const pr = criteria.winning.playoffResume;
    const results = new Map<string, ComponentResult>();
    for (const player of players) {
      let value = 0;
      for (const series of player.series) {
        if (series.won !== true) continue;
        const run = player.teamSeasons.find((team) => team.season === series.season && team.phase === "playoff" && team.teamId === series.teamId);
        const share = run ? shareOf(player, series.season, "playoff", run.teamId, run.creditShare548) : null;
        value += (share ?? 0) * (pr.roundValues[series.round] ?? 0) * (pr.recency[String(series.season)] ?? 0);
      }
      results.set(player.athleteId, { raw: value, weight: 0, shrunk: value, score: boundedScore(value, pr.scale, pr.cap), kind: "bounded" });
    }
    record("winning.playoffResume", results, "raw");
  }

  // Winning: playoff lift.
  {
    const metric = criteria.winning.playoffLift.metric;
    const source = external.metrics?.[metric];
    if (!source) {
      missingNotes.push(`winning.playoffLift: no ${metric} input`);
    } else {
      const raws = new Map<string, Raw>();
      const noPlayoffs = new Set<string>();
      for (const player of players) {
        const entries = source[player.athleteId] ?? [];
        const rows: Weighted[] = [];
        for (const po of entries.filter((entry) => entry.phase === "playoff" && entry.minutes > 0 && recencyFactor(criteria.recency, entry.season) > 0)) {
          const reg = entries.find((entry) => entry.season === po.season && entry.phase === "regular");
          if (reg) rows.push({ value: po.value - reg.value, weight: po.minutes });
        }
        const value = weightedMean(rows);
        raws.set(player.athleteId, value);
        if (!value) noPlayoffs.add(player.athleteId);
      }
      record("winning.playoffLift", standardize(raws, pool, criteria.winning.playoffLift.shrinkK, (id) => noPlayoffs.has(id)).results, "shrunk");
    }
  }

  // Eye test: awards (bounded).
  const awardsInput = external.awards;
  if (!awardsInput) missingNotes.push("eyeTest.awards: no awards input");
  else {
    const aw = criteria.eyeTest.awards;
    const results = new Map<string, ComponentResult>();
    for (const player of players) {
      const seasons = awardsInput[player.athleteId] ?? {};
      const eligible = Object.keys(aw.seasons).filter((season) => seasons[season]?.eligible !== false);
      const total = eligible.reduce((sum, season) => sum + aw.seasons[season], 0);
      let value = 0;
      for (const season of eligible) {
        const row = seasons[season];
        if (!row) continue;
        value += (aw.seasons[season] / total) * (aw.allNbaWeight * row.allNbaShare + aw.mvpWeight * row.mvpShare);
      }
      results.set(player.athleteId, { raw: value, weight: 0, shrunk: value, score: boundedScore(value, aw.scale, aw.cap), kind: "bounded" });
    }
    record("eyeTest.awards", results, "raw");
  }

  // Eye test: media rankings (bounded), only with enough lists.
  const lists = Object.values(external.mediaLists ?? {});
  const mediaAvailable = lists.length >= criteria.eyeTest.media.minLists;
  if (!mediaAvailable) missingNotes.push(`eyeTest.media: ${lists.length} lists (< ${criteria.eyeTest.media.minLists}); its weight goes to awards and panel`);
  else {
    const md = criteria.eyeTest.media;
    const results = new Map<string, ComponentResult>();
    for (const player of players) {
      const meanRank = mean(lists.map((list) => list[player.athleteId] ?? md.unrankedRank));
      const value = md.unrankedRank - meanRank;
      results.set(player.athleteId, { raw: value, weight: lists.length, shrunk: value, score: boundedScore(value, md.scale, md.cap), kind: "bounded" });
    }
    record("eyeTest.media", results, "raw");
  }

  // Eye test: trait panel (bounded).
  if (!panel) missingNotes.push("eyeTest.panel: no panel grades");
  else {
    const pn = criteria.eyeTest.panel;
    const results = new Map<string, ComponentResult>();
    for (const player of players) {
      const grades = Object.values(panel[player.athleteId]?.graders ?? {});
      if (grades.length === 0) {
        results.set(player.athleteId, { raw: null, weight: 0, shrunk: null, score: 0, kind: "bounded" });
        continue;
      }
      const traitMean = mean(grades.map((grade) => (grade.scalability + grade.playoffTranslatability + grade.defensiveVersatility) / 3));
      const points = Math.max(-pn.bound, Math.min(pn.bound, (traitMean - pn.center) * pn.pointsPerGrade));
      results.set(player.athleteId, { raw: traitMean, weight: grades.length, shrunk: points, score: points / pn.scale, kind: "bounded" });
    }
    record("eyeTest.panel", results, "raw");
  }

  // Pillar component weights (nominal), with media's fallback when it is unavailable.
  const eyeWeights: Record<string, number> = { ...criteria.eyeTest.components };
  if (!mediaAvailable) {
    const split = criteria.eyeTest.media.fallbackSplit;
    eyeWeights.awards += eyeWeights.media * split.awards;
    eyeWeights.panel += eyeWeights.media * split.panel;
    eyeWeights.media = 0;
  }
  const nominal: Record<PillarId, Record<string, number>> = {
    impact: Object.fromEntries(Object.entries(criteria.impact.families).map(([family, spec]) => [family, spec.weight])),
    production: { ...criteria.production.components },
    winning: { ...criteria.winning.components },
    eyeTest: eyeWeights,
  };
  const pillarNominal: Record<PillarId, number> = {
    impact: criteria.impact.weight,
    production: criteria.production.weight,
    winning: criteria.winning.weight,
    eyeTest: criteria.eyeTest.weight,
  };
  const componentKey = (pillar: PillarId, part: string) => `${pillar}.${part}`;
  const familyAvailable = (family: string) => criteria.impact.families[family].metrics.some((metric) => metricAvailable.has(metric));
  const pillarAvailable: Record<PillarId, boolean> = {
    impact: Object.keys(criteria.impact.families).some(familyAvailable),
    production: true,
    winning: Object.keys(nominal.winning).some((part) => components.has(componentKey("winning", part))),
    eyeTest: Object.keys(nominal.eyeTest).some((part) => nominal.eyeTest[part] > 0 && components.has(componentKey("eyeTest", part))),
  };
  for (const family of Object.keys(criteria.impact.families)) if (!familyAvailable(family)) missingNotes.push(`impact family ${family}: no metric; its third goes to the other families`);
  const availableTotal = PILLARS.filter((pillar) => pillarAvailable[pillar]).reduce((sum, pillar) => sum + pillarNominal[pillar], 0);
  const allTotal = PILLARS.reduce((sum, pillar) => sum + pillarNominal[pillar], 0);
  const pillarWeights = Object.fromEntries(
    PILLARS.map((pillar) => [
      pillar,
      !pillarAvailable[pillar] ? 0 : criteria.missingPillar === "rescale" ? (pillarNominal[pillar] * allTotal) / availableTotal : pillarNominal[pillar],
    ]),
  ) as Record<PillarId, number>;
  for (const pillar of PILLARS) if (!pillarAvailable[pillar]) missingNotes.push(`pillar ${pillar}: no input (${criteria.missingPillar})`);

  const c = criteria.scale.c;
  const base = criteria.scale.base;
  const share = availabilityShareFor(criteria);
  const outLong = new Set(external.outLong ?? []);
  const outForSeason = new Set(external.outForSeason ?? []);

  const cards: PlayerCard[] = players.map((player) => {
    const own: Record<string, ComponentResult> = {};
    for (const [key, results] of components) own[key] = results.get(player.athleteId) as ComponentResult;
    const families: Record<string, FamilyResult> = {};
    for (const [family, spec] of Object.entries(criteria.impact.families)) {
      const scores = spec.metrics.map((metric) => own[`impact.${metric}`]?.score).filter((score): score is number => score !== null && score !== undefined);
      families[family] = { score: scores.length ? mean(scores) : null, metrics: spec.metrics.filter((metric) => own[`impact.${metric}`]?.score != null), weight: 0 };
    }
    const pillars = {} as Record<PillarId, PillarResult>;
    for (const pillar of PILLARS) {
      const scoreOf = (part: string): number | null =>
        pillar === "impact" ? families[part].score : (own[componentKey(pillar, part)]?.score ?? null);
      const available = new Set(Object.keys(nominal[pillar]).filter((part) => nominal[pillar][part] > 0 && scoreOf(part) !== null));
      const parts = redistribute(nominal[pillar], available);
      const nominalTotal = Object.values(nominal[pillar]).reduce((sum, weight) => sum + weight, 0);
      const weights: Record<string, number> = {};
      const points: Record<string, number> = {};
      let sum = 0;
      for (const [part, weight] of Object.entries(parts)) {
        const effective = nominalTotal > 0 ? (weight / nominalTotal) * pillarWeights[pillar] : 0;
        weights[part] = effective;
        const value = effective > 0 ? c * effective * (scoreOf(part) as number) : 0;
        points[part] = value;
        sum += value;
        if (pillar === "impact") families[part].weight = effective;
      }
      pillars[pillar] = { points: cents(sum) / 100, weight: pillarWeights[pillar], weights, parts: points, missing: !pillarAvailable[pillar] };
    }
    const totalCents = cents(base) + PILLARS.reduce((sum, pillar) => sum + cents(pillars[pillar].points), 0);
    const a = share(player);
    const factor = availabilityFactor(a, outLong.has(player.athleteId), criteria.availability);
    const above = totalCents - cents(base);
    const costCents = above > 0 ? Math.round(above * (1 - factor)) : 0;
    return {
      athleteId: player.athleteId,
      name: player.name,
      teamId: player.teamId,
      age: ageInSeason(birth(player.athleteId), criteria.currentSeason, criteria.ageCurve.ageDate),
      weightedMinutes: weightedMinutes(player, criteria),
      inPool: pool.has(player.athleteId),
      components: own,
      families,
      pillars,
      rawTotal: totalCents / 100,
      availability: { share: a, outLong: outLong.has(player.athleteId), factor, cost: costCents / 100 },
      score: (totalCents - costCents) / 100,
      rank: 0,
    };
  });

  const ranked = cards.filter((card) => !outForSeason.has(card.athleteId)).sort((a, b) => b.score - a.score || (a.athleteId < b.athleteId ? -1 : 1));
  ranked.forEach((card, i) => (card.rank = i + 1));
  return {
    complete: missingNotes.length === 0,
    missing: missingNotes,
    pillarWeights,
    c,
    poolSize: pool.size,
    distribution,
    cards: ranked,
    outForSeason: cards.filter((card) => outForSeason.has(card.athleteId)),
  };
}

/** A per player from his availability records and the criteria's season weights. */
function availabilityShareFor(criteria: Criteria): (player: InhousePlayer) => number | null {
  return (player) =>
    availabilityShare(
      Object.entries(player.availability)
        .filter(([season]) => criteria.availability.seasons[season] !== undefined)
        .map(([season, value]) => ({ season: Number(season), gamesPlayed: value.gamesPlayed, absences: value.absences, teamGames: value.teamGames })),
      criteria.availability.seasons,
      criteria.availability.absenceCap,
    ).share;
}
