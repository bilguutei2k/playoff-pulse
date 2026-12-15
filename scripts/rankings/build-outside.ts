// Copies into data/rankings/2026-12/outside/ the compact, already-parsed outside values the
// Top 20 needs, keyed by ESPN athlete ID, from the outside agent's folder
// (/Users/bilguutei/dev/548-top20/external: manifest.json, crosswalk.json, parsed/*.json and
// the ESPN bios cached under raw/). Raw pages stay outside Git. Deterministic.
//
// IDs: crosswalk.json first; the two confirmed suggestions of crosswalk-unmatched.json
// (Ron Holland, Jay Huff) only when name, team and seasons all agree with the in-house data;
// reference-pool players missing from the crosswalk are matched by normalised name and
// confirmed with the age on 1 February of every season (Basketball Reference) and, for the
// NBA ID, by one ID agreed by every source carrying the name (EPM age within a year). Anything
// ambiguous stays null and is listed in ids.json.
//
// Run: corepack pnpm exec tsx scripts/rankings/build-outside.ts [externalDirectory]

import * as fs from "node:fs";
import * as path from "node:path";
import { ageInSeason } from "../../src/lib/rankings/evidence";
import { BBREF_TEAM_TO_ESPN, normalizeName } from "../../src/lib/rankings/names";
import type { InhouseDataset } from "../../src/lib/rankings/types";

const root = process.cwd();
const external = process.argv[2] ?? "/Users/bilguutei/dev/548-top20/external";
const OUT = path.join(root, "data", "rankings", "2026-12", "outside");
const SEASONS = [2024, 2025, 2026, 2027];
const PLAYOFF_SEASONS = [2024, 2025, 2026];

type Row = Record<string, unknown>;
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf-8")) as T;
const parsed = <T>(name: string): T => readJson<T>(path.join(external, "parsed", name));
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)) ? Number(value) : null);
const round = (value: number | null, digits: number) => (value === null ? null : Number(value.toFixed(digits)));
const byId = (a: string, b: string) => (a.length !== b.length ? a.length - b.length : a < b ? -1 : a > b ? 1 : 0);
const sortObject = <T>(object: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(object).sort((a, b) => byId(a[0], b[0])));

const dataset = readJson<InhouseDataset>(path.join(root, "data", "rankings", "2026-12", "inhouse.json"));
const manifest = readJson<{ sources: Array<{ id: string; url: string; status: string; parsedFile: string | null; fetchedAt?: string; note?: string }> }>(path.join(external, "manifest.json"));

// ---------------------------------------------------------------------------
// Bios
// ---------------------------------------------------------------------------

