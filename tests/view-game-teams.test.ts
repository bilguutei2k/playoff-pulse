// The game page's two teams: the injury list and what it leaves to "N more", playoff odds
// around the game's day, box scores that do not add up, and the season series in words.

import { describe, expect, it } from "vitest";
import type { OddsHistoryFile } from "@/lib/season/odds-history";
import type { SeasonGame } from "@/lib/season/types";
import { boxGap, INJURIES_SHOWN, missingOf, oddsAround, oddsText, seasonSeries } from "@/lib/view/game-teams";
import type { AbsencePlayer, AbsenceSide } from "@/lib/view/injuries";

const [ATL, BOS, DEN] = ["1", "2", "7"];

const out = (name: string, points: number | null, status: AbsencePlayer["status"] = "O"): AbsencePlayer => ({ athleteId: `id-${name}`, name, status, points });
const side = (players: AbsencePlayer[], points = players.reduce((sum, player) => sum + (player.points ?? 0), 0)): AbsenceSide => ({
  teamId: BOS,
  points,
  filing: "filed",
  players,
  groups: [{ key: "out", label: "Out", players }],
  others: null,
});

describe("the injury list", () => {
  it("puts the most costly first, with status and a bar solid only for a player listed out", () => {
    const { rows, rest, total } = missingOf(side([out("A", 0.5, "Q"), out("B", 4.24), out("C", 1, null), out("D", 0.6, "D")]));
    expect(rows.map((row) => [row.name, row.status, row.points, row.out])).toEqual([
      ["B", "Out", "−4.2", true],
      ["C", "Missed last game", "−1.0", false],
      ["D", "Doubtful", "−0.6", false],
      ["A", "Questionable", "−0.5", false],
    ]);
    expect(rest).toBeNull();
    expect(total).toBe("−6.3");
  });

  it("scales bars to five points, full above it and still visible near nothing", () => {
    const { rows } = missingOf(side([out("A", 7), out("B", 2.5), out("C", 0.06)]));
    expect(rows.map((row) => row.width)).toEqual([100, 50, 2.5]);
  });

  it("keeps players worth nothing, or without a figure, behind a count", () => {
    const { rows, rest, count } = missingOf(side([out("A", 2), out("B", 0.04), out("C", null, "A"), out("D", 0)]));
    expect(rows.map((row) => row.name)).toEqual(["A"]);
    expect(rest?.label).toBe("3 more");
    expect(rest?.points).toBe("0.0");
    expect(rest?.groups[0].players.map((player) => player.name)).toEqual(["B", "C", "D"]);
    expect(count).toBe(4);
  });

  it("names them all when nobody costs anything", () => {
    expect(missingOf(side([out("A", 0)])).rest?.label).toBe("1 player listed");
    expect(missingOf(side([out("A", 0), out("B", null)])).rest?.label).toBe("2 players listed");
    expect(missingOf(side([]))).toMatchObject({ rows: [], rest: null, total: "0.0", count: 0 });
  });

  it("lists ten, and gives the rest's points together", () => {
    const many = Array.from({ length: 12 }, (_, i) => out(`P${i}`, 1));
    const { rows, rest, total } = missingOf(side(many));
    expect(rows).toHaveLength(INJURIES_SHOWN);
    expect(rest).toMatchObject({ label: "2 more", points: "−2.0" });
    expect(total).toBe("−12.0");
  });

  it("never prints a minus before nothing", () => {
    const { total, rest } = missingOf(side([out("A", 0.02), out("B", 0.01)]));
    expect([total, rest?.points]).toEqual(["0.0", "0.0"]);
  });
});

describe("playoff odds around a game", () => {
  const history = {
    teamIds: [ATL, BOS],
    dates: ["2026-12-14", "2026-12-15", "2026-12-17"],
    makePlayoffs: [
      [0.5, 0.82],
      [0.52, 0.81],
      [0.6, 0.71],
    ],
  } as unknown as OddsHistoryFile;

  it("are the last date before the day and the day itself", () => {
    expect(oddsAround(history, BOS, "2026-12-15")).toEqual({ before: 0.82, after: 0.81 });
    // A day without games is not in the file: the one before that counts.
    expect(oddsAround(history, BOS, "2026-12-17")).toEqual({ before: 0.81, after: 0.71 });
  });

  it("are nothing without a day before, without the day, the team or the file", () => {
    expect(oddsAround(history, BOS, "2026-12-14")).toBeNull();
    expect(oddsAround(history, BOS, "2026-12-16")).toBeNull();
    expect(oddsAround(history, DEN, "2026-12-15")).toBeNull();
    expect(oddsAround(null, BOS, "2026-12-15")).toBeNull();
  });

  it("print a change only when the printed number moved", () => {
    expect(oddsText({ before: 0.82, after: 0.71 })).toBe("Playoffs 82% to 71%");
    expect(oddsText({ before: 0.821, after: 0.824 })).toBe("Playoffs 82%");
    expect(oddsText({ before: 0.997, after: 0.999 })).toBe("Playoffs >99%");
    expect(oddsText(0.004)).toBe("Playoffs <1%");
    expect(oddsText(null)).toBeNull();
  });
});

