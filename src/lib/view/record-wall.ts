// The wall of tiles on /record: one tile a game, the seal it is scored on, by ET date or by
// the favorite's chance. Bookkeeping and words only: every number is the sealed one, and won,
// lost and even are read exactly as the record reads them (favoriteSummary, favoriteLost in
// record-page.ts). Missed games, games scored without a final seal and seals with incomplete
// inputs are marked and named here, so no view of the wall can leave them out. Pure.

import { clampProbability } from "@/lib/season/math";
import type { GameStatus, MissedRow, SealRow } from "@/lib/season/types";
import { formatShortDay, formatWeekday } from "@/lib/utils/dates";
import { favoriteIn } from "@/lib/view/card";
import { CALIBRATION_MIN_GAMES, type ScoredGame, type VersionLedger } from "@/lib/view/record";
import { favoriteLost, versionShort } from "@/lib/view/record-page";
import { teamDisplay } from "@/lib/view/teams";

/** Days the wall shows at once, as drawn. */
export const WALL_DAYS = 10;
/** Past this many days the wall also offers the start of each month. */
const MONTHS_FROM_DAYS = 2 * WALL_DAYS;

export type TileState = "won" | "lost" | "even" | "pending" | "missed";
/** What a tile is marked for, beyond its result. */
export type TileFlag = "no-final" | "incomplete" | "no-report" | "stale-report";

export type WallTile = {
  gameId: string;
  state: TileState;
  /** The favorite's sealed chance in whole percent; null for a missed game, which has none. */
  percent: number | null;
  /** The tile in words: its link's name, and what shows when it is pointed at. */
  label: string;
  flags: TileFlag[];
};

const name = (teamId: string) => teamDisplay(teamId).shortName;

/** What must always be said about a seal, in words ("No final seal: morning seal scored"). */
export function sealFlags(seal: SealRow, noFinalSeal: boolean): Array<{ flag: TileFlag; text: string }> {
  const flags: Array<{ flag: TileFlag; text: string }> = [];
  if (noFinalSeal) {
    flags.push({ flag: "no-final", text: `No final seal: ${seal.sealKind === "reissued" ? "reissued" : "morning"} seal scored` });
  }
  if (seal.inputsIncomplete) flags.push({ flag: "incomplete", text: "Incomplete inputs" });
  if (seal.availabilityMissing) flags.push({ flag: "no-report", text: "No injury report" });
  else if (seal.availabilityStale) flags.push({ flag: "stale-report", text: "Stale injury report" });
  return flags;
}

/** The sealed favorite and its whole percent; `favorite` is null when the seal was exactly even. */
export function sealedFavorite(seal: SealRow): { favorite: string | null; other: string; percent: number } {
  const p = clampProbability(seal.homeWinProbability);
  const favorite = favoriteIn(p);
  if (!favorite) return { favorite: null, other: seal.awayId, percent: 50 };
  const home = favorite.side === "home";
  return { favorite: home ? seal.homeId : seal.awayId, other: home ? seal.awayId : seal.homeId, percent: favorite.percent };
}

const withFlags = (text: string, flags: ReadonlyArray<{ text: string }>) => [text, ...flags.map((flag) => flag.text)].join(". ");

/** A scored seal in words: "Rockets 87%, lost to Bulls 107–115, Brier 0.764", then its flags. */
export function scoredLabel(game: ScoredGame): string {
  const { seal, result, homeWon } = game;
  const { favorite, other, percent } = sealedFavorite(seal);
  const [high, low] = [Math.max(result.homeScore, result.awayScore), Math.min(result.homeScore, result.awayScore)];
  const [winner, loser] = homeWon ? [seal.homeId, seal.awayId] : [seal.awayId, seal.homeId];
  const lost = favoriteLost(game);
  const outcome =
    favorite === null
      ? `Even at 50%, ${name(winner)} beat ${name(loser)} ${high}–${low}`
      : `${name(favorite)} ${percent}%, ${lost ? "lost to" : "beat"} ${name(other)} ${lost ? `${low}–${high}` : `${high}–${low}`}`;
  return withFlags(`${outcome}, Brier ${game.brier.toFixed(3)}`, sealFlags(seal, game.noFinalSeal));
}

/** "Bulls at Mavericks, tipped without a seal". */
export const missedLabel = (row: MissedRow) => `${name(row.awayId)} at ${name(row.homeId)}, tipped without a seal`;