type Bio = { dateOfBirth: string | null; heightIn: number | null; displayHeight: string | null; weightLb: number | null; position: string | null; team: string | null; headshot: string | null; injury: { status: string | null; date: string | null; detail: string | null; returnDate: string | null; comment: string | null } | null; source: string };
const bios: Record<string, Bio> = {};
for (const row of parsed<{ rows: Row[] }>("espn_bios.json").rows) {
  const injuries = (row.injuries as Row[]) ?? [];
  const first = injuries[0];
  bios[String(row.athleteId)] = {
    dateOfBirth: (row.dateOfBirth as string) ?? null,
    heightIn: num(row.heightIn),
    displayHeight: (row.displayHeight as string) ?? null,
    weightLb: num(row.weightLb),
    position: (row.position as string) ?? null,
    team: (row.team as string) ?? null,
    headshot: (row.headshot as string) ?? null,
    injury: first ? { status: (first.status as string) ?? null, date: (first.date as string) ?? null, detail: (first.detail as string) ?? null, returnDate: (first.returnDate as string) ?? null, comment: null } : null,
    source: "parsed/espn_bios.json",
  };
}
// Bios fetched for pool players missing from the parsed file (scripts/rankings/fetch-espn-bios.ts).
for (const player of dataset.players) {
  if (bios[player.athleteId]) continue;
  const file = path.join(external, "raw", `espn_athlete_${player.athleteId}.json`);
  if (!fs.existsSync(file)) continue;
  const athlete = (readJson<{ athlete?: Row }>(file).athlete ?? {}) as Row;
  let dob = (athlete.dateOfBirth as string | null) ?? null;
  const display = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(athlete.displayDOB ?? ""));
  if (!dob && display) dob = `${display[3]}-${display[2].padStart(2, "0")}-${display[1].padStart(2, "0")}`; // ESPN displayDOB is DD/MM/YYYY
  const height = /^(\d+)' (\d+)"$/.exec(String(athlete.displayHeight ?? ""));
  const weight = /^(\d+) lbs$/.exec(String(athlete.displayWeight ?? ""));
  const injury = ((athlete.injuries as Row[]) ?? [])[0];
  const details = (injury?.details ?? {}) as Row;
  bios[player.athleteId] = {
    dateOfBirth: dob ? dob.slice(0, 10) : null,
    heightIn: height ? Number(height[1]) * 12 + Number(height[2]) : null,
    displayHeight: (athlete.displayHeight as string) ?? null,
    weightLb: weight ? Number(weight[1]) : null,
    position: ((athlete.position as Row)?.abbreviation as string) ?? null,
    team: ((athlete.team as Row)?.abbreviation as string) ?? null,
    headshot: ((athlete.headshot as Row)?.href as string) ?? null,
    injury: injury
      ? { status: (injury.status as string) ?? null, date: (injury.date as string) ?? null, detail: (details.detail as string) ?? null, returnDate: (details.returnDate as string) ?? null, comment: (injury.shortComment as string) ?? null }
      : null,
    source: `raw/espn_athlete_${player.athleteId}.json`,
  };
}

// ---------------------------------------------------------------------------
// Basketball Reference tables
// ---------------------------------------------------------------------------

type Table = { rows: Row[] };
const bbrefTables = new Map<string, Row[]>(); // kind|phase|season
for (const kind of ["advanced", "per100", "pbp", "shooting"]) {
  for (const season of SEASONS) {
    for (const phase of ["rs", "po"]) {
      const file = path.join(external, "parsed", `bbref_${kind}_${phase}_${season}.json`);
      if (fs.existsSync(file)) bbrefTables.set(`${kind}|${phase}|${season}`, readJson<Table>(file).rows.filter((row) => row.bbrefId));
    }
  }
}

/** bbrefId → his combined (or only) row in a table. */
function combinedRows(rows: Row[]): Map<string, Row> {
  const output = new Map<string, Row>();
  for (const row of rows) {
    const id = String(row.bbrefId);
    const existing = output.get(id);
    if (!existing || (row.isCombined && !existing.isCombined)) output.set(id, row);
  }
  return output;
}

// ---------------------------------------------------------------------------
// IDs
// ---------------------------------------------------------------------------

type CrosswalkRow = { athleteId: string; name: string; espnTeamId: string; dateOfBirth: string | null; bbrefId: string | null; nbaId: string | null; bbrefMatch?: string; nbaIdMatch?: string };
const crosswalk = new Map(readJson<{ players: CrosswalkRow[] }>(path.join(external, "crosswalk.json")).players.map((row) => [row.athleteId, row]));
const unmatched = readJson<{ players: Array<{ athleteId: string; name: string; suggestionsNotApplied: Array<{ bbrefId: string; bbrefName: string }> }> }>(path.join(external, "crosswalk-unmatched.json"));

type Ids = { bbrefId: string | null; nbaId: string | null; method: string };
const ids: Record<string, Ids> = {};
const idProblems: Array<{ athleteId: string; name: string; problem: string }> = [];
const playerById = new Map(dataset.players.map((player) => [player.athleteId, player]));
const bbrefRegularRows = (bbrefId: string) =>
  SEASONS.flatMap((season) => (bbrefTables.get(`advanced|rs|${season}`) ?? []).filter((row) => row.bbrefId === bbrefId).map((row) => ({ season, row })));

