// Season-odds adjustments to current absences, policy revision 4 of live-2026.27-v2
// (src/lib/season/policy-revisions.ts). Pure and deterministic. The frozen engine
// (`injury-model.ts`, `live-injury.ts`) is not changed: the job and `verify:live` take its
// `currentAbsences` list, pass it through `adjustAbsences`, and spread the result with
// `seasonAvailabilityFrom`. Seals never read this: a seal charges report-listed players
// (and an unfiled side's current absences) through the frozen engine, exactly as before.
//
// Two rules, in this order:
//   1. Moved players. A team no longer carries an absence for a player whose most recent
//      injury-report listing since his last box-score appearance is with other teams only:
//      he has joined that team, which charges him itself if he is out. The listing is the
//      latest across the season's stored report points, not only the latest report, so the
//      move holds between slates and on nights the new team's report omits him or is not
//      filed (2026-12-09 correction). A player whose latest listing names both teams keeps
//      both charges, because each team's own report is its word on its roster and this rule
//      only removes a charge inferred from box scores.
//   2. Not expected back. A player on `NOT_EXPECTED_BACK` whom his team still has as an
//      absence is charged for every remaining game, regular season and postseason, instead
//      of the return table's estimate. An entry stops applying by itself once he appears in
//      a box score after its `since` date; the job logs that and records it in health.json,
//      and the entry is then removed by a pull request.
//
// Each function is generic over the absence row, so v2m's identical `CurrentAbsence` type
// takes the same adjustment once it is published.

import type { StoredLine } from "@/lib/season/box-scores";
import { simulationAbsences, type CurrentAbsence, type ReportPoint } from "@/lib/season/injury-model";
import { pendingRegularGames } from "@/lib/season/live-injury";
import type { SimulationAbsences } from "@/lib/season/simulate";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { PublishedAbsence, SeasonGame } from "@/lib/season/types";

/** A player the site's owner has judged not expected back this season, from public news. */
export type NotExpectedBack = {
  readonly athleteId: string;
  /** ESPN team ID of the team that carries his absence. */
  readonly teamId: string;
  /** ET date he stepped away or was ruled out; a box score after it ends the entry. */
  readonly since: string;
  /** What the injury lists and the team page show in place of an expected return. */
  readonly label: string;
};

/**
 * Changed only by a pull request, never by a data edit (AGENTS.md, live rules). Remove an
 * entry when he returns or the job reports that it lapsed; add one only on reliable public
 * news that the player will not play again this season.
 */
export const NOT_EXPECTED_BACK: readonly NotExpectedBack[] = Object.freeze([
  Object.freeze({
    // Kristaps Porziņģis, Golden State Warriors: listed "Not With Team" since he stepped away.
    athleteId: "3102531",
    teamId: "9",
    since: "2026-11-06",
    label: "Stepped away (Nov 6) · not expected back",
  }),
]);

/**
 * The most postseason games a team can play: two play-in games and four best-of-seven
 * rounds. A not-expected-back player's expected games are his team's pending regular-season
 * games plus this, so `simulationAbsences` charges him in every simulated game.
 */
export const MAX_POSTSEASON_GAMES = 30;

/** The fields the rules read; both v2's and v2m's `CurrentAbsence` have them. */
export type AbsenceLike = { teamId: string; athleteId: string; expectedGames: number };

export type AbsenceAdjustmentInput = {
  /** Each player's latest report listing since his last box-score appearance (`latestListings`). */
  listings: ReadonlyMap<string, PlayerListing>;
  /** Pending regular-season games by team (`pendingRegularGames`). */
  pending: Readonly<Record<string, number>>;
  /** Each player's latest live-season box-score appearance, ET date (`lastAppearances`). */
  lastAppearance: ReadonlyMap<string, string>;
  /** Defaults to `NOT_EXPECTED_BACK`; tests pass their own. */
  notExpectedBack?: readonly NotExpectedBack[];
};

export type MovedAbsence = {
  /** The team that no longer carries him. */
  teamId: string;
  athleteId: string;
  /** Teams his latest listing names, in `SEASON_TEAMS` order. */
  listedBy: string[];
};

