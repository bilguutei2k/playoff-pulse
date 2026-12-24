// The front page's skyline: a column a team on one floor, best team first. The solid part
// reaches the rating now, the outlined part above it the rating at full strength, so the
// outline is what the players out today would add. The floor is not zero, because an Elo-type
// scale has none: columns compare only with one another, and the page says where they start.
//
// Places are percent of the plot, from its floor. Pure; tests in tests/charts-skyline.test.ts.

import { ELO_AVERAGE } from "@/lib/elo/scale";

/** Where the floor and the ceiling stand on an ordinary day. They move only by whole hundreds. */
const FLOOR = 1100;
const CEILING = 1700;
const STEP = 100;
/** A column shorter than this has no room for the figure written in it. */
const LEAST_COLUMN = 35;
/** The tallest column keeps this far under the ceiling, whose line would otherwise run along its top. */
const LEAST_AIR = 10;
/** "Average" stands on its line at the right, so the last sixth of the columns have to end below it. */
const CLEAR_OF_AVERAGE = 30;

export type SkylineTeam = {
  teamId: string;
  /** The rating at full strength, whole. */
  elo: number;
  /** The rating now, whole; null when the model does not count absences. */
  eloNow: number | null;
};

export type SkylineColumn = {
  teamId: string;
  /** Top of the solid part: the rating now, or full strength where there is no "now". */
  solid: number;
  /** Top of the outlined part, or null when nobody's absence costs a point. */
  outline: number | null;
  /** The higher of the two: the figure for full strength stands on it. */
  top: number;
};

export type Skyline = {
  /** The rating the columns start at, and the one the plot ends at. */
  floor: number;
  ceiling: number;
  lines: Array<{ value: number; at: number; average: boolean }>;
  /** Whether the word "Average" has clear ground at the right end of its line. */
  nameAverage: boolean;
  columns: SkylineColumn[];
};

/** `teams` in the order they stand, best first. */
export function skyline(teams: readonly SkylineTeam[]): Skyline {
  const solidOf = ({ elo, eloNow }: SkylineTeam) => eloNow ?? elo;
  const lowest = Math.min(Infinity, ...teams.map((team) => Math.min(team.elo, solidOf(team))));
  const highest = Math.max(-Infinity, ...teams.map((team) => Math.max(team.elo, solidOf(team))));
  let [floor, ceiling] = [FLOOR, CEILING];
  while (lowest < floor + LEAST_COLUMN) floor -= STEP;
  while (highest > ceiling - LEAST_AIR) ceiling += STEP;

  const at = (value: number) => Math.round(((value - floor) / (ceiling - floor)) * 10_000) / 100;
  const lines = [];
  for (let value = floor + STEP; value <= ceiling; value += STEP) lines.push({ value, at: at(value), average: value === ELO_AVERAGE });

  const columns = teams.map((team): SkylineColumn => {
    const solid = at(solidOf(team));
    const full = at(team.elo);
    // A rating now above full strength can only come from rounding or a player rated below his
    // stand-ins. The column then stands at its rating now, and there is nothing to outline.
    return { teamId: team.teamId, solid, outline: team.elo - solidOf(team) >= 1 ? full : null, top: Math.max(solid, full) };
  });
  const last = teams.slice(-Math.ceil(teams.length / 6));
  return {
    floor,
    ceiling,
    lines,
    nameAverage: last.every((team) => Math.max(team.elo, solidOf(team)) <= ELO_AVERAGE - CLEAR_OF_AVERAGE),
    columns,
  };
}
