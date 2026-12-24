import { describe, expect, it } from "vitest";
import { livePeriod, livePeriodAndClock } from "@/lib/view/live-clock";
import { scoreStrip, type StripInput } from "@/lib/view/score-strip";

const TODAY = "2026-12-21";
const game = (over: Partial<StripInput> = {}): StripInput => ({
  id: "g1",
  awayId: "11",
  homeId: "13",
  tipUtc: "2026-12-22T03:30:00Z",
  status: "scheduled",
  awayScore: null,
  homeScore: null,
  statusDetail: "",
  ...over,
});
const strip = (games: StripInput[], over: { etDate?: string; current?: string } = {}) =>
  scoreStrip({ etDate: TODAY, today: TODAY, word: "Tonight", games, ...over });

describe("live clock words", () => {
  it("gives the period alone", () => {
    expect(livePeriod("5:57 - 3rd")).toBe("3rd");
    expect(livePeriod("5:57 - 3rd Quarter")).toBe("3rd");
    expect(livePeriod("Halftime")).toBe("Half");
    expect(livePeriod("End of 1st")).toBe("End 1st");
    expect(livePeriod("2:11 - 2OT")).toBe("2OT");
    expect(livePeriod("")).toBe("Live");
  });

  it("gives the period with its clock, but not a clock that has run out", () => {
    expect(livePeriodAndClock("5:57 - 3rd")).toBe("3rd 5:57");
    expect(livePeriodAndClock("34.2 - 4th")).toBe("4th 34.2");
    expect(livePeriodAndClock("0.0 - 3rd")).toBe("3rd");
    expect(livePeriodAndClock("Halftime")).toBe("halftime");
    expect(livePeriodAndClock("End of 1st")).toBe("end of 1st");
    expect(livePeriodAndClock("")).toBe("");
  });
});

describe("scoreStrip", () => {
  it("is nothing on a day without games", () => {
    expect(strip([])).toBeNull();
  });

  it("shows the tip time in Pacific time before a game, and no score", () => {
    const [shown] = strip([game()])!.games;
    expect(shown.tip).toEqual({ time: "7:30 PM", zone: "PST" });
    expect(shown.clock).toBeNull();
    expect([shown.away.score, shown.home.score]).toEqual([null, null]);
    expect(shown.say).toBe("Pacers at Lakers, 7:30 PM PST");
    expect(shown.href).toBe("/game/g1");
  });

  it("shows the score and the period of a live game, nobody gray", () => {
    const view = strip([game({ status: "in-progress", awayScore: 66, homeScore: 70, statusDetail: "5:57 - 3rd" })])!;
    const [shown] = view.games;
    expect(view.live).toBe(true);
    expect(shown.clock).toBe("3rd");
    expect([shown.away.lost, shown.home.lost]).toEqual([false, false]);
    expect(shown.say).toBe("Pacers 66, Lakers 70, 3rd 5:57");
  });

  it("grays the loser of a final and prints no clock", () => {
    const view = strip([game({ status: "final", awayScore: 96, homeScore: 107 })])!;
    const [shown] = view.games;
    expect(view.live).toBe(false);
    expect([shown.away.lost, shown.home.lost]).toEqual([true, false]);
    expect([shown.clock, shown.tip]).toEqual([null, null]);
    expect(shown.say).toBe("Pacers 96, Lakers 107, final");
  });

  it("says when a game is off, and shows no score for it", () => {
    expect(strip([game({ status: "postponed" })])!.games[0].clock).toBe("Ppd.");
    expect(strip([game({ status: "canceled" })])!.games[0].say).toBe("Pacers at Lakers, canceled");
  });

  it("keeps tip order whatever the state, and marks the page's own game", () => {
    const view = strip(
      [
        game({ id: "late" }),
        game({ id: "early", tipUtc: "2026-12-22T00:00:00Z", status: "final", awayScore: 1, homeScore: 2 }),
      ],
      { current: "late" },
    )!;
    expect(view.games.map(({ id, current }) => [id, current])).toEqual([
      ["early", false],
      ["late", true],
    ]);
  });

  it("names the day only when it is not today", () => {
    expect(strip([game()])).toMatchObject({ label: "Tonight's games", day: null });
    expect(strip([game()], { etDate: "2026-12-25" })).toMatchObject({
      label: "Games on Friday, December 25",
      day: { weekday: "Fri", date: "Dec 25" },
    });
  });
});
