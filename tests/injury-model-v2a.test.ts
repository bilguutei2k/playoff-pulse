// v2a (docs/live/registration-v2a.md): status weights banded by v2m's expected minutes. These
// tests pin the band edges, the unbanded O and D, the handling of an unexpected listing, that the
// live copy is live-injury-v2m.ts plus added blocks, and that without the banded table every
// number is v2m's.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { StatusCode } from "@/lib/season/availability";
import type { StoredLine } from "@/lib/season/box-scores";
import {
  bandOf,
  expectedAbsenceV2a,
  listedLossV2a,
  statusWeightV2a,
  type UnexpectedListing,
  type V2aStatusTable,
} from "@/lib/season/injury-model-v2a";
import * as v2m from "@/lib/season/injury-model-v2m";
import * as liveV2a from "@/lib/season/live-injury-v2a";
import * as liveV2m from "@/lib/season/live-injury-v2m";
import { INJURY_STATUS_TABLE } from "@/lib/season/params";
import { V2A_STATUS_TABLE } from "@/lib/season/params-v2a";
import { V2A_MODEL } from "@/lib/season/params-v2a-live";
import { V2M_INJURY_PARAMS, V2M_MINUTES } from "@/lib/season/params-v2m";
import { V2M_MODEL } from "@/lib/season/params-v2m-live";
import { SEASON_TEAMS } from "@/lib/season/teams";

const T = V2A_STATUS_TABLE;
const [HOME, AWAY] = SEASON_TEAMS.map((team) => team.id);

describe("band edges are half-open: < 15, [15, 24), >= 24", () => {
  it("places the boundary minutes", () => {
    expect(bandOf(0, T.edges)).toBe(0);
    expect(bandOf(14.99, T.edges)).toBe(0);
    expect(bandOf(15, T.edges)).toBe(1);
    expect(bandOf(15.0, T.edges)).toBe(1);
    expect(bandOf(23.99, T.edges)).toBe(1);
    expect(bandOf(24, T.edges)).toBe(2);
    expect(bandOf(24.0, T.edges)).toBe(2);
    expect(bandOf(48, T.edges)).toBe(2);
  });

  it.each(["Q", "P", "A"] as const)("weights %s by band at 14.99, 15.0, 23.99 and 24.0 minutes", (status) => {
    const weight = (minutes: number) => statusWeightV2a(status, minutes, T, INJURY_STATUS_TABLE);
    expect(weight(0)).toBe(T.banded[status][0]);
    expect(weight(14.99)).toBe(T.banded[status][0]);
    expect(weight(15.0)).toBe(T.banded[status][1]);
    expect(weight(23.99)).toBe(T.banded[status][1]);
    expect(weight(24.0)).toBe(T.banded[status][2]);
    expect(weight(41.5)).toBe(T.banded[status][2]);
  });

  it("charges a 24-minute Available player the frozen 0.0134, not v2m's 0.1863", () => {
    expect(statusWeightV2a("A", 24, T, INJURY_STATUS_TABLE)).toBe(0.013377926421404682);
    expect(statusWeightV2a("P", 30, T, INJURY_STATUS_TABLE)).toBe(0.034394904458598725);
    expect(INJURY_STATUS_TABLE.A).toBe(0.1863);
  });
});

describe("O and D are unbanded", () => {
  it.each(["O", "D"] as const)("%s has one weight at every minute", (status) => {
    for (const minutes of [0, 14.99, 15, 23.99, 24, 40, Number.NaN, -1, Number.POSITIVE_INFINITY]) {
      expect(statusWeightV2a(status, minutes, T, INJURY_STATUS_TABLE)).toBe(T.unbanded[status]);
    }
  });
});