function scoredTile(game: ScoredGame): WallTile {
  const { favorite, percent } = sealedFavorite(game.seal);
  return {
    gameId: game.seal.gameId,
    state: favorite === null ? "even" : favoriteLost(game) ? "lost" : "won",
    percent,
    label: scoredLabel(game),
    flags: sealFlags(game.seal, game.noFinalSeal).map((flag) => flag.flag),
  };
}

export type PendingWord = "Still playing" | "Not played yet" | "Postponed" | "Final, not scored yet" | "No result yet";
/** What is known of each game now, by ID: today's scoreboard, else the stored games. */
export type GameStatuses = ReadonlyMap<string, GameStatus>;

/**
 * Where a sealed game that the record has not scored stands. Only what is known is said: a game
 * past its tip with no word from the scoreboard has "No result yet", whether or not it is over.
 */
export function pendingWord(seal: SealRow, now: number, statuses: GameStatuses): PendingWord {
  const status = statuses.get(seal.gameId);
  if (status === "postponed" || status === "canceled") return "Postponed";
  if (status === "final") return "Final, not scored yet";
  if (status === "in-progress") return "Still playing";
  return Date.parse(seal.tipUtc) > now ? "Not played yet" : "No result yet";
}

/** One word for the key: the games' own when they all share it, else what is true of all. */
export function pendingLabel(words: readonly PendingWord[]): string | null {
  if (words.length === 0) return null;
  return words.every((word) => word === words[0]) ? words[0] : "No result yet";
}

function pendingTile(seal: SealRow, word: PendingWord): WallTile {
  const { favorite, percent } = sealedFavorite(seal);
  const flags = sealFlags(seal, false);
  const text = `${favorite ? `${name(favorite)} ${percent}%` : `${name(seal.awayId)} at ${name(seal.homeId)}, even at 50%`}, ${word.toLowerCase()}`;
  return {
    gameId: seal.gameId,
    state: "pending",
    percent,
    label: withFlags(text, flags),
    flags: flags.map((flag) => flag.flag),
  };
}

const missedTile = (row: MissedRow): WallTile => ({
  gameId: row.gameId,
  state: "missed",
  percent: null,
  label: `Missed: ${missedLabel(row)}`,
  flags: [],
});

export type WallDay = {
  etDate: string;
  /** Wins at the foot by chance, then losses, evens, games without a result, missed games. */
  tiles: WallTile[];
  /** "4 of 8": the favorites that won, of the games that had one. */
  headline: string;
  /** "Favorites won 4 of 8", for a reader who hears it. */
  spoken: string;
  /** What the count leaves out or must admit: "1 missed", "4 no final seal", "1 even". */
  extra: string | null;
};

const ORDER: Record<TileState, number> = { won: 0, lost: 1, even: 2, pending: 3, missed: 4 };

/**
 * Every ET date with a game this version sealed or missed, oldest first. A date without one is
 * left out. `now` and `statuses` decide only what a game without a result is called.
 */
export function wallDays(ledger: VersionLedger, now: number, statuses: GameStatuses = new Map()): WallDay[] {
  const days = new Map<string, Array<{ tile: WallTile; tip: number }>>();
  const add = (etDate: string, tipUtc: string, tile: WallTile) => {
    const day = days.get(etDate);
    const entry = { tile, tip: Date.parse(tipUtc) };
    if (day) day.push(entry);
    else days.set(etDate, [entry]);
  };
  const chance = new Map<string, number>();
  for (const game of ledger.scored) {
    const p = clampProbability(game.seal.homeWinProbability);
    chance.set(game.seal.gameId, Math.max(p, 1 - p));
    add(game.seal.etDate, game.seal.tipUtc, scoredTile(game));
  }
  for (const seal of ledger.pending) add(seal.etDate, seal.tipUtc, pendingTile(seal, pendingWord(seal, now, statuses)));
  for (const row of ledger.missed) add(row.etDate, row.tipUtc, missedTile(row));

  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([etDate, entries]) => {
      const tiles = [...entries]
        .sort((a, b) => {
          const state = ORDER[a.tile.state] - ORDER[b.tile.state];
          if (state !== 0) return state;
          const [p, q] = [chance.get(a.tile.gameId), chance.get(b.tile.gameId)];
          if (p === undefined || q === undefined) return a.tip - b.tip || a.tile.gameId.localeCompare(b.tile.gameId);
          return (a.tile.state === "won" ? q - p : p - q) || a.tile.gameId.localeCompare(b.tile.gameId);
        })
        .map((entry) => entry.tile);
      const count = (state: TileState) => tiles.filter((tile) => tile.state === state).length;
      const [won, even, pending, missed] = [count("won"), count("even"), count("pending"), count("missed")];
      const decided = won + count("lost");
      const noFinal = tiles.filter((tile) => tile.flags.includes("no-final")).length;
      const extra = [
        missed > 0 ? `${missed} missed` : null,
        noFinal > 0 ? `${noFinal} no final seal` : null,
        even > 0 && decided > 0 ? `${even} even` : null,
      ].filter((text) => text !== null);
      const headline = decided > 0 ? `${won} of ${decided}` : even > 0 ? `${even} even` : pending > 0 ? `${pending} sealed` : "None sealed";
      return {
        etDate,
        tiles,
        headline,
        spoken: decided > 0 ? `Favorites won ${headline}` : headline,
        extra: extra.length > 0 ? extra.join(", ") : null,
      };
    });
}

