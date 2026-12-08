// Stage B of candidate `live-2026.27-v2m` (docs/live/registration-v2m.md, "Stage B, the live
// reading"): which games count (both versions sealed, each on its own scored seal), when the one
// reading may be formed, the frozen prefix, abandonment, the short season, the fixed words in
// their registered order, and determinism. Synthetic ledgers only.

import { describe, expect, it } from "vitest";
import { pairedDateBootstrap } from "../scripts/live/eval-metrics";
import { createSeededRandom } from "@/lib/model/random";
import { V2M_FIRST_ET_DATE, V2M_LAST_ET_DATE, V2M_SEED, V2M_STAGE_B_GAMES } from "@/lib/season/params-v2m";
import type { LedgerRow, SealRow } from "@/lib/season/types";
import {
  V2M_STAGE_B_COMPARATOR,
  V2M_WORDS,
  dateBootstrapMean,
  stageBSummary,
  v2mCountedGames,
  v2mLedgerProblems,
  v2mReading,
  v2mRunning,
  v2mStanding,
  v2mWord,
  type Interval,
} from "@/lib/season/v2m-readout";

const V2M = "live-2026.27-v2m";
const V2 = "live-2026.27-v2";

function seal(version: string, gameId: string, etDate: string, tipUtc: string, p: number, extra: Partial<SealRow> = {}): SealRow {
  return {
    type: "seal",
    gameId,
    etDate,
    tipUtc,
    issuedAt: tipUtc,
    modelVersion: version,
    paramsHash: "x",
    ratingsHash: "x",
    homeId: "1",
    awayId: "2",
    homeWinProbability: p,
    expectedMargin: 0,
    inputsIncomplete: false,
    missingGameIds: [],
    runId: "r",
    market: null,
    sealKind: "final",
    ...extra,
  };
}
/** A v2m and a v2 final seal of the same game. */
const both = (gameId: string, etDate: string, tipUtc: string, pm: number, p2: number, extra: Partial<SealRow> = {}): SealRow[] => [
  seal(V2, gameId, etDate, tipUtc, p2, extra),
  seal(V2M, gameId, etDate, tipUtc, pm, extra),
];
const result = (gameId: string, home: number, away: number, recordedAt = "x"): LedgerRow => ({ type: "result", gameId, homeScore: home, awayScore: away, recordedAt });

describe("the registered constants", () => {
  it("reads v2m against v2 by literal, from the registered dates, at 500 games", () => {
    expect(V2M_STAGE_B_COMPARATOR).toBe("live-2026.27-v2");
    expect(V2M_FIRST_ET_DATE).toBe("2026-12-12");
    expect(V2M_LAST_ET_DATE).toBe("2027-04-11");
    expect(V2M_STAGE_B_GAMES).toBe(500);
    expect(V2M_SEED).toBe("20261208");
  });
});

