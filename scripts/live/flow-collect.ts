// How each finished game's score moved, for the site's charts: every change of score, read from
// the ESPN summary the job already fetches for a game's player lines, and stored under
// data/live/flow/{seasonLabel}/{etDate}.json (`FlowDay`, src/lib/season/game-flow-store.ts).
//
// Display only: no seal, rating, record or alert depends on any of it, so nothing here may cost
// the run anything. Every function that touches the disk, the network or ESPN's payload catches
// its own failures and returns them for the log and for health.json's `flowProblem`:
//   - a stored day that cannot be read, or does not pass its check, is dropped and rebuilt;
//   - a day is written only after exactly its bytes passed the check, and a file that could not
//     be written whole is removed;
//   - the site manifest lists only files that pass the same check (scripts/live/site-files.ts),
//     and `verify:live` fails on nothing else, so a file here can never block a push of seals.
//
// New games cost no request. Stored games without their plays are read a few a run, newest
// first, out of the player lines' own request cap and time budget, and only in a run that seals
// nothing and has no game about to tip (`flowBackfillCap`): a seal never waits for them. Until
// its turn a game has the coarser line its stored lineup changes give, which costs no request.

import * as fs from "node:fs";
import * as path from "node:path";
import { storedFlowFromSummary } from "../../src/lib/live-data/espn-flow";
import { fetchGameSummary, type FetchJson } from "../../src/lib/live-data/espn-season";
import { readStint, type StintDay, type StoredStintGame } from "../../src/lib/score/live-stints";
import {
  changesFromStretches,
  emptyFlowDay,
  flowDayProblems,
  flowGameProblems,
  type FlowDay,
  type StoredFlowGame,
} from "../../src/lib/season/game-flow-store";
import type { PlayerGamesDay } from "../../src/lib/season/player-stats";
import { flowDayPath, siteFileContent } from "../../src/lib/season/site-files";
import type { SeasonGame } from "../../src/lib/season/types";

/** Summaries fetched per run at most for stored games without their plays. */
export const FLOW_BACKFILL_PER_RUN = 10;
/** The backfill starts no request after this long, and gives up on a slow one after this long. */
export const FLOW_BACKFILL_BUDGET_MS = 20_000;
export const FLOW_FETCH_TIMEOUT_MS = 8_000;
/** Reads of one game's plays at most, over all runs. The later ones wait for the day after the game. */
export const FLOW_MAX_TRIES = 3;
/** No backfill in a run with a tip this near: its final seals go out first. */
const TIP_WINDOW_MS = 75 * 60_000;
/** The size a file the site reads stays under (AGENTS.md, `data/live/` layout). */
const FLOW_FILE_LIMIT_BYTES = 1_500_000;

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

type FinishedGame = SeasonGame & { homeScore: number; awayScore: number };
const isFinished = (game: SeasonGame): game is FinishedGame =>
  game.status === "final" && game.homeScore !== null && game.awayScore !== null;

const flowDirectory = (liveDirectory: string, seasonLabel: string): string =>
  path.dirname(path.join(liveDirectory, flowDayPath(seasonLabel, "day")));

/**
 * Every stored day of the season that passes its check, by ET date; the names of the files that
 * do not (`writeFlowDays` replaces or removes them), and what was wrong. Never throws.
 */
export function loadFlowDays(
  liveDirectory: string,
  seasonLabel: string,
): { days: Map<string, FlowDay>; unusable: string[]; problems: string[] } {
  const days = new Map<string, FlowDay>();
  const unusable: string[] = [];
  const problems: string[] = [];
  try {
    const directory = flowDirectory(liveDirectory, seasonLabel);
    if (!fs.existsSync(directory)) return { days, unusable, problems };
    for (const file of fs.readdirSync(directory).sort()) {
      if (!file.endsWith(".json")) continue;
      const etDate = file.slice(0, -".json".length);
      try {
        const raw: unknown = JSON.parse(fs.readFileSync(path.join(directory, file), "utf-8"));
        const found = flowDayProblems(raw, etDate);
        if (found.length > 0) throw new Error(found.slice(0, 3).join("; "));
        days.set(etDate, raw as FlowDay);
      } catch (error) {
        unusable.push(file);
        problems.push(`stored flow ${file} dropped: ${describe(error)}`);
      }
    }
  } catch (error) {
    problems.push(`stored flows not read: ${describe(error)}`);
  }
  return { days, unusable, problems };
}

