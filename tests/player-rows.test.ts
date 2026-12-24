// The players page's compact rows: what is computed from the index, the wire format, the filters,
// the order and every sentence (src/lib/view/player-rows.ts).
import { describe, expect, it } from "vitest";
import type { PlayerIndexEntry, PlayerIndexFile } from "@/lib/season/player-stats";
import type { TeamInjuriesFile, TeamInjuryRow } from "@/lib/season/projections";
import {
  countText,
  mapLeader,
  minutesText,
  nobodyText,
  packRow,
  playerRows,
  pointsPer36,
  positionWord,
  rowMatcher,
  scoringOf,
  searchKey,
  SORT_KEYS,
  sortRows,
  statusHeavy,
  statusSentence,
  statusWord,
  surname,
  unpackRow,
  type PlayerRow,
} from "@/lib/view/player-rows";

const IND = "11";
const ORL = "19";

const entry = (over: Partial<PlayerIndexEntry> = {}): PlayerIndexEntry => ({
  athleteId: "1",
  name: "Test Player",
  position: "G",
  teamId: IND,
  teamIds: [IND],
  games: 10,
  starts: 8,
  didNotPlay: 1,
  perGame: { minutes: 30, points: 20, rebounds: 5, offensiveRebounds: 1, defensiveRebounds: 4, assists: 6, steals: 1.2, blocks: 0.4, turnovers: 2.5, fouls: 2, plusMinus: 3 },
  totals: { fieldGoalsMade: 70, fieldGoalsAttempted: 150, threePointersMade: 20, threePointersAttempted: 60, freeThrowsMade: 40, freeThrowsAttempted: 50 },
  shooting: { fieldGoal: 0.467, threePoint: 0.333, freeThrow: 0.8 },
  reportListings: 0,
  reportListingsMissed: 0,
  impact: 1.5,
  score: 2.345,
  scoreShare: 0.5,
  lastEtDate: "2026-12-20",
  ...over,
}) as PlayerIndexEntry;

const indexOf = (...players: PlayerIndexEntry[]) => ({ version: 1, players }) as unknown as PlayerIndexFile;

const lists = (row: Partial<TeamInjuryRow>, report: string | null, teamId = IND): TeamInjuriesFile =>
  ({
    teams: [
      {
        teamId,
        nextGame: { gameId: "g", etDate: "2026-12-22", tipUtc: "2026-12-23T00:00:00Z", opponentId: ORL, home: true },
        report: report ? { at: report } : null,
        rows: [{ athleteId: "1", name: "Test Player", source: "report", status: "O", reason: null, gamesMissed: 0, points: 0, ...row }],
      },
    ],
  }) as unknown as TeamInjuriesFile;

const row = (over: Partial<PlayerRow> = {}): PlayerRow => ({ ...playerRows(indexOf(entry()), null)[0], ...over });

describe("scoring", () => {
  it("counts true shots and true shooting from the season's totals", () => {
    // 150 + 0.44 x 50 = 172 true shots; 70 x 2 + 20 + 40 = 200 points; 200 / (2 x 172) = 58.1%.
    expect(scoringOf(entry())).toEqual({ trueShooting: 58.1, trueShots: 20.64 });
    // The curves are the same arithmetic the other way round: points per 36 minutes.
    expect(pointsPer36({ trueShooting: 58.1, trueShots: 20.64 })).toBeCloseTo(24, 0);
  });

  it("gives nobody a figure under 100 true shots, and one at exactly 100", () => {
    const totals = { ...entry().totals, freeThrowsAttempted: 0, freeThrowsMade: 0 };
    expect(scoringOf(entry({ totals: { ...totals, fieldGoalsAttempted: 99 } }))).toEqual({ trueShooting: null, trueShots: null });
    expect(scoringOf(entry({ totals: { ...totals, fieldGoalsAttempted: 100 } })).trueShooting).not.toBeNull();
    expect(scoringOf(entry({ games: 0, perGame: null }))).toEqual({ trueShooting: null, trueShots: null });
    expect(pointsPer36({ trueShooting: null, trueShots: null })).toBeNull();
  });
});

