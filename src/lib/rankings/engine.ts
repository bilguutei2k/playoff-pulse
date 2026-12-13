// The 548 Top 20 scoring engine (criteria v1 as the Stage 2 brief pins it down). Pure: takes
// the in-house dataset, the criteria and the outside inputs (keyed by ESPN athlete ID) and
// returns every player's card: each component's raw value, its weighted, age-adjusted,
// shrunk value, its z or anchored score and its points, family detail, each pillar's points,
// the availability factor and the final score, such that
//
//   score = base + Σ pillar points − availability cost
//
// holds exactly in hundredths (each part is rounded to 0.01 first and the score is computed
// from the rounded parts). Pillar points = c × Σ weight × z, plus the panel's points in the
// eye test; the availability factor applies to the part above the base only.

import type { Criteria, MetricSpec } from "@/lib/rankings/criteria";
import {
  ageAdjusted,
  ageInSeason,
  availabilityFactor,
  availabilityShare,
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

export type ComponentResult = {
  /** Before shrinkage: the recency-weighted, age-adjusted value (seasonal), today's value (running) or the raw quantity. */
  raw: number | null;
  /** Evidence behind it: weighted minutes, weighted games or playoff minutes; 0 for running metrics. */
  weight: number;
  /** After shrinkage (equal to raw when nothing is shrunk). */
  shrunk: number | null;
  /** z against the pool, or the anchored score. Null when missing for him. */
  score: number | null;
  kind: "z" | "anchored" | "points";
  missing?: string;
};

export type FamilyResult = {
  /** Weighted mean of its metrics' z; null with none. */
  z: number | null;
  /** Metrics that had a value for him, and how many the family has. */
  available: string[];
  total: number;
  /** The family's share of the Impact weight for him after any missing family's split. */
  weight: number;
};

export type PillarResult = {
  /** Points, rounded to 0.01 (after the load factor for Impact and Production). */
  points: number;
  /** Points before the load factor, rounded to 0.01 (equal to points for Winning and the eye test). */
  pointsBeforeLoad: number;
  /** Part (component, impact family, or "panel") → its weight for him after redistribution. */
  weights: Record<string, number>;
  /** Part → its points, unrounded. */
  parts: Record<string, number>;
};

export type PlayerCard = {
  athleteId: string;
  name: string;
  teamId: string;
  ageToday: number | null;
  weightedMinutes: number;
  inPool: boolean;
  gamesThisSeason: number;
  components: Record<string, ComponentResult>;
  families: Record<string, FamilyResult>;
  /** Impact z: the weighted mean of the family scores. */
  impactZ: number | null;
  pillars: Record<PillarId, PillarResult>;
  /** Panel points included in the eye test (0 without grades). */
  panelPoints: number;
  /** base + Σ pillar points (rounded parts). */
  rawTotal: number;
  /** Recency-weighted minutes per game played (m) and the load factor L = min(1, m / loadMinutes). */
  load: { minutesPerGame: number | null; factor: number };
  /** Each playoff run behind the playoff lift. */
  playoffRuns: PlayoffRun[];
  /** cost: the availability factor's; outLongCost: the out-long factor's, applied after it (0 unless listed). */
  availability: { share: number | null; outLong: boolean; factor: number; cost: number; outLongCost: number };
  score: number;
  /** The score without the panel's points (and its availability effect). */
  scorePrePanel: number;
  rank: number;
};

/** A component's pool distribution: its score (z or anchored) and the value behind it (after shrinkage). */
export type DistributionRow = {
  component: string;
  n: number;
  mean: number;
  sd: number;
  max: number;
  inputMean: number;
  inputSd: number;
  top: Array<{ athleteId: string; name: string; value: number }>;
};

export type RankingResult = {
  missing: string[];
  c: number;
  /** Seasonal metric → the age curve's multiplier for it (all 1 under ageCurve.scaling "none"). */
  ageScales: Record<string, number>;
  poolSize: number;
  /** Pool distribution of each component's score (z or anchored) and of the value behind it. */
  distribution: DistributionRow[];
  cards: PlayerCard[];
  outForSeason: PlayerCard[];
};

const cents = (value: number) => Math.round(value * 100);
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

/** In-house seasonal entries: the 548 box rating (by season) and on/off (by season phase). */
export function inhouseEntries(player: InhousePlayer, metric: string): MetricEntry[] {
  const entries: MetricEntry[] = [];
  if (metric === "box548") {
    for (const [season, value] of Object.entries(player.score.box)) {
      const line = player.seasons[season]?.regular;
      if (line) entries.push({ season: Number(season), phase: "regular", value, minutes: line.minutes });
    }
  } else if (metric === "onOff") {
    for (const [season, phases] of Object.entries(player.onOff)) {
      for (const phase of ["regular", "playoff"] as const) {
        const onOff = phases[phase];
        const line = player.seasons[season]?.[phase];
        if (!onOff || onOff.offNet === null || !line || line.games === 0) continue;
        entries.push({ season: Number(season), phase, value: onOff.onNet - onOff.offNet, minutes: (line.minutes * onOff.games) / line.games });
      }
    }
  }
  return entries;
}

/**
 * Recency × minutes weighted mean of the entries in the given phases, older seasons moved to
 * today's age. `ageScale` multiplies the curve (1 in v1; the metric's pool SD over the
 * reference metric's under ageCurve.scaling "poolSd").
 */
export function seasonalValue(
  entries: readonly MetricEntry[],
  options: { criteria: Criteria; phases: readonly Phase[]; ageAdjust: boolean; birthDate: string | null; ageScale?: number },
): Weighted | null {
  const { criteria } = options;
  const curve = { strength: criteria.ageCurve.strength * (options.ageScale ?? 1), bands: criteria.ageCurve.bands };
  const rows = entries
    .filter((entry) => options.phases.includes(entry.phase))
    .map((entry) => {
      const age = options.ageAdjust ? ageInSeason(options.birthDate, entry.season, criteria.ageCurve.ageDate) : null;
      return {
        value: options.ageAdjust ? ageAdjusted(entry.value, age, criteria.currentSeason - entry.season, curve) : entry.value,
        weight: evidenceWeight({ recency: criteria.recency, season: entry.season, phase: entry.phase, minutes: entry.minutes, playoffFactor: criteria.playoffMinuteFactor }),
      };
    });
  return weightedMean(rows);
}

type Raw = { value: number; weight: number } | null;

/** z against the pool, after shrinking toward the pool mean of the raw values when k is given. */
export function standardize(raws: ReadonlyMap<string, Raw>, pool: ReadonlySet<string>, k: number | null): Map<string, ComponentResult> {
  const rawStats = poolStats([...raws].filter(([id, raw]) => pool.has(id) && raw !== null).map(([, raw]) => (raw as { value: number }).value));
  const shrunk = new Map<string, number>();
  for (const [id, raw] of raws) if (raw !== null) shrunk.set(id, k === null ? raw.value : shrink(raw.value, raw.weight, rawStats.mean, k));
  const stats = poolStats([...shrunk].filter(([id]) => pool.has(id)).map(([, value]) => value));
  const results = new Map<string, ComponentResult>();
  for (const [id, raw] of raws) {
    const value = shrunk.get(id);
    results.set(id, {
      raw: raw?.value ?? null,
      weight: raw?.weight ?? 0,
      shrunk: value ?? null,
      score: value === undefined ? null : zScore(value, stats),
      kind: "z",
      ...(value === undefined ? { missing: "no value" } : {}),
    });
  }
  return results;
}

/**
 * The anchored scale (zero-inflated components): a = top × raw / (largest raw in the pool),
 * score = a − pool mean of a, then capped at `cap` when given. Missing values stay missing.
 */
export function anchored(raws: ReadonlyMap<string, number | null>, pool: ReadonlySet<string>, top: number, cap: number | null = null): Map<string, ComponentResult> {
  const poolValues = [...raws].filter(([id, value]) => pool.has(id) && value !== null).map(([, value]) => value as number);
  const max = poolValues.length ? Math.max(...poolValues) : 0;
  const scaled = (value: number) => (max > 0 ? (top * value) / max : 0);
  const center = poolValues.length ? mean(poolValues.map(scaled)) : 0;
  const results = new Map<string, ComponentResult>();
  for (const [id, value] of raws) {
    const score = value === null ? null : cap === null ? scaled(value) - center : Math.min(cap, scaled(value) - center);
    results.set(id, { raw: value, weight: 0, shrunk: value, score, kind: "anchored", ...(value === null ? { missing: "no value" } : {}) });
  }
  return results;
}

/** Spreads unavailable keys' weights over the available ones in proportion; zeros when none is available. */
export function redistribute(weights: Readonly<Record<string, number>>, available: ReadonlySet<string>): Record<string, number> {
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  const keptTotal = Object.entries(weights)
    .filter(([key]) => available.has(key))
    .reduce((sum, [, weight]) => sum + weight, 0);
  const output: Record<string, number> = {};
  for (const [key, weight] of Object.entries(weights)) output[key] = keptTotal > 0 && available.has(key) ? (weight * total) / keptTotal : 0;
  return output;
}

export type PlayoffRun = { season: number; regularBpm: number; expected: number; actual: number; minutes: number; lift: number };

/**
 * Playoff lift: each run's lift = playoff BPM − (a + b × same-season regular BPM), recency ×
 * playoff-minute weighted, × M / (M + k) with M his total playoff minutes; 0 without playoff minutes.
 */
export function playoffLift(
  entries: readonly MetricEntry[],
  recency: Readonly<Record<string, number>>,
  k: number,
  expectation: { a: number; b: number },
): { value: number; minutes: number; runs: PlayoffRun[] } {
  const rows: Weighted[] = [];
  const runs: PlayoffRun[] = [];
  let minutes = 0;
  for (const po of entries) {
    if (po.phase !== "playoff" || !(po.minutes > 0) || recencyFactor(recency, po.season) <= 0) continue;
    const regular = entries.find((entry) => entry.season === po.season && entry.phase === "regular");
    if (!regular) continue;
    const expected = expectation.a + expectation.b * regular.value;
    runs.push({ season: po.season, regularBpm: regular.value, expected, actual: po.value, minutes: po.minutes, lift: po.value - expected });
    rows.push({ value: po.value - expected, weight: recencyFactor(recency, po.season) * po.minutes });
    minutes += po.minutes;
  }
  runs.sort((x, y) => x.season - y.season);
  const value = weightedMean(rows);
  return { value: value ? (value.value * minutes) / (minutes + k) : 0, minutes, runs };
}

/**
 * Load: m = Σ recency × minutes / Σ recency × games played over his season phases (regular
 * season and playoffs, missed games not counted), L = min(1, m / loadMinutes). Playoff runs use
 * his team-season rows (Basketball Reference minutes and games for 2023-24 to 2025-26) when present.
 */
export function loadFactor(player: Pick<InhousePlayer, "seasons" | "teamSeasons">, criteria: Pick<Criteria, "recency" | "loadMinutes">): { minutesPerGame: number | null; factor: number } {
  let minutes = 0;
  let games = 0;
  const add = (season: string, m: number, g: number) => {
    const r = recencyFactor(criteria.recency, Number(season));
    minutes += r * m;
    games += r * g;
  };
  for (const [season, phases] of Object.entries(player.seasons)) {
    const regular = phases.regular;
    if (regular) add(season, regular.minutes, regular.games);
    const runs = player.teamSeasons.filter((team) => team.phase === "playoff" && String(team.season) === season);
    if (runs.length) for (const run of runs) add(season, run.minutes, run.gamesPlayed);
    else if (phases.playoff) add(season, phases.playoff.minutes, phases.playoff.games);
  }
  for (const run of player.teamSeasons) {
    if (run.phase === "playoff" && !player.seasons[String(run.season)]) add(String(run.season), run.minutes, run.gamesPlayed);
  }
  if (games <= 0) return { minutesPerGame: null, factor: 1 };
  const m = minutes / games;
  return { minutesPerGame: m, factor: Math.min(1, m / criteria.loadMinutes) };
}

/** Awards: per season 0.6 × All-NBA share + 0.4 × MVP share, seasons weighted; a season with < minGames and no votes is skipped. */
export function awardsValue(seasons: Readonly<Record<string, { allNba: number; mvp: number; anyVotes: boolean; games: number }>> | undefined, params: Criteria["eyeTest"]["awards"]): number | null {
  if (!seasons) return null;
  let sum = 0;
  let weight = 0;
  for (const [season, w] of Object.entries(params.seasons)) {
    const row = seasons[season];
    if (!row || (row.games < params.minGames && !row.anyVotes)) continue;
    sum += w * (params.allNbaWeight * row.allNba + params.mvpWeight * row.mvp);
    weight += w;
  }
  return weight > 0 ? sum / weight : null;
}

/** Media: 1 − ln(mean rank) / ln(unranked rank), a player absent from a list taking the unranked rank. */
export function mediaValue(ranks: readonly (number | undefined)[], unrankedRank: number): number {
  const meanRank = mean(ranks.map((rank) => rank ?? unrankedRank));
  return 1 - Math.log(meanRank) / Math.log(unrankedRank);
}

/** Panel points: (mean over traits of the graders' mean − center) × pointsPerGrade, bounded at ± bound. Null without grades. */
export function panelPoints(grades: PanelGrades | undefined, params: Criteria["eyeTest"]["panel"]): number | null {
  const graders = Object.values(grades ?? {});
  if (graders.length === 0) return null;
  const trait = (key: "scalability" | "playoffTranslatability" | "defensiveVersatility") => mean(graders.map((grade) => grade[key]));
  const traitMean = (trait("scalability") + trait("playoffTranslatability") + trait("defensiveVersatility")) / 3;
  return Math.max(-params.bound, Math.min(params.bound, (traitMean - params.center) * params.pointsPerGrade));
}

// ---------------------------------------------------------------------------
// The ranking
// ---------------------------------------------------------------------------

export type RankingInput = { dataset: InhouseDataset; criteria: Criteria; external?: ExternalInputs };

export function rankPlayers(input: RankingInput): RankingResult {
  const { dataset, criteria } = input;
  const external = input.external ?? {};
  const players = dataset.players;
  const pool = referencePool(players, criteria);
  const birth = (id: string) => external.birthDates?.[id] ?? null;
  const nameOf = new Map(players.map((player) => [player.athleteId, player.name]));
  const missingNotes: string[] = [];
  const components = new Map<string, Map<string, ComponentResult>>();
  const runsById = new Map<string, PlayoffRun[]>();

  // Age-curve scale per seasonal metric (D8.3): its pool SD over the reference metric's, both
  // from the recency-weighted values before any age adjustment (so the scale is not circular).
  const seasonalEntries = (player: InhousePlayer, metric: string) =>
    metric === "box548" || metric === "onOff" ? inhouseEntries(player, metric) : (external.seasonal?.[metric]?.[player.athleteId] ?? []);
  const ageScales: Record<string, number> = {};
  {
    const unadjustedSd = (metric: string, spec: Extract<MetricSpec, { kind: "seasonal" }>) =>
      poolStats(
        players
          .filter((player) => pool.has(player.athleteId))
          .map((player) => seasonalValue(seasonalEntries(player, metric), { criteria, phases: spec.phases, ageAdjust: false, birthDate: null }))
          .filter((value): value is Weighted => value !== null)
          .map((value) => value.value),
      ).sd;
    const seasonalSpecs = (Object.entries(criteria.metrics) as Array<[string, MetricSpec]>).filter((entry): entry is [string, Extract<MetricSpec, { kind: "seasonal" }>] => entry[1].kind === "seasonal");
    if (criteria.ageCurve.scaling === "poolSd") {
      const referenceSpec = criteria.metrics[criteria.ageCurve.scaleReference];
      if (referenceSpec?.kind !== "seasonal") throw new Error("ageCurve.scaleReference is not a seasonal metric");
      const referenceSd = unadjustedSd(criteria.ageCurve.scaleReference, referenceSpec);
      if (!(referenceSd > 0)) throw new Error("ageCurve.scaleReference has no spread in the pool");
      for (const [metric, spec] of seasonalSpecs) ageScales[metric] = unadjustedSd(metric, spec) / referenceSd;
    } else {
      for (const [metric] of seasonalSpecs) ageScales[metric] = 1;
    }
  }

  // Impact metrics.
  for (const [metric, spec] of Object.entries(criteria.metrics) as Array<[string, MetricSpec]>) {
    const raws = new Map<string, Raw>();
    for (const player of players) {
      if (spec.kind === "running") {
        const value = metric === "onCourt548" ? player.score.published?.scoreOnCourt : external.running?.[metric]?.[player.athleteId];
        raws.set(player.athleteId, value === null || value === undefined ? null : { value, weight: 0 });
      } else {
        raws.set(
          player.athleteId,
          seasonalValue(seasonalEntries(player, metric), { criteria, phases: spec.phases, ageAdjust: true, birthDate: birth(player.athleteId), ageScale: ageScales[metric] }),
        );
      }
    }
    if ([...raws.values()].every((raw) => raw === null)) missingNotes.push(`impact metric ${metric}: no input`);
    components.set(`impact.${metric}`, standardize(raws, pool, spec.kind === "seasonal" ? spec.shrinkK : null));
  }

  // Production.
  const production = (value: (line: NonNullable<InhousePlayer["seasons"][string][Phase]>) => number | null) => {
    const raws = new Map<string, Raw>();
    for (const player of players) {
      const rows: Weighted[] = [];
      for (const [season, phases] of Object.entries(player.seasons)) {
        for (const phase of criteria.production.phases) {
          const line = phases[phase];
          if (!line || line.possessions <= 0) continue;
          const v = value(line);
          if (v === null) continue;
          rows.push({ value: v, weight: evidenceWeight({ recency: criteria.recency, season: Number(season), phase, minutes: line.minutes, playoffFactor: criteria.playoffMinuteFactor }) });
        }
      }
      raws.set(player.athleteId, weightedMean(rows));
    }
    return standardize(raws, pool, criteria.production.shrinkK);
  };
  components.set("production.scoring", production((line) => (line.rts === null ? null : line.per75.points * line.rts)));
  components.set("production.playmaking", production((line) => line.per75.assists - criteria.production.turnoverWeight * line.per75.turnovers));

  // Winning: credited team success, shrunk with k weighted games. Credit share is the mean of the
  // 548-box and BPM shares, plain (v1) or from team-centred ratings (D8.2), in both phases.
  const centred = criteria.winning.teamSuccess.creditCentring === "teamMean";
  const teamShare = (team: InhousePlayer["teamSeasons"][number]) => {
    if (centred && (team.creditShare548Centred === undefined || team.creditShareBpmCentred === undefined)) {
      throw new Error("creditCentring teamMean needs creditShare548Centred and creditShareBpmCentred in inhouse.json (rebuild it with build-inhouse.ts)");
    }
    const values = (centred ? [team.creditShare548Centred, team.creditShareBpmCentred] : [team.creditShare548, team.creditShareBpm]).filter(
      (value): value is number => value !== null && value !== undefined,
    );
    return values.length ? mean(values) : null;
  };
  {
    const ts = criteria.winning.teamSuccess;
    const raws = new Map<string, Raw>();
    for (const player of players) {
      const rows: Weighted[] = [];
      for (const team of player.teamSeasons) {
        const r = recencyFactor(criteria.recency, team.season);
        const s = teamShare(team);
        if (team.phase !== "regular" || r <= 0 || s === null || team.adjustedNet === null) continue;
        rows.push({ value: (team.adjustedNet + ts.netOffset) * s, weight: r * team.gamesPlayed });
      }
      raws.set(player.athleteId, weightedMean(rows));
    }
    components.set("winning.teamSuccess", standardize(raws, pool, ts.shrinkGames));
  }

  // Winning: playoff resume (anchored).
  {
    const pr = criteria.winning.playoffResume;
    const raws = new Map<string, number | null>();
    for (const player of players) {
      let value = 0;
      for (const series of player.series) {
        if (series.won !== true || !series.played) continue;
        const run = player.teamSeasons.find((team) => team.season === series.season && team.phase === "playoff" && team.teamId === series.teamId);
        const s = run ? teamShare(run) : null;
        value += (pr.roundValues[series.round] ?? 0) * (s ?? 0) * (pr.recency[String(series.season)] ?? 0);
      }
      raws.set(player.athleteId, value);
    }
    components.set("winning.playoffResume", anchored(raws, pool, criteria.anchoredTop));
  }

  // Winning: playoff lift, centred on 0, scaled by the pool SD of the non-zero values.
  {
    const bpm = external.seasonal?.bpm;
    if (!bpm) missingNotes.push("winning.playoffLift: no BPM input");
    const values = new Map<string, { value: number; minutes: number; runs: PlayoffRun[] }>();
    for (const player of players) {
      values.set(
        player.athleteId,
        bpm ? playoffLift(bpm[player.athleteId] ?? [], criteria.recency, criteria.winning.playoffLift.shrinkMinutes, criteria.winning.playoffLift.expectation) : { value: 0, minutes: 0, runs: [] },
      );
      runsById.set(player.athleteId, values.get(player.athleteId)?.runs ?? []);
    }
    const nonZero = [...values].filter(([id, entry]) => pool.has(id) && entry.value !== 0).map(([, entry]) => entry.value);
    const sd = poolStats(nonZero).sd;
    const results = new Map<string, ComponentResult>();
    for (const [id, entry] of values) results.set(id, { raw: entry.value, weight: entry.minutes, shrunk: entry.value, score: bpm && sd > 0 ? entry.value / sd : bpm ? 0 : null, kind: "z" });
    components.set("winning.playoffLift", results);
  }

  // Eye test: awards (anchored, capped) and media (anchored).
  {
    if (!external.awards) missingNotes.push("eyeTest.awards: no awards input");
    const raws = new Map<string, number | null>();
    for (const player of players) raws.set(player.athleteId, awardsValue(external.awards?.[player.athleteId], criteria.eyeTest.awards));
    components.set("eyeTest.awards", anchored(raws, pool, criteria.anchoredTop, criteria.eyeTest.awards.cap));
  }
  {
    const lists = criteria.eyeTest.media.lists.map((id) => external.mediaLists?.[id]);
    if (lists.some((list) => !list)) missingNotes.push("eyeTest.media: a list is missing");
    const raws = new Map<string, number | null>();
    for (const player of players) raws.set(player.athleteId, lists.every(Boolean) ? mediaValue(lists.map((list) => list?.[player.athleteId]), criteria.eyeTest.media.unrankedRank) : null);
    components.set("eyeTest.media", anchored(raws, pool, criteria.anchoredTop));
  }
  if (!external.panel && criteria.eyeTest.panel.weight > 0) missingNotes.push("eyeTest.panel: no panel.json (0 points for everyone)");

  // Distribution in the pool.
  const distribution: DistributionRow[] = [...components].map(([component, results]) => {
    const rows = [...results]
      .filter(([id, result]) => pool.has(id) && result.score !== null)
      .map(([id, result]) => ({ athleteId: id, name: nameOf.get(id) ?? id, value: result.score as number, input: result.shrunk ?? 0 }));
    const stats: PoolStats = poolStats(rows.map((row) => row.value));
    const inputs = poolStats(rows.map((row) => row.input));
    rows.sort((a, b) => b.input - a.input);
    return {
      component,
      n: stats.n,
      mean: stats.mean,
      sd: stats.sd,
      max: rows.length ? Math.max(...rows.map((row) => row.value)) : 0,
      inputMean: inputs.mean,
      inputSd: inputs.sd,
      top: rows.slice(0, 5).map((row) => ({ athleteId: row.athleteId, name: row.name, value: row.input })),
    };
  });

  // Cards.
  const c = criteria.scale.c;
  const base = criteria.scale.base;
  const outLong = new Set(external.outLong ?? []);
  const outForSeason = new Set(external.outForSeason ?? []);
  const asOf = dataset.throughEtDate;
  const cards: PlayerCard[] = players.map((player) => {
    const own: Record<string, ComponentResult> = {};
    for (const [key, results] of components) own[key] = results.get(player.athleteId) as ComponentResult;
    const scoreOf = (key: string) => own[key]?.score ?? null;

    // Impact: families, then their weighted mean.
    const families: Record<string, FamilyResult> = {};
    for (const [family, spec] of Object.entries(criteria.impact.families)) {
      const available = Object.keys(spec.metrics).filter((metric) => scoreOf(`impact.${metric}`) !== null);
      const weightSum = available.reduce((sum, metric) => sum + spec.metrics[metric], 0);
      const z = weightSum > 0 ? available.reduce((sum, metric) => sum + spec.metrics[metric] * (scoreOf(`impact.${metric}`) as number), 0) / weightSum : null;
      families[family] = { z, available, total: Object.keys(spec.metrics).length, weight: 0 };
    }
    const familyWeights = redistribute(
      Object.fromEntries(Object.entries(criteria.impact.families).map(([family, spec]) => [family, spec.weight])),
      new Set(Object.keys(families).filter((family) => families[family].z !== null)),
    );
    const familyTotal = Object.values(criteria.impact.families).reduce((sum, spec) => sum + spec.weight, 0);
    const impactWeights: Record<string, number> = {};
    const impactParts: Record<string, number> = {};
    for (const [family, weight] of Object.entries(familyWeights)) {
      const effective = (weight / familyTotal) * criteria.impact.weight;
      families[family].weight = effective;
      impactWeights[family] = effective;
      impactParts[family] = effective > 0 ? c * effective * (families[family].z as number) : 0;
    }
    const impactZ = Object.values(families).some((family) => family.z !== null)
      ? Object.entries(familyWeights).reduce((sum, [family, weight]) => sum + (weight / familyTotal) * (families[family].z ?? 0), 0)
      : null;

    const pillar = (nominal: Record<string, number>, prefix: string): { weights: Record<string, number>; parts: Record<string, number> } => {
      const available = new Set(Object.keys(nominal).filter((part) => scoreOf(`${prefix}.${part}`) !== null));
      const weights = redistribute(nominal, available);
      const parts: Record<string, number> = {};
      for (const [part, weight] of Object.entries(weights)) parts[part] = weight > 0 ? c * weight * (scoreOf(`${prefix}.${part}`) as number) : 0;
      return { weights, parts };
    };
    const productionPillar = pillar({ ...criteria.production.components }, "production");
    const winningPillar = pillar({ ...criteria.winning.components }, "winning");
    // Awards missing for him: its weight moves to the media rankings (redistribution within the pair).
    const eyePillar = pillar({ ...criteria.eyeTest.components }, "eyeTest");
    // A panel weight of 0 (D8.1) switches the panel off: no points whatever panel.json holds, and no panel part on the card.
    const panelOn = criteria.eyeTest.panel.weight > 0;
    const panel = panelOn ? panelPoints(external.panel?.[player.athleteId], criteria.eyeTest.panel) : null;
    if (panelOn) {
      own["eyeTest.panel"] = { raw: panel, weight: 0, shrunk: panel, score: panel, kind: "points", ...(panel === null ? { missing: "no grades" } : {}) };
      eyePillar.weights.panel = criteria.eyeTest.panel.weight;
      eyePillar.parts.panel = panel ?? 0;
    }

    const sumParts = (parts: Record<string, number>) => Object.values(parts).reduce((sum, value) => sum + value, 0);
    // The load factor scales positive Impact and Production points.
    const load = loadFactor(player, criteria);
    const loaded = (raw: number) => {
      const before = cents(raw);
      return { points: (before > 0 ? cents(raw * load.factor) : before) / 100, pointsBeforeLoad: before / 100 };
    };
    const plain = (raw: number) => ({ points: cents(raw) / 100, pointsBeforeLoad: cents(raw) / 100 });
    const pillars: Record<PillarId, PillarResult> = {
      impact: { ...loaded(sumParts(impactParts)), weights: impactWeights, parts: impactParts },
      production: { ...loaded(sumParts(productionPillar.parts)), ...productionPillar },
      winning: { ...plain(sumParts(winningPillar.parts)), ...winningPillar },
      eyeTest: { ...plain(sumParts(eyePillar.parts)), ...eyePillar },
    };
    const share = availabilityShare(
      Object.entries(player.availability)
        .filter(([season]) => criteria.availability.seasons[season] !== undefined)
        .map(([season, value]) => ({ season: Number(season), gamesPlayed: value.gamesPlayed, absences: value.absences, teamGames: value.teamGames })),
      criteria.availability.seasons,
      criteria.availability.absenceCap,
    ).share;
    // Availability on the part above the base; then, if listed out long, the out-long factor on what remains above it.
    // With availability.apply false (D8.5) neither is charged: factor 1, no out-long cost.
    const charged = criteria.availability.apply;
    const factor = charged ? availabilityFactor(share, false, criteria.availability) : 1;
    const isOutLong = charged && outLong.has(player.athleteId);
    const scoreFrom = (pillarCents: number) => {
      const total = cents(base) + pillarCents;
      const above = total - cents(base);
      const cost = above > 0 ? Math.round(above * (1 - factor)) : 0;
      const outLongCost = isOutLong && above - cost > 0 ? Math.round((above - cost) * (1 - criteria.availability.outLongFactor)) : 0;
      return { total, cost: cost + outLongCost, availabilityCost: cost, outLongCost };
    };
    const allCents = PILLARS.reduce((sum, id) => sum + cents(pillars[id].points), 0);
    const { total, cost, availabilityCost, outLongCost } = scoreFrom(allCents);
    const eyeWithoutPanel = cents(sumParts(eyePillar.parts) - (panel ?? 0));
    const prePanel = scoreFrom(allCents - cents(pillars.eyeTest.points) + eyeWithoutPanel);
    return {
      athleteId: player.athleteId,
      name: player.name,
      teamId: player.teamId,
      ageToday: ageOn(birth(player.athleteId), asOf),
      weightedMinutes: weightedMinutes(player, criteria),
      inPool: pool.has(player.athleteId),
      gamesThisSeason: player.seasons[String(criteria.currentSeason)]?.regular?.games ?? 0,
      components: own,
      families,
      impactZ,
      pillars,
      panelPoints: panel ?? 0,
      rawTotal: total / 100,
      load,
      playoffRuns: runsById.get(player.athleteId) ?? [],
      availability: { share, outLong: isOutLong, factor, cost: availabilityCost / 100, outLongCost: outLongCost / 100 },
      score: (total - cost) / 100,
      scorePrePanel: (prePanel.total - prePanel.cost) / 100,
      rank: 0,
    };
  });

  const ranked = cards.filter((card) => !outForSeason.has(card.athleteId)).sort((a, b) => b.score - a.score || b.scorePrePanel - a.scorePrePanel || (a.athleteId < b.athleteId ? -1 : 1));
  ranked.forEach((card, i) => (card.rank = i + 1));
  return { missing: missingNotes, c, ageScales, poolSize: pool.size, distribution, cards: ranked, outForSeason: cards.filter((card) => outForSeason.has(card.athleteId)) };
}

/** Whole-year age on an ISO date; null without a birth date. */
export function ageOn(birthDate: string | null, date: string): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}/.test(birthDate) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [by, bm, bd] = birthDate.slice(0, 10).split("-").map(Number);
  const [y, m, d] = date.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

/**
 * The c that puts the top pre-panel score at `target`: scores are base + c × S × f above the
 * base (f the availability factor), so the order does not depend on c. Computed from a run at c = 1.
 */
export function cForTopScore(atUnitC: RankingResult, base: number, target: number): number {
  const top = [...atUnitC.cards].sort((a, b) => b.scorePrePanel - a.scorePrePanel)[0];
  return (target - base) / (top.scorePrePanel - base);
}
