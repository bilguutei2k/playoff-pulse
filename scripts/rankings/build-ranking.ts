// Writes data/rankings/2026-12/ranking.json from the in-house dataset, the outside inputs in
// data/rankings/2026-12/outside/, the criteria and the optional panel.json, and prints the
// top-40 table, the pool distribution of every component and, when criteria.json names an
// "opus" variant (criteria v1), its rank changes.
//
// Run: corepack pnpm exec tsx scripts/rankings/build-ranking.ts [--freeze-c]
// --freeze-c computes c so the top score before panel points is scale.targetTop (98.0 in criteria v2),
// rounds it to four decimals and writes it into criteria.json before ranking.

import * as fs from "node:fs";
import * as path from "node:path";
import { readCriteria, withVariant, type Criteria } from "../../src/lib/rankings/criteria";
import { PILLARS, cForTopScore, rankPlayers, type PlayerCard, type RankingResult } from "../../src/lib/rankings/engine";
import type { InhousePlayer } from "../../src/lib/rankings/types";
import { isLeagueTeam, teamById } from "../../src/lib/season/teams";
import { criteriaFile, folder, loadRankingInputs } from "./ranking-inputs";

const inputs = loadRankingInputs();
const { dataset, external, externalBare, status, bbref, bios, metrics, awards, media } = inputs;
let criteria = inputs.criteria;

// ---------------------------------------------------------------------------
// c: frozen with the amendments applied, without status.json and panel.json
// ---------------------------------------------------------------------------

if (process.argv.includes("--freeze-c")) {
  const atUnit = rankPlayers({ dataset, criteria: { ...criteria, scale: { ...criteria.scale, c: 1 } }, external: externalBare });
  const c = Number(cForTopScore(atUnit, criteria.scale.base, criteria.scale.targetTop).toFixed(4));
  const text = fs.readFileSync(criteriaFile, "utf-8").replace(/"c": [0-9.]+/, `"c": ${c}`);
  fs.writeFileSync(criteriaFile, text);
  criteria = readCriteria(JSON.parse(text));
  console.log(`c frozen at ${c.toFixed(4)}`);
}

const result = rankPlayers({ dataset, criteria, external });
const opus = criteria.variants.opus ? rankPlayers({ dataset, criteria: withVariant(criteria, "opus"), external }) : null;

// ---------------------------------------------------------------------------
// ranking.json
// ---------------------------------------------------------------------------

const round = (value: number | null | undefined, digits: number) => (value === null || value === undefined ? null : Number(value.toFixed(digits)));
const abbr = (id: string) => (isLeagueTeam(id) ? teamById(id).abbreviation : id);
const byId = new Map(dataset.players.map((player) => [player.athleteId, player]));
const opusRank = new Map((opus?.cards ?? []).map((card) => [card.athleteId, card.rank]));
const statusById = new Map([...(status?.outForSeason ?? []), ...(status?.outLong ?? [])].map((row) => [row.athleteId, row]));

// His rank among the pool by today's published 548 score.
const poolByScore = dataset.players
  .filter((player) => result.cards.concat(result.outForSeason).find((card) => card.athleteId === player.athleteId)?.inPool && typeof player.score.published?.score === "number")
  .sort((a, b) => (b.score.published?.score as number) - (a.score.published?.score as number) || (a.athleteId < b.athleteId ? -1 : 1));
const poolRank548 = new Map(poolByScore.map((player, i) => [player.athleteId, i + 1]));
const END_2026_LABEL = "548 score at the end of 2025-26: the book value over every built season 2010-11 to 2025-26 plus the carried on-court part (computed in-house; not a published number)";

/** Each component's points for him: impact metrics share their family's points by weight. */
function componentPoints(card: PlayerCard, rules: Criteria): Record<string, number> {
  const points: Record<string, number> = {};
  for (const [family, spec] of Object.entries(rules.impact.families)) {
    const detail = card.families[family];
    const weightSum = detail.available.reduce((sum, metric) => sum + spec.metrics[metric], 0);
    for (const metric of Object.keys(spec.metrics)) {
      const z = card.components[`impact.${metric}`]?.score;
      points[`impact.${metric}`] = z === null || z === undefined || weightSum === 0 ? 0 : (rules.scale.c * detail.weight * spec.metrics[metric] * z) / weightSum;
    }
  }
  for (const pillar of ["production", "winning", "eyeTest"] as const) {
    for (const [part, value] of Object.entries(card.pillars[pillar].parts)) points[`${pillar}.${part}`] = value;
  }
  return points;
}

