// The wall of tiles on /record and the words counted from it: every state a sealed game can be
// in shows, an exactly even seal is nobody's win, and the days step by address.
import { describe, expect, it } from "vitest";
import type { GameStatus, MissedRow, ResultRow, SealRow } from "@/lib/season/types";
import { gameBrier, type ScoredGame, type VersionLedger } from "@/lib/view/record";
import { favoriteSummary } from "@/lib/view/record-page";
import {
  WALL_DAYS,
  biggestMisses,
  chanceAcross,
  chanceColumns,
  dayLabel,
  dayRange,
  defaultWall,
  missedLabel,
  pendingLabel,
  pendingWord,
  recordHref,
  recordVersion,
  recordWall,
  scoredLabel,
  sealFlags,
  sealedFavorite,
  versionsHeading,
  wallDays,
  wallFlags,
  wallWindow,
} from "@/lib/view/record-wall";

const V2M = "live-2026.27-v2m";
const V2 = "live-2026.27-v2";
const V1 = "live-2026.27-v1";
/** Boston at home, New York away. */
const [BOS, NYK] = ["2", "18"];

let next = 0;
function seal(homeWinProbability: number, etDate = "2026-12-12", extra: Partial<SealRow> = {}): SealRow {
  next += 1;
  return {
    type: "seal",
    gameId: `g${String(next).padStart(4, "0")}`,
    etDate,
    tipUtc: `${etDate}T23:30:00Z`,
    issuedAt: `${etDate}T23:00:00Z`,
    modelVersion: V2M,
    paramsHash: "p",
    ratingsHash: "r",
    homeId: BOS,
    awayId: NYK,
    homeWinProbability,
    expectedMargin: 0,
    inputsIncomplete: false,
    missingGameIds: [],
    runId: "1",
    market: null,
    sealKind: "final",
    ...extra,
  };
}

function scored(p: number, homeWon: boolean, etDate?: string, extra: Partial<SealRow> = {}, noFinalSeal = false): ScoredGame {
  const row = seal(p, etDate, extra);
  const result: ResultRow = {
    type: "result",
    gameId: row.gameId,
    homeScore: homeWon ? 110 : 101,
    awayScore: homeWon ? 104 : 109,
    recordedAt: row.tipUtc,
  };
  return { seal: row, result, homeWon, brier: gameBrier(p, homeWon), noFinalSeal };
}

const missedRow = (etDate = "2026-12-12"): MissedRow => {
  next += 1;
  return { type: "missed", gameId: `g${String(next).padStart(4, "0")}`, etDate, tipUtc: `${etDate}T23:00:00Z`, homeId: "6", awayId: "4", recordedAt: `${etDate}T23:05:00Z`, modelVersion: V2M };
};

const ledger = (parts: Partial<VersionLedger>): VersionLedger => ({ scored: [], pending: [], missed: [], ...parts });
const NOW = Date.parse("2026-12-13T03:00:00Z");

describe("a sealed game in words", () => {
  it("names the favorite, home or away, with its sealed percent and score first", () => {
    expect(scoredLabel(scored(0.72, true))).toBe("Celtics 72%, beat Knicks 110–104, Brier 0.078");
    expect(scoredLabel(scored(0.72, false))).toBe("Celtics 72%, lost to Knicks 101–109, Brier 0.518");
    expect(scoredLabel(scored(0.28, false))).toBe("Knicks 72%, beat Celtics 109–101, Brier 0.078");
    expect(scoredLabel(scored(0.28, true))).toBe("Knicks 72%, lost to Celtics 104–110, Brier 0.518");
  });

  it("gives an exactly even seal no favorite, and one that only prints 50 its favorite", () => {
    expect(sealedFavorite(seal(0.5)).favorite).toBeNull();
    expect(scoredLabel(scored(0.5, true))).toBe("Even at 50%, Celtics beat Knicks 110–104, Brier 0.250");
    expect(scoredLabel(scored(0.5, false))).toBe("Even at 50%, Knicks beat Celtics 109–101, Brier 0.250");
    expect(sealedFavorite(seal(0.503))).toEqual({ favorite: BOS, other: NYK, percent: 50 });
    expect(sealedFavorite(seal(0.497)).favorite).toBe(NYK);
  });

  it("says what a seal must admit, in the wall as in the list", () => {
    expect(sealFlags(seal(0.6), false)).toEqual([]);
    expect(sealFlags(seal(0.6, undefined, { sealKind: "morning" }), true).map((flag) => flag.text)).toEqual(["No final seal: morning seal scored"]);
    expect(sealFlags(seal(0.6, undefined, { sealKind: "reissued" }), true).map((flag) => flag.text)).toEqual(["No final seal: reissued seal scored"]);
    const flags = sealFlags(seal(0.6, undefined, { inputsIncomplete: true, availabilityMissing: true, availabilityStale: true }), false);
    expect(flags.map((flag) => flag.flag)).toEqual(["incomplete", "no-report"]);
    expect(scoredLabel(scored(0.6, true, undefined, { sealKind: "morning", inputsIncomplete: true }, true))).toBe(
      "Celtics 60%, beat Knicks 110–104, Brier 0.160. No final seal: morning seal scored. Incomplete inputs",
    );
  });
});

