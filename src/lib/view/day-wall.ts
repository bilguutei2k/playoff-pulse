// A day page's games as plain data: the big matchup that leads the day, a tile for each game of
// the wall, how many tiles stand side by side, and the "Game by game" list. Bookkeeping and
// wording only: every number comes from `bracketView` (bracket.ts), which reads the seal, the
// provisional number, the projection or the live estimate computed upstream. Pure; tests in
// tests/view-day-page.test.ts.

import { impliedSpread } from "@/lib/season/spread";
import { formatClockPt, formatTimePt, pacificZone } from "@/lib/utils/dates";
import { bracketView, type BracketView } from "@/lib/view/bracket";
import { favoriteIn, splitPercents } from "@/lib/view/card";
import { cardOutSide, type CardOutSide } from "@/lib/view/card-out";
import type { DayGame, DayKind } from "@/lib/view/day";
import { dayAndTime, leadClock, overtimeOf, tileClock } from "@/lib/view/day-copy";
import { hasNumber } from "@/lib/view/day-lead";
import { finalRow } from "@/lib/view/day-summary";
import { lacksFinalSeal } from "@/lib/view/game-board";
import { teamDisplay, type TeamLine } from "@/lib/view/teams";

/** The tile's three looks (components/ui/Tile.tsx). */
export type NumberKind = "sealed" | "live" | "projected";
const KIND: Record<"sealed" | "live" | "dash", NumberKind> = { sealed: "sealed", live: "live", dash: "projected" };

type Lines = Record<string, TeamLine>;

/** The bell of a game's number: points for the home side and the spread its chance implies. */
export type HillShape = { expectedMargin: number; spread: number };

export function hillShape(game: Pick<DayGame, "forecast" | "projection">): HillShape | null {
  const number = game.forecast ?? game.projection;
  return number ? { expectedMargin: number.expectedMargin, spread: impliedSpread(number.expectedMargin, number.homeWinProbability) } : null;
}

/** The home margin a final landed on; null for any other game. */
export function landedMargin(game: Pick<DayGame, "status" | "homeScore" | "awayScore">): number | null {
  return game.status === "final" && game.homeScore !== null && game.awayScore !== null ? game.homeScore - game.awayScore : null;
}

const tipped = (game: Pick<DayGame, "status">) => game.status === "in-progress" || game.status === "final";

/** A game whose chance can be drawn over time: it has tipped, has a score and had a number before tip. */
export const hasLine = (game: Pick<DayGame, "status" | "missed" | "forecast" | "homeScore" | "awayScore">): boolean =>
  tipped(game) && !game.missed && game.forecast !== null && game.homeScore !== null && game.awayScore !== null;

const stopped = (game: Pick<DayGame, "status">) => game.status === "postponed" || game.status === "canceled";
const stoppedWord = (game: Pick<DayGame, "status">) => (game.status === "canceled" ? "Canceled" : "Postponed");

/** What a reader must know about a game's seal wherever its number stands; null for an ordinary one. */
export function sealException(game: Pick<DayGame, "missed" | "noFinalSeal" | "forecast">): string | null {
  if (game.missed) return "Missed";
  if (game.noFinalSeal) return "No final seal";
  if (game.forecast?.source === "sealed" && game.forecast.inputsIncomplete) return "Incomplete inputs";
  return null;
}

/**
 * The game with its missing final seal told. The slate knows it for the published model only; a
 * past day sealed by an earlier version (December 7) lacks it just as much, and must say so.
 */
const told = (game: DayGame): DayGame => (!game.noFinalSeal && lacksFinalSeal(game) ? { ...game, noFinalSeal: true } : game);

/**
 * A copy of the data written before a game tipped cannot say that a seal is missing: the job may
 * have made it since. Without any seal the game has no number here, and is not missed; with an
 * earlier one only, that is what is shown, and nothing is said of the final one.
 */
export function knownSeals(games: readonly DayGame[], generatedAt: string): DayGame[] {
  return games.map((game) => {
    if (Date.parse(generatedAt) >= Date.parse(game.tipUtc)) return game;
    const unsure = lacksFinalSeal(game) || game.noFinalSeal;
    if (!game.missed && !unsure) return game;
    return { ...game, missed: false, noFinalSeal: false, ...(unsure ? { finalSealUnknown: true as const } : {}) };
  });
}

/** What stands in a tile's place: "No seal", "Not in the record", and for a final the copy knows nothing of, that. */
const noneText = (game: DayGame, text: string) => (game.status === "final" && !game.missed && !game.beforeRecord ? "Not in this copy" : text);

