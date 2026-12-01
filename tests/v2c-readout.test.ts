// The live readout of candidate `live-2026.27-v2c` (docs/live/registration-v2c.md, "The live readout"):
// which games count, when the one reading may be formed, and the fixed words.

import { describe, expect, it } from "vitest";
import { pairedDateBootstrap } from "../scripts/live/eval-metrics";
import { calibratedProbability } from "@/lib/season/calibration";
import { normalCdf } from "@/lib/season/math";
import { createSeededRandom } from "@/lib/model/random";
import type { LedgerRow, SealRow } from "@/lib/season/types";
import {
  dateBootstrapMean,
  fitProbitK,
  v2cCountedGames,
  v2cReading,
  v2cRunning,
  v2cWord,
  type Interval,
} from "@/lib/season/v2c-readout";

function seal(gameId: string, etDate: string, tipUtc: string, p: number, extra: Partial<SealRow> = {}): SealRow {
  return {
    type: "seal",
    gameId,
    etDate,
    tipUtc,
    issuedAt: tipUtc,
    modelVersion: "live-2026.27-v2",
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
const result = (gameId: string, home: number, away: number): LedgerRow => ({ type: "result", gameId, homeScore: home, awayScore: away, recordedAt: "x" });

describe("v2cCountedGames", () => {
  it("counts v2's scored seal on or after the first date, nothing else", () => {
    const ledger: LedgerRow[] = [
      seal("early", "2026-12-01", "2026-12-02T00:00:00Z", 0.7),
      result("early", 100, 90),
      seal("a", "2026-12-02", "2026-12-03T00:00:00Z", 0.6, { sealKind: "morning" }),
      seal("a", "2026-12-02", "2026-12-03T00:00:00Z", 0.62, { sealKind: "reissued" }),
      seal("a", "2026-12-02", "2026-12-03T00:00:00Z", 0.64, { sealKind: "final" }),
      seal("a", "2026-12-02", "2026-12-03T00:00:00Z", 0.9, { modelVersion: "live-2026.27-v4" }),
      seal("a", "2026-12-02", "2026-12-03T00:00:00Z", 0.1, { modelVersion: "live-2026.27-v1", sealKind: undefined }),
      result("a", 100, 101),
      seal("b", "2026-12-02", "2026-12-03T01:00:00Z", 0.55, { sealKind: "morning" }),
      seal("b", "2026-12-02", "2026-12-03T01:00:00Z", 0.57, { sealKind: "reissued" }),
      result("b", 110, 100),
    ];
    const count = v2cCountedGames(ledger, { reading: 500 });
    expect(count.games.map((g) => [g.gameId, g.p])).toEqual([["a", 0.64], ["b", 0.57]]);
    expect(count.games[0].pc).toBe(calibratedProbability(0.64, 0.85));
    expect(count.games[0].homeWon).toBe(false);
    expect(count.complete).toBe(false);
  });

  it("takes the first games in tip order and completes only when no earlier game is pending", () => {
    const ledger: LedgerRow[] = [
      seal("g3", "2026-12-03", "2026-12-04T00:00:00Z", 0.6),
      seal("g1", "2026-12-02", "2026-12-03T00:00:00Z", 0.6),
      seal("g2", "2026-12-02", "2026-12-03T02:00:00Z", 0.6),
      seal("g4", "2026-12-03", "2026-12-04T03:00:00Z", 0.6),
      result("g1", 1, 0),
      result("g3", 1, 0),
      result("g4", 1, 0),
    ];
    const waiting = v2cCountedGames(ledger, { reading: 3 });
    expect(waiting.games.map((g) => g.gameId)).toEqual(["g1", "g3", "g4"]);
    expect(waiting.blocking.map((g) => g.gameId)).toEqual(["g2"]);
    expect(waiting.complete).toBe(false);
    expect(() => v2cReading(waiting)).toThrow(/No reading/);
    const done = v2cCountedGames([...ledger, result("g2", 0, 1)], { reading: 3 });
    expect(done.games.map((g) => g.gameId)).toEqual(["g1", "g2", "g3"]);
    expect(done.complete).toBe(true);
    expect(done.blocking).toEqual([]);
  });

  it("is not held back by a pending game after the last counted one", () => {
    const ledger: LedgerRow[] = [
      seal("g1", "2026-12-02", "2026-12-03T00:00:00Z", 0.6),
      seal("g2", "2026-12-02", "2026-12-03T01:00:00Z", 0.4),
      seal("late", "2026-12-04", "2026-12-05T01:00:00Z", 0.4),
      result("g1", 1, 0),
      result("g2", 1, 0),
    ];
    expect(v2cCountedGames(ledger, { reading: 2 }).complete).toBe(true);
  });
});

describe("running numbers and the reading", () => {
  it("has no running numbers before the first counted game", () => {
    expect(v2cRunning([])).toBeNull();
  });

  it("forms the reading on a complete set, with the word from the registered rule", () => {
    const random = createSeededRandom("v2c-test");
    const ledger: LedgerRow[] = [];
    for (let i = 0; i < 300; i += 1) {
      const day = 2 + Math.floor(i / 7);
      const etDate = `2026-12-${String(day).padStart(2, "0")}`;
      const tip = new Date(Date.UTC(2026, 11, day + 1, i % 7)).toISOString();
      const z = (random() - 0.5) * 2.4;
      // A world where the right probability is Phi(0.7 z): v2's Phi(z) is too far from 50%.
      const won = random() < normalCdf(0.7 * z);
      ledger.push(seal(`g${i}`, etDate, tip, normalCdf(z)), result(`g${i}`, won ? 1 : 0, won ? 0 : 1));
    }
    const count = v2cCountedGames(ledger, { reading: 300 });
    expect(count.complete).toBe(true);
    const reading = v2cReading(count);
    expect(reading.games).toBe(300);
    expect(reading.dBrier.estimate).toBeCloseTo(reading.running.dBrier, 12);
    expect(reading.dLogLoss.estimate).toBeCloseTo(reading.running.dLogLoss, 12);
    expect(reading.dBrier.dates).toBe(43);
    expect(reading.k.lower).toBeLessThan(reading.k.estimate);
    expect(reading.k.upper).toBeGreaterThan(reading.k.estimate);
    expect(reading.word).toBe(v2cWord(reading.dBrier, reading.dLogLoss.estimate));
  });

  it("uses the repository's paired date bootstrap", () => {
    const random = createSeededRandom("v2c-boot");
    const rows = Array.from({ length: 200 }, (_, i) => ({ id: `g${i}`, season: 2027, date: `d${Math.floor(i / 6)}`, a: random(), b: random(), y: (random() < 0.5 ? 1 : 0) as 0 | 1 }));
    const ours = dateBootstrapMean(rows.map((r) => r.date), rows.map((r) => (r.a - r.y) ** 2 - (r.b - r.y) ** 2), "20261130");
    const date = new Map(rows.map((r) => [r.id, r.date]));
    const theirs = pairedDateBootstrap(
      rows.map((r) => ({ id: r.id, season: r.season, p: r.a, y: r.y })),
      rows.map((r) => ({ id: r.id, season: r.season, p: r.b, y: r.y })),
      (id) => date.get(id) as string,
      "20261130",
    );
    expect(ours.lower).toBe(theirs.lower);
    expect(ours.upper).toBe(theirs.upper);
    expect(ours.estimate).toBeCloseTo(theirs.difference, 15);
  });

  it("fits k by maximum likelihood", () => {
    const random = createSeededRandom("v2c-k");
    const z: number[] = [];
    const y: number[] = [];
    for (let i = 0; i < 20_000; i += 1) {
      const value = (random() - 0.5) * 3;
      z.push(value);
      y.push(random() < normalCdf(0.8 * value) ? 1 : 0);
    }
    expect(fitProbitK(z, y)).toBeCloseTo(0.8, 1);
  });
});

describe("the fixed words", () => {
  const interval = (estimate: number, lower: number, upper: number): Interval => ({ estimate, lower, upper, draws: 10_000, dates: 70 });
  it("reads them in the registered order", () => {
    expect(v2cWord(interval(-0.001, -0.002, -0.0001), -0.002)).toBe("confirmed");
    expect(v2cWord(interval(-0.001, -0.002, -0.0001), 0.001)).toBe("confirmed");
    expect(v2cWord(interval(-0.0005, -0.002, 0.001), -0.001)).toBe("supported, not established");
    expect(v2cWord(interval(-0.0005, -0.002, 0.001), 0)).toBe("not supported");
    expect(v2cWord(interval(0, -0.002, 0.002), -0.001)).toBe("not supported");
    expect(v2cWord(interval(0.001, 0.0002, 0.002), 0.003)).toBe("contradicted");
  });
});