/** Name, every team and every season agree between his bbref rows and the in-house lines. */
function seasonsAgree(athleteId: string, bbrefId: string): { ok: boolean; why: string } {
  const player = playerById.get(athleteId);
  if (!player) return { ok: false, why: "not in the dataset" };
  const rows = bbrefRegularRows(bbrefId).filter(({ row }) => !row.isCombined);
  const bbrefSeasons = new Map<number, Set<string>>();
  for (const { season, row } of rows) {
    const team = BBREF_TEAM_TO_ESPN[String(row.team)];
    if (!bbrefSeasons.has(season)) bbrefSeasons.set(season, new Set());
    if (team) bbrefSeasons.get(season)?.add(team);
  }
  for (const season of SEASONS) {
    const ours = new Set(player.seasons[season]?.regular?.teamIds ?? []);
    const theirs = bbrefSeasons.get(season) ?? new Set<string>();
    if (ours.size === 0 && theirs.size === 0) continue;
    if (ours.size !== theirs.size || [...ours].some((team) => !theirs.has(team))) {
      return { ok: false, why: `${season}: in-house teams ${[...ours].join("/") || "none"}, bbref ${[...theirs].join("/") || "none"}` };
    }
  }
  return { ok: true, why: "" };
}

for (const [athleteId, row] of crosswalk) {
  if (row.bbrefId || row.nbaId) ids[athleteId] = { bbrefId: row.bbrefId, nbaId: row.nbaId, method: `crosswalk (${row.bbrefMatch ?? "no bbref"}; ${row.nbaIdMatch ?? "no nba"})` };
}
for (const entry of unmatched.players) {
  const suggestion = entry.suggestionsNotApplied[0];
  const player = playerById.get(entry.athleteId);
  if (!suggestion || !player) continue;
  const nameOk = normalizeName(suggestion.bbrefName) === normalizeName(player.name) || normalizeName(suggestion.bbrefName.replace(/^Ron /, "Ronald ")) === normalizeName(player.name);
  const agree = seasonsAgree(entry.athleteId, suggestion.bbrefId);
  if (nameOk && agree.ok) {
    ids[entry.athleteId] = { bbrefId: suggestion.bbrefId, nbaId: ids[entry.athleteId]?.nbaId ?? crosswalk.get(entry.athleteId)?.nbaId ?? null, method: "crosswalk-unmatched suggestion: name, teams and seasons agree" };
  } else {
    idProblems.push({ athleteId: entry.athleteId, name: entry.name, problem: `suggestion ${suggestion.bbrefId} not applied: ${nameOk ? "" : "name differs; "}${agree.why}` });
  }
}

// NBA-id sources with names (and ages where given).
type NbaCandidate = { nbaId: string; source: string; age: number | null; season: number | null };
const nbaByName = new Map<string, NbaCandidate[]>();
const addNba = (name: unknown, nbaId: unknown, source: string, age: number | null = null, season: number | null = null) => {
  if (!name || !nbaId) return;
  const key = normalizeName(String(name));
  const list = nbaByName.get(key) ?? [];
  list.push({ nbaId: String(nbaId), source, age, season });
  nbaByName.set(key, list);
};
const epmExpected = parsed<{ seasons: Record<string, { asOfDate: string; url: string; rows: Row[] }> }>("epm_expected.json");
for (const [season, block] of Object.entries(epmExpected.seasons)) for (const row of block.rows) addNba(row.player_name, row.player_id, "epm", num(row.age), Number(season));
const darko = parsed<{ rows: Row[] }>("darko_2024_2027.json");
for (const row of darko.rows) addNba(row.player_name, row.nba_id, "darko", num(row.age), num(row.season));
const lebron = parsed<{ rows: Row[] }>("lebron_2024_2027.json");
for (const row of lebron.rows) addNba(row.player_name, row.nba_id, "lebron");
const vpmCurrent = parsed<{ board: Row; rows: Row[] }>("nbarapm_timedecay_vpm_current.json");
for (const row of vpmCurrent.rows) addNba(row.player_name, row.player_id, "nbarapm_vpm");
const xrapm = parsed<{ updated: string; seasons: Record<string, Row[]> }>("xrapm.json");
for (const rows of Object.values(xrapm.seasons)) for (const row of rows) addNba(row.name, row.nbaId, "xrapm");

