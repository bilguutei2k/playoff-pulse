// How a finished game's score moved, as the job stores it for the site's charts
// (data/live/flow/{seasonLabel}/{etDate}.json, listed in the site manifest). Display only:
// never a model input, never part of a seal or the record. Pure: the compact form, the game
// clock's arithmetic, the audit and the checks. No fetch, no file access, no clock.
//
// A game is `source: "plays"` when every change of score was read from its play-by-play, or
// `source: "stints"` when only the lineup changes stored for the 548 score were at hand: one
// point where a lineup changed, coarser, until the job has read the plays. A game whose plays
// did not pass the audit says why in `rejected`; it keeps the coarser points when it has them,
// and is otherwise stored with none.

/** The score from this second on. Never the opening 0 to 0. */
export type FlowChange = [second: number, away: number, home: number];

/** Points in one period. */
export type FlowPeriod = [away: number, home: number];

export type FlowSource = "plays" | "stints";

export type StoredFlowGame = {
  gameId: string;
  homeId: string;
  awayId: string;
  /** The final score the changes were audited against. */
  homeScore: number;
  awayScore: number;
  /** What the changes were read from; null when there are none. */
  source: FlowSource | null;
  /** The game's length: 2880 seconds, 300 more for each overtime. Null without changes. */
  seconds: number | null;
  /** Points by period, first quarter first, overtimes included. Null without changes. */
  periods: FlowPeriod[] | null;
  /** Every change of score in order of time; two in one second are one. Null when there are none. */
  changes: FlowChange[] | null;
  /** Why the play-by-play was not used, or null. */
  rejected: string | null;
  /** How often the play-by-play was read for this game. */
  tries: number;
};

export const FLOW_COLUMNS = ["second", "away", "home"] as const;

export type FlowDay = {
  version: 1;
  etDate: string;
  /** What the three numbers of a change are. */
  columns: typeof FLOW_COLUMNS;
  games: Record<string, StoredFlowGame>;
};

export const REGULATION_PERIODS = 4;
const QUARTER_SECONDS = 720;
const OVERTIME_SECONDS = 300;
const REGULATION_SECONDS = REGULATION_PERIODS * QUARTER_SECONDS;
/** More overtimes than any NBA game has had (six, in 1951) is a misread feed. */
export const MAX_PERIODS = REGULATION_PERIODS + 8;

export function emptyFlowDay(etDate: string): FlowDay {
  return { version: 1, etDate, columns: FLOW_COLUMNS, games: {} };
}

/** The game second a period begins at: 0, 720, 1440, 2160, 2880 for the first overtime, then every 300. */
export function periodStart(period: number): number {
  return period <= REGULATION_PERIODS
    ? (period - 1) * QUARTER_SECONDS
    : REGULATION_SECONDS + (period - REGULATION_PERIODS - 1) * OVERTIME_SECONDS;
}

/** The length of a game that reached this many periods. Never under regulation's. */
export function gameSeconds(periods: number): number {
  return periodStart(Math.max(REGULATION_PERIODS, periods) + 1);
}

/** Whole game seconds since tip at a period and the seconds left in it. */
export function elapsedSeconds(period: number, clockSeconds: number): number {
  const end = periodStart(period + 1);
  return Math.min(end, Math.max(periodStart(period), Math.round(end - clockSeconds)));
}

/** The period and the seconds left in it at a game second. A period's last moment belongs to the next one, while there is one. */
export function gameClock(second: number, periods: number): { period: number; clockSeconds: number } {
  const last = Math.max(REGULATION_PERIODS, periods);
  let period = 1;
  while (period < last && second >= periodStart(period + 1)) period += 1;
  return { period, clockSeconds: Math.max(0, periodStart(period + 1) - second) };
}

/** One scoring event: who scored how many, and when. */
export type ScoringEvent = { period: number; clockSeconds: number; side: "home" | "away"; points: number };

