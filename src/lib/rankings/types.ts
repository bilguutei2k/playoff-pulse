// Types of the 548 Top 20: the in-house dataset (data/rankings/{month}/inhouse.json, written
// by scripts/rankings/build-inhouse.ts), the criteria (criteria.json, every weight and
// parameter of docs criteria v1), the optional outside inputs keyed by ESPN athlete ID, and
// the ranking the engine returns. Pure data only.
//
// Nothing under src/lib/season/, src/lib/model/ or src/lib/score/ may import this folder.

/** Regular season or playoffs. Play-in games belong to neither and are never counted. */
export type Phase = "regular" | "playoff";

/** Counting totals of a season phase. */
export type Totals = {
  points: number;
  offensiveRebounds: number;
  defensiveRebounds: number;
  rebounds: number;
  assists: number;
  steals: number;
  blocks: number;
  turnovers: number;
  fouls: number;
  fieldGoalsMade: number;
  fieldGoalsAttempted: number;
  threePointersMade: number;
  threePointersAttempted: number;
  freeThrowsMade: number;
  freeThrowsAttempted: number;
};

export type Rates = {
  points: number;
  rebounds: number;
  assists: number;
  steals: number;
  blocks: number;
  turnovers: number;
};

/** One player's season phase (all teams together). */
export type SeasonLine = {
  teamIds: string[];
  games: number;
  starts: number;
  minutes: number;
  /** On-court possessions: stint counts where the game has stints, the box estimate otherwise. */
  possessions: number;
  /** Games whose possessions came from stints and from the box estimate. */
  possessionGames: { stints: number; estimate: number };
  totals: Totals;
  perGame: Rates & { minutes: number };
  per75: Rates;
  /** True shooting, PTS / (2 (FGA + 0.44 FTA)); null with no attempts. */
  ts: number | null;
  /** ts over that season phase's league TS% from the same data; null with no attempts. */
  rts: number | null;
};

/** On/off from stints, one season phase, all his teams pooled. */
export type OnOff = {
  /** Games he played that had stints. */
  games: number;
  onPossessions: number;
  /** Team points minus opponent points per 100 possessions while he was on the court. */
  onNet: number;
  offPossessions: number;
  /** The same while he was off the court, in the games he played; null with no off-court stints. */
  offNet: number | null;
};

/** One team-season phase he played in. */
export type TeamSeason = {
  season: number;
  phase: Phase;
  teamId: string;
  /** The team's games in that phase (for the season to date). */
  teamGames: number;
  gamesPlayed: number;
  minutes: number;
  /** "in-house" box lines, or "bbref" (playoffs 2023-24 to 2025-26: Basketball Reference's complete tables). */
  minutesSource: "in-house" | "bbref";
  /** Mean opponent- and home-adjusted team margin per 100 possessions in the in-house games he played; null with none. */
  adjustedNet: number | null;
  /** 548 box rating used for credit share: his piece on that team (regular season), or his season value (playoffs). Null without one. */
  rating548: number | null;
  /** His BPM on that team (Basketball Reference per-team row); null without one. */
  bpm: number | null;
  /** (rating + 2) × minutes, positives only, over the same summed over the team's top 8 by that product; null without a rating. */
  creditShare548: number | null;
  /** The same with BPM. */
  creditShareBpm: number | null;
  /** creditShare548 from team-centred ratings (rating − the team's minutes-weighted mean rating in that phase). Absent in datasets built before 2026-12-12. */
  creditShare548Centred?: number | null;
  /** creditShareBpm from team-centred BPM. Absent in datasets built before 2026-12-12. */
  creditShareBpmCentred?: number | null;
  /** His rank on the team by minutes in that phase (1 = most). */
  minutesRank: number;
};

export type Absence = { start: string; end: string; games: number };

/** Regular-season availability for one season: team games while on the team, by his own log. */
export type SeasonAvailability = {
  teamGames: number;
  gamesPlayed: number;
  /** Every continuous run of team games he did not play, oldest first. */
  absences: Absence[];
};

export type PlayoffRound = "first-round" | "conference-semifinal" | "conference-final" | "finals";

export type Series = {
  season: number;
  teamId: string;
  round: PlayoffRound;
  opponentId: string;
  /** Null when the data do not show four wins for either side. */
  won: boolean | null;
  wins: number;
  losses: number;
  /** His minutes in the series' built games (0 when he did not play). */
  minutes: number;
  /** He played in the series: minutes > 0, or a game is missing and bbref shows more playoff games than the built ones. */
  played: boolean;
  /** Games of the series with no ESPN summary (2026: eight games). */
  missingGames: number;
  /** His rank on the team by minutes over the whole playoff run (null when he played none). */
  runMinutesRank: number | null;
};

export type InjuryStatus = {
  teamId: string;
  /** The report status letter (O, D, Q, P, A) or null when the row came from box scores. */
  status: string | null;
  reason: string | null;
  source: string;
  /** The team injury report's time (ET, as the live file gives it) when the row came from the report; null otherwise. */
  reportAt: string | null;
  /** His team's most recent games he has missed in a row. */
  gamesMissed: number;
};

