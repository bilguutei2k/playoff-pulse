import { Suspense } from "react";
import { GameFlowChart } from "@/components/charts/GameFlowChart";
import { GameMomentProvider } from "@/components/charts/GameMoment";
import { Hill } from "@/components/charts/Hill";
import { DayScoreboard } from "@/components/games/DayScoreboard";
import { SiteLink } from "@/components/layout/SiteLink";
import { Note } from "@/components/ui/Note";
import type { DayGame } from "@/lib/view/day";
import { LINE_NEEDS_SCRIPT, overtimeOf } from "@/lib/view/day-copy";
import { hillShape, landedMargin, leadBoard } from "@/lib/view/day-wall";
import { FIELD_BANDS, fieldHeights } from "@/lib/view/charts/field";
import { bandVars } from "@/lib/view/charts/place";
import type { GameFlow } from "@/lib/view/game-flow-types";
import { gameHref } from "@/lib/view/routes";
import { pairColors, teamDisplay, type TeamLine } from "@/lib/view/teams";

export type Flows = Record<string, GameFlow>;

/**
 * The lead game's chart. `flow` is a stored line, ready now; `pending` a line ESPN has to answer
 * for, which streams in later at the same height; with neither, the forecast's hill.
 */
export type LeadLine = { flow: GameFlow | null; pending: Promise<Flows> | null };

/** The field without its line: exactly as tall as the chart that takes its place. */
function EmptyField({ words }: { words?: string }) {
  return (
    <div className="v-chart v-chart-page v-flow">
      <div className="v-flow-field v-bands" style={bandVars("h", FIELD_BANDS, fieldHeights("lead").map(([, height]) => height))}>
        {words ? (
          <p className="gs-field-words">{words}</p>
        ) : (
          <noscript>
            <p className="gs-field-words">{LINE_NEEDS_SCRIPT}</p>
          </noscript>
        )}
      </div>
      <div className="v-flow-periods" />
    </div>
  );
}

function LeadChart({ flow, game }: { flow: GameFlow | null; game: DayGame }) {
  return flow && flow.chance.length > 0 ? (
    <GameFlowChart flow={flow} awayId={game.awayId} homeId={game.homeId} size="lead" />
  ) : (
    <EmptyField words="No minute-by-minute line yet." />
  );
}

async function PendingChart({ pending, game }: { pending: Promise<Flows>; game: DayGame }) {
  return <LeadChart flow={(await pending)[game.id] ?? null} game={game} />;
}

/**
 * The game that opens the day (which one: day-lead.ts): the big matchup and, to the window's
 * edges, how it went, or before tip every margin it can land on. Pointing at a moment of the
 * field moves the scoreboard.
 */
export function DayLead({ game, lines, modelVersion, line }: { game: DayGame; lines: Record<string, TeamLine>; modelVersion: string; line: LeadLine }) {
  const board = leadBoard(game, { lines, modelVersion });
  if (!board) return null;
  const { awayId, homeId } = game;
  const landed = landedMargin(game);
  const drawn = line.flow !== null || line.pending !== null;
  const hill = drawn ? null : hillShape(game);
  const full = (place: string) => (
    <SiteLink href={gameHref(game.id)} className={`v-link ${place}`}>
      Full game<span className="sr-only">: {teamDisplay(awayId).shortName} at {teamDisplay(homeId).shortName}</span>
    </SiteLink>
  );
  return (
    // Keyed by the game: when another takes the lead, no pointed-at moment of the last one stays.
    <GameMomentProvider key={game.id} className="gs-lead">
      <section aria-label="Lead game">
        <div className="pp-container">
          <div className="gs-board">
            <DayScoreboard board={board} colors={pairColors(awayId, homeId)} />
            {full("gs-full-low")}
          </div>
        </div>
        {hill ? (
          <div className="gs-hill">
            <Hill awayId={awayId} homeId={homeId} {...hill} landed={landed} />
            <div className="pp-container gs-hill-foot">
              {landed === null ? null : (
                <Note>No play-by-play is stored for this game: this is the forecast, and where the game landed.</Note>
              )}
              {full("gs-full-wide")}
            </div>
          </div>
        ) : (
          // Overtime fills the row of period scores, so the link gets the line under it. Known from
          // the game's status, not its line, so the height is right before the line arrives.
          <div className="gs-field" data-overtime={overtimeOf(game) ? "" : undefined}>
            {line.flow ? (
              <LeadChart flow={line.flow} game={game} />
            ) : (
              <Suspense fallback={<EmptyField />}>
                <PendingChart pending={line.pending!} game={game} />
              </Suspense>
            )}
            {full("gs-full-wide")}
          </div>
        )}
      </section>
    </GameMomentProvider>
  );
}