/** "Dec 12 to 21", "Nov 28 to Dec 8", or "Dec 12" for one day. */
export function dayRange(first: string, last: string): string {
  if (first === last) return formatShortDay(first);
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  return `${formatShortDay(first)} to ${sameMonth ? String(Number(last.slice(8))) : formatShortDay(last)}`;
}

/** "Sat 12" while the wall stays inside one month, else "Sat, Nov 28". */
export function dayLabel(etDate: string, withMonth: boolean): { weekday: string; date: string } {
  return withMonth
    ? { weekday: `${formatWeekday(etDate)}, `, date: formatShortDay(etDate) }
    : { weekday: `${formatWeekday(etDate)} `, date: String(Number(etDate.slice(8))) };
}

/** A step to other days: `from` is what goes in the address, null for the latest days, which need none. */
export type WallStep = { from: string | null; label: string };

export type WallWindow<Day extends { etDate: string }> = {
  days: Day[];
  /** "Dec 12 to 21"; null without a day. */
  range: string | null;
  /** These are the newest days. */
  latest: boolean;
  earlier: WallStep | null;
  later: WallStep | null;
  /** The first days of each month, once there are many: `current` marks the shown ones. */
  months: Array<WallStep & { current: boolean }>;
};

/**
 * Ten days at a time. `from` is the first day to show: the newest ten without it, and always
 * ten while the season has them, so a date near either end shifts the window instead of
 * leaving it short.
 */
export function wallWindow<Day extends { etDate: string }>(days: readonly Day[], from: string | null, size: number = WALL_DAYS): WallWindow<Day> {
  const last = Math.max(0, days.length - size);
  const wanted = from === null ? last : days.findIndex((day) => day.etDate >= from);
  const start = wanted < 0 ? last : Math.min(wanted, last);
  const shown = days.slice(start, start + size);
  const rangeAt = (at: number) => dayRange(days[at].etDate, days[Math.min(at + size, days.length) - 1].etDate);
  const step = (at: number): WallStep => ({ from: at === last ? null : days[at].etDate, label: rangeAt(at) });
  const months: WallWindow<Day>["months"] = [];
  if (days.length > MONTHS_FROM_DAYS) {
    days.forEach((day, index) => {
      if (index > 0 && days[index - 1].etDate.slice(0, 7) === day.etDate.slice(0, 7)) return;
      const at = Math.min(index, last);
      months.push({ from: at === last ? null : day.etDate, label: formatShortDay(day.etDate).split(" ")[0], current: false });
    });
    // The shown days are in the month most of them fall in.
    const middle = formatShortDay(shown[Math.floor(shown.length / 2)].etDate).split(" ")[0];
    for (const month of months) month.current = month.label === middle;
  }
  return {
    days: shown,
    range: shown.length > 0 ? rangeAt(start) : null,
    latest: start === last,
    earlier: start > 0 ? step(Math.max(0, start - size)) : null,
    later: start < last ? step(Math.min(last, start + size)) : null,
    months,
  };
}

export type ChanceColumn = {
  /** "50 to 55%". */
  range: string;
  tiles: WallTile[];
  won: number;
  games: number;
  /** The wins these chances add up to. */
  expected: number;
};

