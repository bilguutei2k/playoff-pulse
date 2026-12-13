// The live readout of candidate `live-2026.27-v2c` (docs/live/registration-v2c.md, "The live readout"),
// computed from v2's sealed ledger rows only. Pure: no clock, files or network.
//
// Counted games: in the order of the tip stored in the scored seal, games with a scored v2 seal (final,
// else reissued, else morning) and a result, on an ET date from V2C_FIRST_ET_DATE to V2C_LAST_ET_DATE (the
// 2026-27 regular season from the first date); the first V2C_READING_GAMES of them. The counted set is
// complete when that many are final and no eligible sealed game that tipped before the last of them is
// still open (it would change which games are first). A sealed game with no result V2C_ABANDON_DAYS after
// its sealed tip, by the ledger's own latest timestamp, is abandoned: never counted, never blocking. If the
// window closes with fewer games, the set is complete with the games there are.
//
// The one reading is formed on the shortest prefix of the append-only ledger whose counted set is
// complete (v2cStanding). Rows appended later can never change it, so it is the same whenever it is
// computed. Before that, numbers are running numbers and carry no word.

import { calibratedProbability, inverseNormalCdf } from "@/lib/season/calibration";
import { clampProbability, normalCdf } from "@/lib/season/math";
import { scoredSeal } from "@/lib/season/live-state";
import { createSeededRandom } from "@/lib/model/random";
import {
  V2C_ABANDON_DAYS,
  V2C_BASE_MODEL_VERSION,
  V2C_FIRST_ET_DATE,
  V2C_K,
  V2C_LAST_ET_DATE,
  V2C_LEDGER_ET_DATES,
  V2C_READING_GAMES,
} from "@/lib/season/params-v2c";
import type { LedgerRow, ResultRow, SealRow } from "@/lib/season/types";

export type V2cGame = {
  gameId: string;
  etDate: string;
  tipUtc: string;
  /** Which of v2's seals the game is scored on, and when it was issued. */
  sealKind: string;
  issuedAt: string;
  /** v2's scored seal. */
  p: number;
  /** v2c: Phi(k * Phi^-1(p)). */
  pc: number;
  homeWon: boolean;
};

export type V2cCount = {
  /** Counted games in tip order, at most `reading` of them. */
  games: V2cGame[];
  /** Eligible sealed games that have no result yet and are not abandoned, tip order. */
  pending: Array<{ gameId: string; tipUtc: string }>;
  /** Pending games that tipped before the last counted game: they hold the reading back. */
  blocking: Array<{ gameId: string; tipUtc: string }>;
  /** Eligible sealed games with no result V2C_ABANDON_DAYS after their sealed tip: never counted. */
  abandoned: Array<{ gameId: string; tipUtc: string }>;
  /** True when the counted set is final. */
  complete: boolean;
  /**
   * Why it is final: "games" (the registered number, nothing blocking) or "season-end" (the window
   * closed, with fewer games, and nothing is still open). Null while it is not.
   */
  completeBy: "games" | "season-end" | null;
  reading: number;
  firstEtDate: string;
  lastEtDate: string;
};

const DAY_MS = 86_400_000;

/** The ledger's own clock: its latest readable timestamp (a seal's issue time, a result's or a miss's record time). */
export function ledgerClock(ledger: readonly LedgerRow[]): number {
  let latest = -Infinity;
  for (const row of ledger) {
    const time = Date.parse(row.type === "seal" ? row.issuedAt : row.recordedAt);
    if (time > latest) latest = time;
  }
  return latest;
}

/** Problems that make a ledger the wrong file for v2c (another season's, or one without v2 rows). */
export function v2cLedgerProblems(ledger: readonly LedgerRow[]): string[] {
  const problems: string[] = [];
  let base = 0;
  let outside = 0;
  for (const row of ledger) {
    if (row.type !== "seal") continue;
    if (row.modelVersion === V2C_BASE_MODEL_VERSION) base += 1;
    if (row.etDate < V2C_LEDGER_ET_DATES.first || row.etDate > V2C_LEDGER_ET_DATES.last) outside += 1;
  }
  if (base === 0) problems.push(`no ${V2C_BASE_MODEL_VERSION} seal row`);
  if (outside > 0) problems.push(`${outside} seal row(s) dated outside ${V2C_LEDGER_ET_DATES.first} to ${V2C_LEDGER_ET_DATES.last} (not the 2026-27 ledger)`);
  return problems;
}

