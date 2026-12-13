// Pins the frozen constants of candidate `live-2026.27-v2c` (docs/live/registration-v2c.md) to the values
// registered and to protocol A's research record (docs/live/research/2026-11-30-gap-run/research.json).

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import {
  V2C_ABANDON_DAYS,
  V2C_BASE_MODEL_VERSION,
  V2C_FIRST_ET_DATE,
  V2C_K,
  V2C_LAST_ET_DATE,
  V2C_LEDGER_ET_DATES,
  V2C_MODEL_VERSION,
  V2C_READING_GAMES,
} from "@/lib/season/params-v2c";

const research = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "docs/live/research/2026-11-30-gap-run/research.json"), "utf-8"),
);

describe("v2c constants", () => {
  it("are the registered values", () => {
    expect(V2C_MODEL_VERSION).toBe("live-2026.27-v2c");
    // v2 by name, never "whichever version is published": see params-v2c.ts.
    expect(V2C_BASE_MODEL_VERSION).toBe("live-2026.27-v2");
    expect(V2C_K).toBe(0.85);
    expect(V2C_FIRST_ET_DATE).toBe("2026-12-02");
    expect(V2C_READING_GAMES).toBe(500);
    expect(V2C_LAST_ET_DATE).toBe("2027-04-11");
    expect(V2C_ABANDON_DAYS).toBe(7);
    expect(V2C_LEDGER_ET_DATES).toEqual({ first: "2026-10-01", last: "2027-06-30" });
  });

  it("takes k by protocol A's rule: the primary estimate rounded to two decimals", () => {
    const primary = research.A1.primary;
    expect(primary.games).toBe(3690);
    expect(Number(primary.kExact.toFixed(2))).toBe(V2C_K);
    expect(research.A1.rule.kReg).toBe(V2C_K);
    expect(primary.upper).toBeLessThan(1);
  });
});