describe("an unexpected listing", () => {
  it("throws by default (tests and the development check)", () => {
    expect(() => statusWeightV2a("X" as StatusCode, 30, T, INJURY_STATUS_TABLE)).toThrow(/unexpected listing \(unknown-status\)/);
    expect(() => statusWeightV2a("" as StatusCode, 30, T, INJURY_STATUS_TABLE)).toThrow(/unknown-status/);
    for (const minutes of [Number.NaN, -0.5, Number.POSITIVE_INFINITY]) {
      expect(() => statusWeightV2a("Q", minutes, T, INJURY_STATUS_TABLE)).toThrow(/unexpected listing \(bad-minutes\)/);
    }
  });

  it("with a handler, falls back to v2m's unbanded weight and tells the handler", () => {
    const seen: UnexpectedListing[] = [];
    const handler = (listing: UnexpectedListing) => seen.push(listing);
    expect(statusWeightV2a("P", Number.NaN, T, INJURY_STATUS_TABLE, handler)).toBe(INJURY_STATUS_TABLE.P);
    expect(statusWeightV2a("Q", -1, T, INJURY_STATUS_TABLE, handler)).toBe(INJURY_STATUS_TABLE.Q);
    const fallback = { ...INJURY_STATUS_TABLE, X: 0.5 } as unknown as typeof INJURY_STATUS_TABLE;
    expect(statusWeightV2a("X" as StatusCode, 30, T, fallback, handler)).toBe(0.5);
    expect(seen.map((entry) => [entry.kind, entry.status, entry.fallback])).toEqual([
      ["bad-minutes", "P", INJURY_STATUS_TABLE.P],
      ["bad-minutes", "Q", INJURY_STATUS_TABLE.Q],
      ["unknown-status", "X", 0.5],
    ]);
  });

  it("the live module's handler throws under the test runner, and logs and falls back otherwise", async () => {
    expect(liveV2a.v2aOnUnexpected).toBe("throw");
    const previous = process.env.VITEST;
    vi.resetModules();
    process.env.VITEST = "";
    try {
      const fresh = await import("@/lib/season/live-injury-v2a");
      const handler = fresh.v2aOnUnexpected;
      expect(typeof handler).toBe("function");
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      expect(statusWeightV2a("A", Number.NaN, T, INJURY_STATUS_TABLE, handler)).toBe(INJURY_STATUS_TABLE.A);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toMatch(/^\[v2a\] unexpected listing \(bad-minutes\)/);
      warn.mockRestore();
    } finally {
      process.env.VITEST = previous;
      vi.resetModules();
    }
  });
});

// ---------------------------------------------------------------------------
// A small book: players at known v2m expected minutes.
// ---------------------------------------------------------------------------

/** Each player plays the same minutes in `games` games, so his role is those minutes. */
function bookWith(players: ReadonlyArray<readonly [string, number]>, games = 8): v2m.AvailabilityTracker {
  const tracker = v2m.createTracker();
  for (let game = 0; game < games; game += 1) {
    const lines: StoredLine[] = players.map(([id, minutes]) => [id, minutes, minutes * 0.6]);
    v2m.recordPlayerGame(tracker.book, HOME, lines, V2M_INJURY_PARAMS);
    v2m.recordRoleGame(tracker.book, `g${game}`, HOME, lines, null, 1, V2M_MINUTES);
  }
  return tracker;
}
const PLAYERS = [
  ["bench", 8],
  ["edge-low", 14.99],
  ["edge-mid", 15],
  ["wing", 23.99],
  ["edge-top", 24],
  ["star", 35],
] as const;
const point = (rows: ReadonlyArray<readonly [string, StatusCode]>, teamId = HOME): v2m.ReportPoint => ({
  at: "2026-12-20T18:30",
  notSubmitted: [],
  rows: rows.map(([athleteId, status]) => ({ teamId, athleteId, status, reason: "Injury/Illness - Ankle; Sprain" })),
});