describe("rows", () => {
  it("prints percents, rounds the score and keeps what is missing null", () => {
    expect(row()).toMatchObject({ id: "1", games: 10, starts: 8, fieldGoal: 46.7, threePoint: 33.3, freeThrow: 80, score: 2.3, status: null });
    const idle = playerRows(indexOf(entry({ games: 0, starts: 0, perGame: null, score: null, shooting: { fieldGoal: null, threePoint: null, freeThrow: null } })), null)[0];
    expect(idle).toMatchObject({ minutes: null, points: null, fieldGoal: null, trueShooting: null, score: null });
  });

  it("goes over the wire and back unchanged, with and without a status", () => {
    const plain = row();
    const hurt = row({ position: null, trueShots: null, trueShooting: null, status: { code: "Q", missed: 2, source: "report" } });
    const missed = row({ status: { code: null, missed: 1, source: "missed-no-report" } });
    for (const each of [plain, hurt, missed]) expect(unpackRow(JSON.parse(JSON.stringify(packRow(each))))).toEqual(each);
  });

  it("takes a status only from the list of the team he is shown under", () => {
    const of = (file: TeamInjuriesFile) => playerRows(indexOf(entry()), file)[0].status;
    expect(of(lists({}, "2026-12-21T16:00"))).toEqual({ code: "O", missed: 0, source: "report" });
    expect(of(lists({}, "2026-12-21T16:00", ORL))).toBeNull();
    expect(of(lists({ source: "earlier-report", status: "D" }, null))).toEqual({ code: "D", missed: 0, source: "earlier" });
    expect(of(lists({ source: "box-score", status: null, gamesMissed: 1 }, "2026-12-21T16:00"))).toEqual({ code: null, missed: 1, source: "missed" });
    expect(of(lists({ source: "box-score", status: null, gamesMissed: 3 }, null))).toEqual({ code: null, missed: 3, source: "missed-no-report" });
    expect(of(lists({ source: "box-score", status: null, gamesMissed: 0 }, null))).toBeNull();
  });
});

describe("status words", () => {
  it("names the status, and says where it comes from", () => {
    expect([statusWord(null), statusSentence(null)]).toEqual(["", null]);
    const out = { code: "O", missed: 4, source: "report" } as const;
    expect([statusWord(out), statusSentence(out), statusHeavy(out)]).toEqual(["Out", "Out for the next game", true]);
    const earlier = { code: "D", missed: 0, source: "earlier" } as const;
    expect(statusSentence(earlier)).toBe("Doubtful on an earlier report, none covers the next game yet");
    const one = { code: null, missed: 1, source: "missed" } as const;
    expect([statusWord(one), statusSentence(one), statusHeavy(one)]).toEqual(["Missed 1 game", "Missed 1 game, not on the report", false]);
    expect(statusSentence({ code: null, missed: 2, source: "missed-no-report" })).toBe("Missed 2 games, no report covers the next one yet");
  });
});