for (const player of dataset.players) {
  if (!player.inPool || ids[player.athleteId]) continue;
  const bio = bios[player.athleteId];
  const key = normalizeName(player.name);
  // bbref: every row with this name; the candidate whose ages all match the ESPN birth date.
  const candidates = new Map<string, Array<{ season: number; age: number | null }>>();
  for (const season of SEASONS) {
    for (const phase of ["rs", "po"]) {
      for (const row of bbrefTables.get(`advanced|${phase}|${season}`) ?? []) {
        if (normalizeName(String(row.name)) !== key) continue;
        const list = candidates.get(String(row.bbrefId)) ?? [];
        list.push({ season, age: num(row.age) });
        candidates.set(String(row.bbrefId), list);
      }
    }
  }
  const passing = [...candidates].filter(([, rows]) => bio?.dateOfBirth && rows.every((row) => row.age === ageInSeason(bio.dateOfBirth, row.season, "02-01")));
  const bbrefId = passing.length === 1 ? passing[0][0] : null;
  if (!bbrefId) idProblems.push({ athleteId: player.athleteId, name: player.name, problem: `bbref: ${candidates.size} name candidates, ${passing.length} with every age matching${bio?.dateOfBirth ? "" : " (no birth date)"}` });
  // NBA id: one id across every source carrying the name; EPM ages within a year of the birth-date age.
  const nba = nbaByName.get(key) ?? [];
  const distinct = [...new Set(nba.map((row) => row.nbaId))];
  const ageOk = nba.filter((row) => row.source === "epm" && row.age !== null && row.season !== null).every((row) => {
    const expected = ageInSeason(bio?.dateOfBirth, row.season as number, "06-01");
    return expected !== null && Math.abs((row.age as number) - expected) <= 1;
  });
  const nbaId = distinct.length === 1 && ageOk ? distinct[0] : null;
  if (!nbaId) idProblems.push({ athleteId: player.athleteId, name: player.name, problem: `nba: ${distinct.length} distinct ids by name${ageOk ? "" : ", EPM age disagrees"}` });
  if (bbrefId || nbaId) ids[player.athleteId] = { bbrefId, nbaId, method: `name + age (${[...new Set(nba.map((row) => row.source))].join(", ") || "no nba source"})` };
}

const bbrefToAthlete = new Map<string, string>();
const nbaToAthlete = new Map<string, string>();
for (const [athleteId, value] of Object.entries(ids)) {
  if (value.bbrefId) bbrefToAthlete.set(value.bbrefId, athleteId);
  if (value.nbaId) nbaToAthlete.set(value.nbaId, athleteId);
}

// ---------------------------------------------------------------------------
// Per-player Basketball Reference lines (combined rows for traded players)
// ---------------------------------------------------------------------------

