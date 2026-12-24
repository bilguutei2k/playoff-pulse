// Every player of the season in the compact form /players sends to the browser, and what the
// page does with it there: filters, sorts and prints. Box-score arithmetic only (true shots and
// true shooting from the index's own totals); the 548 score and the statuses are the published
// files' own. Display only, no React. Tests: tests/player-rows.test.ts.

import type { StatusCode } from "@/lib/season/availability";
import type { PlayerIndexEntry, PlayerIndexFile, ShootingTotals } from "@/lib/season/player-stats";
import type { TeamInjuriesFile } from "@/lib/season/projections";
import { STATUS_LABELS } from "@/lib/utils/injuries";
import { currentStatuses, type CurrentStatus } from "@/lib/view/players";

/** Under this many true shots a player has no true shooting and no place on the map. */
export const MIN_TRUE_SHOTS = 100;

/** Where a status comes from, which decides the sentence it gets. */
export type StatusSource = "report" | "earlier" | "missed" | "missed-no-report";

export type RowStatus = {
  /** The report's word; null when box scores alone show he has been missing. */
  code: StatusCode | null;
  missed: number;
  source: StatusSource;
};

export type PlayerRow = {
  id: string;
  name: string;
  teamId: string;
  position: string | null;
  games: number;
  starts: number;
  /** Per game played, one decimal; null with no games. */
  minutes: number | null;
  points: number | null;
  rebounds: number | null;
  assists: number | null;
  steals: number | null;
  blocks: number | null;
  turnovers: number | null;
  /** Percents, one decimal; null with no attempts. */
  fieldGoal: number | null;
  threePoint: number | null;
  freeThrow: number | null;
  /** Percent, one decimal; null under `MIN_TRUE_SHOTS`. */
  trueShooting: number | null;
  /** True shots per 36 minutes, two decimals; null under `MIN_TRUE_SHOTS`. */
  trueShots: number | null;
  score: number | null;
  status: RowStatus | null;
};

/** Field-goal attempts plus 0.44 of free throws: the usual estimate of shooting possessions used. */
export const trueShotCount = (totals: ShootingTotals) => totals.fieldGoalsAttempted + 0.44 * totals.freeThrowsAttempted;

const pointsOf = (totals: ShootingTotals) => 2 * totals.fieldGoalsMade + totals.threePointersMade + totals.freeThrowsMade;
const round = (value: number, places: number) => Number(value.toFixed(places));
const percent = (ratio: number | null) => (ratio === null ? null : round(ratio * 100, 1));

/** True shooting (percent) and true shots per 36 minutes; both null under `MIN_TRUE_SHOTS`. */
export function scoringOf(entry: Pick<PlayerIndexEntry, "games" | "perGame" | "totals">): { trueShooting: number | null; trueShots: number | null } {
  const shots = trueShotCount(entry.totals);
  const minutes = entry.games * (entry.perGame?.minutes ?? 0);
  if (shots < MIN_TRUE_SHOTS || minutes <= 0) return { trueShooting: null, trueShots: null };
  return { trueShooting: round((50 * pointsOf(entry.totals)) / shots, 1), trueShots: round((36 * shots) / minutes, 2) };
}

/** Points per 36 minutes, which is 2 x true shots x true shooting: the curves of the map. */
export const pointsPer36 = (row: Pick<PlayerRow, "trueShots" | "trueShooting">) =>
  row.trueShots === null || row.trueShooting === null ? null : (row.trueShots * row.trueShooting) / 50;

function rowStatus(status: CurrentStatus | undefined, teamId: string): RowStatus | null {
  if (!status || status.teamId !== teamId) return null;
  if (status.status === null) {
    if (status.gamesMissed <= 0) return null;
    return { code: null, missed: status.gamesMissed, source: status.reportAt ? "missed" : "missed-no-report" };
  }
  return { code: status.status, missed: status.gamesMissed, source: status.source === "report" ? "report" : "earlier" };
}

