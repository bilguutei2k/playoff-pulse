// Shared helpers for the 548 review research batch (D3, D4, D5), 2026-12-13.
// Run every script from the research worktree (cwd), e.g.
//   cd <worktree> && corepack pnpm exec tsx /Users/bilguutei/dev/548-review-research/scripts/<name>.ts
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import type { ScoreGame } from "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5/src/lib/score/types";

export const WT = "/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-24bdf148-5963206df1ebb2b5";
export const OUT = "/Users/bilguutei/dev/548-review-research";
/** Built score games, read only. */
export const SCORE_GAMES_DIR = "/Users/bilguutei/dev/548-score/data/historical/raw/score/games";

/** The last season any research script may read: 2023-24. 2024-25, 2025-26 and 2026-27 are refused. */
export const LAST_OPEN = 2024;
export function assertOpenSeason(season: number): void {
  if (!Number.isInteger(season) || season > LAST_OPEN) throw new Error(`research: season ${season} is closed (only seasons up to 2023-24 may be read).`);
}

/** Loader of built score games for one season, read only, refusing closed seasons. */
export function scoreGameLoader(season: number): ScoreGame[] {
  assertOpenSeason(season);
  const file = path.join(SCORE_GAMES_DIR, `${season}.json.gz`);
  if (!fs.existsSync(file)) return [];
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf-8")) as ScoreGame[];
}

export function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf-8");
}

export function writeCsv(file: string, header: string[], rows: Array<Array<string | number | null>>): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const cell = (v: string | number | null) => (v === null ? "" : typeof v === "number" ? String(v) : /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  fs.writeFileSync(file, [header.join(","), ...rows.map((r) => r.map(cell).join(","))].join("\n") + "\n", "utf-8");
}

/** Dense linear algebra for the small regressions. */
export function invert(matrix: number[][]): number[][] | null {
  const k = matrix.length;
  const a = matrix.map((row, i) => [...row, ...Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < k; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < k; row += 1) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-14) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const head = a[col][col];
    for (let j = 0; j < 2 * k; j += 1) a[col][j] /= head;
    for (let row = 0; row < k; row += 1) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = 0; j < 2 * k; j += 1) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row) => row.slice(k));
}

/**
 * Weighted least squares with cluster-robust (CR1) standard errors.
 * xs rows must include an intercept column if wanted. weights default to 1.
 * CR1: V = (G/(G-1)) ((n-1)/(n-k)) (X'WX)^-1 [Σ_g (X_g'W_g e_g)(...)'] (X'WX)^-1.
 */
export function wlsClustered(xs: number[][], ys: number[], clusters: string[], weights?: number[]) {
  const n = ys.length;
  const k = xs[0]?.length ?? 0;
  if (n <= k) return null;
  const w = weights ?? new Array<number>(n).fill(1);
  const xtx = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty = new Array<number>(k).fill(0);
  for (let i = 0; i < n; i += 1) {
    for (let a = 0; a < k; a += 1) {
      xty[a] += w[i] * xs[i][a] * ys[i];
      for (let b = 0; b < k; b += 1) xtx[a][b] += w[i] * xs[i][a] * xs[i][b];
    }
  }
  const inv = invert(xtx);
  if (!inv) return null;
  const coef = inv.map((row) => row.reduce((s, v, b) => s + v * xty[b], 0));
  const scores = new Map<string, number[]>();
  let sse = 0;
  let sst = 0;
  const ybar = ys.reduce((s, y, i) => s + w[i] * y, 0) / w.reduce((s, v) => s + v, 0);
  for (let i = 0; i < n; i += 1) {
    const e = ys[i] - xs[i].reduce((s, v, a) => s + v * coef[a], 0);
    sse += w[i] * e * e;
    sst += w[i] * (ys[i] - ybar) ** 2;
    const g = scores.get(clusters[i]) ?? new Array<number>(k).fill(0);
    for (let a = 0; a < k; a += 1) g[a] += w[i] * xs[i][a] * e;
    scores.set(clusters[i], g);
  }
  const G = scores.size;
  const meat = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (const g of scores.values()) for (let a = 0; a < k; a += 1) for (let b = 0; b < k; b += 1) meat[a][b] += g[a] * g[b];
  const scale = (G / (G - 1)) * ((n - 1) / (n - k));
  const cov = inv.map((_, a) => inv.map((__, c) => {
    let v = 0;
    for (let b = 0; b < k; b += 1) for (let d = 0; d < k; d += 1) v += inv[a][b] * meat[b][d] * inv[d][c];
    return v * scale;
  }));
  return { coef, se: cov.map((row, a) => Math.sqrt(Math.max(0, row[a]))), cov, n, clusters: G, r2: 1 - sse / sst };
}

export const r = (x: number, d = 6) => Number(x.toFixed(d));