const ADVANCED = ["G", "MP", "bpm", "obpm", "dbpm", "ts_pct", "usg_pct", "ast_pct", "tov_pct", "stl_pct", "blk_pct", "drb_pct", "fg3a_per_fga_pct", "fta_per_fga_pct"];
const PER100 = ["pts_per_poss", "ast_per_poss", "tov_per_poss", "pf_per_poss", "fg3_pct", "fg3a_per_poss", "fga_per_poss", "efg_pct"];
const PBP = ["pct_1", "pct_2", "pct_3", "pct_4", "pct_5", "plus_minus_on", "plus_minus_net", "drawn_shooting", "fouls_shooting"];
const SHOOTING = ["pct_ast_fg2", "pct_ast_fg3"];
const bbref: Record<string, Record<string, Record<string, Record<string, number | null | string>>>> = {};
for (const season of SEASONS) {
  for (const phase of ["rs", "po"]) {
    const advanced = combinedRows(bbrefTables.get(`advanced|${phase}|${season}`) ?? []);
    const per100 = combinedRows(bbrefTables.get(`per100|${phase}|${season}`) ?? []);
    const pbp = combinedRows(bbrefTables.get(`pbp|${phase}|${season}`) ?? []);
    const shooting = combinedRows(bbrefTables.get(`shooting|${phase}|${season}`) ?? []);
    for (const [bbrefId, row] of advanced) {
      const athleteId = bbrefToAthlete.get(bbrefId);
      if (!athleteId) continue;
      const line: Record<string, number | null | string> = { team: String(row.team) };
      for (const key of ADVANCED) line[key] = num(row[key]);
      for (const key of PER100) line[key] = num(per100.get(bbrefId)?.[key]);
      for (const key of PBP) line[key] = num(pbp.get(bbrefId)?.[key]);
      for (const key of SHOOTING) line[key] = shooting.has(bbrefId) ? num(shooting.get(bbrefId)?.[key]) : null;
      ((bbref[athleteId] ??= {})[season] ??= {})[phase === "rs" ? "regular" : "playoff"] = line;
    }
  }
}

// Every per-team row (all players), for the BPM credit share: season|phase → ESPN team → rows.
const teamRows: Record<string, Record<string, Array<[string, string, number, number | null, number]>>> = {};
for (const season of SEASONS) {
  for (const phase of ["rs", "po"]) {
    const key = `${season}|${phase === "rs" ? "regular" : "playoff"}`;
    for (const row of bbrefTables.get(`advanced|${phase}|${season}`) ?? []) {
      if (row.isCombined) continue;
      const team = BBREF_TEAM_TO_ESPN[String(row.team)];
      if (!team) continue;
      ((teamRows[key] ??= {})[team] ??= []).push([String(row.bbrefId), String(row.name), num(row.MP) ?? 0, num(row.bpm), num(row.G) ?? 0]);
    }
  }
}

// ---------------------------------------------------------------------------
// Metrics
// ---------------------------------------------------------------------------

type Metrics = {
  epm: number | null;
  darko: number | null;
  xrapm: number | null;
  rapmTimeDecay: number | null;
  rapm3y: number | null;
  lebron: Array<[number, number, number]>;
  epmBySeason: Record<string, number>;
};
const metrics: Record<string, Metrics> = {};
const metric = (athleteId: string): Metrics => (metrics[athleteId] ??= { epm: null, darko: null, xrapm: null, rapmTimeDecay: null, rapm3y: null, lebron: [], epmBySeason: {} });
for (const row of epmExpected.seasons["2027"].rows) {
  const athleteId = nbaToAthlete.get(String(row.player_id));
  if (athleteId) metric(athleteId).epm = round(num(row.tot), 3);
}
for (const season of ["2024", "2025", "2026"]) {
  for (const row of epmExpected.seasons[season].rows) {
    const athleteId = nbaToAthlete.get(String(row.player_id));
    const value = num(row.tot);
    if (athleteId && value !== null) metric(athleteId).epmBySeason[season] = round(value, 3) as number;
  }
}
const epmActual = parsed<{ rows: Row[] }>("epm_actual_2027.json");
for (const row of epmActual.rows) {
  const athleteId = nbaToAthlete.get(String(row.player_id));
  const value = num(row.tot);
  if (athleteId && value !== null) metric(athleteId).epmBySeason["2027"] = round(value, 3) as number;
}
for (const row of darko.rows) {
  if (num(row.season) !== 2027) continue;
  const athleteId = nbaToAthlete.get(String(row.nba_id));
  if (athleteId) metric(athleteId).darko = round(num(row.dpm), 3);
}
for (const row of xrapm.seasons["2027_current"]) {
  const athleteId = nbaToAthlete.get(String(row.nbaId));
  if (athleteId) metric(athleteId).xrapm = round(num(row.total), 3);
}
for (const row of vpmCurrent.rows) {
  const athleteId = nbaToAthlete.get(String(row.player_id));
  if (athleteId) metric(athleteId).rapmTimeDecay = round(num(row.vpm_net), 3);
}
const pure = parsed<{ tables: Record<string, { description: string; rows: Row[] }> }>("xrapm_pure_rapm.json");
for (const row of pure.tables.RAPM_3y.rows) {
  const athleteId = nbaToAthlete.get(String(row.nbaId));
  if (athleteId) metric(athleteId).rapm3y = round(num(row.total), 3);
}
for (const row of lebron.rows) {
  const athleteId = nbaToAthlete.get(String(row.nba_id));
  const value = num(row.LEBRON);
  const minutes = num(row.Minutes);
  if (athleteId && value !== null && minutes !== null) metric(athleteId).lebron.push([num(row.year) as number, round(value, 4) as number, round(minutes, 1) as number]);
}
for (const value of Object.values(metrics)) value.lebron.sort((a, b) => a[0] - b[0]);

