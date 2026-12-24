// A player's season as bars (src/lib/view/player-season.ts): which games are his, joined
// late, traded or hurt; the wire format; and the words under the bars.
import { describe, expect, it } from "vitest";
import type { PlayerLogEntry, TeamPlayersFile } from "@/lib/season/player-stats";
import {
  barHeights,
  bestGame,
  bestText,
  monthStarts,
  packSeasons,
  playedCount,
  playerSeason,
  pointsText,
  seasonCount,
  seasonGameName,
  unpackSeasons,
  type PlayerSeason,
  type SeasonGame,
} from "@/lib/view/player-season";

const IND = "11";
const ORL = "19";
const ATL = "1";
const REPORTS = "2026-11-02";

/** A team that plays Atlanta on every date given; ids are the date and the team. */
const file = (teamId: string, dates: string[], player: { points?: Record<string, number>; sat?: string[]; hurt?: string[] } | null): TeamPlayersFile => ({
  version: 1,
  season: 2027,
  seasonLabel: "2026-27",
  teamId,
  games: dates.map((etDate, i) => ({ gameId: `${teamId}-${etDate}`, etDate, opponentId: ATL, home: i % 2 === 0, teamScore: 1, opponentScore: 0 })),
  players: player
    ? [
        {
          athleteId: "7",
          name: "Seven",
          position: "G",
          log: [
            ...Object.entries(player.points ?? {}).map(([etDate, points]) => ({ gameId: `${teamId}-${etDate}`, etDate, opponentId: ATL, home: true, played: true, points }) as unknown as PlayerLogEntry),
            ...(player.sat ?? []).map((etDate) => ({ gameId: `${teamId}-${etDate}`, etDate, opponentId: ATL, home: true, played: false, reason: null }) as PlayerLogEntry),
          ],
          injuries: (player.hurt ?? []).map((etDate) => ({ gameId: `${teamId}-${etDate}`, etDate, teamId, reportAt: `${etDate}T16:00`, status: "O", reason: "", played: false })),
        },
      ]
    : [],
});

const DATES = ["2026-10-21", "2026-10-30", "2026-11-03", "2026-11-05", "2026-11-08"];
const line = (season: PlayerSeason) => season.map(([date, , , points]) => `${date.slice(5)} ${points ?? "-"}`);

describe("whose games", () => {
  it("draws every game of his team, the missed ones before and after his own too", () => {
    const season = playerSeason("7", [file(IND, DATES, { points: { "2026-10-30": 12, "2026-11-05": 0 } })], REPORTS);
    expect(line(season)).toEqual(["10-21 -", "10-30 12", "11-03 -", "11-05 0", "11-08 -"]);
    expect(playedCount(season)).toBe(2);
    expect(season[0].slice(1, 3)).toEqual([ATL, 1]);
  });

  it("starts at his first listing when a covered game left him out before it: he joined later", () => {
    const signed = file(IND, DATES, { points: { "2026-11-08": 9 }, sat: ["2026-11-05"] });
    expect(line(playerSeason("7", [signed], REPORTS))).toEqual(["11-05 -", "11-08 9"]);
    // Hurt since the opening: on the first covered report, so the games before it are his.
    const hurt = file(IND, DATES, { hurt: ["2026-11-03", "2026-11-05", "2026-11-08"] });
    expect(line(playerSeason("7", [hurt], REPORTS))).toHaveLength(5);
  });

  it("changes team with a trade, and leaves both teams' other games out", () => {
    const old = file(ORL, DATES, { points: { "2026-10-21": 5, "2026-10-30": 6 } });
    const next = file(IND, ["2026-10-22", "2026-11-03", "2026-11-04", "2026-11-09"], { points: { "2026-11-04": 20 }, sat: ["2026-11-03"] });
    expect(line(playerSeason("7", [old, next], REPORTS))).toEqual(["10-21 5", "10-30 6", "11-03 -", "11-04 20", "11-09 -"]);
  });

  it("draws one game on a day both teams list him, the one he played", () => {
    const old = file(ORL, ["2026-11-03", "2026-11-05"], { points: { "2026-11-03": 5 }, hurt: ["2026-11-05"] });
    const next = file(IND, ["2026-11-05"], { points: { "2026-11-05": 8 } });
    expect(line(playerSeason("7", [old, next], REPORTS))).toEqual(["11-03 5", "11-05 8"]);
  });

  it("has nothing for a player no file lists", () => {
    expect(playerSeason("7", [file(IND, DATES, null)], REPORTS)).toEqual([]);
    expect(playerSeason("7", [file(IND, DATES, {})], REPORTS)).toEqual([]);
    expect(playerSeason("7", [], REPORTS)).toEqual([]);
  });
});

const game = (etDate: string, points: number | null, home: 0 | 1 = 1): SeasonGame => [etDate, "3", home, points];

describe("on the wire", () => {
  const seasons = new Map<string, PlayerSeason>([
    ["1", [game("2026-10-21", 0), game("2026-10-23", null)]],
    ["2", [game("2026-10-23", 31), game("2026-10-23", 4, 0)]],
    ["3", []],
  ]);

  it("writes a shared game once and comes back unchanged", () => {
    const packed = packSeasons(seasons);
    expect(packed.games).toHaveLength(3);
    expect(packed.players["1"]).toEqual([0, 0, 1, -1]);
    expect(unpackSeasons(JSON.parse(JSON.stringify(packed)))).toEqual(seasons);
  });

  it("refuses an answer that is not one", () => {
    const wrong = [null, "x", {}, { games: [] }, { games: [["2026", "3", 1]], players: {} }, { games: [["2026-10-21", "3", 2]], players: {} }];
    for (const value of wrong) expect(unpackSeasons(value)).toBeNull();
    const games = [["2026-10-21", "3", 1]];
    for (const flat of ["x", [0], [1, 5], [0, "5"], [0, null]]) expect(unpackSeasons({ games, players: { 1: flat } })).toBeNull();
    expect(unpackSeasons({ games: [], players: {} })).toEqual(new Map());
  });
});

describe("words and heights", () => {
  const season = [game("2026-11-05", 9), game("2026-11-28", null, 0), game("2026-12-01", 30, 0), game("2026-12-03", 30)];

  it("counts, names and finds the best game, the first of equals", () => {
    expect(seasonCount(season)).toBe("3 of 4 games");
    expect(seasonCount([season[0]])).toBe("1 game");
    expect(seasonCount([season[0], season[2]])).toBe("2 games");
    expect(seasonCount([season[1]])).toBe("0 of 1 game");
    expect(bestGame(season)).toBe(2);
    expect(bestText(season)).toBe("Most 30, Dec 1 at Pelicans");
    expect([bestGame([season[1]]), bestText([])]).toEqual([null, null]);
    expect(seasonGameName(season[0])).toBe("Nov 5 vs Pelicans");
    expect([null, 0, 1, 2].map(pointsText)).toEqual(["did not play", "0 points", "1 point", "2 points"]);
  });

  it("draws a bar against 20 points at the least", () => {
    expect(barHeights(season)).toEqual([0.3, null, 1, 1]);
    expect(barHeights([game("2026-11-05", 5)])).toEqual([0.25]);
    expect(barHeights([game("2026-11-05", null)])).toEqual([null]);
  });

  it("names each month at its first game", () => {
    expect(monthStarts(season)).toEqual([
      { at: 0, month: "Nov" },
      { at: 2, month: "Dec" },
    ]);
  });
});
