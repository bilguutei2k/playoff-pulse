import { describe, expect, it } from "vitest";
import { dayMark, todayWord, weekStart, weekStrip } from "@/lib/view/week-strip";

const TODAY = "2026-12-22"; // a Tuesday
const FIRST = "2026-10-20";
const LAST = "2027-04-11";

type Game = Parameters<typeof weekStrip>[0]["games"][number];
const game = (id: string, etDate: string, over: Partial<Game> = {}): Game => ({
  id,
  etDate,
  tipUtc: `${etDate}T23:00:00Z`,
  status: "final",
  homeScore: 110,
  awayScore: 100,
  ...over,
});
const strip = (over: Partial<Parameters<typeof weekStrip>[0]> = {}) =>
  weekStrip({ selected: TODAY, today: TODAY, nowIso: "2026-12-22T20:00:00Z", games: [], sealed: {}, first: FIRST, last: LAST, ...over });

describe("weekStart", () => {
  it("puts today fourth of its own week", () => {
    expect(weekStart(TODAY, TODAY)).toBe("2026-12-19");
  });

  it("does not move while the chosen day is among the seven", () => {
    for (const day of ["2026-12-19", "2026-12-22", "2026-12-25"]) expect(weekStart(day, TODAY)).toBe("2026-12-19");
  });

  it("moves by whole weeks, in both directions and over a year's end", () => {
    expect(weekStart("2026-12-18", TODAY)).toBe("2026-12-12");
    expect(weekStart("2026-12-26", TODAY)).toBe("2026-12-26");
    expect(weekStart("2027-01-01", TODAY)).toBe("2026-12-26");
    expect(weekStart("2026-10-20", TODAY)).toBe("2026-10-17");
  });
});

describe("todayWord", () => {
  it("is Today until 4 PM Pacific, then Tonight until the slate rolls over", () => {
    expect(todayWord("2026-12-22T23:59:00Z", TODAY)).toBe("Today"); // 3:59 PM
    expect(todayWord("2026-12-23T00:00:00Z", TODAY)).toBe("Tonight"); // 4 PM
    expect(todayWord("2026-12-23T08:30:00Z", TODAY)).toBe("Tonight"); // 12:30 AM the next day
    expect(todayWord("2026-12-22T15:00:00Z", TODAY)).toBe("Today"); // 7 AM
  });
});

describe("dayMark", () => {
  it("is solid when the favorite won and hollow when it lost, home or away", () => {
    expect(dayMark(game("a", TODAY), 0.6)).toBe("won");
    expect(dayMark(game("a", TODAY), 0.4)).toBe("lost");
    expect(dayMark(game("a", TODAY, { homeScore: 90 }), 0.4)).toBe("won");
    expect(dayMark(game("a", TODAY, { homeScore: 90 }), 0.6)).toBe("lost");
  });

  it("does not judge a game without a seal, or one printed 50-50", () => {
    expect(dayMark(game("a", TODAY), null)).toBe("none");
    expect(dayMark(game("a", TODAY), 0.5)).toBe("none");
  });

  it("is still to come before the final, and nothing at all for a game that is off", () => {
    expect(dayMark(game("a", TODAY, { status: "scheduled", homeScore: null, awayScore: null }), 0.6)).toBe("next");
    expect(dayMark(game("a", TODAY, { status: "in-progress" }), 0.6)).toBe("next");
    expect(dayMark(game("a", TODAY, { status: "postponed" }), 0.6)).toBeNull();
    expect(dayMark(game("a", TODAY, { status: "canceled" }), 0.6)).toBeNull();
  });
});

describe("weekStrip", () => {
  it("names seven days, today by its word, and marks the chosen one", () => {
    const { days, todayHref } = strip({ selected: "2026-12-21" });
    expect(days.map((day) => day?.label)).toEqual(["Sat 19", "Sun 20", "Mon 21", "Today", "Wed 23", "Thu 24", "Fri 25"]);
    expect(days.filter((day) => day?.selected).map((day) => day?.etDate)).toEqual(["2026-12-21"]);
    expect(todayHref).toBeNull();
    expect(days[3]?.href).toBe("/games");
    expect(days[2]?.href).toBe("/games/2026-12-21");
  });

  it("marks each game in tip order and says the count in words", () => {
    const games = [
      game("b", "2026-12-21", { tipUtc: "2026-12-22T03:00:00Z" }),
      game("a", "2026-12-21", { tipUtc: "2026-12-22T00:00:00Z" }),
      game("c", "2026-12-21", { tipUtc: "2026-12-22T04:00:00Z" }),
      game("off", "2026-12-21", { status: "postponed" }),
    ];
    const day = strip({ games, sealed: { a: 0.7, b: 0.3 } }).days[2];
    expect(day?.marks).toEqual(["won", "lost", "none"]);
    expect(day?.say).toBe("Monday, December 21: 3 games, favorites won 1 of 2");
  });

  it("says so on a day without games, and names today", () => {
    const { days } = strip();
    expect(days[0]?.say).toBe("Saturday, December 19: no games");
    expect(days[3]?.say).toBe("Today, Tuesday, December 22: no games");
  });

  it("links the week before and the week after, and today from anywhere else", () => {
    const { earlier, later, todayHref } = strip({ selected: "2026-12-05" });
    expect(earlier).toBe("/games/2026-12-04");
    expect(later).toBe("/games/2026-12-12");
    expect(todayHref).toBe("/games");
  });

  it("stops at the season's ends", () => {
    const start = strip({ selected: FIRST });
    expect(start.days.slice(0, 3)).toEqual([null, null, null]);
    expect(start.days[3]?.etDate).toBe(FIRST);
    expect(start.earlier).toBeNull();
    const end = strip({ selected: LAST });
    expect(end.later).toBeNull();
    expect(end.days.filter(Boolean).at(-1)?.etDate).toBe(LAST);
  });

  it("keeps today in the strip out of season", () => {
    const { days } = strip({ selected: "2027-08-01", today: "2027-08-01", nowIso: "2027-08-01T20:00:00Z" });
    expect(days.map((day) => day?.etDate ?? null)).toEqual([null, null, null, "2027-08-01", null, null, null]);
  });
});