// ---- The wall ----------------------------------------------------------------------------------

export type WallSide = { teamId: string; score: number | null; record: string | null; lost: boolean };

export type WallTile = {
  id: string;
  kind: NumberKind;
  away: WallSide;
  home: WallSide;
  /** The side the tile names; null with `none` in its place when the game has no number. */
  code: string | null;
  percent: number | null;
  none: string | null;
  /** What stands in its box: the game's line, the forecast's hill, or an empty field. */
  draw: "line" | "hill" | "empty";
  /** "Final", "Upset, OT", "3rd 5:57", "7:30 PM", "Postponed". */
  status: string;
  /** A state that is still to change, and an upset, print bold. */
  strong: boolean;
  /** What the number is, where that is not plain from the tile: "live estimate", "projection", "No final seal". */
  note: string | null;
  /** The whole tile in a sentence, for a screen reader. */
  label: string;
};

function wallStatus(game: DayGame, kind: DayKind): Pick<WallTile, "status" | "strong"> {
  if (game.status === "in-progress") return { status: tileClock(game), strong: true };
  if (game.status === "final") {
    const upset = finalRow(game)?.upset === true;
    const overtime = overtimeOf(game);
    return { status: `${upset ? "Upset" : "Final"}${overtime ? `, ${overtime}` : ""}`, strong: upset };
  }
  if (stopped(game)) return { status: stoppedWord(game), strong: true };
  return kind === "past" ? { status: "Not played", strong: false } : { status: formatClockPt(game.tipUtc), strong: true };
}

function wallNote(game: DayGame, view: BracketView): string | null {
  // In the playoffs the series is the news, except where the number needs its own word.
  const series = game.seriesSummary;
  const exception = sealException(game);
  if (exception) return exception;
  if (game.beforeRecord) return series;
  if (view.tile.kind === "live") return "live estimate";
  if (view.tile.kind === "dash") return view.tile.label;
  // Under way without a score (ESPN did not answer): the tile is still the seal's.
  if (game.status === "in-progress") return view.tile.kind === "sealed" ? view.tile.label : series;
  if (game.status === "final") return series;
  return view.tile.kind === "none" ? series : view.tile.label;
}

const tileSentence = (view: BracketView, status: string, note: string | null): string => {
  const { away, home, tile } = view;
  const scores = away.score !== null && home.score !== null ? `, ${away.score} to ${home.score}` : "";
  const number = tile.kind === "none" ? tile.text : `548 ${tile.label}: ${tile.code} ${tile.percent}%`;
  const said = note && tile.kind !== "none" && note !== tile.label ? `. ${note}` : "";
  return `${away.shortName} at ${home.shortName}${scores}. ${status}. ${number}${said}`;
};

export function wallTile(shown: DayGame, input: { lines: Lines; modelVersion: string; kind: DayKind }): WallTile {
  const game = told(shown);
  const view = bracketView({ game, lines: input.lines, modelVersion: input.modelVersion });
  const { tile } = view;
  const final = game.status === "final";
  const side = (key: "away" | "home"): WallSide => ({
    teamId: view[key].teamId,
    score: view[key].score,
    record: view[key].score === null ? view[key].record : null,
    // Behind in a game still being played is not lost.
    lost: final && view[key].dim,
  });
  const { status, strong } = wallStatus(game, input.kind);
  const note = wallNote(game, view);
  return {
    id: game.id,
    kind: tile.kind === "none" ? "sealed" : KIND[tile.kind],
    away: side("away"),
    home: side("home"),
    code: tile.kind === "none" ? null : tile.code,
    percent: tile.kind === "none" ? null : tile.percent,
    none: tile.kind === "none" ? noneText(game, tile.text) : null,
    draw: hasLine(game) ? "line" : hasNumber(game) ? "hill" : "empty",
    status,
    strong,
    note,
    label: tileSentence(view, status, note),
  };
}

export type WallColumns = { wide: number; laptop: number; tablet: number };

/** The count whose last row is fullest, leaning to the first (more, smaller tiles) by `lean`. */
function across(count: number, options: readonly number[], lean: number): number {
  const fullness = (columns: number) => (count % columns === 0 ? 1 : (count % columns) / columns);
  let best = options[0];
  let score = -1;
  options.forEach((columns, index) => {
    const value = fullness(columns) + (lean * (options.length - 1 - index)) / Math.max(1, options.length - 1);
    if (value > score + 1e-9) [best, score] = [columns, value];
  });
  return best;
}