/** A game's stored flow, unless it was audited against another final score (ESPN corrected it since). */
export function storedFlow(days: ReadonlyMap<string, FlowDay>, game: SeasonGame): StoredFlowGame | null {
  const stored = days.get(game.etDate)?.games[game.id];
  return stored && stored.homeScore === game.homeScore && stored.awayScore === game.awayScore ? stored : null;
}

/** The coarser line a game's stored lineup changes give, or null when it has none that holds. */
export function flowFromStints(game: SeasonGame, stints: StoredStintGame | undefined): StoredFlowGame | null {
  if (!isFinished(game) || !stints?.stints || stints.homeScore !== game.homeScore || stints.awayScore !== game.awayScore) return null;
  const line = changesFromStretches(stints.stints.map(readStint), game);
  if (!line) return null;
  return {
    gameId: game.id,
    homeId: game.homeId,
    awayId: game.awayId,
    homeScore: game.homeScore,
    awayScore: game.awayScore,
    source: "stints",
    ...line,
    rejected: null,
    tries: 0,
  };
}

/** What to keep once a game's plays were read: the plays, or why not, with the coarser line it had. */
export function afterReading(fresh: StoredFlowGame, before: StoredFlowGame | null): StoredFlowGame {
  const tries = (before?.tries ?? 0) + 1;
  if (fresh.source === "plays" || before === null || before.source === null) return { ...fresh, tries };
  return { ...before, rejected: fresh.rejected, tries };
}

function put(days: Map<string, FlowDay>, etDate: string, stored: StoredFlowGame): void {
  const problems = flowGameProblems(stored, stored.gameId);
  if (problems.length > 0) throw new Error(problems[0]);
  const day = days.get(etDate) ?? emptyFlowDay(etDate);
  day.games[stored.gameId] = stored;
  days.set(etDate, day);
}

/** Records one finished game from its summary. May throw; the pipeline's collector catches it. */
export function addFlowFromSummary(
  days: Map<string, FlowDay>,
  game: SeasonGame,
  payload: unknown,
  stints: StoredStintGame | undefined,
): StoredFlowGame {
  if (!isFinished(game)) throw new Error(`game ${game.id} is not final`);
  const before = storedFlow(days, game) ?? flowFromStints(game, stints);
  const stored = afterReading(storedFlowFromSummary(payload, game), before);
  put(days, game.etDate, stored);
  return stored;
}

export type FlowRun = {
  changedDates: Set<string>;
  /** Games given the coarser line of their stored lineup changes. */
  seeded: number;
  /** Games whose plays were read this run, newest first, and those the audit refused. */
  read: string[];
  rejected: Array<{ gameId: string; reason: string }>;
  /** Summary requests that failed; the game is asked for again later. */
  failed: Array<{ gameId: string; problem: string }>;
  requests: number;
  /** Stored games still without their plays that a later run will read. */
  waiting: number;
};

/**
 * How many summaries this run may fetch for the backfill: none when it seals anything or a game
 * tips within 75 minutes, otherwise what the player lines and the stints left of the run's cap.
 */
export function flowBackfillCap(input: {
  seals: number;
  games: readonly SeasonGame[];
  nowIso: string;
  requestsLeft: number;
}): number {
  const now = Date.parse(input.nowIso);
  const tipNear = input.games.some((game) => {
    if (game.status !== "scheduled") return false;
    const until = Date.parse(game.tipUtc) - now;
    // A game past its time and not yet under way may tip, and miss its seal, at any moment too.
    return until <= TIP_WINDOW_MS && until > -TIP_WINDOW_MS;
  });
  if (input.seals > 0 || tipNear) return 0;
  return Math.max(0, Math.min(FLOW_BACKFILL_PER_RUN, input.requestsLeft));
}

/**
 * Gives every finished game with stored player lines a flow: first, without any request, the
 * coarser line of its lineup changes where it has nothing; then, newest first, its plays, at most
 * `maxRequests` summaries and none started after `deadline` (a `now()` value). Games whose plays
 * were refused come last, from the day after they were played, `FLOW_MAX_TRIES` times in all.
 * Never throws.
 */