/**
 * The same tiles by the favorite's sealed chance, in ten steps of five points: a true 70% wins
 * seven in ten, so the solid tiles should reach the expected count. Exactly even seals have no
 * favorite and are left out, as the record leaves them out of "Favorites won".
 */
export function chanceColumns(scored: readonly ScoredGame[]): ChanceColumn[] {
  const columns = Array.from({ length: 10 }, (_, index) => ({
    range: `${50 + 5 * index} to ${55 + 5 * index}%`,
    entries: [] as Array<{ tile: WallTile; p: number }>,
  }));
  for (const game of scored) {
    const home = clampProbability(game.seal.homeWinProbability);
    if (home === 0.5) continue;
    const p = Math.max(home, 1 - home);
    const tile = scoredTile(game);
    tile.label = `${formatShortDay(game.seal.etDate)}: ${tile.label}`;
    columns[Math.min(9, Math.floor((p * 100 - 50) / 5 + 1e-9))].entries.push({ tile, p });
  }
  return columns.map(({ range, entries }) => {
    entries.sort((a, b) => ORDER[a.tile.state] - ORDER[b.tile.state] || a.p - b.p || a.tile.gameId.localeCompare(b.tile.gameId));
    return {
      range,
      tiles: entries.map((entry) => entry.tile),
      won: entries.filter((entry) => entry.tile.state === "won").length,
      games: entries.length,
      expected: entries.reduce((sum, entry) => sum + entry.p, 0),
    };
  });
}

/** How many tiles stand side by side in a chance column, so the tallest stays a readable height all season. */
export function chanceAcross(columns: readonly ChanceColumn[]): number {
  return Math.max(...columns.map((column) => column.games)) > 72 ? 5 : 4;
}

/** The marks a wall needs explained, in the order the key gives them. */
export function wallFlags(tiles: readonly WallTile[]): string[] {
  const present = new Set(tiles.flatMap((tile) => tile.flags));
  return [
    present.has("no-final") ? "no final seal" : null,
    present.has("incomplete") ? "incomplete inputs" : null,
    present.has("no-report") ? "no injury report" : null,
    present.has("stale-report") ? "stale injury report" : null,
  ].filter((text) => text !== null);
}

/** The scored games whose favorite lost, the largest squared miss first. */
export function biggestMisses(scored: readonly ScoredGame[], count: number): ScoredGame[] {
  return scored
    .filter(favoriteLost)
    .sort((a, b) => b.brier - a.brier || Date.parse(b.seal.tipUtc) - Date.parse(a.seal.tipUtc))
    .slice(0, count);
}

const COUNT_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six"];

/** "Three versions". */
export function versionsHeading(count: number): string {
  return `${COUNT_WORDS[count] ?? count} ${count === 1 ? "version" : "versions"}`;
}

export type WallKind = "day" | "chance";

/** The by-chance wall is a calibration picture, so it opens with the calibration chart. */
export const chanceOpen = (scored: number) => scored >= CALIBRATION_MIN_GAMES;

/**
 * Which wall a version opens with, as drawn: the published one by day, newest days first; a
 * reference, once it has the games, all at once by chance.
 */
export const defaultWall = (published: boolean, scored: number): WallKind => (!published && chanceOpen(scored) ? "chance" : "day");

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** The version an address asks for, by its short name (`?model=v2`) or its whole one; the published one, first in the list, without. */
export function recordVersion(query: Query, versions: readonly string[]): string {
  const asked = one(query.model);
  return versions.find((version) => versionShort(version) === asked || version === asked) ?? versions[0];
}

/** The rest of the address: which wall (`?wall=`), and its first day (`?from=2026-12-02`). Anything unreadable is ignored. */
export function recordWall(query: Query, { published, scored }: { published: boolean; scored: number }): { wall: WallKind; from: string | null } {
  const from = one(query.from);
  const asked = one(query.wall);
  const byDefault = defaultWall(published, scored);
  const wall = asked === "day" ? "day" : asked === "chance" && chanceOpen(scored) ? "chance" : byDefault;
  return { wall, from: from !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : null };
}

/** An address of the page. Give only what differs from the page as it opens. */
export function recordHref({ model, wall, from }: { model?: string | null; wall?: WallKind | null; from?: string | null }): string {
  const query = new URLSearchParams();
  if (model) query.set("model", versionShort(model));
  if (wall) query.set("wall", wall);
  if (from) query.set("from", from);
  const text = query.toString();
  return text ? `/record?${text}` : "/record";
}