/**
 * How many tiles stand side by side in a wall 1152 px wide and up (a window of 1280: five as
 * drawn, or four or three when that leaves a fuller last row), from 940 (a window of 1024: four or
 * three, a tile needs 200 px) and from 650 (three or two). A narrower wall is a list of rows.
 */
export function wallColumns(count: number): WallColumns {
  if (count <= 3) return { wide: Math.max(1, count), laptop: Math.max(1, count), tablet: Math.max(1, count) };
  return { wide: across(count, [5, 4, 3], 0.25), laptop: across(count, [4, 3], 0.25), tablet: across(count, [3, 2], 0.35) };
}

/** Which kinds of tile stand on the page, in the key's order. */
export function kindsInUse(tiles: ReadonlyArray<Pick<WallTile, "kind" | "none">>): NumberKind[] {
  return (["sealed", "live", "projected"] as const).filter((kind) => tiles.some((tile) => tile.kind === kind && tile.none === null));
}

// ---- The game that leads the day ------------------------------------------------------------------

export type LeadSide = { teamId: string; record: string | null; value: number | null; chance: number; lost: boolean };

export type LeadBoard = {
  gameId: string;
  kind: NumberKind;
  away: LeadSide;
  home: LeadSide;
  percent: number;
  code: string;
  /** Both teams' codes, for the moment pointed at. */
  codes: { away: string; home: string };
  /** What the number is: "live estimate", "sealed, lost", "projection", "morning seal". */
  caption: string;
  /** "3rd 5:57", "Final, OT", "7:30 PM PST". */
  headline: string;
  /** A gray line under it: the date, or what the seal is. */
  sub: string | null;
  /** On a live game, the number it is scored on, in the gray line's place. */
  seal: { kind: NumberKind; code: string; percent: number; words: string; short: string } | null;
};

function leadCaption(game: DayGame, view: BracketView): string {
  if (view.tile.kind === "none") return "";
  const row = finalRow(game);
  // `label` is "sealed", or what the seal was instead: "morning seal", "6:00 AM seal", "model v1".
  const words = view.tile.label.replace(/^model /, "sealed by ");
  return row?.favorite ? `${words}, ${row.upset ? "lost" : "won"}` : words;
}

function leadSub(game: DayGame, view: BracketView): string | null {
  if (game.status === "final") return sealException(game) ?? dayAndTime(game);
  // Before tip: when it was sealed, or for a projection where to watch it.
  return view.status.right ?? game.extras?.broadcast ?? null;
}

function liveSeal(game: DayGame, view: BracketView): LeadBoard["seal"] {
  if (view.tile.kind !== "live" || !view.pregame || !game.forecast) return null;
  const { source, sealKind } = game.forecast;
  // The seal's own favorite, which a live estimate may have left behind.
  const favorite = favoriteIn(game.forecast.homeWinProbability);
  const number = favorite
    ? { code: teamDisplay(favorite.side === "home" ? game.homeId : game.awayId).code, percent: favorite.percent }
    : { code: "Even", percent: 50 };
  if (source === "provisional") return { kind: "projected", ...number, words: "Provisional", short: "Provisional" };
  if (sealException(game) === "Incomplete inputs") return { kind: "sealed", ...number, words: "Incomplete inputs", short: "Incomplete" };
  if (game.noFinalSeal || sealKind === "morning") return { kind: "sealed", ...number, words: "Morning seal", short: "Morning seal" };
  return { kind: "sealed", ...number, words: "Sealed before tip", short: "Sealed" };
}

/** The lead game's scoreboard at rest; null for a game without a number, which never leads. */
export function leadBoard(shown: DayGame, input: { lines: Lines; modelVersion: string }): LeadBoard | null {
  const game = told(shown);
  const view = bracketView({ game, ...input });
  const { tile } = view;
  if (tile.kind === "none") return null;
  const final = game.status === "final";
  const overtime = overtimeOf(game);
  const side = (key: "away" | "home"): LeadSide => ({
    teamId: view[key].teamId,
    record: view[key].record,
    value: view[key].score,
    chance: view[key].percent ?? 50,
    lost: final && view[key].dim,
  });
  return {
    gameId: game.id,
    kind: KIND[tile.kind],
    away: side("away"),
    home: side("home"),
    percent: tile.percent,
    code: tile.code,
    codes: { away: view.away.code, home: view.home.code },
    caption: leadCaption(game, view),
    headline: final ? `Final${overtime ? `, ${overtime}` : ""}` : game.status === "in-progress" ? leadClock(game) : formatTimePt(game.tipUtc),
    sub: leadSub(game, view),
    seal: liveSeal(game, view),
  };
}