describe("filter and order", () => {
  const people = [
    row({ id: "1", name: "Shai Gilgeous-Alexander", points: 30.9, minutes: 34 }),
    row({ id: "2", name: "Luka Dončić", points: 36.4, minutes: 36, teamId: ORL }),
    row({ id: "3", name: "De'Aaron Fox", points: 30.9, minutes: 9.9, status: { code: "O", missed: 0, source: "report" } }),
    row({ id: "4", name: "T.J. McConnell", points: null, minutes: null, status: { code: null, missed: 2, source: "missed" } }),
  ];
  const find = (filter: Partial<Parameters<typeof rowMatcher>[0]>) =>
    people.filter(rowMatcher({ q: "", min: 0, team: null, ...filter })).map((person) => person.id);

  it("finds a name typed without its accents, hyphens, apostrophes and periods", () => {
    expect(searchKey("  Dončić ")).toBe("doncic");
    expect(find({ q: "gilgeous alex" })).toEqual(["1"]);
    expect(find({ q: "Gilgeous-Alex" })).toEqual(["1"]);
    expect(find({ q: "doncic" })).toEqual(["2"]);
    expect(find({ q: "deaaron" })).toEqual(["3"]);
    expect(find({ q: "De’Aaron" })).toEqual(["3"]);
    expect(find({ q: "tj mc" })).toEqual(["4"]);
    expect(find({ q: "nobody" })).toEqual([]);
    expect(find({ q: " " })).toHaveLength(4);
  });

  it("keeps the least minutes and the team", () => {
    expect(find({ min: 10 })).toEqual(["1", "2"]);
    expect(find({ min: 0 })).toHaveLength(4);
    expect(find({ team: ORL })).toEqual(["2"]);
    expect(find({ team: ORL, min: 10, q: "shai" })).toEqual([]);
  });

  it("puts a missing figure last either way and breaks ties by name", () => {
    const order = (key: Parameters<typeof sortRows>[1], down: boolean) => sortRows(people, key, down, (id) => (id === ORL ? "ORL" : "IND")).map((person) => person.id);
    expect(order("points", true)).toEqual(["2", "3", "1", "4"]);
    expect(order("points", false)).toEqual(["3", "1", "2", "4"]);
    expect(order("name", false)).toEqual(["3", "2", "1", "4"]);
    expect(order("status", false).slice(0, 2)).toEqual(["3", "4"]);
    expect(order("team", false).at(-1)).toBe("2");
  });

  it("cannot sort by the 548 score", () => {
    expect(SORT_KEYS).not.toContain("score");
  });

  it("shows the most points per 36 minutes first, the first of equals", () => {
    expect(mapLeader([row({ id: "a", trueShots: 20, trueShooting: 60 }), row({ id: "b", trueShots: 24, trueShooting: 50 }), row({ id: "c", trueShots: null, trueShooting: null })])?.id).toBe("a");
    expect(mapLeader([row({ trueShots: null, trueShooting: null })])).toBeNull();
    expect(mapLeader([])).toBeNull();
  });
});

describe("words", () => {
  it("shortens a name to its surname", () => {
    expect(["Shai Gilgeous-Alexander", "Kevin Porter Jr.", "Trey Murphy III", "Darius Acuff Jr", "Nene", "Luc Mbah a Moute"].map(surname)).toEqual([
      "Gilgeous-Alexander",
      "Porter",
      "Murphy",
      "Acuff",
      "Nene",
      "Mbah a Moute",
    ]);
  });

  it("names positions", () => {
    expect(["G", "F", "C", "G-F", null].map(positionWord)).toEqual(["guard", "forward", "center", "G-F", ""]);
  });

  it("counts players", () => {
    expect(countText(389, null)).toBe("389 players");
    expect(countText(1, null)).toBe("1 player");
    expect(countText(1, "Warriors")).toBe("1 player");
    expect(countText(15, "Warriors")).toBe("15 Warriors");
    expect(countText(0, null)).toBe("0 players");
    expect([minutesText(0), minutesText(20)]).toEqual(["Any minutes", "20 minutes or more"]);
  });

  it("says why a list is empty", () => {
    const say = (over: Partial<Parameters<typeof nobodyText>[0]>) => nobodyText({ q: "", min: 10, teamName: null, without: 0, ...over });
    expect(say({ q: "smith", without: 2 })).toBe("No player by that name has averaged 10 minutes.");
    expect(say({ q: "zzz" })).toBe("No player by that name.");
    expect(say({ q: "curry", teamName: "Bulls" })).toBe("No player by that name on the Bulls.");
    expect(say({ teamName: "Bulls", min: 30, without: 14 })).toBe("No player on the Bulls has averaged 30 minutes.");
    expect(say({})).toBe("No player has averaged 10 minutes.");
    expect(say({ min: 0, teamName: "Bulls" })).toBe("No player on the Bulls yet.");
  });
});
