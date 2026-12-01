// Writes data/rankings/2026-12/ranking.json from the in-house dataset, the outside inputs in
// data/rankings/2026-12/outside/, the criteria and the optional panel.json, and prints the
// top-40 table, the pool distribution of every component and the Opus-variant rank changes.
//
// Run: corepack pnpm exec tsx scripts/rankings/build-ranking.ts [--freeze-c]
// --freeze-c computes c so the top score before panel points is scale.targetTopPrePanel,
// rounds it to four decimals and writes it into criteria.json before ranking.

import * as fs from "node:fs";
import * as path from "node:path";
import { readCriteria, withVariant, type Criteria } from "../../src/lib/rankings/criteria";
import { PILLARS, cForTopScore, rankPlayers, type PlayerCard, type RankingResult } from "../../src/lib/rankings/engine";
import type { AwardsSeason, ExternalInputs, InhouseDataset, InhousePlayer, MetricEntry, PanelGrades, Phase } from "../../src/lib/rankings/types";
import { isLeagueTeam, teamById } from "../../src/lib/season/teams";

const root = process.cwd();
const MONTH = "2026-12";
const folder = path.join(root, "data", "rankings", MONTH);
const outside = path.join(folder, "outside");
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf-8")) as T;

type BbrefLine = { team: string; G: number; MP: number; bpm: number | null; fg3_pct?: number | null } & Record<string, unknown>;
type Bio = { dateOfBirth: string | null; heightIn: number | null; displayHeight: string | null; weightLb: number | null; position: string | null; team: string | null; headshot: string | null; injury: unknown };
type MetricsRow = { epm?: number; darko?: number; xrapm?: number; rapmTimeDecay?: number; rapm3y?: number; lebron?: Array<[number, number, number]>; epmBySeason?: Record<string, number> };
type AwardsRow = AwardsSeason & { dpoy: number; allDefense: number };

const dataset = readJson<InhouseDataset>(path.join(folder, "inhouse.json"));
const criteriaFile = path.join(folder, "criteria.json");
let criteria = readCriteria(readJson(criteriaFile));
const bbref = readJson<{ players: Record<string, Record<string, Partial<Record<Phase, BbrefLine>>>> }>(path.join(outside, "bbref.json")).players;
const bios = readJson<{ players: Record<string, Bio> }>(path.join(outside, "bios.json")).players;
const metrics = readJson<{ players: Record<string, MetricsRow> }>(path.join(outside, "metrics.json")).players;
const awards = readJson<{ players: Record<string, Record<string, AwardsRow>> }>(path.join(outside, "awards.json")).players;
const media = readJson<{ lists: Array<{ id: string }>; players: Record<string, Record<string, number>> }>(path.join(outside, "media.json"));
const panelFile = path.join(folder, "panel.json");
const panel = fs.existsSync(panelFile) ? readJson<Record<string, PanelGrades>>(panelFile) : undefined;

// ---------------------------------------------------------------------------
// Outside inputs, keyed by ESPN athlete ID
// ---------------------------------------------------------------------------

const RUNNING = ["epm", "darko", "xrapm", "rapmTimeDecay", "rapm3y"] as const;
const external: ExternalInputs = { running: {}, seasonal: { bpm: {}, lebron: {} }, birthDates: {}, awards: {}, mediaLists: {}, panel };
for (const id of RUNNING) (external.running as Record<string, Record<string, number>>)[id] = {};
for (const [athleteId, row] of Object.entries(metrics)) {
  for (const id of RUNNING) {
    const value = row[id];
    if (typeof value === "number") external.running![id][athleteId] = value;
  }
  if (row.lebron?.length) external.seasonal!.lebron[athleteId] = row.lebron.map(([season, value, minutes]) => ({ season, phase: "regular", value, minutes }));
}
for (const [athleteId, seasons] of Object.entries(bbref)) {
  const entries: MetricEntry[] = [];
  for (const [season, phases] of Object.entries(seasons)) {
    for (const phase of ["regular", "playoff"] as const) {
      const line = phases[phase];
      if (line && typeof line.bpm === "number" && line.MP > 0) entries.push({ season: Number(season), phase, value: line.bpm, minutes: line.MP });
    }
  }
  if (entries.length) external.seasonal!.bpm[athleteId] = entries;
}
for (const [athleteId, bio] of Object.entries(bios)) if (bio.dateOfBirth) external.birthDates![athleteId] = bio.dateOfBirth;
for (const [athleteId, seasons] of Object.entries(awards)) {
  external.awards![athleteId] = Object.fromEntries(Object.entries(seasons).map(([season, row]) => [season, { allNba: row.allNba, mvp: row.mvp, anyVotes: row.anyVotes, games: row.games }]));
}
for (const list of media.lists) external.mediaLists![list.id] = {};
for (const [athleteId, ranks] of Object.entries(media.players)) for (const [list, rank] of Object.entries(ranks)) external.mediaLists![list][athleteId] = rank;