// ---------------------------------------------------------------------------
// Awards, media, series, tracking
// ---------------------------------------------------------------------------

type AwardSeason = { allNba: number; mvp: number; dpoy: number; allDefense: number; anyVotes: boolean; games: number | null };
const awards: Record<string, Record<string, AwardSeason>> = {};
const awardUrls: Record<string, string> = {};
for (const season of [2025, 2026]) {
  const file = parsed<{ url: string; tables: Record<string, Row[]> }>(`bbref_awards_${season}.json`);
  awardUrls[season] = file.url;
  const voted = new Map<string, Partial<AwardSeason>>();
  for (const [table, rows] of Object.entries(file.tables)) {
    for (const row of rows) {
      const entry = voted.get(String(row.bbrefId)) ?? {};
      const share = num(row.share) ?? 0;
      if (table === "allNba") entry.allNba = share;
      if (table === "mvp") entry.mvp = share;
      if (table === "dpoy") entry.dpoy = share;
      if (table === "allDefense") entry.allDefense = share;
      voted.set(String(row.bbrefId), entry);
    }
  }
  const advanced = combinedRows(bbrefTables.get(`advanced|rs|${season}`) ?? []);
  for (const [athleteId, value] of Object.entries(ids)) {
    if (!value.bbrefId) continue;
    const votes = voted.get(value.bbrefId);
    (awards[athleteId] ??= {})[season] = {
      allNba: votes?.allNba ?? 0,
      mvp: votes?.mvp ?? 0,
      dpoy: votes?.dpoy ?? 0,
      allDefense: votes?.allDefense ?? 0,
      anyVotes: votes !== undefined,
      games: num(advanced.get(value.bbrefId)?.G) ?? 0,
    };
  }
}

