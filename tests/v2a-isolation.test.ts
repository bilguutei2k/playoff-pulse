// v2a (docs/live/registration-v2a.md) changes nothing of v2's or v2m's: its modules import only
// pure modules and v2m's engine, no frozen file imports them, the frozen files keep the hashes
// v2m's registration recorded, and the development check reads season data only through v4's
// dev-data.ts and the committed research output.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf-8");
const importsOf = (file: string) => [...read(file).matchAll(/^import\s[^;]*?from\s+"([^"]+)";/gm)].map((match) => match[1]);
const sha256 = (file: string) => createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex");

/** What each v2a module may import. */
const ALLOWED: Record<string, string[]> = {
  "src/lib/season/injury-model-v2a.ts": ["@/lib/season/availability", "@/lib/season/injury-model-v2m"],
  "src/lib/season/params-v2a.ts": ["@/lib/season/injury-model-v2a"],
  "src/lib/season/params-v2a-live.ts": [
    "@/lib/season/live-injury-v2a",
    "@/lib/season/params",
    "@/lib/season/params-v2a",
    "@/lib/season/params-v2m",
  ],
  // live-injury-v2m.ts's own imports, plus v2a's engine layer.
  "src/lib/season/live-injury-v2a.ts": [...new Set([...importsOf("src/lib/season/live-injury-v2m.ts"), "@/lib/season/injury-model-v2a"])],
};

describe("v2a's modules", () => {
  it.each(Object.keys(ALLOWED))("%s imports only what it may", (file) => {
    expect(importsOf(file).filter((specifier) => !ALLOWED[file].includes(specifier))).toEqual([]);
  });

  it("no v2, v2m, v4 or v5 module imports a v2a module", () => {
    const v2aModule = /(injury-model-v2a|live-injury-v2a|params-v2a)/;
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        const rel = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(rel);
        else if (/\.(ts|tsx|mjs)$/.test(entry.name) && !/v2a/.test(entry.name) && importsOf(rel).some((specifier) => v2aModule.test(specifier))) offenders.push(rel);
      }
    };
    walk("src");
    walk("scripts");
    expect(offenders).toEqual([]);
  });

  it("v2m's registered files and the files they rely on keep the hashes recorded at v2m's registration", () => {
    const section = read("docs/live/registration-v2m.md").split("## File hashes at registration (sha256)")[1].split("\n## ")[0];
    const listed = [...section.matchAll(/^- `([^`]+)`: `([0-9a-f]{64})`/gm)]
      .map((match) => [match[1], match[2]] as const)
      .filter(([file]) => file.startsWith("src/") || file.startsWith("scripts/") || file.startsWith("tests/") || file.startsWith("docs/"));
    expect(listed.length).toBeGreaterThanOrEqual(20);
    for (const [file, hash] of listed) expect([file, sha256(file)]).toEqual([file, hash]);
  });

  it("v2m's live copy is untouched by v2a (it stays live-injury.ts plus its own block)", () => {
    expect(read("src/lib/season/live-injury-v2m.ts")).not.toMatch(/v2a/);
    expect(read("src/lib/season/params-v2m-live.ts")).not.toMatch(/v2a/);
  });
});

describe("v2a's development check (scripts/live/evaluate-v2a.ts)", () => {
  const file = "scripts/live/evaluate-v2a.ts";
  const source = read(file);

  it("imports only the open-season loaders, pure modules and the shipped v2a/v2m code", () => {
    const allowed = new Set([
      "node:child_process",
      "node:crypto",
      "node:fs",
      "node:path",
      "../../src/lib/season/availability",
      "../../src/lib/season/injury-model-v2a",
      "../../src/lib/season/injury-model-v2m",
      "../../src/lib/season/live-injury-v2a",
      "../../src/lib/season/live-injury-v2m",
      "../../src/lib/season/math",
      "../../src/lib/season/params",
      "../../src/lib/season/params-v2a",
      "../../src/lib/season/params-v2m",
      "../../src/lib/season/ratings",
      "../../src/lib/season/types",
      "./eval-metrics",
      "./v4/dev-data",
      "./v4/engine-run",
    ]);
    const imports = importsOf(file);
    expect(imports.length).toBeGreaterThan(10);
    expect(imports.filter((specifier) => !allowed.has(specifier))).toEqual([]);
  });

  it("reads seasons only through devGames(2005, 2024) and the report seasons, and files only through readResearch", () => {
    expect(source).toMatch(/devGames\(2005, 2024\)/);
    expect(source).toMatch(/devStoredBoxLookup\(\[2021, \.\.\.REPORT_SEASONS\]\)/);
    expect(source).toMatch(/devAvailability\(REPORT_SEASONS\)/);
    expect([...source.matchAll(/dev(Games|StoredBoxLookup|Availability|SeasonGames|StoredBoxScores)\(/g)]).toHaveLength(3);
    expect(source).not.toMatch(/data\/season|data\/live|boxscores\/|game-store|availability-store|live-availability|season-files|warm-state/);
    // One read, inside readResearch, which checks the file's SHA-256 before returning it.
    expect([...source.matchAll(/readFileSync/g)]).toHaveLength(1);
    expect(source).toMatch(/function readResearch[\s\S]*?readFileSync\(path\.join\(RESEARCH, file\)\)[\s\S]*?if \(actual !== sha256\) throw/);
  });

  it("refuses to run once its record exists, and smoke output stays outside docs/", () => {
    expect(source).toContain('if (fs.existsSync(TARGET)) throw new Error("docs/live/evaluation-v2a-stage-a.json exists');
    expect(source).toContain('throw new Error("Smoke output must be outside docs/.")');
    expect(source).toContain('if (gate === smoke) throw new Error("Pass exactly one of --gate or --smoke <file>.");');
  });

  it("the research files it checks are the committed ones", () => {
    const pinned = [...source.matchAll(/file: "([^"]+)", sha256: "([0-9a-f]{64})"/g)].map((match) => [match[1], match[2]]);
    expect(pinned).toHaveLength(3);
    for (const [name, hash] of pinned) expect(sha256(path.join("docs/live/research/2026-12-13-review", name))).toBe(hash);
  });
});