export type AbsenceAdjustment<A extends AbsenceLike> = {
  /** The adjusted list, in input order, without the moved players' rows. */
  current: A[];
  /** Entries applied: his team had him as an absence, and he is now charged to the end. */
  applied: NotExpectedBack[];
  /** Entries that no longer apply: he appeared in a box score after `since`. */
  lapsed: Array<NotExpectedBack & { appearedEtDate: string }>;
  /** Entries in force whose team does not have him as an absence on this run. */
  idle: NotExpectedBack[];
  /** Rows removed by the moved-player rule. */
  moved: MovedAbsence[];
};

const keyOf = (teamId: string, athleteId: string) => `${teamId}:${athleteId}`;

/** Each player's latest ET date with a line in a stored live-season box score. */
export function lastAppearances(
  games: readonly SeasonGame[],
  boxScores: (gameId: string) => Record<string, readonly StoredLine[]> | undefined,
): Map<string, string> {
  const latest = new Map<string, string>();
  for (const game of games) {
    if (game.status !== "final") continue;
    const box = boxScores(game.id);
    if (!box) continue;
    for (const lines of Object.values(box)) {
      for (const [athleteId] of lines) {
        const seen = latest.get(athleteId);
        if (seen === undefined || game.etDate > seen) latest.set(athleteId, game.etDate);
      }
    }
  }
  return latest;
}

/** A player's most recent injury-report listing: the report's time and the teams listing him then. */
export type PlayerListing = { at: string; teamIds: string[] };

/**
 * Each player's most recent listing on any of `points` (report times are Eastern wall clock,
 * so they order as strings), counting only reports on a later ET date than his last box-score
 * appearance: a listing from before he last played says nothing about where he is now. Teams
 * listing him at that same latest time are all kept, in `SEASON_TEAMS` order.
 */
export function latestListings(
  points: Iterable<ReportPoint | null | undefined>,
  lastAppearance: ReadonlyMap<string, string>,
): Map<string, PlayerListing> {
  const latest = new Map<string, { at: string; teams: Set<string> }>();
  for (const point of points) {
    if (!point) continue;
    for (const row of point.rows) {
      if (row.athleteId === null) continue;
      const appeared = lastAppearance.get(row.athleteId);
      if (appeared !== undefined && point.at.slice(0, 10) <= appeared) continue;
      const seen = latest.get(row.athleteId);
      if (seen === undefined || point.at > seen.at) latest.set(row.athleteId, { at: point.at, teams: new Set([row.teamId]) });
      else if (point.at === seen.at) seen.teams.add(row.teamId);
    }
  }
  const order = SEASON_TEAMS.map((team) => team.id);
  return new Map(
    [...latest].map(([athleteId, { at, teams }]) => [athleteId, { at, teamIds: order.filter((teamId) => teams.has(teamId)) }]),
  );
}

/** Both rules, applied to the engine's current absences. The input list is not changed. */
export function adjustAbsences<A extends AbsenceLike>(
  current: readonly A[],
  input: AbsenceAdjustmentInput,
): AbsenceAdjustment<A> {
  const list = input.notExpectedBack ?? NOT_EXPECTED_BACK;
  const listedBy = (athleteId: string) => input.listings.get(athleteId)?.teamIds ?? [];

  const moved: MovedAbsence[] = [];
  const kept: A[] = [];
  for (const absence of current) {
    const teams = listedBy(absence.athleteId);
    if (!teams.includes(absence.teamId) && teams.length > 0) {
      moved.push({ teamId: absence.teamId, athleteId: absence.athleteId, listedBy: teams });
    } else {
      kept.push(absence);
    }
  }

  const inForce = new Map<string, NotExpectedBack>();
  const lapsed: AbsenceAdjustment<A>["lapsed"] = [];
  for (const entry of list) {
    const appeared = input.lastAppearance.get(entry.athleteId);
    if (appeared !== undefined && appeared > entry.since) lapsed.push({ ...entry, appearedEtDate: appeared });
    else inForce.set(keyOf(entry.teamId, entry.athleteId), entry);
  }
  const applied: NotExpectedBack[] = [];
  const adjusted = kept.map((absence) => {
    const entry = inForce.get(keyOf(absence.teamId, absence.athleteId));
    if (!entry) return absence;
    applied.push(entry);
    return { ...absence, expectedGames: (input.pending[absence.teamId] ?? 0) + MAX_POSTSEASON_GAMES };
  });
  const idle = [...inForce.values()].filter((entry) => !applied.includes(entry));
  return { current: adjusted, applied, lapsed, idle, moved };
}

