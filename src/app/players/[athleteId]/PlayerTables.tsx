import { TableScroll } from "@/components/layout/TableScroll";
import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLink } from "@/components/live/TeamLink";
import { formatReportTime, formatShortDay, formatWeekday } from "@/lib/utils/dates";
import { STATUS_LABELS } from "@/lib/utils/injuries";
import { espnReason, formatMinutes, listingOutcome, madeAttempted, reportReason, type GameLogRow, type PlayerPage } from "@/lib/view/players";

// A player's two tables: every box score that lists him, and every injury report that did.

/** The game a row is for: its date, which leads to the game, then "at" and the opponent, which leads to the team. */
function GameCells({ gameId, etDate, opponentId, home, teamId }: { gameId: string; etDate: string; opponentId: string | null; home: boolean | null; teamId?: string }) {
  return (
    <>
      <th scope="row">
        <SiteLink href={`/game/${gameId}`} className="ply-date">
          <span className="ply-weekday">{formatWeekday(etDate)} </span>
          {formatShortDay(etDate)}
        </SiteLink>
      </th>
      <td className="v-left">
        {teamId ? <TeamLink teamId={teamId} form="code" className="ply-for v-gray" /> : null}
        {opponentId ? (
          <>
            <span className="ply-at v-gray">{home ? "vs" : "at"}</span> <TeamLink teamId={opponentId} form="code" logo={20} />
          </>
        ) : (
          <span className="v-gray">–</span>
        )}
      </td>
    </>
  );
}

function Result({ result }: { result: GameLogRow["result"] }) {
  if (!result) return <span className="v-gray">–</span>;
  const score = `${result.teamScore}–${result.opponentScore}`;
  return result.won ? <b>Won {score}</b> : <span className="v-gray">Lost {score}</span>;
}

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0");

const LOG_COLUMNS: ReadonlyArray<{ head: string; spoken: string }> = [
  { head: "Min", spoken: "Minutes" },
  { head: "Pts", spoken: "Points" },
  { head: "Reb", spoken: "Rebounds" },
  { head: "Ast", spoken: "Assists" },
  { head: "Stl", spoken: "Steals" },
  { head: "Blk", spoken: "Blocks" },
  { head: "TO", spoken: "Turnovers" },
  { head: "FG", spoken: "Field goals, made and attempted" },
  { head: "3P", spoken: "Three-pointers, made and attempted" },
  { head: "FT", spoken: "Free throws, made and attempted" },
  { head: "+/−", spoken: "Plus-minus" },
];

export function GameLog({ page }: { page: PlayerPage }) {
  const traded = page.teamIds.length > 1;
  return (
    <TableScroll label="Game log">
      <table className="v-table ply-log">
        <caption className="sr-only">
          {page.name}&apos;s game log, most recent first: every stored box score that lists him, played or not. Games whose box score does not
          list him are not included.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="v-left">Date</th>
            <th scope="col" className="v-left">Game</th>
            <th scope="col" className="v-left">Result</th>
            {LOG_COLUMNS.map(({ head, spoken }) => (
              <th key={head} scope="col" title={spoken}>
                <span aria-hidden>{head}</span>
                <span className="sr-only">{spoken}</span>
              </th>
            ))}
            <th scope="col">Role</th>
          </tr>
        </thead>
        <tbody>
          {page.log.map((row) => {
            const { entry } = row;
            return (
              <tr key={`${row.teamId}-${row.gameId}`}>
                <GameCells gameId={row.gameId} etDate={row.etDate} opponentId={row.opponentId} home={row.home} teamId={traded ? row.teamId : undefined} />
                <td className="v-left">
                  <Result result={row.result} />
                </td>
                {entry.played ? (
                  <>
                    <td>{formatMinutes(entry.minutes)}</td>
                    <td>
                      <b>{entry.points}</b>
                    </td>
                    <td>{entry.offensiveRebounds + entry.defensiveRebounds}</td>
                    <td>{entry.assists}</td>
                    <td>{entry.steals}</td>
                    <td>{entry.blocks}</td>
                    <td>{entry.turnovers}</td>
                    <td>{madeAttempted(entry.fieldGoalsMade, entry.fieldGoalsAttempted)}</td>
                    <td>{madeAttempted(entry.threePointersMade, entry.threePointersAttempted)}</td>
                    <td>{madeAttempted(entry.freeThrowsMade, entry.freeThrowsAttempted)}</td>
                    <td>{signed(entry.plusMinus)}</td>
                    <td className="v-gray">{entry.starter ? "Starter" : "Bench"}</td>
                  </>
                ) : (
                  <td colSpan={LOG_COLUMNS.length + 1} className="v-left ply-sat">
                    Did not play <span className="v-gray">ESPN: {espnReason(entry.reason)}</span>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableScroll>
  );
}

export function InjuryHistory({ page }: { page: PlayerPage }) {
  return (
    <TableScroll label="Injury history">
      <table className="v-table ply-history">
        <caption className="sr-only">
          {page.name}&apos;s listings on the NBA injury report before each finished game, and whether he then played.
        </caption>
        <thead>
          <tr>
            {["Date", "Game", "Report", "Status", "Reason", "Then"].map((head) => (
              <th key={head} scope="col" className="v-left">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {page.listings.map((listing) => (
            <tr key={`${listing.teamId}-${listing.gameId}`}>
              <GameCells gameId={listing.gameId} etDate={listing.etDate} opponentId={listing.opponentId} home={listing.home} />
              <td className="v-left v-gray">{formatReportTime(listing.reportAt, listing.etDate)}</td>
              <td className="v-left">
                {listing.status === "O" || listing.status === "D" ? <b>{STATUS_LABELS[listing.status]}</b> : STATUS_LABELS[listing.status]}
              </td>
              <td className="v-left v-gray ply-reason">{reportReason(listing.reason)}</td>
              <td className="v-left">{listingOutcome(listing.played).label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}