describe("v2mCountedGames", () => {
  it("counts games with a scored v2m seal and a scored v2 seal, each on its own scoring order, from the first date", () => {
    const ledger: LedgerRow[] = [
      ...both("early", "2026-12-11", "2026-12-12T00:00:00Z", 0.7, 0.7),
      result("early", 100, 90),
      // v2m: final; v2: final. v1, v4 and v5 rows are never read.
      seal(V2, "a", "2026-12-12", "2026-12-13T00:00:00Z", 0.6, { sealKind: "morning" }),
      seal(V2, "a", "2026-12-12", "2026-12-13T00:00:00Z", 0.64, { sealKind: "final" }),
      seal(V2M, "a", "2026-12-12", "2026-12-13T00:00:00Z", 0.61, { sealKind: "morning" }),
      seal(V2M, "a", "2026-12-12", "2026-12-13T00:00:00Z", 0.66, { sealKind: "final" }),
      seal("live-2026.27-v4", "a", "2026-12-12", "2026-12-13T00:00:00Z", 0.9),
      seal("live-2026.27-v1", "a", "2026-12-12", "2026-12-13T00:00:00Z", 0.1, { sealKind: undefined }),
      result("a", 100, 101),
      // Each on its own order: v2 has a reissued seal and no final, v2m a final.
      seal(V2, "b", "2026-12-12", "2026-12-13T01:00:00Z", 0.55, { sealKind: "morning" }),
      seal(V2, "b", "2026-12-12", "2026-12-13T01:00:00Z", 0.57, { sealKind: "reissued" }),
      seal(V2M, "b", "2026-12-12", "2026-12-13T01:00:00Z", 0.52, { sealKind: "morning" }),
      seal(V2M, "b", "2026-12-12", "2026-12-13T01:00:00Z", 0.58, { sealKind: "final" }),
      result("b", 110, 100),
      // Only v2 sealed it (v2m failed that day): never counted.
      seal(V2, "c", "2026-12-12", "2026-12-13T02:00:00Z", 0.5),
      result("c", 110, 100),
      // Only v2m sealed it: never counted.
      seal(V2M, "d", "2026-12-12", "2026-12-13T03:00:00Z", 0.5),
      result("d", 110, 100),
    ];
    const count = v2mCountedGames(ledger, { reading: 500 });
    expect(count.games.map((g) => [g.gameId, g.v2m.p, g.v2m.sealKind, g.v2.p, g.v2.sealKind])).toEqual([
      ["a", 0.66, "final", 0.64, "final"],
      ["b", 0.58, "final", 0.57, "reissued"],
    ]);
    expect(count.games[0].homeWon).toBe(false);
    expect(count.games[1].homeWon).toBe(true);
    expect(count.complete).toBe(false);
    expect(count.pending).toEqual([]);
  });

  it("takes the first games in v2m's sealed tip order and completes only when no earlier game is pending", () => {
    const ledger: LedgerRow[] = [
      ...both("g3", "2026-12-13", "2026-12-14T00:00:00Z", 0.6, 0.6),
      ...both("g1", "2026-12-12", "2026-12-13T00:00:00Z", 0.6, 0.6),
      ...both("g2", "2026-12-12", "2026-12-13T02:00:00Z", 0.6, 0.6),
      ...both("g4", "2026-12-13", "2026-12-14T03:00:00Z", 0.6, 0.6),
      result("g1", 1, 0),
      result("g3", 1, 0),
      result("g4", 1, 0),
    ];
    const waiting = v2mCountedGames(ledger, { reading: 3 });
    expect(waiting.games.map((g) => g.gameId)).toEqual(["g1", "g3", "g4"]);
    expect(waiting.blocking.map((g) => g.gameId)).toEqual(["g2"]);
    expect(waiting.complete).toBe(false);
    expect(() => v2mReading(waiting)).toThrow(/No reading/);
    const done = v2mCountedGames([...ledger, result("g2", 0, 1)], { reading: 3 });
    expect(done.games.map((g) => g.gameId)).toEqual(["g1", "g2", "g3"]);
    expect(done.complete).toBe(true);
    expect(done.completeBy).toBe("games");
    expect(done.blocking).toEqual([]);
  });

  it("is not held back by a pending game after the last counted one", () => {
    const ledger: LedgerRow[] = [
      ...both("g1", "2026-12-12", "2026-12-13T00:00:00Z", 0.6, 0.6),
      ...both("g2", "2026-12-12", "2026-12-13T01:00:00Z", 0.4, 0.4),
      ...both("late", "2026-12-14", "2026-12-15T01:00:00Z", 0.4, 0.4),
      result("g1", 1, 0),
      result("g2", 1, 0),
    ];
    expect(v2mCountedGames(ledger, { reading: 2 }).complete).toBe(true);
  });

  it("counts nothing after the regular season's last date", () => {
    const ledger: LedgerRow[] = [
      ...both("in", "2027-04-11", "2027-04-11T19:00:00Z", 0.6, 0.6),
      ...both("playin", "2027-04-13", "2027-04-13T23:00:00Z", 0.6, 0.6),
      result("in", 1, 0, "2027-04-11T22:00:00Z"),
      result("playin", 1, 0, "2027-04-14T02:00:00Z"),
    ];
    expect(v2mCountedGames(ledger).games.map((g) => g.gameId)).toEqual(["in"]);
  });
});