const MEDIA_LISTS: Array<{ id: string; outlet: string; ranks: string; via?: string }> = [
  { id: "espn", outlet: "ESPN NBA Rank 2026", ranks: "1-100" },
  { id: "cbs", outlet: "CBS Sports", ranks: "1-100" },
  { id: "hoopshype", outlet: "HoopsHype", ranks: "1-100" },
  { id: "ringer", outlet: "The Ringer (preseason edition)", ranks: "1-100" },
  { id: "bleacher", outlet: "Bleacher Report B/R 99", ranks: "1-99" },
  { id: "usatoday", outlet: "USA TODAY Sports", ranks: "1-50", via: "USA TODAY (via HoopsHype consensus, ranks 51-100 source)" },
];
const media = parsed<{ lists: Array<{ outlet: string; url: string; published: string; via: string; rows: Row[] }> }>("media_rankings_2026_27.json");
const mediaRanks: Record<string, Record<string, number>> = {};
const mediaUnmatched: string[] = [];
const mediaMeta: Array<Record<string, string>> = [];
for (const list of MEDIA_LISTS) {
  const primary = media.lists.find((entry) => entry.outlet === list.outlet);
  if (!primary) throw new Error(`media list ${list.outlet} missing`);
  const rows = primary.rows.filter((row) => list.id !== "usatoday" || (num(row.rank) as number) <= 50);
  if (list.via) {
    const second = media.lists.find((entry) => entry.outlet === list.via);
    if (!second) throw new Error(`media list ${list.via} missing`);
    rows.push(...second.rows.filter((row) => (num(row.rank) as number) > 50));
  }
  for (const row of rows) {
    const athleteId = row.athleteId ? String(row.athleteId) : null;
    if (!athleteId) {
      mediaUnmatched.push(`${list.id} #${String(row.rank)} ${String(row.name)}`);
      continue;
    }
    (mediaRanks[athleteId] ??= {})[list.id] = num(row.rank) as number;
  }
  mediaMeta.push({ id: list.id, outlet: list.outlet, url: primary.url, published: primary.published, via: primary.via, ...(list.via ? { ranks51to100: list.via } : {}) });
}

const series: Record<string, Array<{ round: string; winnerId: string; loserId: string; winnerWins: number; loserWins: number }>> = {};
for (const season of PLAYOFF_SEASONS) {
  const file = parsed<{ series: Row[] }>(`bbref_playoff_series_${season}.json`);
  series[season] = file.series.map((row) => ({
    round: String(row.roundKey ?? row.round),
    winnerId: BBREF_TEAM_TO_ESPN[String(row.winner)] ?? String(row.winner),
    loserId: BBREF_TEAM_TO_ESPN[String(row.loser)] ?? String(row.loser),
    winnerWins: num(row.winnerWins) as number,
    loserWins: num(row.loserWins) as number,
  }));
}

const TRACKING: Record<string, string> = {
  cs3pa: "cs_3pa",
  cs3pct: "cs_3pct",
  pu3pa: "pu_3pa",
  pu3pct: "pu_3pct",
  onBallPct: "PASSING_on-ball-time%",
  potentialAssists100: "PASSING_Potential Assists/100",
  dfga100: "dfga/100",
  difPct: "dif%",
  rimDifPct: "rim_dif%",
  rimDfga100: "rimdfga/100",
  lateFgaShare: "late_fga_perc",
  lateEfg: "late_efg",
};
const stats = parsed<{ rows: Row[] }>("nbarapm_player_stats_2024_2027.json");
const tracking: Record<string, Record<string, Record<string, number | null>>> = {};
for (const row of stats.rows) {
  const season = num(row.year);
  if (season !== 2026 && season !== 2027) continue;
  const athleteId = nbaToAthlete.get(String(row.nba_id));
  if (!athleteId) continue;
  (tracking[athleteId] ??= {})[season] = Object.fromEntries(Object.entries(TRACKING).map(([key, column]) => [key, round(num(row[column]), 4)]));
}

const leagueAverages = parsed<{ seasons: Record<string, Row> }>("bbref_league_averages.json");

// ---------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------