// ---- Game by game: everything the tiles leave out ---------------------------------------------------

export type DetailSide = {
  teamId: string;
  score: number | null;
  /** 548's number for the side: the seal, a provisional number or a projection, never the live estimate. */
  percent: number | null;
  /** The market's, on finals only. */
  market: number | null;
  lost: boolean;
  /** Points of margin the side gives up to absences, 0 below a twentieth; null for a number without the injury term. */
  out: number | null;
  names: CardOutSide | null;
  unfiled: boolean;
};

export type DetailRow = {
  id: string;
  /** "Final", "Final, OT", "3rd 5:57", "7:30 PM PST", "Postponed". */
  status: string;
  /** The tip, where the status does not say it; and the broadcast before and during a game. */
  when: string | null;
  /** "Barclays Center, Brooklyn, NY", "Neutral site". */
  where: string | null;
  series: string | null;
  away: DetailSide;
  home: DetailSide;
  /** What the numbers in the 548 column are: "Sealed 3:32 PM", "Missed", "Projection". */
  number: string;
  /** What a reader must know about them, as the card says it. */
  notes: string[];
};

function whereLine(game: Pick<DayGame, "extras" | "neutral">): string | null {
  const { venue = null, city = null } = game.extras ?? {};
  if (!venue) return game.neutral ? "Neutral site" : null;
  return `${venue}${city ? `, ${city}` : ""}${game.neutral ? " (neutral site)" : ""}`;
}

function numberLine(game: DayGame, view: BracketView): string {
  if (view.tile.kind === "none") return game.missed ? "Missed, no seal" : noneText(game, view.tile.text);
  if (game.projection) return "Projection";
  if (game.forecast?.source === "provisional") return "Provisional";
  const words = view.status.right ?? "Sealed";
  // Which version, where it is not the one published now: "Sealed 4:00 PM by v2".
  return view.tile.label.startsWith("model ") && !game.noFinalSeal ? `${words} by ${view.tile.label.slice("model ".length)}` : words;
}

export function detailRow(shown: DayGame, input: { lines: Lines; modelVersion: string; kind: DayKind; modelNote?: boolean }): DetailRow {
  const game = told(shown);
  const view = bracketView({ game, lines: input.lines, modelVersion: input.modelVersion, modelNote: input.modelNote });
  // A missed game may still carry the provisional number it tipped with: none is shown for it.
  const number = hasNumber(game) ? (game.forecast ?? game.projection)!.homeWinProbability : null;
  const percents = number === null ? null : splitPercents(number);
  // For reference, beside a scored seal only: never beside a projection or a live estimate.
  const marketShown = game.status === "final" && game.forecast?.source === "sealed" && game.market !== null;
  const market = marketShown ? splitPercents(game.market!.homeWinProbability) : null;
  const side = (key: "away" | "home"): DetailSide => {
    const absence = game.missed ? null : (game.absences?.[key] ?? null);
    return {
      teamId: view[key].teamId,
      score: view[key].score,
      percent: percents?.[key] ?? null,
      market: market?.[key] ?? null,
      lost: game.status === "final" && view[key].dim,
      out: absence ? (absence.points >= 0.05 ? absence.points : 0) : null,
      names: absence ? cardOutSide(absence) : null,
      unfiled: absence !== null && absence.filing !== "filed",
    };
  };
  const { status } = wallStatus(game, input.kind);
  const zone = pacificZone(game.tipUtc);
  const waiting = game.status === "scheduled" && input.kind !== "past";
  const broadcast = game.status === "final" || stopped(game) ? null : (game.extras?.broadcast ?? null);
  const tip = waiting ? null : stopped(game) ? `was ${formatClockPt(game.tipUtc)} ${zone}` : `${formatClockPt(game.tipUtc)} ${zone}`;
  return {
    id: game.id,
    status: game.status === "final" ? status.replace("Upset", "Final") : waiting ? `${status} ${zone}` : status,
    when: [tip, broadcast].filter(Boolean).join(" · ") || null,
    where: whereLine(game),
    series: game.seriesSummary,
    away: side("away"),
    home: side("home"),
    number: numberLine(game, view),
    notes: view.notes,
  };
}