describe("abandonment, the short season and the frozen prefix", () => {
  it("holds the reading for an open earlier game, then abandons it a week after its sealed tip", () => {
    const ledger: LedgerRow[] = [
      ...both("g1", "2026-12-12", "2026-12-13T00:00:00Z", 0.6, 0.6),
      ...both("lost", "2026-12-12", "2026-12-13T01:00:00Z", 0.6, 0.6),
      ...both("g2", "2026-12-13", "2026-12-14T00:00:00Z", 0.6, 0.6),
      result("g1", 1, 0, "2026-12-13T03:00:00Z"),
      result("g2", 1, 0, "2026-12-14T03:00:00Z"),
    ];
    const waiting = v2mCountedGames(ledger, { reading: 2 });
    expect(waiting.blocking.map((g) => g.gameId)).toEqual(["lost"]);
    expect(waiting.complete).toBe(false);
    // Six days later it still blocks; past seven days after its sealed tip, by the ledger's clock, it is abandoned.
    const sixDays = [...ledger, seal(V2, "g8", "2026-12-18", "2026-12-19T00:00:00Z", 0.5, { issuedAt: "2026-12-19T00:59:00Z" })];
    expect(v2mCountedGames(sixDays, { reading: 2 }).blocking.map((g) => g.gameId)).toEqual(["lost"]);
    const later = [...ledger, seal(V2, "g9", "2026-12-20", "2026-12-21T00:00:00Z", 0.5, { issuedAt: "2026-12-20T02:00:00Z" })];
    const done = v2mCountedGames(later, { reading: 2 });
    expect(done.abandoned.map((g) => g.gameId)).toEqual(["lost"]);
    expect(done.blocking).toEqual([]);
    expect(done.completeBy).toBe("games");
    expect(done.games.map((g) => g.gameId)).toEqual(["g1", "g2"]);
  });

  it("closes at the season's end with the games there are", () => {
    const ledger: LedgerRow[] = [
      ...both("g1", "2027-04-10", "2027-04-10T23:00:00Z", 0.6, 0.55),
      ...both("g2", "2027-04-11", "2027-04-11T23:00:00Z", 0.4, 0.45),
      result("g1", 1, 0, "2027-04-11T02:00:00Z"),
      result("g2", 0, 1, "2027-04-12T02:00:00Z"),
    ];
    expect(v2mCountedGames(ledger, { reading: 500 }).complete).toBe(false);
    // Eight days past the last date is not enough; nine is.
    const early = [...ledger, seal(V2, "po", "2027-04-19", "2027-04-19T23:00:00Z", 0.5, { issuedAt: "2027-04-19T23:00:00Z" })];
    expect(v2mCountedGames(early, { reading: 500 }).complete).toBe(false);
    const closed = [...ledger, seal(V2, "po", "2027-04-25", "2027-04-25T23:00:00Z", 0.5, { issuedAt: "2027-04-25T11:00:00Z" })];
    const count = v2mCountedGames(closed, { reading: 500 });
    expect(count.completeBy).toBe("season-end");
    expect(count.games).toHaveLength(2);
    const reading = v2mReading(count);
    expect(reading.completeBy).toBe("season-end");
    expect(reading.games).toBe(2);
    expect(reading.word).toBe(v2mWord(reading.dBrier));
  });

  it("at the season's end, a last-date game still without a result is abandoned, not counted", () => {
    const ledger: LedgerRow[] = [
      ...both("g1", "2027-04-10", "2027-04-10T23:00:00Z", 0.6, 0.55),
      result("g1", 1, 0, "2027-04-11T02:00:00Z"),
      ...both("open", "2027-04-11", "2027-04-11T23:00:00Z", 0.4, 0.45),
      seal(V2, "po", "2027-04-19", "2027-04-19T23:00:00Z", 0.5, { issuedAt: "2027-04-20T01:00:00Z" }),
    ];
    // The window closes nine days after the last date, by which time every game in it is a week past its tip.
    const count = v2mCountedGames(ledger, { reading: 500 });
    expect(count.completeBy).toBe("season-end");
    expect(count.abandoned.map((g) => g.gameId)).toEqual(["open"]);
    expect(count.games.map((g) => g.gameId)).toEqual(["g1"]);
  });

  it("forms the reading on the shortest complete prefix, so later rows cannot move it", () => {
    const ledger: LedgerRow[] = [
      ...both("g1", "2026-12-12", "2026-12-13T00:00:00Z", 0.6, 0.6),
      ...both("lost", "2026-12-12", "2026-12-13T01:00:00Z", 0.9, 0.9),
      ...both("g2", "2026-12-13", "2026-12-14T00:00:00Z", 0.6, 0.6),
      result("g1", 1, 0, "2026-12-13T03:00:00Z"),
      result("g2", 1, 0, "2026-12-14T03:00:00Z"),
      seal(V2, "g3", "2026-12-20", "2026-12-21T00:00:00Z", 0.5, { issuedAt: "2026-12-20T02:00:00Z" }),
    ];
    const before = v2mStanding(ledger.slice(0, 8), { reading: 2 });
    expect(before.prefixRows).toBeNull();
    const standing = v2mStanding(ledger, { reading: 2 });
    expect(standing.prefixRows).toBe(9);
    expect(standing.count.games.map((g) => g.gameId)).toEqual(["g1", "g2"]);
    // The lost game is played months later and its result appended; a counted game's result is "corrected".
    const appended = [...ledger, result("lost", 0, 1, "2027-02-01T03:00:00Z"), result("g1", 0, 1, "2027-02-02T03:00:00Z")];
    const after = v2mStanding(appended, { reading: 2 });
    expect(after.prefixRows).toBe(9);
    expect(after.count.games).toEqual(standing.count.games);
    expect(stageBSummary(appended, { reading: 2 })).toEqual(stageBSummary(ledger, { reading: 2 }));
    // The running count on the whole ledger would have moved; the standing does not.
    expect(v2mCountedGames(appended, { reading: 2 }).games.map((g) => g.gameId)).toEqual(["g1", "lost"]);
  });

  it("refuses a ledger that is not 2026-27's or has no v2 rows", () => {
    expect(v2mLedgerProblems([seal(V2, "a", "2026-12-12", "2026-12-13T00:00:00Z", 0.6)])).toEqual([]);
    expect(v2mLedgerProblems([seal(V2, "a", "2027-11-02", "2027-11-03T00:00:00Z", 0.6)])).toHaveLength(1);
    expect(v2mLedgerProblems([seal(V2M, "a", "2026-12-12", "2026-12-13T00:00:00Z", 0.6)])).toHaveLength(1);
  });
});