describe("a game without a result", () => {
  const tipped = seal(0.6, "2026-12-12", { tipUtc: "2026-12-13T00:00:00Z" });
  const [before, after] = [Date.parse("2026-12-12T23:59:00Z"), Date.parse("2026-12-13T02:00:00Z")];
  const word = (now: number, status?: GameStatus) => pendingWord(tipped, now, new Map(status ? [[tipped.gameId, status]] : []));

  it("is called what the scoreboard says it is", () => {
    expect(word(after, "in-progress")).toBe("Still playing");
    expect(word(after, "final")).toBe("Final, not scored yet");
    expect(word(before, "scheduled")).toBe("Not played yet");
    expect(word(before, "postponed")).toBe("Postponed");
    expect(word(after, "canceled")).toBe("Postponed");
  });
  it("is not called over or going when nothing says so", () => {
    expect(word(before)).toBe("Not played yet");
    expect(word(after)).toBe("No result yet");
    // Tipping late: the scoreboard still has it as scheduled.
    expect(word(after, "scheduled")).toBe("No result yet");
  });
  it("has one word in the key when all share it, else one that is true of all", () => {
    expect(pendingLabel([])).toBeNull();
    expect(pendingLabel(["Still playing", "Still playing"])).toBe("Still playing");
    expect(pendingLabel(["Still playing", "Not played yet"])).toBe("No result yet");
  });
});

describe("the days of the wall", () => {
  it("is empty before the first seal", () => {
    expect(wallDays(ledger({}), NOW)).toEqual([]);
    const window = wallWindow([], null);
    expect(window).toEqual({ days: [], range: null, latest: true, earlier: null, later: null, months: [] });
  });

  it("stacks wins from the most certain up, losses from the least wrong, then the rest", () => {
    const games = [scored(0.6, true), scored(0.9, true), scored(0.2, true), scored(0.55, false), scored(0.5, true)];
    const waiting = seal(0.7, "2026-12-12", { tipUtc: "2026-12-13T02:00:00Z" });
    const [day] = wallDays(ledger({ scored: games, pending: [waiting], missed: [missedRow()] }), NOW, new Map([[waiting.gameId, "in-progress"]]));
    expect(day.tiles.map((tile) => [tile.state, tile.percent])).toEqual([
      ["won", 90],
      ["won", 60],
      ["lost", 55],
      ["lost", 80],
      ["even", 50],
      ["pending", 70],
      ["missed", null],
    ]);
    expect(day.headline).toBe("2 of 4");
    expect(day.spoken).toBe("Favorites won 2 of 4");
    expect(day.extra).toBe("1 missed, 1 even");
    expect(day.tiles.at(-2)!.label).toBe("Celtics 70%, still playing");
    expect(day.tiles.at(-1)!.label).toBe("Missed: Bulls at Mavericks, tipped without a seal");
  });

  it("counts exactly what the big figure counts", () => {
    const games = [0.5, 0.503, 0.497, 0.61, 0.38, 0.8].flatMap((p) => [scored(p, true), scored(p, false, "2026-12-13")]);
    const days = wallDays(ledger({ scored: games }), NOW);
    const { won, decided } = favoriteSummary(games);
    const state = (name: string) => days.flatMap((day) => day.tiles).filter((tile) => tile.state === name).length;
    expect([state("won"), state("won") + state("lost"), state("even")]).toEqual([won, decided, 2]);
  });

  it("names a day by what it has when no favorite has won or lost", () => {
    expect(wallDays(ledger({ scored: [scored(0.5, true)] }), NOW)[0]).toMatchObject({ headline: "1 even", spoken: "1 even", extra: null });
    expect(wallDays(ledger({ pending: [seal(0.6), seal(0.4)] }), NOW)[0]).toMatchObject({ headline: "2 sealed", extra: null });
    expect(wallDays(ledger({ missed: [missedRow()] }), NOW)[0]).toMatchObject({ headline: "None sealed", extra: "1 missed" });
    expect(wallDays(ledger({ scored: [scored(0.6, false)] }), NOW)[0]).toMatchObject({ headline: "0 of 1", extra: null });
  });

  it("counts the games scored without a final seal", () => {
    const games = [scored(0.7, true, undefined, { sealKind: "morning" }, true), scored(0.7, false, undefined, { sealKind: "reissued" }, true)];
    const [day] = wallDays(ledger({ scored: games }), NOW);
    expect(day.extra).toBe("2 no final seal");
    expect(wallFlags(day.tiles)).toEqual(["no final seal"]);
  });

  it("orders days by date and leaves out dates without games", () => {
    const days = wallDays(ledger({ scored: [scored(0.6, true, "2026-12-25"), scored(0.6, true, "2026-12-23")], missed: [missedRow("2026-12-21")] }), NOW);
    expect(days.map((day) => day.etDate)).toEqual(["2026-12-21", "2026-12-23", "2026-12-25"]);
  });

  it("holds the largest slate, fifteen games", () => {
    const [day] = wallDays(ledger({ scored: Array.from({ length: 15 }, (_, i) => scored(0.51 + i / 50, i % 3 !== 0)) }), NOW);
    expect(day.tiles).toHaveLength(15);
    expect(day.headline).toBe("10 of 15");
  });
});