/** Adds events up into changes of score and points by period. Events must be in order of time. */
export function addUpScoring(events: readonly ScoringEvent[], periodsPlayed: number): { changes: FlowChange[]; periods: FlowPeriod[] } {
  const periods: FlowPeriod[] = Array.from({ length: periodsPlayed }, () => [0, 0]);
  const changes: FlowChange[] = [];
  let away = 0;
  let home = 0;
  for (const event of events) {
    if (event.points === 0) continue;
    if (event.side === "away") away += event.points;
    else home += event.points;
    periods[event.period - 1][event.side === "away" ? 0 : 1] += event.points;
    const second = elapsedSeconds(event.period, event.clockSeconds);
    const last = changes.at(-1);
    if (last && last[0] === second) changes[changes.length - 1] = [second, away, home];
    else changes.push([second, away, home]);
  }
  return { changes, periods };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

/**
 * Why a game's changes cannot be shown, or null when they hold: four periods or more and the
 * length they give, seconds that only go forward and stay inside the game, scores that never
 * fall and always move, a last score equal to the final, and periods that add up to it.
 */
export function flowProblem(flow: {
  changes: unknown;
  periods: unknown;
  seconds: unknown;
  awayScore: number;
  homeScore: number;
}): string | null {
  const { changes, periods, seconds, awayScore, homeScore } = flow;
  const isPair = (value: unknown): value is FlowPeriod => Array.isArray(value) && value.length === 2 && value.every(isWhole);
  if (!Array.isArray(periods) || periods.length < REGULATION_PERIODS || periods.length > MAX_PERIODS || !periods.every(isPair)) {
    return "periods: not four quarters and any overtimes of whole points";
  }
  if (seconds !== gameSeconds(periods.length)) return `length: ${String(seconds)} seconds for ${periods.length} periods`;
  if (!Array.isArray(changes) || changes.length === 0) return "changes: none";
  let second = 0;
  let away = 0;
  let home = 0;
  for (const change of changes) {
    if (!Array.isArray(change) || change.length !== 3 || !change.every(isWhole)) return "changes: not [second, away, home]";
    const [nextSecond, nextAway, nextHome] = change as FlowChange;
    if (nextSecond <= second || nextSecond > (seconds as number)) return `time: ${nextSecond} after ${second}`;
    if (nextAway < away || nextHome < home || nextAway + nextHome === away + home) {
      return `score: ${nextAway}-${nextHome} after ${away}-${home}`;
    }
    [second, away, home] = [nextSecond, nextAway, nextHome];
  }
  if (away !== awayScore || home !== homeScore) return `score: ends ${away}-${home}, final ${awayScore}-${homeScore}`;
  const total = (side: 0 | 1) => periods.reduce((sum: number, period: FlowPeriod) => sum + period[side], 0);
  if (total(0) !== awayScore || total(1) !== homeScore) return `periods: add up to ${total(0)}-${total(1)}, final ${awayScore}-${homeScore}`;
  return null;
}

/** Every way one stored game is malformed or does not add up; empty when it holds. */
export function flowGameProblems(raw: unknown, gameId: string): string[] {
  const label = `flow of game ${gameId}`;
  if (
    !isRecord(raw) ||
    raw.gameId !== gameId ||
    typeof raw.homeId !== "string" ||
    typeof raw.awayId !== "string" ||
    raw.homeId === raw.awayId ||
    !isWhole(raw.homeScore) ||
    !isWhole(raw.awayScore) ||
    !isWhole(raw.tries) ||
    !(raw.rejected === null || (typeof raw.rejected === "string" && raw.rejected.length > 0))
  ) {
    return [`${label} is malformed`];
  }
  if (raw.source === null) {
    if (raw.changes !== null || raw.periods !== null || raw.seconds !== null) return [`${label} has changes but no source`];
    return raw.rejected === null ? [`${label} has no changes and does not say why`] : [];
  }
  if (raw.source !== "plays" && raw.source !== "stints") return [`${label} has an unknown source`];
  if (raw.source === "plays" && raw.rejected !== null) return [`${label} is both read from its plays and rejected`];
  const problem = flowProblem({
    changes: raw.changes,
    periods: raw.periods,
    seconds: raw.seconds,
    awayScore: raw.awayScore,
    homeScore: raw.homeScore,
  });
  return problem === null ? [] : [`${label}: ${problem}`];
}

/**
 * Every way a stored day is malformed, empty when it holds. The job runs it on exactly the
 * bytes it writes, the manifest lists only files that pass it, `verify:live` runs it on what
 * is listed, and the site runs it on what it downloads.
 */
export function flowDayProblems(raw: unknown, etDate: string): string[] {
  if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.games)) return [`flow day ${etDate} is malformed`];
  if (raw.etDate !== etDate) return [`flow day ${String(raw.etDate)} is filed under ${etDate}`];
  if (JSON.stringify(raw.columns) !== JSON.stringify(FLOW_COLUMNS)) return [`flow day ${etDate} has other columns`];
  return Object.entries(raw.games).flatMap(([gameId, game]) => flowGameProblems(game, gameId));
}

/** One stored lineup stretch, as far as the score goes (`Stint` in src/lib/score/types.ts has these fields). */
export type ScoringStretch = { period: number; seconds: number; homePoints: number; awayPoints: number };

/**
 * The changes of score lineup stretches give: a stretch's points all land at its end, where
 * the lineup changed. Null when the stretches run past a period's end or do not hold.
 */
export function changesFromStretches(
  stretches: readonly ScoringStretch[],
  final: { awayScore: number; homeScore: number },
): Pick<StoredFlowGame, "changes" | "periods" | "seconds"> | null {
  const events: ScoringEvent[] = [];
  let period = 1;
  let played = 0;
  for (const stretch of stretches) {
    if (stretch.period < period) return null;
    if (stretch.period > period) played = 0;
    period = stretch.period;
    played += stretch.seconds;
    const clockSeconds = periodStart(period + 1) - periodStart(period) - played;
    // Stints are stored to a tenth of a second, so their sum may pass the buzzer by a hair.
    if (clockSeconds < -1) return null;
    events.push({ period, clockSeconds: Math.max(0, clockSeconds), side: "away", points: stretch.awayPoints });
    events.push({ period, clockSeconds: Math.max(0, clockSeconds), side: "home", points: stretch.homePoints });
  }
  const count = Math.max(REGULATION_PERIODS, period);
  if (count > MAX_PERIODS) return null;
  const { changes, periods } = addUpScoring(events, count);
  const seconds = gameSeconds(count);
  return flowProblem({ changes, periods, seconds, ...final }) === null ? { changes, periods, seconds } : null;
}
