// Which game opens a day page. A rule, never a choice, so it can be checked and so the page
// does not change its mind while it refreshes itself. Pure; tests in tests/view-day-page.test.ts.
//
//   1. Of the games being played, the first to have tipped: it stays until it is over.
//   2. Else the next to tip.
//   3. Else the final 548's seal was furthest off on, by the record's own Brier score: the day's
//      biggest miss when a favorite lost, and the shakiest favorite when none did.
//
// Games that tip together are told apart by how close the day's first seal had them to even.
// A live estimate is never used: it moves every minute and would swap the page's first game.
// A game without a number (missed, before the record, no number yet) has nothing to draw and
// never leads; a postponed one is not being played.

import type { DayGame, DayKind } from "@/lib/view/day";
import { finalRow } from "@/lib/view/day-summary";

type LeadFields = Pick<DayGame, "id" | "tipUtc" | "status" | "missed" | "forecast" | "projection" | "sealRows">;

/** The number the game had first: its first seal by the shown model, else the number shown now. */
function firstChance(game: LeadFields): number {
  const { forecast, projection } = game;
  const first = forecast?.source === "sealed" ? game.sealRows.find((row) => row.modelVersion === forecast.modelVersion) : undefined;
  return first?.homeWinProbability ?? forecast?.homeWinProbability ?? projection?.homeWinProbability ?? 0.5;
}

/** Earlier tip first, then the closer game, then the ID, so two renders always agree. */
function byTip(a: LeadFields, b: LeadFields): number {
  return (
    Date.parse(a.tipUtc) - Date.parse(b.tipUtc) ||
    Math.abs(firstChance(a) - 0.5) - Math.abs(firstChance(b) - 0.5) ||
    a.id.localeCompare(b.id)
  );
}

/** A missed game may still carry the provisional number it tipped with; that is not one to show. */
export const hasNumber = (game: Pick<DayGame, "forecast" | "projection" | "missed">): boolean =>
  !game.missed && (game.forecast !== null || game.projection !== null);

/** The game that opens the day's page, or null when no game of the day has a number. */
export function leadGame(games: readonly DayGame[], kind: DayKind): DayGame | null {
  const numbered = games.filter(hasNumber);
  const of = (status: DayGame["status"]) => numbered.filter((game) => game.status === status).sort(byTip);
  const live = of("in-progress")[0];
  if (live) return live;
  const next = of("scheduled")[0] ?? null;
  const [final] = numbered
    .flatMap((game) => {
      const brier = finalRow(game)?.brier ?? null;
      return brier === null ? [] : [{ game, brier }];
    })
    .sort((a, b) => b.brier - a.brier || byTip(a.game, b.game));
  // On a past day a game still "scheduled" was not played: nothing is next.
  if (kind === "past") return final?.game ?? next;
  return next ?? final?.game ?? null;
}
