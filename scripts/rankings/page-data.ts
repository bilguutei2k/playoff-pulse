// Builds the 548 Top 20 page's data (data/rankings/{month}/page.json) from the published
// ranking and its inputs: ranking.json, criteria.json, status.json, panel-graders/*.json,
// outside/media.json, variants.json, the commentary file and the headshots present under
// public/headshots/nba/. Only what the page shows: the top 30, the omissions the commentary
// names, the method's numbers and the variants. Every figure is computed here; the page does
// no arithmetic. It changes no score: ranking.json is an input.
//
// Shared by build-page-data.ts (which writes page.json) and tests/top20-page.test.ts (which
// checks that page.json is exactly what this produces).

import * as fs from "node:fs";
import * as path from "node:path";
import { readCriteria, type Criteria } from "../../src/lib/rankings/criteria";
import {
  PILLAR_KEYS,
  PILLAR_NAMES,
  commentaryProblems,
  type Card,
  type Commentary,
  type CompactRow,
  type CompareRow,
  type FamilyKey,
  type GraderView,
  type PageData,
  type PillarKey,
  type SeasonRow,
  type StatusChip,
  type VariantView,
  type WorkingGroup,
  type WorkingRow,
} from "../../src/lib/rankings/page-data";
import type { StatusFile } from "../../src/lib/rankings/types";
import { SEASON_TEAMS } from "../../src/lib/season/teams";
import { teamDisplay } from "../../src/lib/view/teams";
import type { VariantsFile } from "./variants";

export const MONTH = "2026-12";
export const FOLDER = path.join("data", "rankings", MONTH);
export const REAL_COMMENTARY = path.join(FOLDER, "commentary.json");
export const FIXTURE_COMMENTARY = path.join("tests", "fixtures", "top20-commentary.json");
export const HEADSHOT_DIR = path.join("public", "headshots", "nba");

/** The commentary the page is built from: the lead's file when present, else the fixture. */
export function commentaryPath(root: string): string {
  return fs.existsSync(path.join(root, REAL_COMMENTARY)) ? REAL_COMMENTARY : FIXTURE_COMMENTARY;
}

// ---------------------------------------------------------------------------
// ranking.json's player record (the fields read here)
// ---------------------------------------------------------------------------

type Component = { raw: number | null; evidence: number; shrunk: number | null; score: number | null; kind: "z" | "anchored" | "points"; points: number; missing?: string };
type RankedPlayer = {
  rank: number;
  athleteId: string;
  name: string;
  team: string;
  teamId: string;
  inPool: boolean;
  score: number;
  scorePrePanel: number;
  pillars: Record<PillarKey, number>;
  pillarsBeforeLoad: Record<PillarKey, number>;
  load: { minutesPerGame: number | null; L: number };
  panelPoints: number;
  availability: { A: number | null; factor: number; cost: number; outLong: boolean; outLongCost: number };
  playoffLiftRuns: Array<{ season: number; regularBpm: number; expectedPlayoffBpm: number; actualPlayoffBpm: number; minutes: number; lift: number }>;
  score548: {
    published: { score: number | null; scoreBox: number | null; scoreOnCourt: number | null; impact: number | null } | null;
    end2025_26: { label: string; score: number; box: number; onCourt: number } | null;
    poolRankToday: number | null;
    poolRankOf: number;
  };
  currentStatus: { onInjuryList: boolean; status: string | null; reason: string | null; source: string | null; reportAt: string | null; teamGamesMissedInRow: number };
  teamRecord: { wins: number; losses: number } | null;
  families: Record<FamilyKey, { z: number | null; weight: number; metrics: string; available: string[] }>;
  components: Record<string, Component>;
  weights: Record<PillarKey, Record<string, number>>;
  seasons: Array<{
    season: number;
    games: number;
    perGame: { minutes: number; points: number; rebounds: number; assists: number; steals: number; blocks: number } | null;
    ts: number | null;
    fg3: number | null;
    bpm: number | null;
    epm: number | null;
    epmKind: string;
    box548: number | null;
    onCourt548: number | null;
  }>;
  bio: { ageToday: number | null; height: string | null; position: string | null };
  media: Record<string, number | null>;
  awards: Record<string, { allNba: number; mvp: number; dpoy: number; allDefense: number; anyVotes: boolean; games: number }> | null;
  playoffSeries: Array<{ season: number; team: string; round: string; opponent: string; won: boolean | null; result: string; played: boolean; minutes: number | null }>;
};
type RankingFile = { throughEtDate: string; c: number; poolSize: number; players: RankedPlayer[] };
type GraderFile = {
  grader: string;
  players: Array<{ name: string; scalability: number; playoff: number; defense: number; notes: Partial<Record<"scalability" | "playoff" | "defense", string>> }>;
  limits: string;
};
type MediaFile = { lists: Array<{ id: string; outlet: string; url: string; published: string }>; players: Record<string, Record<string, number>> };
type StatusWithNotes = StatusFile & { asOf: string; rule: string };

