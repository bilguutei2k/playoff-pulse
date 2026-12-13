// Stage B, the one live reading of candidate `live-2026.27-v2a` (docs/live/registration-v2a.md,
// "Stage B, the live reading"), computed from v2a's and v2m's sealed ledger rows. Pure: no clock,
// files or network. A port of v2m's readout (src/lib/season/v2m-readout.ts), which v2a's
// registration takes as its rules: the same counting, abandonment, prefix and bootstrap code, with
// v2a in v2m's place and v2m, by literal, in v2's (the comparator), and v2a's constants.
//
// Counted games: in the order of the tip stored in v2a's scored seal, games with a scored v2a seal
// and a scored v2m seal (each on its own scoring order: final, else reissued, else morning, among
// that version's rows dated inside the window) and a result, on an ET date from V2A_FIRST_ET_DATE
// to V2A_LAST_ET_DATE; the first V2A_STAGE_B_GAMES of them. The counted set is complete when that
// many are final and no eligible sealed game that tipped before the last of them is still open (it
// would change which games are first). A sealed game with no result V2A_ABANDON_DAYS after its
// sealed tip, by the ledger's own latest timestamp, is abandoned: never counted, never blocking.
// If the window closes with fewer games, the set is complete with the games there are.
//
// The one reading is formed on the shortest prefix of the append-only ledger whose counted set is
// complete (v2aStanding). Rows appended later can never change it, so it is the same whenever it
// is computed. Before that, numbers are running numbers and carry no word.

import { clampProbability } from "@/lib/season/math";
import { scoredSeal } from "@/lib/season/live-state";
import { createSeededRandom } from "@/lib/model/random";
import {
  V2A_ABANDON_DAYS,
  V2A_FIRST_ET_DATE,
  V2A_LAST_ET_DATE,
  V2A_MODEL_VERSION,
  V2A_SEED,
  V2A_STAGE_B_GAMES,
} from "@/lib/season/params-v2a";
import type { LedgerRow, ResultRow, SealRow } from "@/lib/season/types";

/**
 * The comparator, v2m, by name. A literal on purpose (as v2m's own comparator): whichever model is
 * published, Stage B reads against v2m's own rows.
 */
export const V2A_STAGE_B_COMPARATOR = "live-2026.27-v2m";

/** The only ledger Stage B reads: 2026-27. Seal rows dated outside these ET dates mark another season's file. */
export const V2A_LEDGER_ET_DATES = { first: "2026-10-01", last: "2027-06-30" } as const;

/** The registered bound of "not worse than v2m over 500 games": D at most this. */
export const V2A_NOT_WORSE_MARGIN = 0.001;

export type V2aSealUsed = {
  /** Which of the version's seals the game is scored on, and when it was issued. */
  sealKind: string;
  issuedAt: string;
  /** That seal's home win probability. */
  p: number;
};

export type V2aGame = {
  gameId: string;
  /** From v2a's scored seal. */
  etDate: string;
  tipUtc: string;
  v2a: V2aSealUsed;
  v2m: V2aSealUsed;
  homeWon: boolean;
};

export type OpenGame = { gameId: string; tipUtc: string };