describe("the ten days shown", () => {
  /** Every second day from Oct 20, so some dates have no games. */
  const dates = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ etDate: new Date(Date.UTC(2026, 9, 20 + 2 * i)).toISOString().slice(0, 10) }));

  it("names a run of days", () => {
    expect(dayRange("2026-12-12", "2026-12-21")).toBe("Dec 12 to 21");
    expect(dayRange("2026-11-28", "2026-12-08")).toBe("Nov 28 to Dec 8");
    expect(dayRange("2026-12-12", "2026-12-12")).toBe("Dec 12");
    // A year later in the same month is not the same month.
    expect(dayRange("2026-12-30", "2027-01-08")).toBe("Dec 30 to Jan 8");
    expect(dayLabel("2026-12-05", false)).toEqual({ weekday: "Sat ", date: "5" });
    expect(dayLabel("2026-12-05", true)).toEqual({ weekday: "Sat, ", date: "Dec 5" });
  });

  it("offers no steps while everything fits", () => {
    const window = wallWindow(dates(WALL_DAYS), null);
    expect(window.days).toHaveLength(10);
    expect([window.earlier, window.later, window.months.length]).toEqual([null, null, 0]);
    expect(wallWindow(dates(3), "2026-10-22").days).toHaveLength(3);
  });

  it("opens on the newest ten and steps back without a gap or an overlap", () => {
    const all = dates(25);
    const newest = wallWindow(all, null);
    expect(newest.days).toEqual(all.slice(15));
    expect(newest.latest).toBe(true);
    expect(newest.later).toBeNull();
    const before = wallWindow(all, newest.earlier!.from);
    expect(before.days).toEqual(all.slice(5, 15));
    expect(before.latest).toBe(false);
    // The step back to the newest days needs no date in the address.
    expect(before.later).toEqual({ from: null, label: newest.range });
    // The oldest window is full too, so it repeats days instead of standing short.
    const first = wallWindow(all, before.earlier!.from);
    expect(first.days).toEqual(all.slice(0, 10));
    expect(first.earlier).toBeNull();
  });

  it("takes any date: the next day with games, or the nearest full window", () => {
    const all = dates(25);
    // Oct 21 has no games.
    expect(wallWindow(all, "2026-10-21").days[0].etDate).toBe("2026-10-22");
    expect(wallWindow(all, "2025-01-01").days).toEqual(all.slice(0, 10));
    expect(wallWindow(all, "2027-06-01").days).toEqual(all.slice(15));
    expect(wallWindow(all, all[20].etDate).days).toEqual(all.slice(15));
  });

  it("offers the months once there are more than twenty days, and marks one", () => {
    expect(wallWindow(dates(20), null).months).toEqual([]);
    const all = dates(40);
    const window = wallWindow(all, "2026-11-01");
    expect(window.months.map((month) => month.label)).toEqual(["Oct", "Nov", "Dec", "Jan"]);
    expect(window.months.filter((month) => month.current).map((month) => month.label)).toEqual(["Nov"]);
    // A month that starts inside the newest ten days leads to them.
    expect(window.months.at(-1)!.from).toBeNull();
  });
});

