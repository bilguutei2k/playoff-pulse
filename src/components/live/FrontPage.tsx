// The front page's sections: the team ratings, the games beside them, the biggest moves, and
// one game worked through from its ratings to its forecast. The page (src/app/page.tsx) loads
// the data; numbers come from lib/view/ratings.ts and front-page.ts, words from front-copy.ts,
// styles from styles/front.css. Server components: sorting and comparing is /rankings' job.

import type { CSSProperties } from "react";
import { SiteLink } from "@/components/layout/SiteLink";
import { cardLabel } from "@/components/live/GameCard";
import { RatingAxis, RatingLegend, RatingStrip } from "@/components/live/RatingStrip";
import { RecordLine } from "@/components/live/RecordLine";
import { TeamLink } from "@/components/live/TeamLink";
import { Tile } from "@/components/live/Tile";
import { formatDateTimePt } from "@/lib/utils/dates";
import { bracketView, shortStatus, type BracketSide, type BracketView } from "@/lib/view/bracket";
import { liveFirst, type DayGame, type DayView } from "@/lib/view/day";
import { finalRow } from "@/lib/view/day-summary";
import { SCALE_KEY, frontNote, gamesNote, movesNote, nextDayNote, nextDayTitle, type ExampleCopy } from "@/lib/view/front-copy";
import { biggestMoves, daySettled, modelChangeWithin, nextDayRows, type ForecastExample } from "@/lib/view/front-page";
import { SCORES_NOTICE } from "@/lib/view/how-to-read";
import { formatRating } from "@/lib/view/odds";
import { formatEloChange } from "@/lib/view/rating-format";
import type { RatingsView } from "@/lib/view/ratings";
import { greyKey, stripLabel } from "@/lib/view/ratings-copy";
import { dayHref, gameHref } from "@/lib/view/routes";
import { formatRecord, pairColors, ratingRanks, teamColor, type TeamLine } from "@/lib/view/teams";

/** Rows below 1024 px, where the other 20 teams are a link away; all 30 stand beside the games from there. */
const PHONE_ROWS = 10;

/** All 30 teams, best first, on the ratings page's scale and axis. */
export function FrontRatings({ view, generatedAt }: { view: RatingsView; generatedAt: string }) {
  const { rows, axis, modeled } = view;
  const ranks = ratingRanks(rows.map(({ teamId, points }) => ({ teamId, rating: points })));
  const note = frontNote(view);
  return (
    <section aria-labelledby="team-ratings" className="fp-ratings">
      <div className="sh">
        <h2 id="team-ratings">548 team ratings</h2>
        <span className="fp-asof">{`as of ${formatDateTimePt(generatedAt)}`}</span>
        <SiteLink href="/rankings" className="max-sm:hidden">
          Sort and compare
        </SiteLink>
      </div>
      <div className="fp-key">
        <p>
          <span className="text-14 text-ink">{SCALE_KEY}</span>
          <span className="max-sm:hidden"> {greyKey(view)}</span>
        </p>
        <RatingLegend view={view} brief />
      </div>
      <table className="tb fp-table">
        <caption className="sr-only">
          Teams by their 548 rating, best first{modeled ? ", with the rating now" : ""} and the change in 7 days
        </caption>
        <thead>
          <tr>
            <th scope="col" className="fp-rank">
              <span aria-hidden>#</span>
              <span className="sr-only">Rank</span>
            </th>
            <th scope="col">Team</th>
            <th scope="col" className="nm fp-record">
              Record
            </th>
            <th scope="col" className="nm">
              Rating
              <small aria-hidden />
            </th>
            <th scope="col" className="fp-strip">
              <span className="sr-only">Rating, likely range and rating now, on one scale</span>
              <RatingAxis axis={axis} />
            </th>
            {modeled ? (
              <th scope="col" className="nm">
                Now
                <small aria-hidden />
              </th>
            ) : null}
            <th scope="col" className="nm">
              7 days
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.teamId} className={index < PHONE_ROWS ? "" : "max-lg:hidden"}>
              <td className="nm fp-rank">{ranks[row.teamId]}</td>
              <th scope="row">
                <TeamLink teamId={row.teamId} logo={22} />
              </th>
              <td className="nm fp-record">{formatRecord(row.wins, row.losses)}</td>
              <td className="nm">
                <b>{row.elo}</b> <small>{formatRating(row.points)}</small>
              </td>
              <td className="fp-strip">
                <RatingStrip elo={row.elo} band={row.band} eloNow={row.eloNow} axis={axis} color={teamColor(row.teamId)} label={stripLabel(row)} />
              </td>
              {modeled ? (
                <td className="nm">
                  {row.eloNow ?? "–"} <small>{row.cost === null ? "" : formatEloChange(row.cost)}</small>
                </td>
              ) : null}
              <td className={`nm ${row.change7 ? "" : "fp-quiet"}`}>{row.change7 === null ? "–" : formatEloChange(row.change7)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fp-more">
        <SiteLink href="/rankings">
          <span className="lg:hidden">All 30 teams</span>
          <span className="max-lg:hidden">Past teams, Classic Elo and the Top 20</span>
        </SiteLink>
      </p>
      <p className="fp-note">
        <b>{note.lead}</b> {note.text}
      </p>
    </section>
  );
}

