// v2m: the development check cannot reach a closed season (2024-25, 2025-26), and before the
// registered run it cannot compute a rules-on v2m forecast (decisions.md, sections 3 and 4).

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { assertOpen, devAvailability, devGames, devSeasonGames, devStoredBoxLookup, devStoredBoxScores } from "../scripts/live/v4/dev-data";

const gateFile = path.join(process.cwd(), "scripts/live/evaluate-v2m.ts");
const source = fs.readFileSync(gateFile, "utf-8");
const imports = [...source.matchAll(/^import\s[^;]*?from\s+"([^"]+)";/gms)].map((match) => match[1]);

/** Everything the gate script may import. Season data arrives only through v4's dev-data.ts. */
const ALLOWED_IMPORTS = new Set([
  "node:child_process",
  "node:fs",
  "node:path",
  "../../src/lib/season/injury-model",
  "../../src/lib/season/injury-model-v2m",
  "../../src/lib/season/params",
  "../../src/lib/season/params-v2m",
  "../../src/lib/season/ratings",
  "../../src/lib/season/simulate",
  "../../src/lib/season/teams",
  "../../src/lib/season/types",
  "./eval-metrics",
  "./v4/dev-data",
  "./v4/engine-run",
  "./v4/references",
]);

describe("v2m data isolation", () => {
  it("dev-data refuses the closed seasons", () => {
    for (const season of [2025, 2026, 2027]) {
      expect(() => assertOpen(season)).toThrow(/closed/);
      expect(() => devSeasonGames(season)).toThrow(/closed/);
      expect(() => devGames(2005, season)).toThrow(/closed/);
      expect(() => devAvailability([season])).toThrow(/closed/);
      expect(() => devStoredBoxScores(season)).toThrow(/closed/);
      expect(() => devStoredBoxLookup([2021, season])).toThrow(/closed/);
    }
    expect(() => assertOpen(2024)).not.toThrow();
  });

  it("the gate script imports only the open-season loaders and pure modules", () => {
    expect(imports.length).toBeGreaterThan(10);
    expect(imports.filter((specifier) => !ALLOWED_IMPORTS.has(specifier))).toEqual([]);
    expect(source).not.toMatch(/data\/season|data\/live|readFileSync|boxscores\/|game-store|availability-store|live-availability|season-files|warm-state/);
  });

  it("the gate script reads every season through devGames(2005, 2024) and the report seasons", () => {
    expect(source).toMatch(/devGames\(2005, 2024\)/);
    expect(source).toMatch(/devStoredBoxLookup\(\[2021, \.\.\.REPORT_SEASONS\]\)/);
    expect(source).toMatch(/devAvailability\(REPORT_SEASONS\)/);
    expect([...source.matchAll(/dev(Games|StoredBoxLookup|Availability|SeasonGames|StoredBoxScores)\(/g)]).toHaveLength(3);
  });

  it("the rules-on parameters are reachable only in gate mode", () => {
    const uses = [...source.matchAll(/V2M_INJURY_PARAMS/g)];
    // The import, and the one selection below.
    expect(uses).toHaveLength(2);
    expect(source).toContain("const V2M = smoke ? V2M_RULES_OFF_PARAMS : V2M_INJURY_PARAMS;");
    expect(source).toContain('if (gate === smoke) throw new Error("Pass exactly one of --gate or --smoke <file>.");');
    // The arm's engine is only ever given V2M (or the rules-off set for R2).
    const armCalls = [...source.matchAll(/(runArm|seasonAt)\("v2m", ([A-Z0-9_]+)/g)].map((match) => match[2]);
    expect(new Set(armCalls)).toEqual(new Set(["V2M", "V2M_RULES_OFF_PARAMS"]));
  });

  it("the gate script refuses to run once its record exists, and smoke output stays outside docs/", () => {
    expect(source).toContain('if (fs.existsSync(TARGET)) throw new Error("docs/live/evaluation-v2m-stage-a.json exists');
    expect(source).toContain('throw new Error("Smoke output must be outside docs/.")');
  });
});