describe("the wall by chance", () => {
  it("files each favorite once, by its chance, home or away", () => {
    const columns = chanceColumns([scored(0.55, true), scored(0.45, true), scored(0.501, true), scored(0.95, true), scored(0.999, true), scored(0.0001, false)]);
    expect(columns).toHaveLength(10);
    expect(columns.map((column) => column.games)).toEqual([1, 2, 0, 0, 0, 0, 0, 0, 0, 3]);
    expect(columns[0].range).toBe("50 to 55%");
    expect(columns[9].range).toBe("95 to 100%");
    expect(columns[1]).toMatchObject({ won: 1, games: 2 });
    expect(columns[1].expected).toBeCloseTo(1.1);
  });

  it("leaves out exactly even seals, as the count of favorites does", () => {
    const games = [scored(0.5, true), scored(0.62, false), scored(0.62, true)];
    const columns = chanceColumns(games);
    const { won, decided, expected } = favoriteSummary(games);
    expect(columns.reduce((sum, column) => sum + column.games, 0)).toBe(decided);
    expect(columns.reduce((sum, column) => sum + column.won, 0)).toBe(won);
    expect(columns.reduce((sum, column) => sum + column.expected, 0)).toBeCloseTo(expected);
    // Dated here, where the column no longer says the day.
    expect(columns[2].tiles[0].label).toMatch(/^Dec 12: Celtics 62%, beat /);
  });

  it("puts five side by side only when four would stand too tall", () => {
    const tall = (count: number) => chanceColumns(Array.from({ length: count }, () => scored(0.62, true)));
    expect(chanceAcross(tall(0))).toBe(4);
    expect(chanceAcross(tall(72))).toBe(4);
    expect(chanceAcross(tall(73))).toBe(5);
  });
});

describe("biggest misses", () => {
  it("are lost favorites only, the worst first, the newer first on a tie", () => {
    const [mild, bad, early, late] = [scored(0.55, false), scored(0.9, false), scored(0.7, false, "2026-12-01"), scored(0.7, false, "2026-12-05")];
    const games = [mild, scored(0.95, true), early, bad, scored(0.5, false), late];
    expect(biggestMisses(games, 8)).toEqual([bad, late, early, mild]);
    expect(biggestMisses(games, 2)).toEqual([bad, late]);
    expect(biggestMisses([scored(0.9, true)], 8)).toEqual([]);
  });
});

describe("the address", () => {
  const versions = [V2M, V2, V1];
  it("chooses a version by its short name, the published one without", () => {
    expect(recordVersion({}, versions)).toBe(V2M);
    expect(recordVersion({ model: "v2" }, versions)).toBe(V2);
    expect(recordVersion({ model: ["v1", "v2"] }, versions)).toBe(V1);
    expect(recordVersion({ model: V2 }, versions)).toBe(V2);
    expect(recordVersion({ model: "v9" }, versions)).toBe(V2M);
    // Whatever the state publishes leads: a later model needs no change here.
    expect(recordVersion({}, [V2, V1])).toBe(V2);
  });

  it("opens the published version by day and a reference by chance once it has 100 games", () => {
    expect(defaultWall(true, 341)).toBe("day");
    expect(defaultWall(false, 99)).toBe("day");
    expect(defaultWall(false, 100)).toBe("chance");
    expect(recordWall({ wall: "chance" }, { published: true, scored: 100 }).wall).toBe("chance");
    // Below 100 games the by-chance wall stays shut, whatever the address says.
    expect(recordWall({ wall: "chance" }, { published: true, scored: 99 }).wall).toBe("day");
    expect(recordWall({ wall: "day" }, { published: false, scored: 341 }).wall).toBe("day");
    expect(recordWall({ wall: "x", from: "soon" }, { published: false, scored: 341 })).toEqual({ wall: "chance", from: null });
    expect(recordWall({ from: ["2026-12-02", "x"] }, { published: true, scored: 5 }).from).toBe("2026-12-02");
  });

  it("holds only what differs from the page as it opens", () => {
    expect(recordHref({})).toBe("/record");
    expect(recordHref({ model: null, wall: null, from: null })).toBe("/record");
    expect(recordHref({ model: V2, wall: "day", from: "2026-11-28" })).toBe("/record?model=v2&wall=day&from=2026-11-28");
  });
});

it("counts versions in words", () => {
  expect([1, 2, 3, 7].map(versionsHeading)).toEqual(["One version", "Two versions", "Three versions", "7 versions"]);
  expect(missedLabel(missedRow())).toBe("Bulls at Mavericks, tipped without a seal");
});
