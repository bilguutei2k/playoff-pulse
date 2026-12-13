// v2a's frozen constants and banded table (src/lib/season/params-v2a.ts) pinned to the
// registration's blocks (docs/live/registration-v2a.md), to the counts behind each rate, and to the
// committed research output they were copied from.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_PARAMS } from "@/lib/season/params";
import {
  V2A_ABANDON_DAYS,
  V2A_FIRST_ET_DATE,
  V2A_LAST_ET_DATE,
  V2A_MODEL_VERSION,
  V2A_SEED,
  V2A_STAGE_B_GAMES,
  V2A_STATUS_TABLE,
} from "@/lib/season/params-v2a";
import { V2A_MODEL } from "@/lib/season/params-v2a-live";
import { V2M_INJURY_PARAMS } from "@/lib/season/params-v2m";
import { V2M_MODEL } from "@/lib/season/params-v2m-live";

const registration = fs.readFileSync(path.join(process.cwd(), "docs/live/registration-v2a.md"), "utf-8");
const blockOf = (name: string) => registration.match(new RegExp("```" + name + "\\n([\\s\\S]*?)```"))?.[1].trim().split("\n") ?? null;
const BANDS = ["<15", "15-24", ">=24"] as const;

describe("v2a parameters", () => {
  it("match the registration's constants block, every key", () => {
    const block = blockOf("v2a-constants");
    expect(block).not.toBeNull();
    const registered = Object.fromEntries((block ?? []).map((line) => [line.slice(0, line.indexOf(" ")), line.slice(line.indexOf(" ") + 1)]));
    expect(registered).toEqual({
      version: V2A_MODEL_VERSION,
      firstEtDate: V2A_FIRST_ET_DATE,
      lastEtDate: V2A_LAST_ET_DATE,
      stageBGames: String(V2A_STAGE_B_GAMES),
      abandonDays: String(V2A_ABANDON_DAYS),
      seed: V2A_SEED,
      bandEdges: V2A_STATUS_TABLE.edges.join("|"),
    });
    expect(V2A_MODEL_VERSION).toBe("live-2026.27-v2a");
    expect(V2A_SEED).toBe("20261213");
    expect(V2A_STATUS_TABLE.edges).toEqual([15, 24]);
  });

  it("every table value equals the registration's table block, at full precision", () => {
    const block = blockOf("v2a-table");
    expect(block).not.toBeNull();
    const rows = (block ?? []).map((line) => line.split(/\s+/));
    expect(rows).toHaveLength(11);
    const ours: string[][] = [];
    for (const status of ["Q", "P", "A"] as const) {
      BANDS.forEach((band, index) => ours.push([status, band, String(V2A_STATUS_TABLE.banded[status][index])]));
    }
    ours.push(["O", "all", String(V2A_STATUS_TABLE.unbanded.O)], ["D", "all", String(V2A_STATUS_TABLE.unbanded.D)]);
    expect(rows.map((row) => [row[0], row[1], row[4]])).toEqual(ours);
    // Each registered weight is its cell's count ratio, P and A pooled below 24 minutes.
    const cell = (status: string, band: string) => {
      const row = rows.find((entry) => entry[0] === status && entry[1] === band) as string[];
      return { n: Number(row[2]), absent: Number(row[3]), weight: Number(row[4]) };
    };
    for (const band of BANDS) {
      const q = cell("Q", band);
      expect(q.weight).toBe(q.absent / q.n);
    }
    for (const band of ["<15", "15-24"]) {
      const p = cell("P", band);
      const a = cell("A", band);
      expect(p.weight).toBe((p.absent + a.absent) / (p.n + a.n));
      expect(a.weight).toBe(p.weight);
    }
    for (const status of ["P", "A"]) {
      const top = cell(status, ">=24");
      expect(top.weight).toBe(top.absent / top.n);
    }
    // O and D are v2m's weights, with no counts in the block.
    for (const status of ["O", "D"] as const) {
      const row = rows.find((entry) => entry[0] === status) as string[];
      expect([row[2], row[3], Number(row[4])]).toEqual(["-", "-", INJURY_STATUS_TABLE[status]]);
    }
  });

  it("Q, P and A equal the committed research output they were copied from; O and D are v2m's", () => {
    const results = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "docs/live/research/2026-12-13-review/research/d3/results.json"), "utf-8"),
    );
    const table = results.finalBandedTableAllThreeSeasons.byV2mMinutes.table;
    for (const status of ["Q", "P", "A"] as const) {
      BANDS.forEach((band, index) => expect(V2A_STATUS_TABLE.banded[status][index]).toBe(table[status][band]));
    }
    expect(V2A_STATUS_TABLE.unbanded.O).toBe(INJURY_STATUS_TABLE.O);
    expect(V2A_STATUS_TABLE.unbanded.D).toBe(INJURY_STATUS_TABLE.D);
    expect(V2M_MODEL.statusTable).toBe(INJURY_STATUS_TABLE);
    // The research's refit of O and D, not used, is within 0.00005 of v2m's.
    expect(Math.abs(results.inSampleUnbanded.table.O - INJURY_STATUS_TABLE.O)).toBeLessThan(0.00005);
    expect(Math.abs(results.inSampleUnbanded.table.D - INJURY_STATUS_TABLE.D)).toBeLessThan(0.00005);
    // The rounded values in the brief and the ruling.
    expect(V2A_STATUS_TABLE.banded.Q.map((value) => value.toFixed(3))).toEqual(["0.756", "0.503", "0.384"]);
    expect(V2A_STATUS_TABLE.banded.P.map((value) => value.toFixed(3))).toEqual(["0.523", "0.135", "0.034"]);
    expect(V2A_STATUS_TABLE.banded.A.map((value) => value.toFixed(3))).toEqual(["0.523", "0.135", "0.013"]);
    expect(V2A_STATUS_TABLE.unbanded.O.toFixed(3)).toBe("0.999");
    expect(V2A_STATUS_TABLE.unbanded.D.toFixed(3)).toBe("0.983");
  });

  it("never let absence rise as the status improves, in any band", () => {
    for (let band = 0; band < 3; band += 1) {
      const { Q, P, A } = V2A_STATUS_TABLE.banded;
      expect(Q[band]).toBeGreaterThanOrEqual(P[band]);
      expect(P[band]).toBeGreaterThanOrEqual(A[band]);
      expect(V2A_STATUS_TABLE.unbanded.D).toBeGreaterThanOrEqual(Q[band]);
    }
    expect(V2A_STATUS_TABLE.unbanded.O).toBeGreaterThanOrEqual(V2A_STATUS_TABLE.unbanded.D);
  });

  it("are frozen, all the way down", () => {
    expect(Object.isFrozen(V2A_STATUS_TABLE)).toBe(true);
    expect(Object.isFrozen(V2A_STATUS_TABLE.edges)).toBe(true);
    expect(Object.isFrozen(V2A_STATUS_TABLE.unbanded)).toBe(true);
    expect(Object.isFrozen(V2A_STATUS_TABLE.banded)).toBe(true);
    for (const status of ["Q", "P", "A"] as const) expect(Object.isFrozen(V2A_STATUS_TABLE.banded[status])).toBe(true);
    expect(Object.isFrozen(V2A_MODEL)).toBe(true);
  });

  it("the live model is v2m's with the banded table added and nothing else", () => {
    expect(V2A_MODEL.params).toBe(LIVE_PARAMS);
    expect(V2A_MODEL.injury).toBe(V2M_INJURY_PARAMS);
    expect(V2A_MODEL.statusTable).toBe(INJURY_STATUS_TABLE);
    expect(V2A_MODEL.survival).toBe(INJURY_SURVIVAL);
    expect(V2A_MODEL.statusBands).toBe(V2A_STATUS_TABLE);
    expect(V2A_FIRST_ET_DATE > "2026-12-13").toBe(true);
  });
});