/** Every player in the index, as the page shows him. */
export function playerRows(index: PlayerIndexFile, lists: TeamInjuriesFile | null): PlayerRow[] {
  const statuses = currentStatuses(lists);
  return index.players.map((player) => {
    const per = player.perGame;
    return {
      id: player.athleteId,
      name: player.name,
      teamId: player.teamId,
      position: player.position,
      games: player.games,
      starts: player.starts,
      minutes: per?.minutes ?? null,
      points: per?.points ?? null,
      rebounds: per?.rebounds ?? null,
      assists: per?.assists ?? null,
      steals: per?.steals ?? null,
      blocks: per?.blocks ?? null,
      turnovers: per?.turnovers ?? null,
      fieldGoal: percent(player.shooting.fieldGoal),
      threePoint: percent(player.shooting.threePoint),
      freeThrow: percent(player.shooting.freeThrow),
      ...scoringOf(player),
      score: player.score === null || player.score === undefined ? null : round(player.score, 1),
      status: rowStatus(statuses.get(player.athleteId), player.teamId),
    };
  });
}

// ---------------------------------------------------------------------------
// On the wire: one flat array a player. The page sends every player so that a search or a
// filter needs no request; as arrays that is about a fifth of what the same rows weigh as objects.
// ---------------------------------------------------------------------------

const NUMBERS = [
  "games",
  "starts",
  "minutes",
  "points",
  "rebounds",
  "assists",
  "steals",
  "blocks",
  "turnovers",
  "fieldGoal",
  "threePoint",
  "freeThrow",
  "trueShooting",
  "trueShots",
  "score",
] as const satisfies ReadonlyArray<keyof PlayerRow>;

const SOURCES: readonly StatusSource[] = ["report", "earlier", "missed", "missed-no-report"];

export type PackedRow = ReadonlyArray<string | number | null>;

export function packRow(row: PlayerRow): PackedRow {
  const status = row.status ? [row.status.code, row.status.missed, SOURCES.indexOf(row.status.source)] : [];
  return [row.id, row.name, row.teamId, row.position, ...NUMBERS.map((key) => row[key]), ...status];
}

export function unpackRow(packed: PackedRow): PlayerRow {
  const [id, name, teamId, position, ...rest] = packed;
  const numbers = Object.fromEntries(NUMBERS.map((key, i) => [key, rest[i] as number | null])) as Pick<PlayerRow, (typeof NUMBERS)[number]>;
  const [code, missed, source] = rest.slice(NUMBERS.length);
  return {
    id: id as string,
    name: name as string,
    teamId: teamId as string,
    position: position as string | null,
    ...numbers,
    status: source === undefined ? null : { code: code as StatusCode | null, missed: missed as number, source: SOURCES[source as number] },
  };
}

// ---------------------------------------------------------------------------
// Filter and sort
// ---------------------------------------------------------------------------

/** What the table sorts by. Never the 548 score: it is not a ranking of players. */
export const SORT_KEYS = [
  "points",
  "name",
  "team",
  "status",
  "games",
  "starts",
  "minutes",
  "rebounds",
  "assists",
  "steals",
  "blocks",
  "turnovers",
  "fieldGoal",
  "threePoint",
  "freeThrow",
  "trueShooting",
] as const;
export type SortKey = (typeof SORT_KEYS)[number];

/** A name, a team and a status read A to Z (worst first); every number largest first. */
export const defaultDescending = (key: SortKey) => !(key === "name" || key === "team" || key === "status");

/** Out first, then doubtful, questionable, missed, probable and available, as on the injury report. */
const STATUS_ORDER: Record<StatusCode, number> = { O: 0, D: 1, Q: 2, P: 4, A: 5 };