const byTip = (a: { tipUtc: string; gameId: string }, b: { tipUtc: string; gameId: string }) =>
  Date.parse(a.tipUtc) - Date.parse(b.tipUtc) || a.gameId.localeCompare(b.gameId);

export type V2cOptions = { firstEtDate?: string; lastEtDate?: string; reading?: number; k?: number };

export function v2cCountedGames(ledger: readonly LedgerRow[], options: V2cOptions = {}): V2cCount {
  const firstEtDate = options.firstEtDate ?? V2C_FIRST_ET_DATE;
  const lastEtDate = options.lastEtDate ?? V2C_LAST_ET_DATE;
  const reading = options.reading ?? V2C_READING_GAMES;
  const k = options.k ?? V2C_K;
  const seals = new Map<string, SealRow[]>();
  const results = new Map<string, ResultRow>();
  for (const row of ledger) {
    if (row.type === "result") results.set(row.gameId, row);
    if (row.type !== "seal" || row.modelVersion !== V2C_BASE_MODEL_VERSION) continue;
    if (row.etDate < firstEtDate || row.etDate > lastEtDate) continue;
    seals.set(row.gameId, [...(seals.get(row.gameId) ?? []), row]);
  }
  const clock = ledgerClock(ledger);
  const scored: V2cGame[] = [];
  const pending: Array<{ gameId: string; tipUtc: string }> = [];
  const abandoned: Array<{ gameId: string; tipUtc: string }> = [];
  for (const rows of seals.values()) {
    const seal = scoredSeal(rows);
    if (!seal) continue;
    const result = results.get(seal.gameId);
    if (!result) {
      const open = { gameId: seal.gameId, tipUtc: seal.tipUtc };
      if (Date.parse(seal.tipUtc) + V2C_ABANDON_DAYS * DAY_MS < clock) abandoned.push(open);
      else pending.push(open);
      continue;
    }
    scored.push({
      gameId: seal.gameId,
      etDate: seal.etDate,
      tipUtc: seal.tipUtc,
      sealKind: seal.sealKind ?? "morning",
      issuedAt: seal.issuedAt,
      p: seal.homeWinProbability,
      pc: calibratedProbability(seal.homeWinProbability, k),
      homeWon: result.homeScore > result.awayScore,
    });
  }
  scored.sort(byTip);
  pending.sort(byTip);
  abandoned.sort(byTip);
  const games = scored.slice(0, reading);
  const last = games[games.length - 1];
  const blocking = last ? pending.filter((game) => byTip(game, last) < 0) : [];
  // The window is closed once the ledger's clock is past the last date's games and the abandon period
  // (two days cover the last ET date's late tips in UTC).
  const windowClosed = clock > Date.parse(`${lastEtDate}T00:00:00Z`) + (2 + V2C_ABANDON_DAYS) * DAY_MS;
  const completeBy =
    games.length === reading && blocking.length === 0
      ? "games"
      : windowClosed && pending.length === 0 && games.length > 0
        ? "season-end"
        : null;
  return { games, pending, blocking, abandoned, complete: completeBy !== null, completeBy, reading, firstEtDate, lastEtDate };
}

export type V2cStanding = {
  /** The counted set: frozen at the reading's prefix once it is complete, else the running one. */
  count: V2cCount;
  /** Rows of the ledger, from its start, that the reading is formed on. Null before the reading. */
  prefixRows: number | null;
};

/**
 * Where v2c stands on a ledger. Once some prefix of the ledger has a complete counted set, the standing
 * is that of the shortest such prefix, whatever was appended later: a late result, a correction or a
 * backfilled row cannot move the reading. Before that, it is the running count on the whole ledger.
 */