describe("a box score against the score", () => {
  const lines = (...points: number[]) => points.map((value) => ({ points: value }));

  it("says nothing when they agree or either is not known", () => {
    expect(boxGap(lines(60, 48), 108)).toBeNull();
    expect(boxGap([], 108)).toBeNull();
    expect(boxGap(lines(60), null)).toBeNull();
  });

  it("says which way they differ", () => {
    expect(boxGap(lines(60, 46), 108)).toBe("The stored lines add up to 106 of the 108 points.");
    expect(boxGap(lines(60, 43), 101)).toBe("The stored lines add up to 103 points, 2 more than the score.");
  });
});

describe("the season series", () => {
  const meeting = (id: string, etDate: string, homeId: string, homeScore: number | null, awayScore: number | null, over: Partial<SeasonGame> = {}): SeasonGame =>
    ({
      id,
      season: 2027,
      kind: "regular",
      tipUtc: `${etDate}T23:30:00Z`,
      etDate,
      homeId,
      awayId: homeId === BOS ? ATL : BOS,
      neutral: false,
      status: homeScore === null ? "scheduled" : "final",
      homeScore,
      awayScore,
      ...over,
    }) as SeasonGame;
  const page = (id: string, over: Partial<SeasonGame> = {}) => ({ id, homeId: BOS, awayId: ATL, status: "scheduled" as const, homeScore: null, awayScore: null, ...over });
  const summary = (games: SeasonGame[], own = page("x")) => seasonSeries(games, own).summary;
  const won = meeting("a", "2026-11-01", BOS, 110, 100);
  const lost = meeting("b", "2026-12-01", ATL, 120, 90);
  const ahead = meeting("c", "2027-02-01", BOS, null, null);

  it("says who leads, who won, and when it is level", () => {
    expect(summary([won, ahead])).toBe("The Celtics lead 1–0");
    expect(summary([won, lost, ahead])).toBe("Tied 1–1");
    expect(summary([won, lost])).toBe("Split 1–1");
    expect(summary([won, lost, meeting("d", "2027-03-01", ATL, 80, 99)])).toBe("The Celtics won 2–1");
    expect(summary([ahead, meeting("d", "2027-03-01", ATL, null, null)])).toBe("2 meetings, none played");
    expect(summary([ahead])).toBe("The only meeting");
  });

  it("is in order, marks this game, and prints the winner's score first", () => {
    const { meetings } = seasonSeries([ahead, lost, won], page("b", { homeId: ATL, awayId: BOS, status: "final", homeScore: 120, awayScore: 90 }));
    expect(meetings.map((row) => [row.id, row.at, row.result?.score ?? row.state, row.current])).toEqual([
      ["a", "at BOS", "110–100", false],
      ["b", "at ATL", "120–90", true],
      ["c", "at BOS", "3:30 PM PST", false],
    ]);
    expect(meetings[1].result?.teamId).toBe(ATL);
  });

  it("takes the page's own fresh score over the store's", () => {
    const { summary: words, meetings } = seasonSeries([won, ahead], page("c", { status: "final", homeScore: 90, awayScore: 91 }));
    expect(words).toBe("Split 1–1");
    expect(meetings[1].result).toEqual({ teamId: ATL, score: "91–90" });
  });

  it("leaves the Cup final and the playoffs out of the count, but in the list", () => {
    const cup = meeting("cup", "2026-12-11", BOS, 90, 100, { kind: "cup-final" });
    const { summary: words, meetings } = seasonSeries([won, cup, ahead], page("c"));
    expect(words).toBe("The Celtics lead 1–0");
    expect(meetings.map((row) => row.kind)).toEqual([null, "NBA Cup final", null]);
  });

  it("says postponed and live, drops canceled games and other teams'", () => {
    const { meetings } = seasonSeries(
      [
        meeting("p", "2026-12-20", BOS, null, null, { status: "postponed" }),
        meeting("n", "2026-12-21", BOS, 40, 30, { status: "in-progress" }),
        meeting("gone", "2026-12-22", BOS, null, null, { status: "canceled" }),
        { ...won, id: "other", awayId: DEN },
      ],
      page("x"),
    );
    expect(meetings.map((row) => [row.id, row.state])).toEqual([["p", "Postponed"], ["n", "Live"]]);
  });
});
