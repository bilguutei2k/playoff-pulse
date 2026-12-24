import { describe, expect, it } from "vitest";
import type { SeasonGame } from "@/lib/season/types";
import {
  barShare,
  formatGamesBehind,
  gamesBehind,
  lastResults,
  parseStandingsFigure,
  standingsSearch,
  titleFullBar,
} from "@/lib/view/standings-page";

let serial = 0;
function game(day: number, home: number | null, away: number | null, extra: Partial<SeasonGame> = {}): SeasonGame {
  const etDate = `2026-11-${String(day).padStart(2, "0")}`;
  return {
    id: String(++serial), season: 2027, kind: "regular", tipUtc: `${etDate}T23:00Z`, etDate,
    homeId: "2", awayId: "10", neutral: false, status: home === null ? "scheduled" : "final", homeScore: home, awayScore: away,
    ...extra,
  };
}

describe("last ten", () => {
  it("runs oldest to newest, whatever order the games come in, for both sides", () => {
    const results = lastResults([game(5, 90, 100), game(1, 101, 100), game(3, 120, 80)]);
    expect(results["2"]).toEqual([true, true, false]);
    expect(results["10"]).toEqual([false, false, true]);
  });

  it("keeps ten of a longer season, and fewer at the start", () => {
    const games = Array.from({ length: 13 }, (_, index) => game(index + 1, index < 3 ? 90 : 110, 100));
    expect(lastResults(games)["2"]).toEqual(Array(10).fill(true));
    expect(lastResults(games.slice(0, 2))["2"]).toEqual([false, false]);
    expect(lastResults([game(1, null, null)])).toEqual({});
  });

  it("leaves out the Cup final, the playoffs and games not finished", () => {
    const results = lastResults([
      game(1, 100, 90),
      game(2, 90, 100, { kind: "cup-final", neutral: true }),
      game(3, 90, 100, { kind: "play-in" }),
      game(4, 90, 100, { kind: "playoff" }),
      game(5, 40, 60, { status: "in-progress" }),
      game(6, null, null, { status: "postponed" }),
    ]);
    expect(results["2"]).toEqual([true]);
  });
});

describe("games behind", () => {
  const leader = { wins: 25, losses: 6 };
  it("counts half games", () => {
    expect(formatGamesBehind(gamesBehind({ wins: 22, losses: 6 }, leader))).toBe("1.5");
    expect(formatGamesBehind(gamesBehind({ wins: 15, losses: 13 }, leader))).toBe("8.5");
    expect(formatGamesBehind(gamesBehind({ wins: 20, losses: 11 }, leader))).toBe("5");
  });
  it("prints a dash for the leader, a tie, the first day, and never a negative number", () => {
    expect(formatGamesBehind(gamesBehind(leader, leader))).toBe("–");
    expect(formatGamesBehind(gamesBehind({ wins: 0, losses: 0 }, { wins: 0, losses: 0 }))).toBe("–");
    // 20–5 is second to 10–0 by percentage, yet "ahead" by the formula.
    expect(gamesBehind({ wins: 20, losses: 5 }, { wins: 10, losses: 0 })).toBe(0);
  });
});

describe("what a full bar is", () => {
  it("rounds the best title chance up to the next five points, from 10 to 100", () => {
    expect(titleFullBar([0.2131, 0.21])).toBe(0.25);
    expect(titleFullBar([0.25, 0.1])).toBe(0.25);
    expect(titleFullBar([0.251])).toBe(0.3);
    expect(titleFullBar([0.02, 0.03])).toBe(0.1);
    expect(titleFullBar([1, 0])).toBe(1);
    expect(titleFullBar([])).toBe(0.1);
  });
  it("never lets the best team's bar pass its track", () => {
    for (let value = 0; value <= 1000; value += 1) {
      expect(value / 1000).toBeLessThanOrEqual(titleFullBar([value / 1000]) + 1e-9);
    }
  });
  it("shows a sliver for the smallest chance, and nothing only where 0 is a fact", () => {
    expect(barShare(0.0001, 0.25)).toBe(1);
    expect(barShare(0, 0.25)).toBe(1);
    expect(barShare(0, 0.25, true)).toBe(0);
    expect(barShare(0, 0)).toBe(0);
    expect(barShare(0.125, 0.25)).toBe(50);
    expect(barShare(83, 82)).toBe(100);
  });
});

describe("the address", () => {
  it("reads and writes the figure, falling back to the playoffs", () => {
    expect(parseStandingsFigure("title")).toBe("title");
    expect(parseStandingsFigure(["wins", "title"])).toBe("wins");
    for (const other of [undefined, null, "", "Title", "seeds"]) expect(parseStandingsFigure(other)).toBe("playoffs");
    expect(standingsSearch("playoffs")).toBe("");
    expect(parseStandingsFigure(new URLSearchParams(standingsSearch("wins")).get("show"))).toBe("wins");
  });
});