/** The 548 score's numbers for one player. */
export type ScoreRecord = {
  /** Each season's box rating (possession-weighted over his team pieces), by ending year; 2027 is this season's own piece. */
  box: Record<string, number>;
  /** His box pieces per team-season: [season, teamId, possessions, minutes, rating]. */
  pieces: Array<[number, string, number, number, number]>;
  /** The on-court part δ at the end of 2025-26 (carried file); null when absent. */
  onCourtEnd2026: number | null;
  /** End of 2025-26: the book value over every season to 2025-26 plus the carried δ; null when he had no piece. */
  end2026: { box: number; onCourt: number; score: number } | null;
  /** The published live values (player index); null when he is not in it. */
  published: { score: number | null; scoreBox: number | null; scoreOnCourt: number | null; scoreShare: number | null; impact: number | null } | null;
};

export type InhousePlayer = {
  athleteId: string;
  name: string;
  position: string | null;
  /** His team in his latest stored game of 2026-27 (or the injury listing team). */
  teamId: string;
  /** seasons[season][phase]; a missing key means he did not play in it. */
  seasons: Record<string, Partial<Record<Phase, SeasonLine>>>;
  onOff: Record<string, Partial<Record<Phase, OnOff>>>;
  teamSeasons: TeamSeason[];
  /** Playoff minutes per season (Basketball Reference for 2023-24 to 2025-26). */
  playoffMinutes: Record<string, number>;
  availability: Record<string, SeasonAvailability>;
  series: Series[];
  score: ScoreRecord;
  /** Σ recency × (regular minutes + playoff factor × playoff minutes), 2023-24 to today. */
  weightedMinutes: number;
  /** In the reference pool: his current team's top 8 by weighted minutes. */
  inPool: boolean;
  injury: InjuryStatus | null;
  /** Field to the reason it is missing. */
  missing: Record<string, string>;
};

export type LeagueSeason = {
  /** League TS% from the same data, per phase. */
  ts: Partial<Record<Phase, number>>;
  /** Mean home margin per 100 possessions in that season's regular-season games (non-neutral). */
  homeEdge: number;
  /** Each team's regular-season net per 100 (plain, to date for the live season). */
  teamNet: Record<string, number>;
  games: Partial<Record<Phase, number>>;
};

export type InhouseDataset = {
  version: 1;
  /** The latest ET date whose games are included. */
  throughEtDate: string;
  sources: Record<string, string>;
  /** Formulas and choices, in words. */
  notes: string[];
  league: Record<string, LeagueSeason>;
  /** Team ID → 2026-27 regular-season record today. */
  teamRecords?: Record<string, { wins: number; losses: number }>;
  players: InhousePlayer[];
};

// ---------------------------------------------------------------------------
// Outside inputs (Stage 2), keyed by ESPN athlete ID
// ---------------------------------------------------------------------------

/** One season-phase value of a seasonal metric with the minutes behind it. */
export type MetricEntry = { season: number; phase: Phase; value: number; minutes: number };

/** One awards season: voting shares and whether he received any vote in any award table. */
export type AwardsSeason = { allNba: number; mvp: number; anyVotes: boolean; games: number };

/** Grader name to the three traits, each 0-10. */
export type PanelGrades = Record<string, { scalability: number; playoffTranslatability: number; defensiveVersatility: number }>;

/** data/rankings/{month}/status.json, written by the lead after the injury facts are verified. */
export type StatusFile = {
  outForSeason: Array<{ athleteId: string; name: string; reason: string; source: string; sourceDate: string }>;
  outLong: Array<{ athleteId: string; name: string; injury: string; expectedReturn: string; source: string; sourceDate: string }>;
};

export type ExternalInputs = {
  /** Running metric ID → athlete ID → today's value. */
  running?: Record<string, Record<string, number>>;
  /** Seasonal metric ID (bpm, lebron) → athlete ID → entries. BPM playoff entries also feed the playoff lift. */
  seasonal?: Record<string, Record<string, MetricEntry[]>>;
  /** Athlete ID → ISO birth date. */
  birthDates?: Record<string, string>;
  /** Athlete ID → season (ending year) → awards. A player absent here has no awards input. */
  awards?: Record<string, Record<string, AwardsSeason>>;
  /** List ID → athlete ID → rank (1 = best); unranked players are absent. */
  mediaLists?: Record<string, Record<string, number>>;
  /** Athlete ID → panel grades (optional; absent = 0 points). */
  panel?: Record<string, PanelGrades>;
  /** Athlete IDs ruled out for the whole season (left off, listed separately). */
  outForSeason?: string[];
  /** Athlete IDs the lead rules currently out for more than six weeks: the part above the base × outLongFactor, after availability. */
  outLong?: string[];
};
