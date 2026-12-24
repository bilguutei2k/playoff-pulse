// The shape a game's score and chance take over time, shared by the data side (which builds
// it from the stored score changes, the stored lineup changes or a live game's play-by-play)
// and the charts (which only draw it). Pure types: no fetch, no math.

/** Game seconds since tip: 0 to 2880 in regulation, 300 more for each overtime. */
export type GameSecond = number;

/** One point of the chance line: the home team's chance to win, from 0 to 1. */
export type ChancePoint = { t: GameSecond; home: number };

/** The score from this second on. The first point is 0 to 0 at the tip. */
export type ScorePoint = { t: GameSecond; away: number; home: number };

export type GameFlow = {
  gameId: string;
  /**
   * `scores`: every change of score. `lineups`: one point at each lineup change, coarser,
   * for finals stored before score changes were.
   */
  detail: "scores" | "lineups";
  /** Whether the game is over. A live game's line ends at `now`. */
  final: boolean;
  /** The last second the line reaches: the end of a final, the clock of a live game. */
  now: GameSecond;
  /** The whole game's length on the axis: 2880, plus 300 for each overtime reached. */
  length: GameSecond;
  /** Points by period, first quarter first; a live game's running period included. */
  periods: Array<{ away: number; home: number }>;
  /** In order of time, first at 0. */
  scores: ScorePoint[];
  /** In order of time, first at 0 (the forecast before tip), last at `now`. */
  chance: ChancePoint[];
};
