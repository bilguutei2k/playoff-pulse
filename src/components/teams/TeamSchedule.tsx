import { GameLine } from "@/components/teams/GameLine";
import { OpenRow } from "@/components/ui/OpenRow";
import type { TeamGameRow } from "@/lib/view/team";
import { gameLine, monthText, type LiveGame, type ScheduleMonth } from "@/lib/view/team-season";

/** Every game by month, the current one open. Each row leads to its game. */
export function TeamSchedule({
  months,
  teamId,
  modelVersion,
  live,
}: {
  months: readonly ScheduleMonth[];
  teamId: string;
  modelVersion: string;
  live: LiveGame | null;
}) {
  const line = (row: TeamGameRow) => <GameLine key={row.game.id} line={gameLine(row, teamId, modelVersion, live)} />;
  return (
    <div className="te-schedule">
      {months.map((month) => (
        <OpenRow
          key={month.key}
          open={month.current}
          summary={
            <>
              <b className="te-month">{month.name}</b>
              <span className="v-gray">{monthText(month)}</span>
            </>
          }
        >
          <div className="te-lines">{month.games.map(line)}</div>
        </OpenRow>
      ))}
    </div>
  );
}
