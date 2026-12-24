// What the odds page says in words and figures beside the road to the title. Published numbers,
// printed the way the site prints season odds. Pure, and small enough for the browser. Tests:
// tests/odds-road.test.ts.

import { formatChance } from "@/lib/utils/format";
import { FUNNEL_STEPS, isOut, type Funnel, type FunnelTeam, type RoadChances } from "@/lib/view/charts/funnel";
import type { OddsRow } from "@/lib/view/odds";

export function roadTeams(rows: readonly OddsRow[]): FunnelTeam[] {
  return rows.map((row) => ({
    teamId: row.teamId,
    conference: row.conference,
    chances: [row.makePlayoffs, row.reachSemifinals, row.reachConferenceFinals, row.reachFinals, row.champion],
  }));
}

/**
 * Beside a team's name at the outer edge: its chance to make the playoffs, and once that is
 * settled (`exact`, past the regular season) where it stands: "in", "out" or "won".
 */
export function roadWord(chances: RoadChances, exact: boolean): string {
  if (exact) {
    if (chances[4] === 1) return "won";
    if (isOut(chances)) return "out";
    if (chances[0] === 1) return "in";
  }
  return formatChance(chances[0], { exact });
}

/** Beside the tile: "win the title" (the page puts "to" before it where there is room), or what happened. */
export function titleWords(title: number, exact: boolean): string {
  return exact && title === 1 ? "won the title" : "win the title";
}

/** One team's road read out: "Playoffs >99%, Semifinals 86%, Conf. finals 64%, Finals 43%, title 21%". */
export function roadText(chances: RoadChances, exact: boolean): string {
  return [...FUNNEL_STEPS.map((step) => step.label), "title"].map((label, i) => `${label} ${formatChance(chances[i], { exact })}`).join(", ");
}

/** Whether every one of these teams is settled as out of the playoffs, so that one phrase says it for all. */
export function allMissed(teams: ReadonlyArray<RoadChances>, exact: boolean): boolean {
  return exact && teams.length > 0 && teams.every(([playoffs]) => playoffs === 0);
}

/** What the drawing's colors mean today: the forecast in team colors and, once series are over, what happened in black. */
export function roadKey({ west, east }: Funnel): string {
  const alive = [...west.bands, ...east.bands].filter((band) => !band.out);
  const past = alive.some((band) => band.settled > 0);
  const ahead = alive.some((band) => band.settled < FUNNEL_STEPS.length - 1);
  const color = "In color: the likeliest to win the title";
  return past ? (ahead ? `Black: rounds already won. ${color}` : "Black: rounds already won") : color;
}
