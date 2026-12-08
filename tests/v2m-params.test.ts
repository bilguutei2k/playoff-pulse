// v2m's frozen constants (src/lib/season/params-v2m.ts) pinned to the registration's constants
// block (docs/live/registration-v2m.md), and v2's parameters taken unchanged.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { INJURY_PARAMS } from "@/lib/season/params";
import {
  V2M_ABANDON_DAYS,
  V2M_FIRST_ET_DATE,
  V2M_INJURY_PARAMS,
  V2M_LAST_ET_DATE,
  V2M_MINUTES,
  V2M_MODEL_VERSION,
  V2M_RULES_OFF,
  V2M_RULES_OFF_PARAMS,
  V2M_SEED,
  V2M_STAGE_B_GAMES,
} from "@/lib/season/params-v2m";

const registration = fs.readFileSync(path.join(process.cwd(), "docs/live/registration-v2m.md"), "utf-8");
const block = registration.match(/```v2m-constants\n([\s\S]*?)```/);
const registered = new Map(
  (block?.[1] ?? "")
    .trim()
    .split("\n")
    .map((line) => {
      const at = line.indexOf(" ");
      return [line.slice(0, at), line.slice(at + 1)] as const;
    }),
);

describe("v2m parameters", () => {
  it("match the registration's constants block, every key", () => {
    expect(block).not.toBeNull();
    const ours = {
      version: V2M_MODEL_VERSION,
      halfLife: String(V2M_MINUTES.halfLife),
      fullMargin: String(V2M_MINUTES.fullMargin),
      floorMargin: String(V2M_MINUTES.floorMargin),
      floorWeight: String(V2M_MINUTES.floorWeight),
      shortShare: String(V2M_MINUTES.shortShare),
      shortMinExpected: String(V2M_MINUTES.shortMinExpected),
      shortMinGames: String(V2M_MINUTES.shortMinGames),
      excludedReasons: V2M_MINUTES.excludedReasons.join("|"),
      firstEtDate: V2M_FIRST_ET_DATE,
      lastEtDate: V2M_LAST_ET_DATE,
      stageBGames: String(V2M_STAGE_B_GAMES),
      abandonDays: String(V2M_ABANDON_DAYS),
      seed: V2M_SEED,
    };
    expect(Object.fromEntries(registered)).toEqual(ours);
  });

  it("are decisions.md's numbers (section 1.6)", () => {
    expect(V2M_MODEL_VERSION).toBe("live-2026.27-v2m");
    expect(V2M_MINUTES).toEqual({
      halfLife: 5,
      fullMargin: 15,
      floorMargin: 25,
      floorWeight: 0.2,
      shortShare: 0.7,
      shortMinExpected: 20,
      shortMinGames: 3,
      excludedReasons: ["g league", "coach"],
    });
    expect(V2M_SEED).toBe("20261208");
    expect(V2M_FIRST_ET_DATE > "2026-12-08").toBe(true);
  });

  it("take every v2 injury parameter unchanged", () => {
    const { minutes, ...rest } = V2M_INJURY_PARAMS;
    expect(rest).toEqual(INJURY_PARAMS);
    expect(minutes).toBe(V2M_MINUTES);
    expect(INJURY_PARAMS).toEqual({ beta: 0.4, gRep: 0.2, k: 1000, lG: 1000, lM: 3 });
  });

  it("switch every rule off in the rules-off set", () => {
    expect(V2M_RULES_OFF.halfLife).toBe(INJURY_PARAMS.lM);
    expect(V2M_RULES_OFF.fullMargin).toBe(Number.POSITIVE_INFINITY);
    expect(V2M_RULES_OFF.floorWeight).toBe(1);
    expect(V2M_RULES_OFF.shortShare).toBe(0);
    const { minutes, ...rest } = V2M_RULES_OFF_PARAMS;
    expect(rest).toEqual(INJURY_PARAMS);
    expect(minutes).toBe(V2M_RULES_OFF);
  });

  it("are frozen", () => {
    expect(Object.isFrozen(V2M_MINUTES)).toBe(true);
    expect(Object.isFrozen(V2M_MINUTES.excludedReasons)).toBe(true);
    expect(Object.isFrozen(V2M_INJURY_PARAMS)).toBe(true);
    expect(Object.isFrozen(V2M_RULES_OFF)).toBe(true);
  });
});