/** Under a row's tile: the expected margin, the pregame number of a live game, or an upset. */
function underTile(game: DayGame, { tile, away, home, pregame }: BracketView): React.ReactNode {
  if (tile.kind === "none") return null;
  if (game.status === "final") return finalRow(game)?.upset ? <b>Upset</b> : null;
  if (game.status === "in-progress") return pregame ? `${pregame.percent}% pregame` : "pregame";
  const margin = game.forecast?.expectedMargin ?? game.projection?.expectedMargin ?? null;
  if (margin === null || game.status !== "scheduled") return null;
  return away.percent === home.percent ? "even" : `by ${Math.abs(margin).toFixed(1)}`;
}

function RowTeam({ side, game, home = false }: { side: BracketSide; game: DayGame; home?: boolean }) {
  const over = game.status === "final";
  const tipped = over || game.status === "in-progress";
  return (
    <span className={`fp-team ${side.dim ? "is-behind" : over ? "is-won" : ""} ${home && !tipped && !game.neutral ? "is-host" : ""}`}>
      <TeamLink teamId={side.teamId} logo={18} raised />
      {side.score === null ? null : <span className="tabular">{side.score}</span>}
    </span>
  );
}

/** One game in a line: when, who, and 548's number. The row opens the game; each name opens its team. */
function GameRow({ game, lines, modelVersion }: { game: DayGame; lines: Record<string, TeamLine>; modelVersion: string }) {
  const view = bracketView({ game, lines, modelVersion });
  const status = shortStatus(game, view.status);
  const { tile } = view;
  return (
    <li>
      <span className="fp-when">
        {game.status === "in-progress" ? <b>{status.lead}</b> : status.lead}
        {status.detail ? <span className="block">{status.detail}</span> : null}
      </span>
      <span className="min-w-0">
        <RowTeam side={view.away} game={game} />
        <RowTeam side={view.home} game={game} home />
      </span>
      <span className="fp-number">
        {tile.kind === "none" ? (
          <small>{tile.text}</small>
        ) : (
          <Tile kind={tile.kind} size="xs">
            {tile.code} {tile.percent}%
          </Tile>
        )}
        <small className="empty:hidden">{underTile(game, view)}</small>
      </span>
      <SiteLink href={gameHref(game.id)} className="fp-cover" aria-label={cardLabel(view)} />
    </li>
  );
}

/**
 * Today's games, live ones first, and the next game day's once today has nothing live or left
 * to tip. No Elo-scale rating in a row: the odds are not computed from it.
 */
export function FrontGames({ view, next, lines, scored }: { view: DayView; next: DayView | null; lines: Record<string, TeamLine>; scored: number }) {
  const { games, modelVersion } = view;
  const list = (rows: readonly DayGame[], label: string) => (
    <ul className="fp-games" aria-label={label}>
      {rows.map((game) => (
        <GameRow key={game.id} game={game} lines={lines} modelVersion={modelVersion} />
      ))}
    </ul>
  );
  const nextRows = next && daySettled(games) ? nextDayRows(games, next.games) : [];
  return (
    <section aria-labelledby="todays-games" className="fp-today">
      <div className="sh">
        <h2 id="todays-games">Today&apos;s games</h2>
        <SiteLink href="/games">{games.length > 0 ? "All games" : "Schedule"}</SiteLink>
      </div>
      {view.scoresAvailable ? null : (
        <p role="status" className="notice mb-2">
          {SCORES_NOTICE}
        </p>
      )}
      {games.length > 0 ? (
        <>
          <p className="fp-count">{gamesNote(games, view.etDate)}</p>
          {list(liveFirst(games), "Today's games")}
        </>
      ) : (
        <p className="text-15">{nextRows.length > 0 ? "No games today." : "No games today. The schedule has no later games this season."}</p>
      )}
      {next && nextRows.length > 0 ? (
        <div className="mt-6">
          <div className="sh sh-sub">
            <h3>{nextDayTitle(next.etDate)}</h3>
            <SiteLink href={dayHref(next.etDate, view.todayEtDate)}>
              {next.games.length === 1 ? "Game card" : `All ${next.games.length} games`}
            </SiteLink>
          </div>
          <p className="fp-count">{nextDayNote(next.games.length, next.etDate)}</p>
          {list(nextRows, `Games on ${nextDayTitle(next.etDate)}`)}
        </div>
      ) : null}
      <RecordLine scored={scored} className="mt-4" />
    </section>
  );
}