describe("expected absence under v2a", () => {
  const tracker = bookWith(PLAYERS);
  const minutes = (id: string) => v2m.expectedMinutesOf(tracker.book, id, V2M_INJURY_PARAMS);

  it("reads v2m's expected minutes from the book", () => {
    expect(minutes("bench")).toBeCloseTo(8, 10);
    expect(minutes("star")).toBeCloseTo(35, 10);
    expect(bandOf(minutes("edge-low"), T.edges)).toBe(0);
    expect(bandOf(minutes("wing"), T.edges)).toBe(1);
    expect(bandOf(minutes("star"), T.edges)).toBe(2);
  });

  it("sums weight x lost value over the team's listed rows, in report order", () => {
    const statuses: StatusCode[] = ["A", "P", "Q", "D", "O", "A"];
    const report = point(PLAYERS.map(([id], index) => [id, statuses[index]] as const));
    let expected = 0;
    PLAYERS.forEach(([id], index) => {
      expected += statusWeightV2a(statuses[index], minutes(id), T, INJURY_STATUS_TABLE) * v2m.lostValue(tracker.book, id, V2M_INJURY_PARAMS);
    });
    expect(expectedAbsenceV2a(report, HOME, tracker.book, T, INJURY_STATUS_TABLE, V2M_INJURY_PARAMS)).toBe(expected);
    expect(expectedAbsenceV2a(report, AWAY, tracker.book, T, INJURY_STATUS_TABLE, V2M_INJURY_PARAMS)).toBe(0);
    expect(expectedAbsenceV2a(null, HOME, tracker.book, T, INJURY_STATUS_TABLE, V2M_INJURY_PARAMS)).toBe(0);
  });

  it("with every band at v2m's rate it is v2m's expectedAbsence exactly", () => {
    const flat: V2aStatusTable = {
      edges: [15, 24],
      unbanded: { O: INJURY_STATUS_TABLE.O, D: INJURY_STATUS_TABLE.D },
      banded: {
        Q: [INJURY_STATUS_TABLE.Q, INJURY_STATUS_TABLE.Q, INJURY_STATUS_TABLE.Q],
        P: [INJURY_STATUS_TABLE.P, INJURY_STATUS_TABLE.P, INJURY_STATUS_TABLE.P],
        A: [INJURY_STATUS_TABLE.A, INJURY_STATUS_TABLE.A, INJURY_STATUS_TABLE.A],
      },
    };
    for (const status of ["O", "D", "Q", "P", "A"] as const) {
      const report = point(PLAYERS.map(([id]) => [id, status] as const));
      expect(expectedAbsenceV2a(report, HOME, tracker.book, flat, INJURY_STATUS_TABLE, V2M_INJURY_PARAMS)).toBe(
        v2m.expectedAbsence(report, HOME, tracker.book, INJURY_STATUS_TABLE, V2M_INJURY_PARAMS),
      );
    }
  });

  it("charges an Available star almost nothing and a low-minute Available player more than v2m", () => {
    const star = listedLossV2a("A", "star", tracker.book, T, INJURY_STATUS_TABLE, V2M_INJURY_PARAMS);
    const lost = v2m.lostValue(tracker.book, "star", V2M_INJURY_PARAMS);
    expect(star).toBe(T.banded.A[2] * lost);
    expect(star).toBeLessThan(INJURY_STATUS_TABLE.A * lost);
    const bench = listedLossV2a("A", "bench", tracker.book, T, INJURY_STATUS_TABLE, V2M_INJURY_PARAMS);
    expect(bench).toBe(T.banded.A[0] * v2m.lostValue(tracker.book, "bench", V2M_INJURY_PARAMS));
    expect(T.banded.A[0]).toBeGreaterThan(INJURY_STATUS_TABLE.A);
  });

  it("an unknown player (no box score yet) has 0 minutes, band 0 and no charge", () => {
    expect(listedLossV2a("Q", "nobody", tracker.book, T, INJURY_STATUS_TABLE, V2M_INJURY_PARAMS)).toBe(0);
  });
});

