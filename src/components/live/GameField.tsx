/**
 * GameField: what runs to the window's edges under the scoreboard: the chance through the game
 * with its period scores and the lead under it, or, for a game without a stored line, the hill
 * of every margin the forecast allowed, with where the game landed. A game nobody forecast has
 * its period scores and the lead only.
 *
 * `flow` may still be on its way (a live game's line is one request to ESPN): put the component
 * under <Suspense fallback={<GameFieldWait />}>, a gray field of the same height.
 */
import { GameFlowChart } from "@/components/charts/GameFlowChart";
import { Hill } from "@/components/charts/Hill";
import { impliedSpread } from "@/lib/season/spread";
import type { DayGame } from "@/lib/view/day";
import { LINE_DEFINITION, LINE_NEEDS_SCRIPT } from "@/lib/view/day-copy";
import type { GameFlow } from "@/lib/view/game-flow-types";

function without(game: DayGame): string | null {
  if (game.status === "final") return "No play-by-play is stored for this game: this is the forecast, and where the game landed.";
  return game.status === "in-progress" ? "No play-by-play could be read for this game just now: this is the forecast from before tip." : null;
}

export async function GameField({ game, flow: coming }: { game: DayGame; flow: GameFlow | null | Promise<GameFlow | null> }) {
  const flow = await coming;
  if (flow && (flow.chance.length > 0 || flow.scores.length > 1)) {
    return (
      <div className="ga-field">
        <GameFlowChart flow={flow} awayId={game.awayId} homeId={game.homeId} />
        {/* "lineups": older finals until the job has read their plays. Nobody should take its steps for baskets. */}
        {flow.chance.length > 0 || flow.detail === "lineups" ? (
          <div className="pp-container">
            <p className="v-gray v-small ga-hill-note">
              {[flow.chance.length > 0 ? LINE_DEFINITION : null, flow.detail === "lineups" ? "This one has one point per lineup change, not one per basket." : null]
                .filter(Boolean)
                .join(" ")}
            </p>
          </div>
        ) : null}
      </div>
    );
  }
  const number = game.forecast ?? game.projection;
  if (!number) return null;
  const landed = game.status === "final" && game.homeScore !== null && game.awayScore !== null ? game.homeScore - game.awayScore : null;
  const note = without(game);
  return (
    <>
      <div className="ga-hill">
        <Hill
          awayId={game.awayId}
          homeId={game.homeId}
          expectedMargin={number.expectedMargin}
          spread={impliedSpread(number.expectedMargin, number.homeWinProbability)}
          landed={landed}
        />
      </div>
      {note ? (
        <div className="pp-container">
          <p className="v-gray v-small ga-hill-note">{note}</p>
        </div>
      ) : null}
    </>
  );
}

/** The field's place while its line is read. */
export function GameFieldWait() {
  return (
    <div className="ga-field ga-wait">
      <i aria-hidden />
      <noscript>
        <p className="pp-container v-gray v-small">{LINE_NEEDS_SCRIPT}</p>
      </noscript>
    </div>
  );
}