function seasonLine(player: InhousePlayer, season: string) {
  const line = player.seasons[season]?.regular;
  const ref = bbref[player.athleteId]?.[season]?.regular;
  const t = line?.totals;
  return {
    season: Number(season),
    games: line?.games ?? 0,
    minutes: round(line?.minutes ?? 0, 0),
    perGame: line ? { minutes: round(line.perGame.minutes, 1), points: round(line.perGame.points, 1), rebounds: round(line.perGame.rebounds, 1), assists: round(line.perGame.assists, 1), steals: round(line.perGame.steals, 1), blocks: round(line.perGame.blocks, 1) } : null,
    ts: round(line?.ts, 3),
    fg3: t && t.threePointersAttempted > 0 ? round(t.threePointersMade / t.threePointersAttempted, 3) : null,
    bpm: ref?.bpm ?? null,
    epm: round(metrics[player.athleteId]?.epmBySeason?.[season], 2),
    epmKind: season === String(criteria.currentSeason) ? "season to date" : "expected (season-end file)",
    box548: round(player.score.box[season], 2),
    onCourt548: season === String(criteria.currentSeason) ? round(player.score.published?.scoreOnCourt, 2) : season === "2026" ? round(player.score.onCourtEnd2026, 2) : null,
  };
}

function playerRecord(card: PlayerCard) {
  const player = byId.get(card.athleteId) as InhousePlayer;
  const bio = bios[card.athleteId];
  const points = componentPoints(card, criteria);
  return {
    rank: card.rank,
    ...(opus ? { rankOpus: opusRank.get(card.athleteId) ?? null } : {}),
    athleteId: card.athleteId,
    name: card.name,
    team: abbr(card.teamId),
    teamId: card.teamId,
    inPool: card.inPool,
    flags: [...(card.gamesThisSeason === 0 ? ["0 games in 2026-27"] : [])],
    score: card.score,
    scorePrePanel: card.scorePrePanel,
    rawTotal: card.rawTotal,
    pillars: Object.fromEntries(PILLARS.map((pillar) => [pillar, card.pillars[pillar].points])),
    pillarsBeforeLoad: Object.fromEntries(PILLARS.map((pillar) => [pillar, card.pillars[pillar].pointsBeforeLoad])),
    load: { minutesPerGame: round(card.load.minutesPerGame, 2), L: round(card.load.factor, 4) },
    panelPoints: card.panelPoints,
    availability: {
      A: round(card.availability.share, 4),
      factor: round(card.availability.factor, 4),
      cost: card.availability.cost,
      outLong: card.availability.outLong,
      outLongCost: card.availability.outLongCost,
      ...(statusById.has(card.athleteId) ? { status: statusById.get(card.athleteId) } : {}),
    },
    playoffLiftRuns: card.playoffRuns.map((run) => ({
      season: run.season,
      regularBpm: run.regularBpm,
      expectedPlayoffBpm: round(run.expected, 2),
      actualPlayoffBpm: run.actual,
      minutes: run.minutes,
      lift: round(run.lift, 2),
    })),
    score548: {
      published: player.score.published
        ? { score: player.score.published.score, scoreBox: player.score.published.scoreBox, scoreOnCourt: player.score.published.scoreOnCourt, impact: player.score.published.impact }
        : null,
      end2025_26: player.score.end2026 ? { label: END_2026_LABEL, score: round(player.score.end2026.score, 2), box: round(player.score.end2026.box, 2), onCourt: round(player.score.end2026.onCourt, 2) } : null,
      poolRankToday: poolRank548.get(card.athleteId) ?? null,
      poolRankOf: poolByScore.length,
    },
    currentStatus: {
      onInjuryList: player.injury !== null,
      status: player.injury?.status ?? null,
      reason: player.injury?.reason ?? null,
      source: player.injury?.source ?? null,
      reportAt: player.injury?.reportAt ?? null,
      teamGamesMissedInRow: player.injury?.gamesMissed ?? 0,
    },
    teamRecord: dataset.teamRecords?.[card.teamId] ?? null,
    impactZ: round(card.impactZ, 4),
    families: Object.fromEntries(
      Object.entries(card.families).map(([family, detail]) => [family, { z: round(detail.z, 4), weight: round(detail.weight, 4), metrics: `${detail.available.length}/${detail.total}`, available: detail.available }]),
    ),
    components: Object.fromEntries(
      Object.entries(card.components).map(([id, value]) => [
        id,
        { raw: round(value.raw, 4), evidence: round(value.weight, 1), shrunk: round(value.shrunk, 4), score: round(value.score, 4), kind: value.kind, points: round(points[id] ?? 0, 4), ...(value.missing ? { missing: value.missing } : {}) },
      ]),
    ),
    weights: Object.fromEntries(PILLARS.map((pillar) => [pillar, Object.fromEntries(Object.entries(card.pillars[pillar].weights).map(([part, weight]) => [part, round(weight, 4)]))])),
    seasons: ["2027", "2026", "2025"].map((season) => seasonLine(player, season)),
    bio: {
      ageToday: card.ageToday,
      dateOfBirth: bio?.dateOfBirth ?? null,
      height: bio?.displayHeight ?? null,
      heightIn: bio?.heightIn ?? null,
      weightLb: bio?.weightLb ?? null,
      position: bio?.position ?? player.position,
      team: abbr(card.teamId),
      headshot: bio?.headshot ?? null,
    },
    media: Object.fromEntries(criteria.eyeTest.media.lists.map((list) => [list, media.players[card.athleteId]?.[list] ?? null])),
    awards: awards[card.athleteId] ?? null,
    playoffSeries: player.series.map((series) => ({
      season: series.season,
      team: abbr(series.teamId),
      round: series.round,
      opponent: abbr(series.opponentId),
      won: series.won,
      result: `${series.wins}-${series.losses}`,
      played: series.played,
      minutes: round(series.minutes, 0),
      missingGames: series.missingGames,
    })),
    playoffMinutes: player.playoffMinutes,
  };
}

