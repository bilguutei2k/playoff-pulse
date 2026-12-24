// The Elo scale, Classic Elo and the past teams are display only. Nothing that makes, seals, scores
// or publishes a forecast may read them, and they may not read the live data, the ledger or a clock.
// The scripts that build Classic Elo's starting ratings and the past teams pass through test
// seasons, so they may not score.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.join(__dirname, "..");
const ELO = path.join(ROOT, "src", "lib", "elo");
/** The one module of the live job's that the scripts may use: the stored seasons' box scores and injury reports. */
const STORED_SEASONS = path.join(ROOT, "scripts", "live", "availability-store");
/** The view modules built on it: as unwelcome in the engines as the scale itself. */
const RATINGS_VIEW = ["ratings", "ratings-copy", "rating-format", "past-teams", "front-page", "front-copy", "front-sum", "charts/skyline"].map((name) => path.join(ROOT, "src", "lib", "view", name));

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx|mjs|js)$/.test(name) ? [full] : [];
  });
}

/** Every module specifier in import and export-from statements, dynamic imports and require calls. */
function specifiers(text: string): string[] {
  const patterns = [/\bfrom\s+["']([^"']+)["']/g, /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g, /\bimport\s+["']([^"']+)["']/g, /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g];
  return patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match[1]));
}

function resolved(file: string, specifier: string): string | null {
  if (specifier.startsWith("@/")) return path.join(ROOT, "src", specifier.slice(2));
  return specifier.startsWith(".") ? path.resolve(path.dirname(file), specifier) : null;
}

const inside = (target: string | null, directory: string) => target !== null && (target === directory || target.startsWith(directory + path.sep));
const readsElo = (file: string, specifier: string) => {
  const target = resolved(file, specifier);
  return inside(target, ELO) || RATINGS_VIEW.some((view) => target?.replace(/\.tsx?$/, "") === view);
};

describe("the Elo scale is display only", () => {
  it("no engine, job or adapter reads it", () => {
    const offenders: string[] = [];
    for (const directory of ["src/lib/season", "src/lib/model", "src/lib/score", "src/lib/live-data", "src/lib/rankings", "scripts/live"]) {
      const files = sourceFiles(path.join(ROOT, directory));
      expect(files.length, directory).toBeGreaterThan(0);
      for (const file of files) {
        for (const specifier of specifiers(readFileSync(file, "utf8"))) {
          if (readsElo(file, specifier)) offenders.push(`${path.relative(ROOT, file)} → ${specifier}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("the scan catches alias, relative, dynamic and view imports", () => {
    const file = path.join(ROOT, "src", "lib", "season", "x.ts");
    const reads = (text: string) => specifiers(text).some((specifier) => readsElo(file, specifier));
    expect(reads('import { toElo } from "@/lib/elo/scale";')).toBe(true);
    expect(reads('export * from "../elo/scale";')).toBe(true);
    expect(reads('const m = await import("../elo/scale");')).toBe(true);
    expect(reads('import { formatElo } from "@/lib/view/rating-format";')).toBe(true);
    expect(reads('import { ratingRanks } from "@/lib/view/teams";')).toBe(false);
    expect(reads('import type { LiveState } from "./types";')).toBe(false);
  });

  it("the scripts behind Classic Elo and the past teams read no live data and score nothing", () => {
    const files = sourceFiles(path.join(ROOT, "scripts", "elo"));
    expect(files.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      const name = path.relative(ROOT, file);
      for (const specifier of specifiers(text)) {
        const target = resolved(file, specifier);
        if (target === STORED_SEASONS) continue;
        if (["src/lib/live-data", "scripts/live", "data/live"].some((directory) => inside(target, path.join(ROOT, directory)))) offenders.push(`${name} → ${specifier}`);
      }
      for (const pattern of [/data["', ]+live\b/, /\bbrier\b/i, /\blogLoss\b/i, /\bledger\b/i, /\bclassicExpected\b/, /\bfetch\s*\(/]) {
        if (pattern.test(text)) offenders.push(`${name}: ${pattern}`);
      }
    }
    // The module they share with the job reads data/season only, and brings nothing live along.
    const store = readFileSync(`${STORED_SEASONS}.ts`, "utf8");
    expect(store).not.toMatch(/"live"|data\/live|\bfetch\s*\(/);
    expect(specifiers(store).every((specifier) => /^(node:|\.\.\/\.\.\/src\/lib\/season\/)/.test(specifier))).toBe(true);
    expect(offenders).toEqual([]);
  });

  it("it reads no live data, file, network, clock or randomness, and knows nothing of scoring", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(ELO)) {
      const text = readFileSync(file, "utf8");
      const name = path.relative(ROOT, file);
      for (const specifier of specifiers(text)) {
        if (inside(resolved(file, specifier), path.join(ROOT, "src", "lib", "live-data"))) offenders.push(`${name} → ${specifier}`);
        if (/^(node:)?(fs|path|http|https|net|child_process)(\/|$)/.test(specifier)) offenders.push(`${name} → ${specifier}`);
      }
      for (const pattern of [/\bfetch\s*\(/, /\bDate\.now\b/, /\bnew Date\s*\(\s*\)/, /\bMath\.random\b/, /\bbrier\b/i, /\blogLoss\b/i, /\bledger\b/i]) {
        if (pattern.test(text)) offenders.push(`${name}: ${pattern}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
