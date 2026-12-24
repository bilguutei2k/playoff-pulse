// One team's injury list for its next game (`TeamInjuriesFile`) as the team page shows it, and
// the sentences that say which report a projection counts. Wording only: statuses and reasons
// are the NBA report's, points are the model's as published. The injuries page has its own
// model, src/lib/view/injury-page.ts.

import type { StatusCode } from "@/lib/season/availability";
import type { ProjectionBasis, TeamInjuryList, TeamInjuryRow } from "@/lib/season/projections";
import { formatReportTime, formatShortDay, formatTimePt, formatWeekday } from "@/lib/utils/dates";
import { displayName } from "@/lib/utils/injuries";
import { reportReason, statusView, type StatusView } from "@/lib/view/players";
import { teamDisplay } from "@/lib/view/teams";

/** Where a row comes from. */
export type InjurySource = TeamInjuryRow["source"];

export type InjuryRowView = {
  key: string;
  athleteId: string | null;
  /** "First Last". */
  name: string;
  status: StatusCode | null;
  statusView: StatusView;
  source: InjurySource;
  /** The report's reason, prefix trimmed; null when he is not on a report. */
  reason: string | null;
  points: number;
  /** "−2.1", "<0.1" or "0". */
  pointsText: string;
  /** Since policy revision 4, for a player not expected back: "Stepped away (Nov 6) · not expected back". */
  notExpectedBack?: string;
};

export type InjuryBlock = {
  teamId: string;
  gameId: string;
  etDate: string;
  tipUtc: string;
  opponentId: string;
  home: boolean;
  /** "vs Pistons, Wed Nov 4, 4:00 PM PST". */
  gameLabel: string;
  /** "NBA report, Nov 3, 10:30 PM PST", "Not yet submitted", "No report yet". */
  sourceLabel: string;
  /** What the list is and how the model counts it, when that needs saying; null for a filed team on a current report. */
  note: string | null;
  /** The team has filed, and the report lists him or nobody: box-score rows count zero. */
  filed: boolean;
  unfiled: boolean;
  absencePoints: number;
  rows: InjuryRowView[];
};

/** A row's points as the lists print them: "−2.1", "<0.1" for a sliver, "0" for nothing. */
export function listPoints(points: number): string {
  if (points <= 0) return "0";
  return points >= 0.05 ? `−${points.toFixed(1)}` : "<0.1";
}

/** A side's total: "−6.3 pts", or "0.0 pts". */
export function totalPoints(points: number): string {
  return points >= 0.05 ? `−${points.toFixed(1)} pts` : "0.0 pts";
}

/** The projection basis as a sentence, for notices and the game page. */
export function basisSentence(basis: ProjectionBasis | null, etDate: string): string {
  if (!basis) return "";
  if (basis.kind === "current-absences") {
    return "Injury term from current absences: no NBA injury report covers this game yet, so each team counts players out or doubtful on its latest report or who missed its last game, as the season odds do.";
  }
  const stale = basis.stale ? " The newest report could not be read, so this is the last good one." : "";
  return `Injury term from the NBA's injury report of ${formatReportTime(basis.reportAt, etDate)}, counted as a seal would count it.${stale}`;
}

/** One sentence for a day's projections, which usually share one basis. */
export function basisSummary(bases: ReadonlyArray<ProjectionBasis | null>, etDate: string): string {
  const reports = [...new Set(bases.flatMap((basis) => (basis?.kind === "report" ? [basis.reportAt] : [])))].sort();
  const current = bases.some((basis) => basis?.kind === "current-absences");
  const latest = reports.at(-1);
  if (latest && !current) {
    return `The injury term comes from the NBA's injury report of ${formatReportTime(latest, etDate)}, counted as a seal would count it.`;
  }
  if (latest) {
    return `The injury term comes from the NBA's injury report of ${formatReportTime(latest, etDate)} where it covers a game, and from current absences otherwise.`;
  }
  if (current) {
    return "No NBA injury report covers this day yet, so the injury term counts current absences: players out or doubtful on their team's latest report, or who missed its last game.";
  }
  return "";
}

/** "vs Pistons, Wed Nov 4, 4:00 PM PST". */
function gameLabel(opponentId: string, home: boolean, etDate: string, tipUtc: string): string {
  return `${home ? "vs" : "at"} ${teamDisplay(opponentId).shortName}, ${formatWeekday(etDate)} ${formatShortDay(etDate)}, ${formatTimePt(tipUtc)}`;
}

function sortRows(rows: InjuryRowView[]): InjuryRowView[] {
  return rows.sort(
    (a, b) => a.statusView.order - b.statusView.order || b.points - a.points || a.name.localeCompare(b.name),
  );
}

/** One team's list for its next game, from the team injury lists. */
export function blockFromList(list: TeamInjuryList): InjuryBlock | null {
  const next = list.nextGame;
  if (!next) return null;
  const code = teamDisplay(list.teamId).code;
  const reportTime = list.report ? formatReportTime(list.report.at, next.etDate) : null;
  const inferred = list.rows.some((row) => row.source === "box-score");
  const zero = inferred ? " Players not on it who missed recent games are shown from box scores and count 0, as at a seal." : "";
  let sourceLabel: string;
  let note: string | null;
  switch (list.filing) {
    case "filed":
      sourceLabel = `NBA report, ${reportTime}`;
      note = list.report?.stale ? "The newest report could not be read, so this is the last good one." : null;
      break;
    case "not-listed":
      sourceLabel = `NBA report, ${reportTime}`;
      note = `${code} is not on the NBA's injury report of ${reportTime}, which means nobody is listed.${zero}`;
      break;
    case "not-yet-submitted":
      sourceLabel = "Not yet submitted";
      note = `${code} had not submitted its injury report as of the NBA's report of ${reportTime}. Until it does, the model counts its current absences, chiefly players who missed its last game.`;
      break;
    default:
      sourceLabel = "No report yet";
      note =
        "No NBA injury report covers this game yet. The model counts current absences: players out or doubtful on the team's latest report, or who missed its last game.";
  }
  const rows = list.rows.map((row, index): InjuryRowView => {
    return {
      key: `${list.teamId}-${row.athleteId ?? row.name}-${index}`,
      athleteId: row.athleteId,
      name: displayName(row.name),
      status: row.status,
      statusView: statusView(row),
      source: row.source,
      // A status carried from an earlier report says so in its source tag ("Earlier report"),
      // which the team page prints beside the reason, so the reason itself stays as reported.
      reason: reportReason(row.reason),
      points: row.points,
      pointsText: listPoints(row.points),
      ...(row.notExpectedBack ? { notExpectedBack: row.notExpectedBack.label } : {}),
    };
  });
  return {
    teamId: list.teamId,
    gameId: next.gameId,
    etDate: next.etDate,
    tipUtc: next.tipUtc,
    opponentId: next.opponentId,
    home: next.home,
    gameLabel: gameLabel(next.opponentId, next.home, next.etDate, next.tipUtc),
    sourceLabel,
    note,
    filed: list.filing === "filed" || list.filing === "not-listed",
    unfiled: list.filing === "not-yet-submitted",
    absencePoints: list.absencePoints,
    rows: sortRows(rows),
  };
}