const output = {
  version: 2,
  criteria: criteria.name,
  throughEtDate: dataset.throughEtDate,
  missing: result.missing,
  c: criteria.scale.c,
  ageScales: result.ageScales,
  poolSize: result.poolSize,
  panel: criteria.eyeTest.panel.weight === 0 ? "trait panel off (weight 0)" : external.panel ? `panel.json: ${Object.keys(external.panel).length} players graded` : "no panel.json: panel points are 0 for everyone",
  status: status ? `status.json: ${status.outForSeason.length} out for the season, ${status.outLong.length} out long` : "no status.json: nobody removed, no out-long factor",
  playoffLiftExpectation: criteria.winning.playoffLift.expectation,
  loadMinutes: criteria.loadMinutes,
  notes: [
    "score = base + Σ pillar points − availability cost − out-long cost, exact in hundredths; pillar points = c × Σ weight × z (anchored scores for playoff resume, awards and media), panel points added in the eye test.",
    "Load: m = Σ recency × minutes / Σ recency × games played (regular season and playoffs, 2023-24 to today); L = min(1, m / loadMinutes). Positive Impact and Production points are multiplied by L (pillars before and after L are both carried); component points are before L.",
    `Playoff lift: each run's lift = playoff BPM − (a + b × same-season regular-season BPM), a and b frozen in criteria.json; runs combined by recency × playoff minutes, × M / (M + ${criteria.winning.playoffLift.shrinkMinutes}), scaled by the pool SD of the non-zero values.`,
    "Out long (status.json): the part above the base after availability × outLongFactor; the difference is outLongCost.",
    "Impact: z of each metric against the pool; family = weighted mean of the available metric z's; Impact z = mean of the families (a missing family's weight is split over the others).",
    `Availability (when charged): factor = ${criteria.availability.base} + ${criteria.availability.slope} A on the part above the base.`,
    ...(opus ? ["rankOpus: rank under the Opus variant (Impact 39, playoff resume 4) with the same c."] : []),
    `Credit share: ${criteria.winning.teamSuccess.creditCentring === "teamMean" ? "from team-centred ratings (rating − the team's minutes-weighted mean in that phase), 548 box and BPM alike, regular season and playoffs" : "from the plain ratings"}.`,
    `Age curve: ${criteria.ageCurve.scaling === "poolSd" ? `scaled per metric by its pool SD over the ${criteria.ageCurve.scaleReference} pool SD (before age adjustment): ${Object.entries(result.ageScales).map(([metric, scale]) => `${metric} ${scale.toFixed(3)}`).join(", ")}` : "in each metric's own units"}.`,
    `Availability: ${criteria.availability.apply ? "charged" : "not charged (availability.apply false): factor 1 for everyone, no out-long cost; A is still reported"}. Trait panel: ${criteria.eyeTest.panel.weight > 0 ? "on" : "off (weight 0)"}.`,
  ],
  distribution: result.distribution.map((row) => ({
    component: row.component,
    n: row.n,
    mean: round(row.mean, 4),
    sd: round(row.sd, 4),
    max: round(row.max, 4),
    inputMean: round(row.inputMean, 4),
    inputSd: round(row.inputSd, 4),
    top: row.top.map((entry) => ({ athleteId: entry.athleteId, name: entry.name, value: round(entry.value, 4) })),
  })),
  players: result.cards.map(playerRecord),
  outForSeason: result.outForSeason.map((card) => ({ ...playerRecord(card), reason: status?.outForSeason.find((row) => row.athleteId === card.athleteId) ?? null })),
};
const { players, outForSeason, ...head } = output;
fs.writeFileSync(
  path.join(folder, "ranking.json"),
  `${JSON.stringify(head, null, 1).slice(0, -2)},\n"players":[\n${players.map((p) => JSON.stringify(p)).join(",\n")}\n],\n"outForSeason":${JSON.stringify(outForSeason)}}\n`,
);

