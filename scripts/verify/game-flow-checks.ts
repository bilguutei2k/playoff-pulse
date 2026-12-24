// Checks for the score-and-chance lines the site draws (src/lib/view/game-flow.ts): what must
// hold for any game, on synthetic ones, and a look at the days the job has stored. Runs offline.

import assert from "node:assert/strict";
import { addUpScoring, flowProblem, gameSeconds, type ScoringEvent, type StoredFlowGame } from "../../src/lib/season/game-flow-store";
import type { SeasonGame } from "../../src/lib/season/types";
import { flowFromPlays, flowFromStored } from "../../src/lib/view/game-flow";
import type { GameFlow } from "../../src/lib/view/game-flow-types";
import { listedFlowFiles } from "../live/site-files";

const basket = (period: number, clockSeconds: number, side: "home" | "away", points = 2): ScoringEvent => ({ period, clockSeconds, side, points });

function stored(events: readonly ScoringEvent[], periodsPlayed: number): StoredFlowGame {
  const { changes, periods } = addUpScoring(events, periodsPlayed);
  const [, awayScore, homeScore] = changes.at(-1)!;
  return {
    gameId: "synthetic",
    homeId: "1",
    awayId: "2",
    homeScore,
    awayScore,
    source: "plays",
    seconds: gameSeconds(periodsPlayed),
    periods,
    changes,
    rejected: null,
    tries: 1,
  };
}

function checkLine(flow: GameFlow, pregame: number, what: string): void {
  assert.ok(flow.chance.every((point) => point.home >= 0 && point.home <= 1), `${what}: every chance must be a probability.`);
  assert.ok(flow.chance.slice(1).every((point, index) => point.t > flow.chance[index].t), `${what}: the chance line must only go forward in time.`);
  assert.deepEqual(flow.chance[0], { t: 0, home: pregame }, `${what}: the line must start at the number shown before tip.`);
  assert.equal(flow.chance.at(-1)!.t, flow.now, `${what}: the line must end where the game stands.`);
  assert.deepEqual(flow.scores[0], { t: 0, away: 0, home: 0 }, `${what}: the score must start at 0 to 0.`);
}

/** What must hold for the chance line of any game: bounds, order, both ends, and the right side favored. */
export function checkFlowInvariants(): void {
  const pregame = { homeWinProbability: 0.62, expectedMargin: 3.3 };
  const even: ScoringEvent[] = [1, 2, 3, 4].flatMap((period) =>
    [600, 400, 200].flatMap((clock) => [basket(period, clock, "home"), basket(period, clock - 20, "away")]),
  );
  const won = stored([...even, basket(4, 30, "home", 3)], 4);
  const overtime = stored([...even, basket(5, 200, "away", 3), basket(5, 100, "home", 2)], 5);
  for (const [game, winner, what] of [[won, 1, "a regulation game"], [overtime, 0, "an overtime game"]] as const) {
    assert.equal(flowProblem({ ...game, awayScore: game.awayScore, homeScore: game.homeScore }), null, `${what} must pass the audit.`);
    const flow = flowFromStored(game, pregame)!;
    checkLine(flow, 0.62, what);
    assert.equal(flow.chance.at(-1)!.home, winner, `${what}: a final must end on the winner's side.`);
    assert.equal(flow.length, game.seconds, `${what}: the axis must be the game's length.`);
  }
  // More points for the home side at any moment can only raise its chance from there on.
  const chanceAt = (events: ScoringEvent[]) =>
    flowFromPlays({ gameId: "synthetic", events }, {
      period: 3,
      clockSeconds: 300,
      awayScore: events.filter((event) => event.side === "away").reduce((sum, event) => sum + event.points, 0),
      homeScore: events.filter((event) => event.side === "home").reduce((sum, event) => sum + event.points, 0),
      homeChance: null,
    }, pregame);
  const start = even.filter((event) => event.period < 3);
  const level = chanceAt(start);
  const ahead = chanceAt([...start, basket(3, 500, "home", 3)]);
  const behind = chanceAt([...start, basket(3, 500, "away", 3)]);
  checkLine(level, 0.62, "a live game");
  assert.ok(
    behind.chance.at(-1)!.home < level.chance.at(-1)!.home && level.chance.at(-1)!.home < ahead.chance.at(-1)!.home,
    "A basket must move the chance toward the side that scored.",
  );
  // Equal teams with an equal score stay even, however long nobody scores.
  const flat = flowFromPlays({ gameId: "synthetic", events: [] }, { period: 2, clockSeconds: 10, awayScore: 0, homeScore: 0, homeChance: null }, { homeWinProbability: 0.5, expectedMargin: 0 });
  assert.ok(flat.chance.length > 40 && flat.chance.every((point) => Math.abs(point.home - 0.5) < 1e-9), "Equal teams must stay even at 0 to 0.");
}

/**
 * The stored days (data/live/flow/{seasonLabel}/{etDate}.json). The manifest lists only files
 * that pass `flowDayProblems`, and `checkSiteFiles` holds it to exactly those, so nothing here
 * fails: a display-only file must not stop a push that carries seals. What is left out, and a
 * line audited against another final than the games file has, is printed.
 */
export function reportFlowStore(liveDirectory: string, seasonLabel: string, games: readonly SeasonGame[]): void {
  const { files, left } = listedFlowFiles(liveDirectory, seasonLabel);
  for (const { file, problem } of left) console.warn(`Warning: score flow ${file} is not listed for the site: ${problem}`);
  if (files.size === 0) {
    console.log("No score flows stored yet.");
    return;
  }
  const finals = new Map(games.filter((game) => game.status === "final").map((game) => [game.id, game]));
  const flows = [...files.values()].flatMap((content) => Object.values((JSON.parse(content) as { games: Record<string, StoredFlowGame> }).games));
  const stale = flows.filter((flow) => {
    const game = finals.get(flow.gameId);
    return game && (game.homeScore !== flow.homeScore || game.awayScore !== flow.awayScore);
  });
  for (const flow of stale) console.warn(`Warning: the score flow of game ${flow.gameId} ends on another score than the games file; the site does not show it.`);
  const from = (source: StoredFlowGame["source"]) => flows.filter((flow) => flow.source === source).length;
  console.log(
    `Score flows hold: ${flows.length} games over ${files.size} days, ${from("plays")} from their plays, ${from("stints")} from lineup changes, ${from(null)} with no line and a reason.`,
  );
}