// ---------------------------------------------------------------------------
// Fixed wording
// ---------------------------------------------------------------------------

const QUESTION = "At full health today, which 20 players would you most want for a playoff series this season?";

const FAMILY_LABELS: Record<FamilyKey, string> = { box: "Box-score family", plusMinus: "Plus-minus family", hybrid: "Hybrid family" };
const PART_LABELS: Record<string, string> = {
  scoring: "Scoring: points per 75 possessions × true shooting against the league",
  playmaking: "Playmaking: assists minus turnovers per 75 possessions",
  teamSuccess: "Credited team success: opponent-adjusted team net + 10, × his credit share",
  playoffResume: "Playoff resume: series won, × round value × playoff credit share × recency",
  playoffLift: "Playoff lift: playoff BPM against the fitted expectation, shrunk",
  awards: "Awards voting: All-NBA and MVP shares",
  media: "Preseason media rankings: six top-100 lists",
  panel: "Trait panel: two graders, three traits (points, not weighted by c)",
};
const COMPONENT_SHORT: Record<string, string> = {
  scoring: "Scoring",
  playmaking: "Playmaking",
  teamSuccess: "Credited team success",
  playoffResume: "Playoff resume",
  playoffLift: "Playoff lift",
  awards: "Awards voting",
  media: "Preseason media rankings",
  panel: "Trait panel",
};
const GRADER_LABELS: Record<string, string> = { fable: "Grader A (Claude Fable)", opus: "Grader B (Claude Opus)" };
const GRADER_NAMES: Record<string, string> = { fable: "Claude Fable", opus: "Claude Opus" };
const ROUND_LABELS: Record<string, string> = { "first-round": "First round", "conference-semifinal": "Conference semifinal", "conference-final": "Conference final", finals: "Finals" };

/** Sources named on the page, from /Users/bilguutei/dev/548-top20/external/manifest.json and the in-house data. */
const SOURCES: PageData["sources"] = [
  { name: "548's own box scores and lineups", what: "Box lines, stints, on/off, team results, availability and the 548 score, from ESPN's public game summaries", url: "/how-it-works#score" },
  { name: "Basketball Reference", what: "BPM, advanced, per-100, play-by-play and shooting tables 2023-24 to 2026-27, playoff tables and series, awards voting 2025 and 2026", url: "https://www.basketball-reference.com/" },
  { name: "Dunks & Threes", what: "EPM (expected, today and by season)", url: "https://dunksandthrees.com/epm" },
  { name: "nbarapm.com", what: "No-prior time-decay RAPM, LEBRON, DARKO DPM", url: "https://www.nbarapm.com/" },
  { name: "xrapm.com", what: "xRAPM (2026-27 current) and three-year pure RAPM", url: "https://xrapm.com/" },
  { name: "PBP Stats", what: "Play-by-play totals for the trait panel's evidence sheets", url: "https://api.pbpstats.com/" },
  { name: "ESPN", what: "Player bios (birth date, height, position) and the headshots on this page", url: "https://www.espn.com/nba/" },
  { name: "NBA injury report and team reporting", what: "Current status and the out-long rulings (each source is linked in the status section)", url: "/injuries" },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const round = (value: number | null | undefined, digits: number) => (value === null || value === undefined ? null : Number(value.toFixed(digits)));
const seasonLabel = (endYear: number | string) => `${Number(endYear) - 1}-${String(endYear).slice(2)}`;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((part) => /^[A-Z]/.test(part) && !/^(Jr\.?|Sr\.?|II|III|IV)$/.test(part))
    .map((part) => part[0])
    .slice(0, 2)
    .join("");
/** The site's standard team code (the NBA tricode TeamLink prints), from an ESPN team ID or abbreviation. */
const codeById = (id: string) => teamDisplay(id).code;
const CODE_BY_ABBR = new Map(SEASON_TEAMS.map((team) => [team.abbreviation, teamDisplay(team.id).code]));
const codeByAbbr = (abbr: string) => CODE_BY_ABBR.get(abbr) ?? abbr;
const LONG_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const longDate = (iso: string) => LONG_DATE.format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
/** Every ISO date in a sentence as "25 December 2026". */
const longDates = (text: string) => text.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (iso) => longDate(iso));