export type AdjustedSeasonAvailability = {
  current: CurrentAbsence[];
  simulation: SimulationAbsences;
  /** Points each team gives up in its next simulated game. */
  absencePoints: Record<string, number>;
};

/** `seasonAvailability` (live-injury.ts) on an already adjusted list: the same spread and next-game points. */
export function seasonAvailabilityFrom(
  current: CurrentAbsence[],
  games: readonly SeasonGame[],
): AdjustedSeasonAvailability {
  const pending = pendingRegularGames(games);
  const simulation = simulationAbsences(current, pending);
  const absencePoints: Record<string, number> = {};
  for (const team of SEASON_TEAMS) {
    absencePoints[team.id] = pending[team.id] > 0 ? simulation.regular[team.id][0] : simulation.postseason[team.id];
  }
  return { current, simulation, absencePoints };
}

/** What the published lists carry for a not-expected-back player. */
export type NotExpectedBackLabel = { since: string; label: string };

/** The applied entry for this team and player, if any. */
export function notExpectedBackFor(
  applied: readonly NotExpectedBack[],
  teamId: string,
  athleteId: string | null,
): NotExpectedBackLabel | null {
  const entry = applied.find((row) => row.teamId === teamId && row.athleteId === athleteId);
  return entry ? { since: entry.since, label: entry.label } : null;
}

/** The state's absence list with each applied entry's label on its row. */
export function labelPublishedAbsences(
  absences: readonly PublishedAbsence[],
  applied: readonly NotExpectedBack[],
): PublishedAbsence[] {
  return absences.map((row) => {
    const label = notExpectedBackFor(applied, row.teamId, row.athleteId);
    return label ? { ...row, notExpectedBack: label } : row;
  });
}

/** One row of a team injury list, as far as this module reads and writes it. */
type InjuryListRow = {
  athleteId: string | null;
  source: string;
  points: number;
  notExpectedBack?: NotExpectedBackLabel;
};

/**
 * The team injury lists with each applied entry's label on its rows, and without the
 * zero-point box-score rows of players the moved-player rule took off their old team (on
 * a report slate the list shows every player who missed recent games at 0, as at a seal).
 * Rows with points are kept: they are the seal rules' drivers, which this revision does
 * not change.
 */
export function labelTeamInjuries<F extends { teams: Array<{ teamId: string; rows: InjuryListRow[] }> }>(
  file: F,
  adjustment: Pick<AbsenceAdjustment<AbsenceLike>, "applied" | "moved">,
): F {
  const moved = new Set(adjustment.moved.map((row) => keyOf(row.teamId, row.athleteId)));
  return {
    ...file,
    teams: file.teams.map((team) => ({
      ...team,
      rows: team.rows
        .filter(
          (row) =>
            !(row.athleteId !== null && row.source === "box-score" && row.points === 0 && moved.has(keyOf(team.teamId, row.athleteId))),
        )
        .map((row) => {
          const label = notExpectedBackFor(adjustment.applied, team.teamId, row.athleteId);
          return label ? { ...row, notExpectedBack: label } : row;
        }),
    })),
  };
}

/** Problems with the list itself: known teams, real dates, one entry per player. Empty when sound. */
export function notExpectedBackProblems(list: readonly NotExpectedBack[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    const name = `not-expected-back ${entry.athleteId}`;
    if (!/^\d+$/.test(entry.athleteId)) problems.push(`${name}: athlete ID must be numeric`);
    if (!SEASON_TEAMS.some((team) => team.id === entry.teamId)) problems.push(`${name}: unknown team ${entry.teamId}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.since) || Number.isNaN(Date.parse(`${entry.since}T12:00:00Z`))) {
      problems.push(`${name}: since must be an ET date`);
    }
    if (entry.label.trim() === "") problems.push(`${name}: label must not be empty`);
    if (seen.has(entry.athleteId)) problems.push(`${name}: listed twice`);
    seen.add(entry.athleteId);
  }
  return problems;
}
