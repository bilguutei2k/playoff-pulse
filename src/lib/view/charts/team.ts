// A team as a chart names it, and the pair two teams make in one game.

import { inkOn } from "@/lib/season/team-colors";
import { pairColors, teamColor, teamDisplay } from "@/lib/view/teams";

export type ChartTeam = {
  id: string;
  /** "POR". */
  code: string;
  /** "Trail Blazers". */
  name: string;
  /** What the team wears in this chart. */
  color: string;
  /** Ink or white: what words on that color print in. */
  ink: string;
};

export type ChartPair = { away: ChartTeam; home: ChartTeam };

function chartTeam(id: string, color: string): ChartTeam {
  const { code, shortName } = teamDisplay(id);
  return { id, code, name: shortName, color, ink: inkOn(color) };
}

/** The two teams of a game in the colors they wear against each other. */
export function chartPair(awayId: string, homeId: string): ChartPair {
  const [away, home] = pairColors(awayId, homeId);
  return { away: chartTeam(awayId, away), home: chartTeam(homeId, home) };
}

/** One team on its own, in its first color. */
export function soloTeam(id: string): ChartTeam {
  return chartTeam(id, teamColor(id));
}