const source = (id: string) => {
  const entry = manifest.sources.find((row) => row.id === id);
  if (!entry) throw new Error(`manifest has no ${id}`);
  return { file: entry.parsedFile, url: entry.url, fetchedAt: entry.fetchedAt ?? null, status: entry.status };
};
const sources = {
  note: "Each input of data/rankings/2026-12/outside/: the outside file it was copied from (under /Users/bilguutei/dev/548-top20/external/), its URL and fetch time from manifest.json. Raw pages are kept outside Git.",
  "ids.json": { crosswalk: "crosswalk.json, crosswalk-unmatched.json", ...source("crosswalk") },
  "bios.json": { ...source("espn_bios"), extra: "23 reference-pool players fetched by scripts/rankings/fetch-espn-bios.ts into raw/espn_athlete_{id}.json (fetch times in raw/_fetchlog.jsonl)" },
  "bbref.json": Object.fromEntries(
    [...bbrefTables.keys()].map((key) => {
      const [kind, phase, season] = key.split("|");
      const id = `bbref_${kind}_${phase}_${season}`;
      return [id, source(id)];
    }),
  ),
  "teams.json": "the per-team rows of the bbref advanced tables above",
  "metrics.json": {
    epm: { ...source("epm_expected_2027"), column: "seasons.2027 tot (expected EPM as of 2026-12-01)" },
    epmBySeason: { "2024-2026": "epm_expected end-of-season snapshots (tot)", "2027": source("epm_actual_2027") },
    darko: { ...source("darko"), column: "2027 row dpm" },
    xrapm: { ...source("xrapm_2027_current"), column: "2027_current total", updated: xrapm.updated },
    rapmTimeDecay: { ...source("nbarapm_timedecay_vpm_current"), column: "vpm_net", asOf: vpmCurrent.board.as_of_date },
    rapm3y: { ...source("xrapm_RAPM_3y"), column: "RAPM_3y total" },
    lebron: { ...source("lebron"), columns: "[year, LEBRON, Minutes]" },
  },
  "awards.json": Object.fromEntries([2025, 2026].map((season) => [season, source(`bbref_awards_${season}`)])),
  "media.json": { file: "media_rankings_2026_27.json", lists: MEDIA_LISTS.map((list) => ({ id: list.id, ...source(`media:${list.outlet}`) })) },
  "series.json": Object.fromEntries(PLAYOFF_SEASONS.map((season) => [season, source(`bbref_playoff_series_${season}`)])),
  "tracking.json": { ...source("nbarapm_player_stats"), columns: TRACKING },
  "league.json": source("bbref_league_averages"),
};

fs.mkdirSync(OUT, { recursive: true });
const write = (name: string, value: unknown) => fs.writeFileSync(path.join(OUT, name), `${JSON.stringify(value)}\n`);
const writeLines = (name: string, head: Record<string, unknown>, rows: Record<string, unknown>) =>
  fs.writeFileSync(
    path.join(OUT, name),
    `{${Object.entries(head).map(([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)},\n`).join("")}"players":{\n${Object.entries(rows)
      .map(([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`)
      .join(",\n")}\n}}\n`,
  );
writeLines("ids.json", { problems: idProblems }, sortObject(ids));
writeLines("bios.json", {}, sortObject(bios));
writeLines("bbref.json", {}, sortObject(bbref));
write("teams.json", teamRows);
writeLines("metrics.json", {}, sortObject(metrics));
writeLines("awards.json", { urls: awardUrls }, sortObject(awards));
writeLines("media.json", { lists: mediaMeta, unmatched: mediaUnmatched }, sortObject(mediaRanks));
write("series.json", series);
writeLines("tracking.json", {}, sortObject(tracking));
write("league.json", leagueAverages.seasons);
fs.writeFileSync(path.join(OUT, "sources.json"), `${JSON.stringify(sources, null, 1)}\n`);

const pool = dataset.players.filter((player) => player.inPool);
console.log(`[outside] ids for ${Object.keys(ids).length} players; pool ${pool.length}: bbref ${pool.filter((p) => ids[p.athleteId]?.bbrefId).length}, nba ${pool.filter((p) => ids[p.athleteId]?.nbaId).length}, bio ${pool.filter((p) => bios[p.athleteId]?.dateOfBirth).length}`);
for (const problem of idProblems) console.log(`[outside] id problem: ${problem.name} (${problem.athleteId}): ${problem.problem}`);
console.log(`[outside] media rows without an athlete id: ${mediaUnmatched.join("; ") || "none"}`);
