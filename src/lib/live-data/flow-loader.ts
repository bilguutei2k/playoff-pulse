// The score and chance over time of a day's games, for the pages that draw them: the games page,
// the front page's one or two games and the game page. Kept apart from `loadDayView` so that a
// page without charts does not wait for them. Server only.
//
// A finished game comes from what the job stored (`getGameFlows`); a game under way, and one that
// finished today or yesterday and is not stored yet, from ESPN's play-by-play (live-flow.ts).
// Every failure leaves a game out: a page draws what is there and says nothing is wrong.

import { getFinishedPlays, getLivePlays } from "@/lib/live-data/live-flow";
import { getGameFlows } from "@/lib/live-data/published";
import { addDays } from "@/lib/season/dates";
import type { StoredFlowGame } from "@/lib/season/game-flow-store";
import type { DayGame, DayView } from "@/lib/view/day";
import { flowFromPlays, flowFromStored, type PregameNumber } from "@/lib/view/game-flow";
import type { GameFlow } from "@/lib/view/game-flow-types";

/** ESPN requests at a time, and at most, for one page. No NBA day has more games than the cap. */
const PLAYS_AT_ONCE = 6;
const PLAYS_PER_PAGE = 16;
/** A page waits this long for ESPN in all; what is not there yet is kept for the next reader. */
const PLAYS_BUDGET_MS = 3_000;

export type FlowDayView = Pick<DayView, "etDate" | "todayEtDate" | "games">;

export type FlowOptions = {
  /** Only these games. Ask for one or two when a page draws one or two. */
  ids?: readonly string[];
  /**
   * Also games that never had a number before tip (missed, or before the record began): their
   * `chance` is empty and only `scores` and `periods` can be shown. Left out by default.
   */
  withoutNumber?: boolean;
};

/** Runs the jobs a few at a time and stops waiting, not running, at the deadline. */
async function withinBudget(jobs: Array<() => Promise<void>>): Promise<void> {
  let next = 0;
  let over = false;
  const worker = async () => {
    while (!over && next < jobs.length) await jobs[next++]();
  };
  const work = Promise.all(Array.from({ length: Math.min(PLAYS_AT_ONCE, jobs.length) }, worker));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, PLAYS_BUDGET_MS);
  });
  await Promise.race([work, deadline]);
  over = true;
  clearTimeout(timer);
}

const fits = (stored: StoredFlowGame | null | undefined, game: DayGame): stored is StoredFlowGame =>
  !!stored && stored.homeScore === game.homeScore && stored.awayScore === game.awayScore;

/**
 * The flows of a day's games by game ID, from the view `loadDayView` returned. A game that has not
 * started, or has no line, is not in the answer: read it as `flows[game.id] ?? null`. Never throws.
 */
export async function loadFlows(view: FlowDayView, options: FlowOptions = {}): Promise<Record<string, GameFlow>> {
  const flows: Record<string, GameFlow> = {};
  try {
    const wanted = options.ids ? new Set(options.ids) : null;
    const games = view.games.filter(
      (game) =>
        (game.status === "in-progress" || game.status === "final") &&
        game.homeScore !== null &&
        game.awayScore !== null &&
        (!wanted || wanted.has(game.id)) &&
        (game.forecast !== null || options.withoutNumber === true),
    );
    const finals = games.filter((game) => game.status === "final");
    const stored = finals.length > 0 ? await getGameFlows(view.etDate) : null;
    // Older days wait for the job's backfill: a page never asks ESPN for a day in the archive.
    const recent = view.etDate >= addDays(view.todayEtDate, -1);
    const jobs: Array<() => Promise<void>> = [];
    const add = (game: DayGame, build: (pregame: PregameNumber | null) => GameFlow | null) => {
      try {
        const flow = build(game.forecast);
        if (flow) flows[game.id] = flow;
      } catch (error) {
        console.error(`[flow] no line for ${game.id}:`, error);
      }
    };
    // Games under way first, so a cut never costs them their line.
    for (const game of games) {
      const { live, awayScore, homeScore } = game;
      if (game.status !== "in-progress" || !live || awayScore === null || homeScore === null) continue;
      jobs.push(async () => {
        const feed = await getLivePlays(game);
        const standing = { period: live.period, clockSeconds: live.clockSeconds, awayScore, homeScore, homeChance: game.inGameHomeProbability };
        if (feed) add(game, (pregame) => flowFromPlays(feed, standing, pregame));
      });
    }
    for (const game of finals) {
      const line = stored?.[game.id];
      if (fits(line, game)) add(game, (pregame) => flowFromStored(line, pregame));
      // A stored refusal is an answer: the same plays would be refused again here.
      else if (recent && game.awayScore !== null && game.homeScore !== null) {
        const final = { id: game.id, homeId: game.homeId, awayId: game.awayId, homeScore: game.homeScore, awayScore: game.awayScore };
        jobs.push(async () => {
          const plays = await getFinishedPlays(final);
          if (plays) add(game, (pregame) => flowFromStored(plays, pregame));
        });
      }
    }
    await withinBudget(jobs.slice(0, PLAYS_PER_PAGE));
  } catch (error) {
    console.error(`[flow] no lines for ${view.etDate}:`, error);
  }
  // A copy: a request that ends after the deadline must not change what a page is drawing.
  return { ...flows };
}

/** One game's flow, or null when it has none. The same options as `loadFlows`. Never throws. */
export async function loadGameFlow(
  view: FlowDayView,
  gameId: string,
  options: Pick<FlowOptions, "withoutNumber"> = {},
): Promise<GameFlow | null> {
  return (await loadFlows(view, { ...options, ids: [gameId] }))[gameId] ?? null;
}