describe("live-injury-v2a is live-injury-v2m plus added blocks", () => {
  const read = (file: string) => fs.readFileSync(path.join(process.cwd(), "src/lib/season", file), "utf-8").split("\n");
  const BEGIN = "// ---- v2a: begin ----";
  const END = "// ---- v2a: end ----";

  it("equals live-injury-v2m.ts once every marked block is removed", () => {
    const kept: string[] = [];
    let open = false;
    let blocks = 0;
    for (const line of read("live-injury-v2a.ts")) {
      if (line.trim() === BEGIN) {
        expect(open).toBe(false);
        open = true;
        blocks += 1;
        continue;
      }
      if (line.trim() === END) {
        expect(open).toBe(true);
        open = false;
        continue;
      }
      if (!open) kept.push(line);
    }
    expect(open).toBe(false);
    expect(blocks).toBe(6);
    expect(kept).toEqual(read("live-injury-v2m.ts"));
  });

  it("no marker text appears outside a marker line", () => {
    const stray = read("live-injury-v2a.ts").filter((line) => /v2a: (begin|end)/.test(line) && line.trim() !== BEGIN && line.trim() !== END);
    expect(stray).toEqual([]);
  });
});

describe("the live seal path", () => {
  const tracker = bookWith(PLAYERS);
  const report = point([
    ["star", "A"],
    ["wing", "Q"],
    ["bench", "P"],
    ["edge-top", "O"],
    ["edge-mid", "D"],
  ]);
  const nameOf = (id: string) => `Player ${id}`;
  const v2mShaped: liveV2a.InjuryModel = { ...V2M_MODEL };

  it("without the banded table, absenceDetail and the hash are v2m's", () => {
    expect(liveV2a.absenceDetail(report, HOME, tracker, v2mShaped, nameOf)).toEqual(liveV2m.absenceDetail(report, HOME, tracker, V2M_MODEL, nameOf));
    expect(liveV2a.injuryModelHash(v2mShaped)).toBe(liveV2m.injuryModelHash(V2M_MODEL));
    expect(liveV2a.injuryModelHash(V2A_MODEL)).not.toBe(liveV2m.injuryModelHash(V2M_MODEL));
  });

  it("with it, each driver is beta x banded weight x lost value and the absence is expectedAbsenceV2a", () => {
    const detail = liveV2a.absenceDetail(report, HOME, tracker, V2A_MODEL, nameOf);
    expect(detail.absence).toBe(expectedAbsenceV2a(report, HOME, tracker.book, T, INJURY_STATUS_TABLE, V2M_INJURY_PARAMS));
    for (const driver of detail.drivers) {
      const minutes = v2m.expectedMinutesOf(tracker.book, driver.athleteId, V2M_INJURY_PARAMS);
      const weight = statusWeightV2a(driver.status as StatusCode, minutes, T, INJURY_STATUS_TABLE);
      expect(driver.points).toBe(V2M_INJURY_PARAMS.beta * (weight * v2m.lostValue(tracker.book, driver.athleteId, V2M_INJURY_PARAMS)));
      expect(driver.name).toBe(nameOf(driver.athleteId));
    }
    expect(detail.drivers.map((driver) => driver.athleteId)).toEqual(
      [...detail.drivers].sort((a, b) => b.points - a.points).map((driver) => driver.athleteId),
    );
    // Only the weights differ from v2m: the same players, the same lost values.
    const theirs = liveV2m.absenceDetail(report, HOME, tracker, V2M_MODEL, nameOf);
    expect(new Set(detail.drivers.map((driver) => driver.athleteId))).toEqual(new Set(theirs.drivers.map((driver) => driver.athleteId)));
    const star = (rows: typeof detail.drivers) => rows.find((driver) => driver.athleteId === "star")?.points as number;
    expect(star(detail.drivers) / star(theirs.drivers)).toBeCloseTo(T.banded.A[2] / INJURY_STATUS_TABLE.A, 12);
  });

  it("an unexpected listing on a report stops the test run", () => {
    const bad: v2m.ReportPoint = { ...report, rows: [...report.rows, { teamId: HOME, athleteId: "star", status: "Z" as StatusCode, reason: "" }] };
    expect(() => liveV2a.absenceDetail(bad, HOME, tracker, V2A_MODEL, nameOf)).toThrow(/v2a: unexpected listing/);
  });
});