export type V2aCount = {
  /** Counted games in tip order, at most `reading` of them. */
  games: V2aGame[];
  /** Eligible sealed games that have no result yet and are not abandoned, tip order. */
  pending: OpenGame[];
  /** Pending games that tipped before the last counted game: they hold the reading back. */
  blocking: OpenGame[];
  /** Eligible sealed games with no result V2A_ABANDON_DAYS after their sealed tip: never counted. */
  abandoned: OpenGame[];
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

/** Problems that make a ledger the wrong file for Stage B (another season's, or one without v2m rows). */
export function v2aLedgerProblems(ledger: readonly LedgerRow[]): string[] {
  const problems: string[] = [];
  let base = 0;
  let outside = 0;
  for (const row of ledger) {
    if (row.type !== "seal") continue;
    if (row.modelVersion === V2A_STAGE_B_COMPARATOR) base += 1;
    if (row.etDate < V2A_LEDGER_ET_DATES.first || row.etDate > V2A_LEDGER_ET_DATES.last) outside += 1;
  }
  if (base === 0) problems.push(`no ${V2A_STAGE_B_COMPARATOR} seal row`);
  if (outside > 0) problems.push(`${outside} seal row(s) dated outside ${V2A_LEDGER_ET_DATES.first} to ${V2A_LEDGER_ET_DATES.last} (not the 2026-27 ledger)`);
  return problems;
}

const byTip = (a: { tipUtc: string; gameId: string }, b: { tipUtc: string; gameId: string }) =>
  Date.parse(a.tipUtc) - Date.parse(b.tipUtc) || a.gameId.localeCompare(b.gameId);

export type V2aOptions = { firstEtDate?: string; lastEtDate?: string; reading?: number };

const used = (seal: SealRow): V2aSealUsed => ({ sealKind: seal.sealKind ?? "morning", issuedAt: seal.issuedAt, p: seal.homeWinProbability });

export function v2aCountedGames(ledger: readonly LedgerRow[], options: V2aOptions = {}): V2aCount {
  const firstEtDate = options.firstEtDate ?? V2A_FIRST_ET_DATE;
  const lastEtDate = options.lastEtDate ?? V2A_LAST_ET_DATE;
  const reading = options.reading ?? V2A_STAGE_B_GAMES;
  const v2aSeals = new Map<string, SealRow[]>();
  const cmpSeals = new Map<string, SealRow[]>();
  const results = new Map<string, ResultRow>();
  for (const row of ledger) {
    if (row.type === "result") results.set(row.gameId, row);
    if (row.type !== "seal") continue;
    const into = row.modelVersion === V2A_MODEL_VERSION ? v2aSeals : row.modelVersion === V2A_STAGE_B_COMPARATOR ? cmpSeals : null;
    if (!into || row.etDate < firstEtDate || row.etDate > lastEtDate) continue;
    into.set(row.gameId, [...(into.get(row.gameId) ?? []), row]);
  }
  const clock = ledgerClock(ledger);
  const scored: V2aGame[] = [];
  const pending: OpenGame[] = [];
  const abandoned: OpenGame[] = [];
  for (const [gameId, rows] of v2aSeals) {
    const seal = scoredSeal(rows);
    const cmpRows = cmpSeals.get(gameId);
    const cmpSeal = cmpRows ? scoredSeal(cmpRows) : null;
    // Eligible only with both seals: a game either version did not seal is never counted.
    if (!seal || !cmpSeal) continue;
    const result = results.get(gameId);
    if (!result) {
      const open = { gameId, tipUtc: seal.tipUtc };
      if (Date.parse(seal.tipUtc) + V2A_ABANDON_DAYS * DAY_MS < clock) abandoned.push(open);
      else pending.push(open);
      continue;
    }
    scored.push({
      gameId,
      etDate: seal.etDate,
      tipUtc: seal.tipUtc,
      v2a: used(seal),
      v2m: used(cmpSeal),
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
  const windowClosed = clock > Date.parse(`${lastEtDate}T00:00:00Z`) + (2 + V2A_ABANDON_DAYS) * DAY_MS;
  const completeBy =
    games.length === reading && blocking.length === 0
      ? "games"
      : windowClosed && pending.length === 0 && games.length > 0
        ? "season-end"
        : null;
  return { games, pending, blocking, abandoned, complete: completeBy !== null, completeBy, reading, firstEtDate, lastEtDate };
}

export type V2aStanding = {
  /** The counted set: frozen at the reading's prefix once it is complete, else the running one. */
  count: V2aCount;
  /** Rows of the ledger, from its start, that the reading is formed on. Null before the reading. */
  prefixRows: number | null;
};

/**
 * Where Stage B stands on a ledger. Once some prefix of the ledger has a complete counted set, the
 * standing is that of the shortest such prefix, whatever was appended later: a late result, a
 * correction or a backfilled row cannot move the reading. Before that, it is the running count on
 * the whole ledger.
 */
export function v2aStanding(ledger: readonly LedgerRow[], options: V2aOptions = {}): V2aStanding {
  const firstEtDate = options.firstEtDate ?? V2A_FIRST_ET_DATE;
  const lastEtDate = options.lastEtDate ?? V2A_LAST_ET_DATE;
  const reading = options.reading ?? V2A_STAGE_B_GAMES;
  // No prefix can be complete before `reading` games sealed by both versions inside the window have
  // a result, or before the ledger's clock passes the window's close; start the search at the
  // earlier of the two. (Games sealed by both anywhere in the ledger are a superset of those sealed
  // by both in any prefix, so this never starts too late.)
  const inWindow = (row: LedgerRow, version: string) =>
    row.type === "seal" && row.modelVersion === version && row.etDate >= firstEtDate && row.etDate <= lastEtDate;
  const sealedV2a = new Set<string>();
  const sealedCmp = new Set<string>();
  for (const row of ledger) {
    if (inWindow(row, V2A_MODEL_VERSION)) sealedV2a.add(row.gameId);
    if (inWindow(row, V2A_STAGE_B_COMPARATOR)) sealedCmp.add(row.gameId);
  }
  const eligible = new Set([...sealedV2a].filter((gameId) => sealedCmp.has(gameId)));
  const close = Date.parse(`${lastEtDate}T00:00:00Z`) + (2 + V2A_ABANDON_DAYS) * DAY_MS;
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
      const count = v2aCountedGames(ledger.slice(0, rows), options);
      if (count.complete) return { count, prefixRows: rows };
    }
  }
  return { count: v2aCountedGames(ledger, options), prefixRows: null };
}

const brierOf = (p: number, won: boolean) => (clampProbability(p) - (won ? 1 : 0)) ** 2;
const logLossOf = (p: number, won: boolean) => {
  const q = clampProbability(p);
  return -(won ? Math.log(q) : Math.log(1 - q));
};

export type V2aRunning = {
  games: number;
  v2a: { brier: number; logLoss: number };
  v2m: { brier: number; logLoss: number };
  /** D: mean Brier(v2a) - Brier(v2m); negative means v2a scored lower on these games. */
  dBrier: number;
  /** The same for log loss (reported only; no word depends on it). */
  dLogLoss: number;
};

/** Plain means on the counted games, or null before the first. */
export function v2aRunning(games: readonly V2aGame[]): V2aRunning | null {
  if (games.length === 0) return null;
  let bm = 0, b2 = 0, lm = 0, l2 = 0;
  for (const game of games) {
    bm += brierOf(game.v2a.p, game.homeWon);
    b2 += brierOf(game.v2m.p, game.homeWon);
    lm += logLossOf(game.v2a.p, game.homeWon);
    l2 += logLossOf(game.v2m.p, game.homeWon);
  }
  const n = games.length;
  return {
    games: n,
    v2a: { brier: bm / n, logLoss: lm / n },
    v2m: { brier: b2 / n, logLoss: l2 / n },
    dBrier: (bm - b2) / n,
    dLogLoss: (lm - l2) / n,
  };
}

export type Interval = { estimate: number; lower: number; upper: number; draws: number; dates: number };

/**
 * Paired mean difference with a 95% percentile interval from a bootstrap over whole ET dates: per-date
 * sums, ratio of resampled sums (the algorithm of scripts/live/eval-metrics.ts `pairedDateBootstrap`,
 * which `tests/v2a-readout.test.ts` checks it against).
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

export const V2A_WORDS = ["worse than v2m", "not worse than v2m over 500 games", "not settled"] as const;
export type V2aWord = (typeof V2A_WORDS)[number];

/** The registered words, read in the registered order. */
export function v2aWord(d: Interval): V2aWord {
  if (d.lower > 0) return "worse than v2m";
  if (d.estimate <= V2A_NOT_WORSE_MARGIN) return "not worse than v2m over 500 games";
  return "not settled";
}

export type V2aReading = {
  games: number;
  /** "games": the registered number of games. "season-end": the window closed with fewer. */
  completeBy: "games" | "season-end";
  running: V2aRunning;
  /** D = mean (v2a Brier - v2m Brier), its 95% interval over whole ET dates. */
  dBrier: Interval;
  word: V2aWord;
};

/** The one reading. Throws unless the counted set is complete: no word is ever formed before it. */
export function v2aReading(count: V2aCount): V2aReading {
  if (!count.complete) {
    throw new Error(
      `No reading: ${count.games.length} of ${count.reading} counted games are final` +
        (count.blocking.length > 0 ? `, and ${count.blocking.length} earlier game(s) have no result yet.` : "."),
    );
  }
  const completeBy = count.completeBy as "games" | "season-end";
  const running = v2aRunning(count.games) as V2aRunning;
  const dBrier = dateBootstrapMean(
    count.games.map((game) => game.etDate),
    count.games.map((g) => brierOf(g.v2a.p, g.homeWon) - brierOf(g.v2m.p, g.homeWon)),
    V2A_SEED,
  );
  return { games: count.games.length, completeBy, running, dBrier, word: v2aWord(dBrier) };
}

/**
 * What the site shows of Stage B (in v2a's shadow file): progress before the reading, and the
 * reading once it is formed. Before it, no difference, interval or word: only how many games are
 * counted and what holds the reading back.
 */
export type StageBSummary = {
  firstEtDate: string;
  lastEtDate: string;
  registeredGames: number;
  /** Counted games so far (frozen at the reading once it is formed). */
  counted: number;
  blocking: number;
  abandoned: number;
  completeBy: "games" | "season-end" | null;
  /** Null until the counted set is complete. */
  reading: {
    games: number;
    firstGameEtDate: string;
    lastGameEtDate: string;
    d: { estimate: number; lower: number; upper: number; draws: number; dates: number };
    word: V2aWord;
    prefixRows: number;
  } | null;
};

const round = (value: number) => Number(value.toFixed(6));

/** Stage B's standing on the ledger, as the site shows it. Deterministic: the same ledger gives the same summary. */
export function stageBSummary(ledger: readonly LedgerRow[], options: V2aOptions = {}): StageBSummary {
  const { count, prefixRows } = v2aStanding(ledger, options);
  let reading: StageBSummary["reading"] = null;
  if (prefixRows !== null) {
    const formed = v2aReading(count);
    reading = {
      games: formed.games,
      firstGameEtDate: count.games[0].etDate,
      lastGameEtDate: count.games[count.games.length - 1].etDate,
      d: {
        estimate: round(formed.dBrier.estimate),
        lower: round(formed.dBrier.lower),
        upper: round(formed.dBrier.upper),
        draws: formed.dBrier.draws,
        dates: formed.dBrier.dates,
      },
      word: formed.word,
      prefixRows,
    };
  }
  return {
    firstEtDate: count.firstEtDate,
    lastEtDate: count.lastEtDate,
    registeredGames: count.reading,
    counted: count.games.length,
    blocking: count.blocking.length,
    abandoned: count.abandoned.length,
    completeBy: count.completeBy,
    reading,
  };
}