export function v2cStanding(ledger: readonly LedgerRow[], options: V2cOptions = {}): V2cStanding {
  const firstEtDate = options.firstEtDate ?? V2C_FIRST_ET_DATE;
  const lastEtDate = options.lastEtDate ?? V2C_LAST_ET_DATE;
  const reading = options.reading ?? V2C_READING_GAMES;
  // No prefix can be complete before `reading` eligible games have a result, or before the ledger's clock
  // passes the window's close; start the search at the earlier of the two.
  const eligible = new Set<string>();
  for (const row of ledger) {
    if (row.type === "seal" && row.modelVersion === V2C_BASE_MODEL_VERSION && row.etDate >= firstEtDate && row.etDate <= lastEtDate) eligible.add(row.gameId);
  }
  const close = Date.parse(`${lastEtDate}T00:00:00Z`) + (2 + V2C_ABANDON_DAYS) * DAY_MS;
  const withResult = new Set<string>();
  let start = -1;
  for (let i = 0; i < ledger.length && start < 0; i += 1) {
    const row = ledger[i];
    if (row.type === "result" && eligible.has(row.gameId)) withResult.add(row.gameId);
    const time = Date.parse(row.type === "seal" ? row.issuedAt : row.recordedAt);
    if (withResult.size >= reading || time > close) start = i;
  }
  if (start >= 0) {
    for (let rows = start + 1; rows <= ledger.length; rows += 1) {
      const count = v2cCountedGames(ledger.slice(0, rows), options);
      if (count.complete) return { count, prefixRows: rows };
    }
  }
  return { count: v2cCountedGames(ledger, options), prefixRows: null };
}

const brierOf = (p: number, won: boolean) => (clampProbability(p) - (won ? 1 : 0)) ** 2;
const logLossOf = (p: number, won: boolean) => {
  const q = clampProbability(p);
  return -(won ? Math.log(q) : Math.log(1 - q));
};

export type V2cRunning = {
  games: number;
  v2: { brier: number; logLoss: number };
  v2c: { brier: number; logLoss: number };
  /** Mean Brier(p_c) - Brier(p); negative means v2c scored lower on these games. */
  dBrier: number;
  /** The same for log loss. */
  dLogLoss: number;
};

/** Plain means on the counted games, or null before the first. */
export function v2cRunning(games: readonly V2cGame[]): V2cRunning | null {
  if (games.length === 0) return null;
  let b2 = 0, bc = 0, l2 = 0, lc = 0;
  for (const game of games) {
    b2 += brierOf(game.p, game.homeWon);
    bc += brierOf(game.pc, game.homeWon);
    l2 += logLossOf(game.p, game.homeWon);
    lc += logLossOf(game.pc, game.homeWon);
  }
  const n = games.length;
  return {
    games: n,
    v2: { brier: b2 / n, logLoss: l2 / n },
    v2c: { brier: bc / n, logLoss: lc / n },
    dBrier: (bc - b2) / n,
    dLogLoss: (lc - l2) / n,
  };
}

export type Interval = { estimate: number; lower: number; upper: number; draws: number; dates: number };

/**
 * Paired mean difference with a 95% percentile interval from a bootstrap over whole ET dates: per-date
 * sums, ratio of resampled sums (the algorithm of scripts/live/eval-metrics.ts `pairedDateBootstrap`).
 */