// ---------------------------------------------------------------------------
// c
// ---------------------------------------------------------------------------

if (process.argv.includes("--freeze-c")) {
  const atUnit = rankPlayers({ dataset, criteria: { ...criteria, scale: { ...criteria.scale, c: 1 } }, external: { ...external, panel: undefined } });
  const c = Number(cForTopScore(atUnit, criteria.scale.base, criteria.scale.targetTopPrePanel).toFixed(4));
  const text = fs.readFileSync(criteriaFile, "utf-8").replace(/"c": [0-9.]+/, `"c": ${c}`);
  fs.writeFileSync(criteriaFile, text);
  criteria = readCriteria(JSON.parse(text));
  console.log(`c frozen at ${c.toFixed(4)}`);
}

const result = rankPlayers({ dataset, criteria, external });
const opus = rankPlayers({ dataset, criteria: withVariant(criteria, "opus"), external });

// ---------------------------------------------------------------------------
// ranking.json
// ---------------------------------------------------------------------------

const round = (value: number | null | undefined, digits: number) => (value === null || value === undefined ? null : Number(value.toFixed(digits)));
const abbr = (id: string) => (isLeagueTeam(id) ? teamById(id).abbreviation : id);
const byId = new Map(dataset.players.map((player) => [player.athleteId, player]));
const opusRank = new Map(opus.cards.map((card) => [card.athleteId, card.rank]));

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
    rankOpus: opusRank.get(card.athleteId) ?? null,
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
    panelPoints: card.panelPoints,
    availability: { A: round(card.availability.share, 4), factor: round(card.availability.factor, 4), cost: card.availability.cost, outLong: card.availability.outLong },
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
  poolSize: result.poolSize,
  panel: panel ? `panel.json: ${Object.keys(panel).length} players graded` : "no panel.json: panel points are 0 for everyone",
  notes: [
    "score = base + Σ pillar points − availability cost, exact in hundredths; pillar points = c × Σ weight × z (anchored scores for playoff resume, awards and media), panel points added in the eye test.",
    "Impact: z of each metric against the pool; family = weighted mean of the available metric z's; Impact z = mean of the families (a missing family's weight is split over the others).",
    "Availability: factor = 0.75 + 0.25 A on the part above the base; no six-week rule applied (the lead rules).",
    "rankOpus: rank under the Opus variant (Impact 39, playoff resume 4) with the same c.",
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
  outForSeason: result.outForSeason.map(playerRecord),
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
  console.log("| # | Player | Team | Age | Score | Impact | Production | Winning | Awards | Media | Avail. cost | A |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const card of ranking.cards.slice(0, 40)) {
    const p = card.pillars;
    const eye = p.eyeTest.parts;
    console.log(
      `| ${card.rank} | ${card.name} | ${abbr(card.teamId)} | ${card.ageToday ?? "n/a"} | ${card.score.toFixed(2)} | ${p.impact.points.toFixed(2)} | ${p.production.points.toFixed(2)} | ${p.winning.points.toFixed(2)} | ${(eye.awards ?? 0).toFixed(2)} | ${(eye.media ?? 0).toFixed(2)} | ${card.availability.cost.toFixed(2)} | ${card.availability.share === null ? "n/a" : card.availability.share.toFixed(3)} |`,
    );
  }
  console.log("\n| Component | n | Mean | SD | Max |\n|---|---|---|---|---|");
  for (const row of ranking.distribution) console.log(`| ${row.component} | ${row.n} | ${row.mean.toFixed(3)} | ${row.sd.toFixed(3)} | ${row.max.toFixed(3)} |`);

  console.log("\nOpus variant, rank changes in the top 30 (either list):");
  const base = new Map(ranking.cards.map((card) => [card.athleteId, card]));
  const ids = new Set([...ranking.cards.slice(0, 30), ...opus.cards.slice(0, 30)].map((card) => card.athleteId));
  const rows = [...ids]
    .map((id) => ({ card: base.get(id) as PlayerCard, opus: opusRank.get(id) as number }))
    .filter((row) => row.card.rank !== row.opus)
    .sort((a, b) => a.card.rank - b.card.rank);
  console.log("| Player | Rank | Opus rank | Change |\n|---|---|---|---|");
  for (const row of rows) console.log(`| ${row.card.name} | ${row.card.rank} | ${row.opus} | ${row.card.rank - row.opus > 0 ? "+" : ""}${row.card.rank - row.opus} |`);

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
