// The days under the masthead on the day pages, as plain data: seven days, a mark for each
// game, and where the arrows lead. Pure; tests in tests/week-strip.test.ts. Loaded and drawn by
// src/components/live/DateStrip.tsx and src/components/ui/WeekStrip.tsx.

import { addDays, daysBetween } from "@/lib/season/dates";
import type { SeasonGame } from "@/lib/season/types";
import { formatLongDay, formatWeekday } from "@/lib/utils/dates";
import { favoriteIn } from "@/lib/view/card";
import { dayHref } from "@/lib/view/day-nav";

/**
 * One game: the side 548 sealed as the favorite won or lost, it is still to finish, or it
 * finished with no favorite to judge (never sealed, or an even seal).
 */
export type DayMark = "won" | "lost" | "next" | "none";

export type WeekDay = {
  etDate: string;
  /** "Fri 18", or "Tonight" / "Today". */
  label: string;
  href: string;
  selected: boolean;
  /** In tip order. Empty on a day without games. */
  marks: DayMark[];
  /** The whole cell in words: "Friday, December 18: 12 games, favorites won 7 of 12". */
  say: string;
};

export type WeekView = {
  /** Seven places; null for one outside the season. */
  days: Array<WeekDay | null>;
  /** The last day of the week before, and the first of the week after; null at the season's ends. */
  earlier: string | null;
  later: string | null;
  /** Today's page, when today is not among the seven. */
  todayHref: string | null;
};

/** The hour, Pacific, from which the day's games are "tonight's". */
const EVENING_HOUR = 16;
const PACIFIC = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/**
 * What to call today's slate: "Tonight" from 4 PM Pacific until the slate rolls over in the
 * small hours, "Today" before, when afternoon games are on and the evening's are ahead.
 */
export function todayWord(nowIso: string, today: string): "Tonight" | "Today" {
  const part = Object.fromEntries(PACIFIC.formatToParts(new Date(nowIso)).map((entry) => [entry.type, entry.value]));
  const date = `${part.year}-${part.month}-${part.day}`;
  return date > today || (date === today && Number(part.hour) >= EVENING_HOUR) ? "Tonight" : "Today";
}

/** The mark for one game, or null for one that is not played. `sealed` is the shown seal's home chance. */
export function dayMark(
  game: Pick<SeasonGame, "status" | "homeScore" | "awayScore">,
  sealed: number | null,
): DayMark | null {
  if (game.status === "postponed" || game.status === "canceled") return null;
  if (game.status !== "final" || game.homeScore === null || game.awayScore === null) return "next";
  if (sealed === null) return "none";
  const favorite = favoriteIn(sealed);
  if (!favorite) return "none";
  return (favorite.side === "home") === game.homeScore > game.awayScore ? "won" : "lost";
}

const count = (value: number, one: string) => `${value} ${one}${value === 1 ? "" : "s"}`;

function say(etDate: string, word: string | null, marks: readonly DayMark[]): string {
  const day = `${word ? `${word}, ` : ""}${formatLongDay(etDate)}`;
  if (marks.length === 0) return `${day}: no games`;
  const won = marks.filter((mark) => mark === "won").length;
  const judged = won + marks.filter((mark) => mark === "lost").length;
  return `${day}: ${count(marks.length, "game")}${judged > 0 ? `, favorites won ${won} of ${judged}` : ""}`;
}

/**
 * The first of the seven days that hold `selected`. The weeks stand still: today is always the
 * fourth day of its own, and every other week is a whole number of weeks from it, so pressing
 * a day in view moves the bar and not the days.
 */
export function weekStart(selected: string, today: string): string {
  const anchor = addDays(today, -3);
  return addDays(anchor, 7 * Math.floor(daysBetween(anchor, selected) / 7));
}

export function weekStrip(input: {
  selected: string;
  today: string;
  nowIso: string;
  /** Every game of the season, or at least of these seven days. */
  games: ReadonlyArray<Pick<SeasonGame, "id" | "etDate" | "tipUtc" | "status" | "homeScore" | "awayScore">>;
  /** The shown seal's home chance by game ID; a game without a seal is absent. */
  sealed: Readonly<Record<string, number>>;
  /** The season's first and last day. */
  first: string;
  last: string;
}): WeekView {
  const { selected, today, nowIso, games, sealed, first, last } = input;
  const start = weekStart(selected, today);
  const dates = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const inSeason = (day: string) => day >= first && day <= last;
  const days = dates.map((etDate): WeekDay | null => {
    if (!inSeason(etDate) && etDate !== selected && etDate !== today) return null;
    const marks = games
      .filter((game) => game.etDate === etDate)
      .sort((a, b) => a.tipUtc.localeCompare(b.tipUtc) || a.id.localeCompare(b.id))
      .flatMap((game) => dayMark(game, sealed[game.id] ?? null) ?? []);
    const word = etDate === today ? todayWord(nowIso, today) : null;
    return {
      etDate,
      label: word ?? `${formatWeekday(etDate)} ${Number(etDate.slice(8))}`,
      href: dayHref(etDate, today),
      selected: etDate === selected,
      marks,
      say: say(etDate, word, marks),
    };
  });
  const before = addDays(start, -1);
  const after = addDays(start, 7);
  return {
    days,
    earlier: before >= first ? dayHref(before, today) : null,
    later: after <= last ? dayHref(after, today) : null,
    todayHref: dates.includes(today) ? null : dayHref(today, today),
  };
}