printTables(result);

function printTables(ranking: RankingResult): void {
  console.log(`Missing: ${ranking.missing.join("; ") || "none"}`);
  console.log(`c = ${ranking.c.toFixed(4)}; pool ${ranking.poolSize}; top pre-panel ${Math.max(...ranking.cards.map((card) => card.scorePrePanel)).toFixed(2)}\n`);
  console.log("| # | Player | Team | Score | Impact | Prod. | Winning (TS / PR / PL) | Awards | Media | Cost | L |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|");
  for (const card of ranking.cards.slice(0, 40)) {
    const p = card.pillars;
    const eye = p.eyeTest.parts;
    const w = p.winning.parts;
    const cost = card.availability.cost + card.availability.outLongCost;
    console.log(
      `| ${card.rank} | ${card.name} | ${abbr(card.teamId)} | ${card.score.toFixed(2)} | ${p.impact.points.toFixed(2)} | ${p.production.points.toFixed(2)} | ${p.winning.points.toFixed(2)} (${w.teamSuccess.toFixed(2)} / ${w.playoffResume.toFixed(2)} / ${w.playoffLift.toFixed(2)}) | ${(eye.awards ?? 0).toFixed(2)} | ${(eye.media ?? 0).toFixed(2)} | ${cost.toFixed(2)} | ${card.load.factor < 1 ? card.load.factor.toFixed(3) : ""} |`,
    );
  }
  console.log("\n| Component | n | Mean | SD | Max |\n|---|---|---|---|---|");
  for (const row of ranking.distribution) console.log(`| ${row.component} | ${row.n} | ${row.mean.toFixed(3)} | ${row.sd.toFixed(3)} | ${row.max.toFixed(3)} |`);

  console.log(`Age scales: ${JSON.stringify(ranking.ageScales)}`);
  if (!opus) return printCoverage(ranking);
  console.log("\nOpus variant, rank changes in the top 30 (either list):");
  const base = new Map(ranking.cards.map((card) => [card.athleteId, card]));
  const ids = new Set([...ranking.cards.slice(0, 30), ...opus.cards.slice(0, 30)].map((card) => card.athleteId));
  const rows = [...ids]
    .map((id) => ({ card: base.get(id) as PlayerCard, opus: opusRank.get(id) as number }))
    .filter((row) => row.card.rank !== row.opus)
    .sort((a, b) => a.card.rank - b.card.rank);
  console.log("| Player | Rank | Opus rank | Change |\n|---|---|---|---|");
  for (const row of rows) console.log(`| ${row.card.name} | ${row.card.rank} | ${row.opus} | ${row.card.rank - row.opus > 0 ? "+" : ""}${row.card.rank - row.opus} |`);
  printCoverage(ranking);
}

function printCoverage(ranking: RankingResult): void {
  console.log("\nCoverage, top 60 (missing inputs):");
  for (const card of ranking.cards.slice(0, 60)) {
    const gaps = Object.entries(card.components)
      .filter(([id, value]) => value.score === null && id !== "eyeTest.panel")
      .map(([id]) => id);
    const families = Object.entries(card.families)
      .filter(([, detail]) => detail.available.length < detail.total)
      .map(([family, detail]) => `${family} ${detail.available.length}/${detail.total}`);
    if (gaps.length || families.length || card.ageToday === null) console.log(`- ${card.rank} ${card.name}: ${[...gaps, ...families, ...(card.ageToday === null ? ["no birth date"] : [])].join(", ")}`);
  }
  console.log("\nFlagged with 0 games in 2026-27:");
  for (const card of ranking.cards.filter((entry) => entry.gamesThisSeason === 0 && entry.rank <= 150)) console.log(`- ${card.rank} ${card.name} (${abbr(card.teamId)}), score ${card.score.toFixed(2)}`);
}