/** The five largest changes in the full-strength rating over the last seven days. */
export function RatingMoves({ view, until }: { view: RatingsView; /** The published state's date, which the change runs to. */ until: string }) {
  const moves = biggestMoves(view.rows);
  if (moves.length === 0 || view.change7Since === null) return null;
  return (
    <section aria-labelledby="biggest-moves" className="fp-moves">
      <div className="sh">
        <h2 id="biggest-moves">Biggest moves</h2>
        <span>Rating, last 7 days</span>
      </div>
      <table className="fp-bars">
        <caption className="sr-only">The largest changes in the 548 rating: a week ago, today, and the change</caption>
        <tbody>
          {moves.map(({ teamId, elo, change }) => (
            <tr key={teamId}>
              <th scope="row">
                <TeamLink teamId={teamId} logo={18} />
              </th>
              <td className="tabular text-13 text-ink-2">{`${elo - change} → ${elo}`}</td>
              <td className="tabular font-bold">{formatEloChange(change)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2.5 text-13 leading-[1.5] text-ink-2">{movesNote(view.change7Since, modelChangeWithin(view.change7Since, until))}</p>
    </section>
  );
}

/** One coming game's expected margin, part by part from zero, then the chance it gives. */
export function RatingToForecast({ example: { game, fall }, copy }: { example: ForecastExample; copy: ExampleCopy }) {
  const [awayColor, homeColor] = pairColors(game.awayId, game.homeId);
  const at = (value: number) => ((value - fall.min) / (fall.max - fall.min)) * 100;
  /** A bar between two margins over a rule at zero, the even game the parts are counted from. */
  const plot = (from: number, to: number, color: string) => (
    <span aria-hidden className="fp-plot" style={{ "--zero": `${at(0).toFixed(2)}%` } as CSSProperties}>
      <i style={{ left: `${at(Math.min(from, to)).toFixed(2)}%`, width: `${Math.max(at(Math.max(from, to)) - at(Math.min(from, to)), 0.4).toFixed(2)}%`, background: color }} />
    </span>
  );
  const breakdown = `${gameHref(game.id)}#where-from`;
  return (
    <section aria-labelledby="rating-to-forecast" className="fp-example">
      <div className="sh">
        <h2 id="rating-to-forecast">How a rating becomes a forecast</h2>
        <SiteLink href={breakdown} className="max-sm:hidden">
          Full breakdown
        </SiteLink>
      </div>
      <p className="text-14 leading-[1.5] text-ink-2">
        <b className="text-ink">{copy.matchup}</b>, {copy.status}
      </p>
      <ul className="fp-steps">
        {copy.steps.map(({ key, label, detail, value }, index) => {
          const { from, to, teamId } = fall.rows[index];
          return (
            <li key={key}>
              <span className="fp-step">
                {label} {detail ? <small>{detail}</small> : null}
              </span>
              {plot(from, to, teamId === game.homeId ? homeColor : awayColor)}
              <span className="fp-value">{value}</span>
            </li>
          );
        })}
        <li className="fp-sum">
          <span className="fp-step">Expected margin</span>
          {plot(0, fall.total, "var(--color-ink)")}
          <span className="fp-value">{copy.sum}</span>
        </li>
      </ul>
      <p className="mt-3 flex items-center gap-3 text-15">
        <Tile kind={game.forecast?.source === "sealed" ? "sealed" : "dash"}>{copy.percent}%</Tile>
        <span>{copy.chance}</span>
      </p>
      <p className="fp-more sm:hidden">
        <SiteLink href={breakdown}>Full breakdown</SiteLink>
      </p>
      <p className="fp-note">
        {copy.units}{" "}
        <SiteLink href="/how-it-works#game-forecasts" className="pp-link">
          How it works
        </SiteLink>{" "}
        shows how.
      </p>
    </section>
  );
}
