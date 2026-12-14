// The /record lines for candidate v2c: empty state, running numbers on v2's sealed rows, the labels the
// claims ledger requires, and no comparison word.

import { describe, expect, it } from "vitest";
import { calibratedProbability } from "@/lib/season/calibration";
import type { LedgerRow, SealRow } from "@/lib/season/types";
import { V2C_HEADING, v2cRecordLines } from "@/lib/view/v2c-record";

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

describe("v2cRecordLines", () => {
  it("shows an empty state before the first counted game is final", () => {
    const lines = v2cRecordLines([
      seal("before", "2026-12-01", "2026-12-02T00:00:00Z", 0.7),
      result("before", 1, 0),
      seal("pending", "2026-12-02", "2026-12-03T00:00:00Z", 0.7),
    ]);
    expect(lines.heading).toBe(V2C_HEADING);
    expect(lines.scored).toBeNull();
    expect(lines.lead).toContain("none is final yet");
    expect(lines.lead).toContain("Not the published forecast");
  });

  it("gives v2c and v2 on the same counted games, labelled as running numbers", () => {
    const lines = v2cRecordLines([
      seal("a", "2026-12-02", "2026-12-03T00:00:00Z", 0.8),
      result("a", 100, 90),
      seal("b", "2026-12-02", "2026-12-03T01:00:00Z", 0.3, { sealKind: "morning" }),
      result("b", 100, 90),
      seal("c", "2026-12-02", "2026-12-03T01:00:00Z", 0.9, { modelVersion: "live-2026.27-v4" }),
      result("c", 100, 90),
    ]);
    expect(lines.scored?.games).toBe(2);
    expect(lines.scored?.status).toBe("Running numbers, not a reading.");
    expect(lines.scored?.progress).toBe("2 of 500 games toward its one registered reading");
    expect(lines.scored?.smallSample).toContain("Small sample: 2 scored games");
    const v2Brier = ((0.8 - 1) ** 2 + (0.3 - 1) ** 2) / 2;
    const v2cBrier = ((calibratedProbability(0.8, 0.85) - 1) ** 2 + (calibratedProbability(0.3, 0.85) - 1) ** 2) / 2;
    expect(lines.scored?.rows).toEqual([
      { label: "v2c", brier: v2cBrier.toFixed(3), logLoss: expect.any(String) },
      { label: "v2", brier: v2Brier.toFixed(3), logLoss: expect.any(String) },
    ]);
  });

  it("never says v2c is better, worse or confirmed", () => {
    const lines = v2cRecordLines([seal("a", "2026-12-02", "2026-12-03T00:00:00Z", 0.8), result("a", 100, 90)]);
    const text = JSON.stringify(lines).toLowerCase();
    for (const word of ["better", "worse", "beats", "more accurate", "confirmed", "supported", "improve"]) expect(text).not.toContain(word);
  });
});