describe("the statistic and the words", () => {
  const interval = (estimate: number, lower: number, upper: number): Interval => ({ estimate, lower, upper, draws: 10_000, dates: 70 });

  it("reads them in the registered order", () => {
    // "worse than v2": the interval wholly above zero, whatever D is.
    expect(v2mWord(interval(0.004, 0.0001, 0.008))).toBe("worse than v2");
    expect(v2mWord(interval(0.0005, 0.00001, 0.001))).toBe("worse than v2");
    // "not worse than v2 over 500 games": otherwise, and D at most +0.0010 (inclusive).
    expect(v2mWord(interval(0.001, -0.001, 0.003))).toBe("not worse than v2 over 500 games");
    expect(v2mWord(interval(-0.002, -0.004, -0.0001))).toBe("not worse than v2 over 500 games");
    expect(v2mWord(interval(0.0002, 0, 0.0004))).toBe("not worse than v2 over 500 games");
    // "not settled": otherwise.
    expect(v2mWord(interval(0.0011, -0.0001, 0.003))).toBe("not settled");
  });

  it("has no running numbers before the first counted game", () => {
    expect(v2mRunning([])).toBeNull();
  });

  it("uses the repository's paired date bootstrap", () => {
    const random = createSeededRandom("v2m-boot");
    const rows = Array.from({ length: 200 }, (_, i) => ({ id: `g${i}`, season: 2027, date: `d${Math.floor(i / 6)}`, a: random(), b: random(), y: (random() < 0.5 ? 1 : 0) as 0 | 1 }));
    const ours = dateBootstrapMean(rows.map((r) => r.date), rows.map((r) => (r.a - r.y) ** 2 - (r.b - r.y) ** 2), V2M_SEED);
    const date = new Map(rows.map((r) => [r.id, r.date]));
    const theirs = pairedDateBootstrap(
      rows.map((r) => ({ id: r.id, season: r.season, p: r.a, y: r.y })),
      rows.map((r) => ({ id: r.id, season: r.season, p: r.b, y: r.y })),
      (id) => date.get(id) as string,
      V2M_SEED,
    );
    expect(ours.lower).toBe(theirs.lower);
    expect(ours.upper).toBe(theirs.upper);
    expect(ours.estimate).toBeCloseTo(theirs.difference, 15);
  });

  /** 500 games over 72 dates; v2m's probability is v2's moved `shift` toward the side that lost, plus uniform noise of width `noise`. */
  function season(seedLabel: string, shift: number, noise = 0.02): LedgerRow[] {
    const random = createSeededRandom(seedLabel);
    const ledger: LedgerRow[] = [];
    for (let i = 0; i < 500; i += 1) {
      const day = 12 + Math.floor(i / 7);
      const date = new Date(Date.UTC(2026, 11, day));
      const etDate = date.toISOString().slice(0, 10);
      const tip = new Date(Date.UTC(2026, 11, day + 1, i % 7)).toISOString();
      const p2 = 0.2 + 0.6 * random();
      const won = random() < p2;
      const toward = won ? -shift : shift;
      const pm = Math.min(0.97, Math.max(0.03, p2 + toward + (random() - 0.5) * noise));
      ledger.push(...both(`g${i}`, etDate, tip, pm, p2), result(`g${i}`, won ? 1 : 0, won ? 0 : 1, tip));
    }
    return ledger;
  }

  it("forms each word on a complete set of 500 games", () => {
    const words = new Map<string, number>();
    for (const [label, shift, noise] of [["same", 0, 0.002], ["worse", 0.06, 0.02], ["better", -0.04, 0.02], ["n2", 0.003, 0.3]] as const) {
      const ledger = season(label, shift, noise);
      const count = v2mCountedGames(ledger);
      expect(count.complete).toBe(true);
      expect(count.games).toHaveLength(500);
      const reading = v2mReading(count);
      expect(reading.dBrier.estimate).toBeCloseTo(reading.running.dBrier, 12);
      expect(reading.dBrier.draws).toBe(10_000);
      expect(reading.dBrier.dates).toBe(72);
      expect(reading.dBrier.lower).toBeLessThanOrEqual(reading.dBrier.estimate);
      expect(reading.dBrier.upper).toBeGreaterThanOrEqual(reading.dBrier.estimate);
      words.set(reading.word, (words.get(reading.word) ?? 0) + 1);
      if (label === "worse") expect(reading.word).toBe("worse than v2");
      if (label === "same" || label === "better") expect(reading.word).toBe("not worse than v2 over 500 games");
      // D above the bound with an interval that crosses zero.
      if (label === "n2") expect(reading.word).toBe("not settled");
      expect(reading.word).toBe(v2mWord(reading.dBrier));
    }
    expect([...words.keys()].sort()).toEqual([...V2M_WORDS].sort());
  });

  it("is deterministic: the same ledger gives the same reading and summary, every time", () => {
    const ledger = season("determinism", 0.001, 0.05);
    const a = v2mReading(v2mCountedGames(ledger));
    const b = v2mReading(v2mCountedGames([...ledger]));
    expect(b).toEqual(a);
    expect(stageBSummary(ledger)).toEqual(stageBSummary(ledger));
    const summary = stageBSummary(ledger);
    expect(summary.reading?.word).toBe(a.word);
    expect(summary.reading?.games).toBe(500);
    expect(summary.reading?.prefixRows).toBe(ledger.length);
    expect(summary.counted).toBe(500);
  });

  it("gives progress and no reading before the set is complete", () => {
    const ledger = season("progress", 0, 0.01).slice(0, 300);
    const summary = stageBSummary(ledger);
    expect(summary.reading).toBeNull();
    expect(summary.completeBy).toBeNull();
    expect(summary.counted).toBe(100);
    expect(summary.registeredGames).toBe(500);
    expect(summary.firstEtDate).toBe(V2M_FIRST_ET_DATE);
  });
});
