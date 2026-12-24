// What the model counts out for a team, for the team page: the next game's number and why it
// differs from the season odds'. Reading only: every number is the published forecast's, a
// seal's or a projection's.

import type { GameProjection } from "@/lib/season/projections";
import type { AbsenceDriver, PublishedAbsence } from "@/lib/season/types";
import type { SealAbsence } from "@/lib/view/team";

/**
 * What the model takes off a team for absences in one game, as the team page's summary
 * tile shows it: what the game's own seal counted once it is sealed (a game that has
 * tipped has no projection, and its seal is the number its forecast used), else the
 * game's published projection (its side's `absencePoints`, basis and drivers), or, for a
 * game with neither, the season simulation's current absences. No new number: all three
 * are published as they are.
 */
export type NextGameAbsence = {
  points: number;
  /** "report": the seal rules on the NBA report filed for that game. */
  basis: "report" | "current-absences";
  /** Players counted with positive points; null when the seal's list is not complete. */
  count: number | null;
  /** Where the number comes from. */
  source: "seal" | "projection" | "current";
  /** Whether the number is the game's own (its seal's or its projection's), not current absences. */
  fromProjection: boolean;
  /** The players counted, largest first; null for the fallback (the current-absences list is shown beside it). */
  drivers: readonly AbsenceDriver[] | null;
};

export function nextGameAbsence(
  projection: GameProjection | null,
  teamId: string,
  current: { points: number; absences: readonly PublishedAbsence[] },
  seal: SealAbsence | null = null,
): NextGameAbsence {
  if (seal) {
    const drivers = seal.drivers ? seal.drivers.filter((driver) => driver.points > 0) : null;
    return {
      points: seal.points,
      // An unfiled side's seal took current absences, as the rule says.
      basis: seal.unfiled ? "current-absences" : "report",
      count: drivers ? drivers.length : null,
      source: "seal",
      fromProjection: true,
      drivers,
    };
  }
  const side = projection ? (projection.homeId === teamId ? "home" : projection.awayId === teamId ? "away" : null) : null;
  if (projection && side) {
    const unfiled = projection.unfiled[side];
    const drivers = projection.drivers[side].filter((driver) => driver.points > 0);
    return {
      points: projection.absencePoints[side],
      // A side the report marks NOT YET SUBMITTED takes current absences, as its seal would.
      basis: projection.basis.kind === "report" && !unfiled ? "report" : "current-absences",
      count: drivers.length,
      source: "projection",
      fromProjection: true,
      drivers,
    };
  }
  return {
    points: current.points,
    basis: "current-absences",
    count: current.absences.filter((absence) => absence.points > 0).length,
    source: "current",
    fromProjection: false,
    drivers: null,
  };
}

export type AbsenceGapPart = {
  kind: "not-on-report" | "weighted" | "only-on-report";
  players: { athleteId: string; name: string }[];
};

/**
 * Why the season odds' total (current absences) and the next game's total differ, by
 * player, from the two published lists only: who is counted out now but not on the
 * report for the next game, who is on both at a different weight (the report's status
 * weights him), and who is on the report but not counted out now. Null when the totals
 * are within 0.1 point or the next game's number is not a report's.
 */
export function absenceGap(
  current: { points: number; absences: readonly PublishedAbsence[] },
  next: NextGameAbsence,
): AbsenceGapPart[] | null {
  if (Math.abs(current.points - next.points) < 0.1 || next.basis !== "report" || !next.drivers) return null;
  const counted = current.absences.filter((absence) => absence.points > 0);
  const onReport = new Map(next.drivers.map((driver) => [driver.athleteId, driver]));
  const nowIds = new Set(counted.map((absence) => absence.athleteId));
  const player = (entry: { athleteId: string; name: string }) => ({ athleteId: entry.athleteId, name: entry.name });
  const parts: AbsenceGapPart[] = [
    { kind: "not-on-report", players: counted.filter((absence) => !onReport.has(absence.athleteId)).map(player) },
    {
      kind: "weighted",
      players: counted
        .filter((absence) => {
          const driver = onReport.get(absence.athleteId);
          return driver !== undefined && Math.abs(driver.points - absence.points) >= 0.05;
        })
        .map(player),
    },
    { kind: "only-on-report", players: next.drivers.filter((driver) => !nowIds.has(driver.athleteId)).map(player) },
  ];
  return parts.filter((part) => part.players.length > 0);
}
