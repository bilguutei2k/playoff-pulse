import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLink } from "@/components/live/TeamLink";
import { BarTrack } from "@/components/ui/BarTrack";
import { Tile } from "@/components/ui/Tile";
import type { MissedRow } from "@/lib/season/types";
import { formatShortDay, formatWeekday } from "@/lib/utils/dates";
import type { ScoredGame } from "@/lib/view/record";
import { scoredByDate } from "@/lib/view/record-page";
import { missedLabel, scoredLabel, sealFlags, sealedFavorite, type WallDay } from "@/lib/view/record-wall";
import { gameHref } from "@/lib/view/routes";
import { teamDisplay } from "@/lib/view/teams";

/** "Sun, Dec 13". */
const day = (etDate: string) => `${formatWeekday(etDate)}, ${formatShortDay(etDate)}`;

/**
 * One scored seal as a row that opens its game: both teams with the winner in ink, the sealed
 * number, and the squared miss as a bar and a figure. It lays itself out by its column's width:
 * one line where it fits, two lines of names beside the tile on a phone. Whatever must always be
 * said about the seal (no final seal, incomplete inputs) stands under it.
 */
function GameRow({ game, dated = false }: { game: ScoredGame; dated?: boolean }) {
  const { seal, result, homeWon } = game;
  const { favorite, percent } = sealedFavorite(seal);
  const flags = sealFlags(seal, game.noFinalSeal);
  return (
    <SiteLink href={gameHref(seal.gameId)} aria-label={`${day(seal.etDate)}: ${scoredLabel(game)}`} className="re-game v-go">
      {dated ? <span className="re-g-day">{day(seal.etDate)}</span> : null}
      <span className="re-g-away" data-lost={homeWon ? "" : undefined}>
        <TeamLink teamId={seal.awayId} strong logo={30} link={false} />
        <span className="v-num">{result.awayScore}</span>
      </span>
      <span className="re-g-home" data-lost={homeWon ? undefined : ""}>
        <TeamLink teamId={seal.homeId} strong logo={30} link={false} />
        <span className="v-num">{result.homeScore}</span>
      </span>
      <span className="re-g-tile">
        {favorite === null ? <span className="v-tile">Even</span> : <Tile kind="sealed" code={teamDisplay(favorite).code} percent={percent} />}
      </span>
      <span className="re-g-bar">
        <BarTrack percent={game.brier * 100} />
      </span>
      <span className="re-g-brier v-num">{game.brier.toFixed(3)}</span>
      {flags.length > 0 ? <span className="re-g-flag">{flags.map((flag) => flag.text).join(". ")}</span> : null}
    </SiteLink>
  );
}

/** The scored games whose favorite lost by the most, each with its date. */
export function Misses({ games }: { games: readonly ScoredGame[] }) {
  return (
    <div className="re-games">
      {games.map((game) => (
        <GameRow key={game.seal.gameId} game={game} dated />
      ))}
    </div>
  );
}

/** A game that tipped without a seal: who played, and that it was missed. */
export function MissedGames({ missed, dated = true }: { missed: readonly MissedRow[]; dated?: boolean }) {
  return (
    <ul className="re-missed">
      {missed.map((row) => (
        <li key={row.gameId}>
          <SiteLink href={gameHref(row.gameId)} className="v-go">
            <b>Missed</b>
            <span>{`${dated ? `${day(row.etDate)}: ` : ""}${missedLabel(row)}`}</span>
          </SiteLink>
        </li>
      ))}
    </ul>
  );
}

/**
 * Every scored seal of the days the wall is on, newest day first, with each day's missed games in
 * their place. `days` gives each day's count, so the list and the wall say the same.
 */
export function SealsByDay({ games, missed, days }: { games: readonly ScoredGame[]; missed: readonly MissedRow[]; days: readonly WallDay[] }) {
  const byDate = new Map(scoredByDate(games).map((group) => [group.etDate, group.games]));
  return (
    <div className="re-list">
      {[...days].reverse().map((group) => {
        const scored = byDate.get(group.etDate) ?? [];
        const gone = missed.filter((row) => row.etDate === group.etDate);
        const waiting = group.tiles.filter((tile) => tile.state === "pending").length;
        return (
          <section key={group.etDate} aria-label={day(group.etDate)} className="re-games">
            <h3>
              {day(group.etDate)}
              <span className="v-gray">{group.extra ? `${group.spoken}, ${group.extra}` : group.spoken}</span>
            </h3>
            {scored.map((game) => (
              <GameRow key={game.seal.gameId} game={game} />
            ))}
            {gone.length > 0 ? <MissedGames missed={gone} dated={false} /> : null}
            {waiting > 0 ? <p className="v-gray">{`${waiting} more sealed, no result yet`}</p> : null}
          </section>
        );
      })}
    </div>
  );
}