export async function backfillFlows(input: {
  flowDays: Map<string, FlowDay>;
  stintDays: ReadonlyMap<string, StintDay> | null;
  playerDays: ReadonlyMap<string, PlayerGamesDay>;
  games: readonly SeasonGame[];
  slate: string;
  fetchJson: FetchJson;
  maxRequests: number;
  deadline: number;
  now?: () => number;
}): Promise<FlowRun> {
  const now = input.now ?? Date.now;
  const run: FlowRun = { changedDates: new Set(), seeded: 0, read: [], rejected: [], failed: [], requests: 0, waiting: 0 };
  const queue: Array<{ game: SeasonGame; refused: boolean }> = [];
  for (const game of input.games) {
    if (!isFinished(game) || !input.playerDays.get(game.etDate)?.games[game.id]) continue;
    let stored = storedFlow(input.flowDays, game);
    if (!stored?.source) {
      try {
        const coarse = flowFromStints(game, input.stintDays?.get(game.etDate)?.games[game.id]);
        if (coarse) {
          // A game whose plays were refused keeps that on record beside the coarser line.
          stored = { ...coarse, rejected: stored?.rejected ?? null, tries: stored?.tries ?? 0 };
          put(input.flowDays, game.etDate, stored);
          run.changedDates.add(game.etDate);
          run.seeded += 1;
        }
      } catch (error) {
        run.failed.push({ gameId: game.id, problem: describe(error) });
      }
    }
    if (stored?.source === "plays") continue;
    const refused = stored !== null && stored.rejected !== null;
    if (stored && refused && (stored.tries >= FLOW_MAX_TRIES || game.etDate >= input.slate)) continue;
    queue.push({ game, refused });
  }
  queue.sort(
    (a, b) =>
      Number(a.refused) - Number(b.refused) || b.game.tipUtc.localeCompare(a.game.tipUtc) || b.game.id.localeCompare(a.game.id),
  );
  let failedInARow = 0;
  for (const { game } of queue) {
    if (run.requests >= Math.max(0, input.maxRequests) || now() > input.deadline) break;
    // ESPN is not answering: leave the rest for a later run rather than wait for each timeout.
    if (failedInARow >= 3) break;
    run.requests += 1;
    try {
      const payload = await fetchGameSummary(input.fetchJson, game.id);
      const stored = addFlowFromSummary(input.flowDays, game, payload, input.stintDays?.get(game.etDate)?.games[game.id]);
      run.changedDates.add(game.etDate);
      if (stored.source === "plays") run.read.push(game.id);
      else run.rejected.push({ gameId: game.id, reason: stored.rejected ?? "unknown" });
      failedInARow = 0;
    } catch (error) {
      run.failed.push({ gameId: game.id, problem: describe(error) });
      failedInARow += 1;
    }
  }
  run.waiting = queue.length - run.read.length;
  return run;
}

/**
 * Writes the changed days and removes the unusable files `loadFlowDays` named that no changed day
 * replaces. Each day is checked first as exactly the bytes to be written; one that does not pass
 * is not written, and one that fails on the way is removed, so what is on disk always passes the
 * check or is left out of the manifest. Returns the problems. Never throws.
 */
export function writeFlowDays(
  liveDirectory: string,
  seasonLabel: string,
  days: ReadonlyMap<string, FlowDay>,
  changedDates: Iterable<string>,
  unusable: readonly string[] = [],
): { written: number; problems: string[] } {
  const problems: string[] = [];
  let written = 0;
  for (const name of unusable) {
    try {
      fs.rmSync(path.join(flowDirectory(liveDirectory, seasonLabel), name), { force: true, recursive: true });
    } catch (error) {
      problems.push(`unusable flow ${name} not removed: ${describe(error)}`);
    }
  }
  for (const etDate of [...changedDates].sort()) {
    const day = days.get(etDate);
    if (!day) continue;
    const file = path.join(liveDirectory, flowDayPath(seasonLabel, etDate));
    try {
      const content = siteFileContent(day);
      const found = flowDayProblems(JSON.parse(content), etDate);
      if (Buffer.byteLength(content) > FLOW_FILE_LIMIT_BYTES) found.push(`flow day ${etDate} is over ${FLOW_FILE_LIMIT_BYTES} bytes`);
      if (found.length > 0) {
        problems.push(`flow ${etDate} not written: ${found.slice(0, 3).join("; ")}`);
        continue;
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content, "utf-8");
      written += 1;
    } catch (error) {
      problems.push(`flow ${etDate} not written: ${describe(error)}`);
      try {
        fs.rmSync(file, { force: true, recursive: true });
      } catch {
        // Whatever is left there does not pass the check, so the manifest leaves it out.
      }
    }
  }
  return { written, problems };
}