export function dateBootstrapMean(dates: readonly string[], values: readonly number[], seed: string, draws = 10_000): Interval {
  const totals = new Map<string, { sum: number; n: number }>();
  dates.forEach((date, i) => {
    const entry = totals.get(date) ?? { sum: 0, n: 0 };
    entry.sum += values[i];
    entry.n += 1;
    totals.set(date, entry);
  });
  const clusters = [...totals.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
  const random = createSeededRandom(seed);
  const samples = new Float64Array(draws);
  for (let draw = 0; draw < draws; draw += 1) {
    let sum = 0, n = 0;
    for (let pick = 0; pick < clusters.length; pick += 1) {
      const cluster = clusters[Math.floor(random() * clusters.length)];
      sum += cluster.sum;
      n += cluster.n;
    }
    samples[draw] = sum / n;
  }
  samples.sort();
  const total = clusters.reduce((s, c) => s + c.sum, 0);
  const count = clusters.reduce((s, c) => s + c.n, 0);
  return { estimate: total / count, lower: samples[Math.floor(0.025 * draws)], upper: samples[Math.floor(0.975 * draws)], draws, dates: clusters.length };
}

/** No-intercept probit maximum likelihood: y ~ Bernoulli(Phi(k z)). Newton's method; concave in k. */
export function fitProbitK(z: ArrayLike<number>, y: ArrayLike<number>, index?: ArrayLike<number>, start = 1): number {
  let k = start;
  const n = index ? index.length : z.length;
  for (let iteration = 0; iteration < 100; iteration += 1) {
    let score = 0, information = 0;
    for (let j = 0; j < n; j += 1) {
      const i = index ? index[j] : j;
      const sign = y[i] === 1 ? 1 : -1;
      const t = sign * k * z[i];
      const mills = Math.exp(-0.5 * t * t) / Math.sqrt(2 * Math.PI) / normalCdf(t);
      score += sign * mills * z[i];
      information += mills * (t + mills) * z[i] * z[i];
    }
    const step = score / information;
    k += step;
    if (Math.abs(step) < 1e-12) return k;
  }
  throw new Error("fitProbitK did not converge.");
}

/** k on the games with a 95% interval: whole ET dates resampled, k refitted on every draw. */
export function probitKInterval(games: readonly V2cGame[], seed: string, draws = 10_000): Interval {
  const z = Float64Array.from(games, (game) => inverseNormalCdf(clampProbability(game.p)));
  const y = Uint8Array.from(games, (game) => (game.homeWon ? 1 : 0));
  const estimate = fitProbitK(z, y);
  const days = new Map<string, number[]>();
  games.forEach((game, i) => days.set(game.etDate, [...(days.get(game.etDate) ?? []), i]));
  const clusters = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
  const random = createSeededRandom(seed);
  const samples = new Float64Array(draws);
  const buffer = new Int32Array(games.length * 4);
  for (let draw = 0; draw < draws; draw += 1) {
    let n = 0;
    for (let pick = 0; pick < clusters.length; pick += 1) {
      for (const i of clusters[Math.floor(random() * clusters.length)]) {
        if (n === buffer.length) throw new Error("probitKInterval: resample larger than its buffer.");
        buffer[n++] = i;
      }
    }
    samples[draw] = fitProbitK(z, y, buffer.subarray(0, n), estimate);
  }
  samples.sort();
  return { estimate, lower: samples[Math.floor(0.025 * draws)], upper: samples[Math.floor(0.975 * draws)], draws, dates: clusters.length };
}

export type V2cWord = "confirmed" | "supported, not established" | "not supported" | "contradicted";

/**
 * The registered words. "confirmed" and "contradicted" are read from the Brier interval first; of the
 * other two, "supported, not established" needs both point differences below zero.
 */
export function v2cWord(dBrier: Interval, dLogLoss: number): V2cWord {
  if (dBrier.upper < 0) return "confirmed";
  if (dBrier.lower > 0) return "contradicted";
  if (dBrier.estimate < 0 && dLogLoss < 0) return "supported, not established";
  return "not supported";
}

export const V2C_SEED = "20261130";

export type V2cReading = {
  games: number;
  /** "games": the registered number of games. "season-end": the window closed with fewer. */
  completeBy: "games" | "season-end";
  running: V2cRunning;
  dBrier: Interval;
  dLogLoss: Interval;
  /**
   * The probit estimate of k on these games. Null when it cannot be estimated (a set so small that the
   * results never contradict the forecasts' direction, on the games or on a resample of them). The word
   * never depends on it.
   */
  k: Interval | null;
  word: V2cWord;
};

/** The one reading. Throws unless the counted set is complete: no word is ever formed before it. */
export function v2cReading(count: V2cCount): V2cReading {
  if (!count.complete) {
    throw new Error(
      `No reading: ${count.games.length} of ${count.reading} counted games are final` +
        (count.blocking.length > 0 ? `, and ${count.blocking.length} earlier game(s) have no result yet.` : "."),
    );
  }
  const completeBy = count.completeBy as "games" | "season-end";
  const running = v2cRunning(count.games) as V2cRunning;
  const dates = count.games.map((game) => game.etDate);
  const dBrier = dateBootstrapMean(dates, count.games.map((g) => brierOf(g.pc, g.homeWon) - brierOf(g.p, g.homeWon)), V2C_SEED);
  const dLogLoss = dateBootstrapMean(dates, count.games.map((g) => logLossOf(g.pc, g.homeWon) - logLossOf(g.p, g.homeWon)), V2C_SEED);
  let k: Interval | null;
  try {
    k = probitKInterval(count.games, V2C_SEED);
  } catch {
    k = null;
  }
  return { games: count.games.length, completeBy, running, dBrier, dLogLoss, k, word: v2cWord(dBrier, dLogLoss.estimate) };
}