/** Lower case, no accents, no apostrophes or periods, a hyphen as a space: "gilgeous alexander", "tj", "doncic". */
export function searchKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ'’.]/g, "")
    .replace(/[-‐-―]/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export type RowFilter = { q: string; min: number; team: string | null };

/** Whether a player is in the list: his team, his minutes and his name. */
export function rowMatcher({ q, min, team }: RowFilter): (row: PlayerRow) => boolean {
  const needle = searchKey(q);
  return (row) =>
    (team === null || row.teamId === team) && (min === 0 || (row.minutes ?? 0) >= min) && (needle === "" || searchKey(row.name).includes(needle));
}

/** The list in order. A player with no figure in the column comes last either way; ties read by name. */
export function sortRows(rows: readonly PlayerRow[], key: SortKey, descending: boolean, codeOf: (teamId: string) => string): PlayerRow[] {
  const valueOf = (row: PlayerRow): number | string | null => {
    if (key === "name") return row.name;
    if (key === "team") return codeOf(row.teamId);
    if (key === "status") return row.status ? (row.status.code ? STATUS_ORDER[row.status.code] : 3) : null;
    return row[key];
  };
  return [...rows].sort((a, b) => {
    const x = valueOf(a);
    const y = valueOf(b);
    if (x === null || y === null) return x === y ? a.name.localeCompare(b.name) : x === null ? 1 : -1;
    const order = typeof x === "string" ? x.localeCompare(y as string) : x - (y as number);
    return (descending ? -order : order) || a.name.localeCompare(b.name);
  });
}

/** Whose season stands above the map when nobody is chosen: the most points per 36 minutes on it. */
export function mapLeader(rows: readonly PlayerRow[]): PlayerRow | null {
  let best: PlayerRow | null = null;
  for (const row of rows) {
    const value = pointsPer36(row);
    if (value !== null && (best === null || value > (pointsPer36(best) as number))) best = row;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const games = (count: number) => `${count} ${count === 1 ? "game" : "games"}`;

/** In the table: "Out", "Questionable", "Missed 2 games"; blank for a player nobody lists. */
export function statusWord(status: RowStatus | null): string {
  if (!status) return "";
  return status.code ? STATUS_LABELS[status.code] : `Missed ${games(status.missed)}`;
}

/** Ink for a player who is out or likely out, gray for the rest. */
export const statusHeavy = (status: RowStatus | null) => status?.code === "O" || status?.code === "D";

/** The same as a sentence, with where it comes from; null when nobody lists him. */
export function statusSentence(status: RowStatus | null): string | null {
  if (!status) return null;
  const word = statusWord(status);
  switch (status.source) {
    case "report":
      return `${word} for the next game`;
    case "earlier":
      return `${word} on an earlier report, none covers the next game yet`;
    case "missed":
      return `${word}, not on the report`;
    case "missed-no-report":
      return `${word}, no report covers the next one yet`;
  }
}

const POSITIONS: Record<string, string> = { G: "guard", F: "forward", C: "center" };

/** "guard", "forward", "center"; whatever ESPN prints otherwise; "" when it prints none. */
export const positionWord = (position: string | null) => (position === null ? "" : (POSITIONS[position] ?? position));

/** "Gilgeous-Alexander", "Porter" for Kevin Porter Jr., "Nene" for one name. */
export function surname(name: string): string {
  return (name.split(" ").slice(1).join(" ") || name).replace(/ (Jr\.?|Sr\.?|II|III|IV|V)$/, "");
}

/** How many players the list has, in words: "389 players", "15 Warriors", "1 player". */
export function countText(count: number, teamName: string | null): string {
  return count === 1 ? "1 player" : `${count.toLocaleString("en-US")} ${teamName ?? "players"}`;
}

/** "Any minutes", "20 minutes or more". */
export const minutesText = (min: number) => (min === 0 ? "Any minutes" : `${min} minutes or more`);

/**
 * Why a list is empty: "No player by that name has averaged 10 minutes.", or without the
 * minutes when they are not what keeps it empty (`without`: how many there are with fewer).
 */
export function nobodyText({ q, min, teamName, without }: { q: string; min: number; teamName: string | null; without: number }): string {
  const whom = searchKey(q) === "" ? "No player" : "No player by that name";
  const where = teamName ? ` on the ${teamName}` : "";
  if (without > 0 || (searchKey(q) === "" && min > 0)) return `${whom}${where} has averaged ${min} minutes.`;
  return searchKey(q) === "" ? `No player${where} yet.` : `${whom}${where}.`;
}
