// Pins the frozen constants of candidate `live-2026.27-v2c` (docs/live/registration-v2c.md) to the values
// registered and to protocol A's research record (docs/live/research/2026-11-30-gap-run/research.json).

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { LIVE_MODEL_VERSION } from "@/lib/season/params";
import {
  V2C_BASE_MODEL_VERSION,
  V2C_FIRST_ET_DATE,
  V2C_K,
  V2C_MODEL_VERSION,
  V2C_READING_GAMES,
} from "@/lib/season/params-v2c";

const research = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "docs/live/research/2026-11-30-gap-run/research.json"), "utf-8"),
);

describe("v2c constants", () => {
  it("are the registered values", () => {
    expect(V2C_MODEL_VERSION).toBe("live-2026.27-v2c");
    expect(V2C_BASE_MODEL_VERSION).toBe("live-2026.27-v2");
    expect(V2C_BASE_MODEL_VERSION).toBe(LIVE_MODEL_VERSION);
    expect(V2C_K).toBe(0.85);
    expect(V2C_FIRST_ET_DATE).toBe("2026-12-02");
    expect(V2C_READING_GAMES).toBe(500);
  });

  it("takes k by protocol A's rule: the primary estimate rounded to two decimals", () => {
    const primary = research.A1.primary;
    expect(primary.games).toBe(3690);
    expect(Number(primary.kExact.toFixed(2))).toBe(V2C_K);
    expect(research.A1.rule.kReg).toBe(V2C_K);
    expect(primary.upper).toBeLessThan(1);
  });
});