/** Among pool players only: 1 + the number with a strictly larger value. Null for a player outside the pool or without a value. */
function poolRank(value: number | null, own: string, pool: ReadonlyArray<{ id: string; value: number | null }>): number | null {
  if (value === null || !pool.some((row) => row.id === own)) return null;
  return 1 + pool.filter((row) => row.id !== own && row.value !== null && row.value > value).length;
}

function statusChip(player: RankedPlayer, status: StatusWithNotes | null): StatusChip | null {
  const long = status?.outLong.find((row) => row.athleteId === player.athleteId);
  if (long) return { kind: "out-long", label: "Out long", detail: `Expected back: ${longDates(long.expectedReturn)}` };
  const current = player.currentStatus;
  if (current.source === "report" && current.status === "O") {
    const reason = (current.reason ?? "").replace(/^Injury\/Illness - /, "");
    const asOf = current.reportAt ? ` on the ${longDate(current.reportAt)} NBA injury report` : " on the NBA injury report";
    return { kind: "out", label: "Out", detail: `Out${asOf}${reason ? `: ${reason.toLowerCase()}` : ""}` };
  }
  return null;
}

// ---------------------------------------------------------------------------
// The builder
// ---------------------------------------------------------------------------

export function buildPageData(root: string, commentaryFile = commentaryPath(root)): PageData {
  const read = <T>(relative: string): T => JSON.parse(fs.readFileSync(path.join(root, relative), "utf-8")) as T;
  const ranking = read<RankingFile>(path.join(FOLDER, "ranking.json"));
  const criteria: Criteria = readCriteria(read(path.join(FOLDER, "criteria.json")));
  const status = fs.existsSync(path.join(root, FOLDER, "status.json")) ? read<StatusWithNotes>(path.join(FOLDER, "status.json")) : null;
  const media = read<MediaFile>(path.join(FOLDER, "outside", "media.json"));
  const variants = read<VariantsFile>(path.join(FOLDER, "variants.json"));
  const graders = (["fable", "opus"] as const).map((id) => read<GraderFile>(path.join(FOLDER, "panel-graders", `${id}.json`)));
  const commentary = read<Commentary>(commentaryFile);

  const players = ranking.players;
  const top20 = players.slice(0, 20);
  const problems = commentaryProblems(commentary, top20.map((player) => player.athleteId));
  if (problems.length) throw new Error(`commentary ${commentaryFile}: ${problems.join("; ")}`);

  const byId = new Map(players.map((player) => [player.athleteId, player]));
  const byName = new Map(players.map((player) => [player.name, player]));
  const pool = players.filter((player) => player.inPool);
  const headshot = (id: string) => (fs.existsSync(path.join(root, HEADSHOT_DIR, `${id}.webp`)) ? `/headshots/nba/${id}.webp` : null);

  // Pre-panel rank among every ranked player.
  const prePanelRank = (player: RankedPlayer) => 1 + players.filter((other) => other.athleteId !== player.athleteId && other.scorePrePanel > player.scorePrePanel).length;

  // Media consensus: mean of his ranks on the six lists; place by that mean among players on at least three.
  const lists = criteria.eyeTest.media.lists;
  const consensus = new Map<string, { mean: number; lists: number }>();
  for (const [id, ranks] of Object.entries(media.players)) {
    const values = lists.map((list) => ranks[list]).filter((rank): rank is number => typeof rank === "number");
    if (values.length) consensus.set(id, { mean: values.reduce((sum, value) => sum + value, 0) / values.length, lists: values.length });
  }
  const eligible = [...consensus].filter(([, row]) => row.lists >= 3);
  const consensusRank = (id: string) => {
    const own = consensus.get(id);
    if (!own || own.lists < 3) return null;
    return 1 + eligible.filter(([other, row]) => other !== id && row.mean < own.mean).length;
  };

  // Pool distributions for the ranks and the meters.
  const pillarPool = Object.fromEntries(PILLAR_KEYS.map((key) => [key, pool.map((player) => ({ id: player.athleteId, value: player.pillars[key] }))])) as Record<PillarKey, Array<{ id: string; value: number }>>;
  const familyKeys = Object.keys(criteria.impact.families) as FamilyKey[];
  const familyPool = Object.fromEntries(familyKeys.map((key) => [key, pool.map((player) => ({ id: player.athleteId, value: player.families[key]?.z ?? null }))])) as Record<FamilyKey, Array<{ id: string; value: number | null }>>;
  const pillarMax = Object.fromEntries(PILLAR_KEYS.map((key) => [key, Math.max(...players.slice(0, 30).concat(pool).map((player) => player.pillars[key]))])) as Record<PillarKey, number>;

  const graderByName = graders.map((file) => ({ file, byName: new Map(file.players.map((row) => [row.name, row])) }));

  const working = (player: RankedPlayer): WorkingGroup[] => {
    const row = (pillar: string, part: string, weight: number, label: string): WorkingRow => {
      const component = player.components[`${pillar}.${part}`];
      return {
        id: `${pillar}.${part}`,
        label,
        weight: round(weight, 2) as number,
        value: round(component?.shrunk ?? null, 2),
        poolScore: round(component?.score ?? null, 2),
        kind: component?.kind ?? "z",
        points: round(component?.points ?? 0, 2) as number,
        missing: component?.missing ?? null,
      };
    };
    const families = familyKeys.map((family) => {
      const spec = criteria.impact.families[family];
      const detail = player.families[family];
      const available = new Set(detail.available);
      const weightSum = detail.available.reduce((sum, metric) => sum + spec.metrics[metric], 0);
      const rows = Object.keys(spec.metrics).map((metric) =>
        row("impact", metric, available.has(metric) && weightSum > 0 ? (detail.weight * spec.metrics[metric]) / weightSum : 0, criteria.metrics[metric]?.label ?? metric),
      );
      return {
        id: family,
        label: FAMILY_LABELS[family],
        weight: round(detail.weight, 2) as number,
        z: round(detail.z, 2),
        metrics: detail.metrics,
        points: round(rows.reduce((sum, entry) => sum + entry.points, 0), 2) as number,
        rows,
      };
    });
    const parts = (pillar: Exclude<PillarKey, "impact">) =>
      Object.entries(player.weights[pillar]).map(([part, weight]) => row(pillar, part, weight, PART_LABELS[part] ?? part));
    return [
      { pillar: "impact", label: PILLAR_NAMES.impact, points: player.pillars.impact, pointsBeforeLoad: player.pillarsBeforeLoad.impact, families, rows: [] },
      { pillar: "production", label: PILLAR_NAMES.production, points: player.pillars.production, pointsBeforeLoad: player.pillarsBeforeLoad.production, rows: parts("production") },
      { pillar: "winning", label: PILLAR_NAMES.winning, points: player.pillars.winning, pointsBeforeLoad: player.pillarsBeforeLoad.winning, rows: parts("winning") },
      { pillar: "eyeTest", label: PILLAR_NAMES.eyeTest, points: player.pillars.eyeTest, pointsBeforeLoad: player.pillarsBeforeLoad.eyeTest, rows: parts("eyeTest") },
    ];
  };

  const panelView = (player: RankedPlayer): Card["panel"] => {
    const views: GraderView[] = [];
    for (const { file, byName: rows } of graderByName) {
      const entry = rows.get(player.name);
      if (!entry) continue;
      views.push({ grader: file.grader, label: GRADER_LABELS[file.grader] ?? file.grader, name: GRADER_NAMES[file.grader] ?? file.grader, grades: { scalability: entry.scalability, playoff: entry.playoff, defense: entry.defense }, notes: entry.notes });
    }
    if (!views.length) return null;
    const differ = (["scalability", "playoff", "defense"] as const).filter((trait) => views.length === 2 && Math.abs(views[0].grades[trait] - views[1].grades[trait]) >= 2);
    return { points: player.panelPoints, graders: views, differ };
  };

  const seasons = (player: RankedPlayer): SeasonRow[] =>
    player.seasons.map((line) => ({
      season: seasonLabel(line.season),
      games: line.games,
      minutesPerGame: line.perGame?.minutes ?? null,
      points: line.perGame?.points ?? null,
      rebounds: line.perGame?.rebounds ?? null,
      assists: line.perGame?.assists ?? null,
      steals: line.perGame?.steals ?? null,
      blocks: line.perGame?.blocks ?? null,
      ts: line.ts,
      fg3: line.fg3,
      bpm: line.bpm,
      epm: line.epm,
      epmKind: line.epmKind,
      box548: line.box548,
      onCourt548: line.onCourt548,
    }));

  const card = (player: RankedPlayer): Card => {
    const words = commentary.players[player.athleteId];
    const own = consensus.get(player.athleteId);
    return {
      rank: player.rank,
      athleteId: player.athleteId,
      name: player.name,
      team: codeById(player.teamId),
      teamId: player.teamId,
      position: player.bio.position,
      age: player.bio.ageToday,
      height: player.bio.height,
      record: player.teamRecord,
      status: statusChip(player, status),
      headshot: headshot(player.athleteId),
      initials: initials(player.name),
      score: player.score,
      scorePrePanel: player.scorePrePanel,
      prePanelRank: prePanelRank(player),
      arithmetic: {
        base: criteria.scale.base,
        pillars: player.pillars,
        availabilityCost: player.availability.cost,
        outLongCost: player.availability.outLongCost,
        score: player.score,
      },
      inPool: player.inPool,
      pillarRanks: Object.fromEntries(PILLAR_KEYS.map((key) => [key, poolRank(player.pillars[key], player.athleteId, pillarPool[key])])) as Record<PillarKey, number | null>,
      familyRanks: Object.fromEntries(familyKeys.map((key) => [key, poolRank(player.families[key]?.z ?? null, player.athleteId, familyPool[key])])) as Record<FamilyKey, number | null>,
      pillarShare: Object.fromEntries(PILLAR_KEYS.map((key) => [key, round(Math.max(0, Math.min(1, player.pillars[key] / pillarMax[key])), 3)])) as Record<PillarKey, number>,
      poolSize: ranking.poolSize,
      commentary: words ? { kicker: words.kicker, body: words.body, why: words.why } : null,
      seasons: seasons(player),
      score548: {
        score: round(player.score548.published?.score ?? null, 2),
        box: round(player.score548.published?.scoreBox ?? null, 2),
        onCourt: round(player.score548.published?.scoreOnCourt ?? null, 2),
        impact: round(player.score548.published?.impact ?? null, 2),
        poolRank: player.score548.poolRankToday,
        poolOf: player.score548.poolRankOf,
        end2025_26: player.score548.end2025_26,
      },
      working: working(player),
      load: { minutesPerGame: player.load.minutesPerGame, factor: player.load.L },
      availability: { share: player.availability.A, factor: player.availability.factor, cost: player.availability.cost, outLong: player.availability.outLong, outLongCost: player.availability.outLongCost },
      playoffRuns: player.playoffLiftRuns.map((run) => ({ season: run.season, regularBpm: run.regularBpm, expected: run.expectedPlayoffBpm, actual: run.actualPlayoffBpm, minutes: run.minutes, lift: run.lift })),
      series: player.playoffSeries.map((series) => ({ ...series, team: codeByAbbr(series.team), opponent: codeByAbbr(series.opponent), round: ROUND_LABELS[series.round] ?? series.round })),
      awards: Object.entries(player.awards ?? {})
        .filter(([season]) => season === "2025" || season === "2026")
        .sort(([a], [b]) => Number(b) - Number(a))
        .map(([season, row]) => ({ season: seasonLabel(season), allNba: row.allNba, mvp: row.mvp, dpoy: row.dpoy, allDefense: row.allDefense, games: row.games })),
      media: {
        ranks: lists.map((list) => ({ list, outlet: media.lists.find((entry) => entry.id === list)?.outlet ?? list, rank: player.media[list] ?? null })),
        mean: own ? (round(own.mean, 1) as number) : null,
        lists: own?.lists ?? 0,
        consensusRank: consensusRank(player.athleteId),
      },
      panel: panelView(player),
    };
  };

  const compact = (player: RankedPlayer): CompactRow => ({
    rank: player.rank,
    athleteId: player.athleteId,
    name: player.name,
    team: codeById(player.teamId),
    teamId: player.teamId,
    score: player.score,
    pillars: player.pillars,
    headshot: headshot(player.athleteId),
    initials: initials(player.name),
    note: commentary.justMissed[player.athleteId] ?? null,
    inPool: player.inPool,
  });

  const compareRow = (player: RankedPlayer, omission: boolean): CompareRow => {
    const own = consensus.get(player.athleteId);
    return {
      athleteId: player.athleteId,
      name: player.name,
      team: codeById(player.teamId),
      teamId: player.teamId,
      rank: player.rank,
      score: player.score,
      prePanelRank: prePanelRank(player),
      mediaMean: own ? (round(own.mean, 1) as number) : null,
      mediaLists: own?.lists ?? 0,
      mediaRank: consensusRank(player.athleteId),
      score548Rank: player.score548.poolRankToday,
      omission,
    };
  };

  const top30 = players.slice(0, 30);
  const omissions = commentary.omissions.map((row) => {
    const player = byId.get(row.athleteId);
    if (!player) throw new Error(`commentary omission ${row.athleteId} is not in ranking.json`);
    return { athleteId: player.athleteId, name: player.name, team: codeById(player.teamId), teamId: player.teamId, rank: player.rank, score: player.score, note: row.note };
  });

  const publishedTop20 = new Set(top20.map((player) => player.athleteId));
  const variantViews: VariantView[] = variants.variants
    .filter((variant) => variant.id !== "published")
    .map((variant) => {
      const rankIn = new Map(variant.top30.map((row) => [row.athleteId, row.rank]));
      const its20 = variant.top30.slice(0, 20);
      const name = (id: string) => byId.get(id)?.name ?? id;
      const moves = its20
        .map((row) => ({ name: name(row.athleteId), from: byId.get(row.athleteId)?.rank ?? 0, to: row.rank }))
        .filter((move) => move.from !== move.to)
        .sort((a, b) => Math.abs(b.from - b.to) - Math.abs(a.from - a.to) || a.to - b.to)
        .slice(0, 3);
      return {
        id: variant.id,
        label: variant.label,
        changes: variant.changes,
        enter: its20.filter((row) => !publishedTop20.has(row.athleteId)).map((row) => ({ name: name(row.athleteId), rank: row.rank })),
        leave: top20.filter((player) => !its20.some((row) => row.athleteId === player.athleteId)).map((player) => ({ name: player.name, rank: rankIn.get(player.athleteId) ?? null })),
        moves,
        top5: variant.top30.slice(0, 5).map((row) => ({ name: name(row.athleteId), score: row.score })),
        list: variant.top30.map((row) => {
          const player = byId.get(row.athleteId);
          return { rank: row.rank, athleteId: row.athleteId, name: name(row.athleteId), team: player ? codeById(player.teamId) : "", teamId: player?.teamId ?? "", score: row.score, publishedRank: player?.rank ?? null };
        }),
      };
    });

  const notes = new Map(commentary.statusNotes.map((row) => [row.athleteId, row.note]));
  const prePanelTop = [...players].sort((a, b) => b.scorePrePanel - a.scorePrePanel).slice(0, 3);
  const c = criteria;

  return {
    edition: MONTH,
    editionLabel: "December 2026",
    throughEtDate: ranking.throughEtDate,
    throughLabel: longDate(ranking.throughEtDate),
    question: QUESTION,
    commentarySource: commentaryFile,
    standfirst: commentary.standfirst,
    intro: commentary.intro,
    disagreements: commentary.disagreements,
    poolSize: ranking.poolSize,
    method: {
      c: c.scale.c,
      base: c.scale.base,
      targetTopPrePanel: c.scale.targetTopPrePanel,
      anchoredTop: c.anchoredTop,
      pillars: [
        { key: "impact", name: PILLAR_NAMES.impact, weight: c.impact.weight, components: familyKeys.map((family) => ({ label: FAMILY_LABELS[family], weight: round(c.impact.weight / familyKeys.length, 2) as number })) },
        { key: "production", name: PILLAR_NAMES.production, weight: c.production.weight, components: Object.entries(c.production.components).map(([part, weight]) => ({ label: COMPONENT_SHORT[part], weight })) },
        { key: "winning", name: PILLAR_NAMES.winning, weight: c.winning.weight, components: Object.entries(c.winning.components).map(([part, weight]) => ({ label: COMPONENT_SHORT[part], weight })) },
        {
          key: "eyeTest",
          name: PILLAR_NAMES.eyeTest,
          weight: c.eyeTest.weight,
          components: [
            { label: COMPONENT_SHORT.awards, weight: c.eyeTest.components.awards },
            { label: COMPONENT_SHORT.media, weight: c.eyeTest.components.media },
            { label: COMPONENT_SHORT.panel, weight: c.eyeTest.panel.weight },
          ],
        },
      ],
      impactFamilies: familyKeys.map((family) => ({
        id: family,
        label: FAMILY_LABELS[family],
        metrics: Object.entries(c.impact.families[family].metrics).map(([metric, weight]) => ({ label: c.metrics[metric]?.label ?? metric, weight, kind: c.metrics[metric]?.kind ?? "seasonal" })),
      })),
      recency: Object.entries(c.recency)
        .sort(([a], [b]) => Number(b) - Number(a))
        .map(([season, factor]) => ({ season: seasonLabel(season), factor })),
      playoffMinuteFactor: c.playoffMinuteFactor,
      ageBands: c.ageCurve.bands.map((band, index, bands) => {
        const low = index === 0 ? null : (bands[index - 1].maxAge as number) + 1;
        const label = band.maxAge === null ? `${low} and over` : low === null ? `${band.maxAge} and under` : `${low} to ${band.maxAge}`;
        return { label, adjustment: band.adjustment };
      }),
      shrinkK: c.shrinkK,
      onOffShrinkK: (c.metrics.onOff as { shrinkK?: number }).shrinkK ?? c.shrinkK,
      productionShrinkK: c.production.shrinkK,
      teamSuccessShrinkGames: c.winning.teamSuccess.shrinkGames,
      liftShrinkMinutes: c.winning.playoffLift.shrinkMinutes,
      lift: { a: c.winning.playoffLift.expectation.a, b: c.winning.playoffLift.expectation.b, n: c.winning.playoffLift.expectation.n },
      resume: {
        rounds: Object.entries(c.winning.playoffResume.roundValues).map(([round, value]) => ({ round: ROUND_LABELS[round] ?? round, value })),
        recency: Object.entries(c.winning.playoffResume.recency)
          .sort(([a], [b]) => Number(b) - Number(a))
          .map(([season, factor]) => ({ season: seasonLabel(season), factor })),
      },
      awards: {
        seasons: Object.entries(c.eyeTest.awards.seasons)
          .sort(([a], [b]) => Number(b) - Number(a))
          .map(([season, weight]) => ({ season: seasonLabel(season), weight })),
        allNbaWeight: c.eyeTest.awards.allNbaWeight,
        mvpWeight: c.eyeTest.awards.mvpWeight,
        minGames: c.eyeTest.awards.minGames,
      },
      panel: { center: c.eyeTest.panel.center, pointsPerGrade: c.eyeTest.panel.pointsPerGrade, bound: c.eyeTest.panel.bound },
      loadMinutes: c.loadMinutes,
      availability: {
        base: c.availability.base,
        slope: c.availability.slope,
        absenceCap: c.availability.absenceCap,
        seasons: Object.entries(c.availability.seasons)
          .sort(([a], [b]) => Number(b) - Number(a))
          .map(([season, factor]) => ({ season: seasonLabel(season), factor })),
        outLongFactor: c.availability.outLongFactor,
      },
      mediaLists: lists.map((list) => {
        const entry = media.lists.find((row) => row.id === list);
        return { id: list, outlet: entry?.outlet ?? list, url: entry?.url.split(" ")[0] ?? "", published: entry?.published ?? "" };
      }),
      unrankedRank: c.eyeTest.media.unrankedRank,
      prePanelTop: prePanelTop.map((player) => ({ name: player.name, score: player.scorePrePanel })),
      gap20to22: round(players[19].score - players[21].score, 2) as number,
    },
    cards: top20.map(card),
    justMissed: players.slice(20, 30).map(compact),
    compare: [...top30.map((player) => compareRow(player, false)), ...omissions.filter((row) => !top30.some((player) => player.athleteId === row.athleteId)).map((row) => compareRow(byId.get(row.athleteId) as RankedPlayer, true))],
    omissions,
    status: {
      asOf: status ? longDate(status.asOf) : longDate(ranking.throughEtDate),
      rule: status?.rule ?? "",
      outLong: (status?.outLong ?? []).map((row) => {
        const player = byId.get(row.athleteId) ?? byName.get(row.name);
        return {
          athleteId: row.athleteId,
          name: player?.name ?? row.name,
          team: player ? codeById(player.teamId) : "",
          teamId: player?.teamId ?? "",
          rank: player?.rank ?? 0,
          injury: longDates(row.injury),
          expectedReturn: longDates(row.expectedReturn),
          source: row.source,
          sourceDate: longDate(row.sourceDate),
          cost: player?.availability.outLongCost ?? 0,
          note: notes.get(row.athleteId) ?? null,
        };
      }),
      others: commentary.statusNotes
        .filter((row) => !(status?.outLong ?? []).some((long) => long.athleteId === row.athleteId))
        .map((row) => {
          const player = byId.get(row.athleteId);
          if (!player) throw new Error(`commentary status note ${row.athleteId} is not in ranking.json`);
          return { athleteId: row.athleteId, name: player.name, team: codeById(player.teamId), teamId: player.teamId, rank: player.rank, note: row.note };
        })
        .sort((a, b) => a.rank - b.rank),
      outForSeason: (status?.outForSeason ?? []).map((row) => ({ name: row.name, reason: row.reason })),
    },
    variants: variantViews,
    sources: SOURCES,
    limits: { graderNotes: graders.map((file) => ({ grader: GRADER_LABELS[file.grader] ?? file.grader, note: file.limits })) },
  };
}

/** page.json's text: stable, one card per line block, ending in a newline. */
export function pageJsonText(data: PageData): string {
  return `${JSON.stringify(data)}\n`;
}
