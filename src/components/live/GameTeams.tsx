/**
 * The game page's two teams, facing each other: the box score of a final or the squad of a game
 * to come, then who was missing and what 548 charged for each. A player's minutes and points
 * share one bar and one scale. Rows and words come from src/lib/view/game-teams.ts and
 * src/lib/view/squads.ts; nothing is ordered, colored or added up by the 548 score.
 */
import type { CSSProperties, ReactNode } from "react";
import { SiteLink } from "@/components/layout/SiteLink";
import { PlayerLink } from "@/components/live/PlayerLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { SectionHead } from "@/components/ui/SectionHead";
import type { DayGame } from "@/lib/view/day";
import { injuriesHref } from "@/lib/view/filters";
import { boxGap, missingOf, type Missing } from "@/lib/view/game-teams";
import { filingNote, othersNote, playerPoints, type AbsenceSide } from "@/lib/view/injuries";
import { formatAverage, formatMinutes, formatScore } from "@/lib/view/players";
import type { PlayedRow, RosterRow, SquadSide } from "@/lib/view/squads";
import { teamDisplay, teamHref } from "@/lib/view/teams";

/** Minutes and points on one track: gray for minutes, ink over it for points. */
function Bar({ minutes, points }: { minutes: number; points: number }) {
  return (
    <span aria-hidden className="ga-bar" style={{ "--min": minutes, "--pts": points } as CSSProperties}>
      <i />
      <b />
    </span>
  );
}

function Columns({ last }: { last: 1 | 2 }) {
  return (
    <colgroup>
      <col className="ga-c-name" />
      <col />
      <col className="ga-c-min" />
      <col className="ga-c-pts" />
      {last === 2 ? <col className="ga-c-reb" /> : null}
      <col className={last === 2 ? "ga-c-ast" : "ga-c-score"} />
    </colgroup>
  );
}

function Swatches({ per = false }: { per?: boolean }) {
  return (
    <>
      <th scope="col">
        <i aria-hidden className="ga-key-min" />
        <abbr title={per ? "Minutes per game" : "Minutes"}>Min</abbr>
      </th>
      <th scope="col">
        <i aria-hidden className="ga-key-pts" />
        <abbr title={per ? "Points per game" : "Points"}>Pts</abbr>
      </th>
    </>
  );
}

function BoxRows({ rows }: { rows: readonly PlayedRow[] }) {
  return rows.map((row) => (
    <tr key={row.athleteId}>
      <th scope="row">
        <PlayerLink athleteId={row.athleteId} name={row.name} />
      </th>
      <td>
        <Bar minutes={row.minutes} points={row.points} />
      </td>
      <td className="v-gray">{formatMinutes(row.minutes)}</td>
      <td>
        <b>{row.points}</b>
      </td>
      <td>{row.rebounds}</td>
      <td>{row.assists}</td>
    </tr>
  ));
}

function Box({ side, score }: { side: Extract<SquadSide, { kind: "played" }>; score: number | null }) {
  const team = teamDisplay(side.teamId);
  if (side.played.length === 0) return <p className="v-gray ga-none">No {team.shortName} player has a line in this game&apos;s box score.</p>;
  const starters = side.played.filter((row) => row.starter);
  const bench = side.played.filter((row) => !row.starter);
  const gap = boxGap(side.played, score);
  return (
    <>
      <table className="ga-box">
        <caption className="sr-only">{team.name}, box score</caption>
        <Columns last={2} />
        <thead>
          <tr>
            <th scope="col">
              {starters.length > 0 ? "Starters" : "Played"}
              <span className="sr-only">, then the bench</span>
            </th>
            <td />
            <Swatches />
            <th scope="col">
              <abbr title="Rebounds">Reb</abbr>
            </th>
            <th scope="col">
              <abbr title="Assists">Ast</abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          <BoxRows rows={starters.length > 0 ? starters : bench} />
        </tbody>
        {starters.length > 0 && bench.length > 0 ? (
          <tbody>
            <tr className="ga-box-again">
              <th scope="rowgroup" colSpan={6}>
                Bench
              </th>
            </tr>
            <BoxRows rows={bench} />
          </tbody>
        ) : null}
      </table>
      {gap ? <p className="v-small v-gray ga-under">{gap}</p> : null}
    </>
  );
}

function SquadRows({ rows }: { rows: readonly RosterRow[] }) {
  return rows.map((row) => (
    <tr key={row.athleteId}>
      <th scope="row">
        <PlayerLink athleteId={row.athleteId} name={row.name} />{" "}
        {row.position ? <small>{row.tag ? `${row.position}, ` : row.position}</small> : null}
        {row.tag ? <small>{row.tag.label}</small> : null}
      </th>
      <td>
        <Bar minutes={row.minutes ?? 0} points={row.points ?? 0} />
      </td>
      <td className="v-gray">{formatAverage(row.minutes)}</td>
      <td>
        <b>{formatAverage(row.points)}</b>
      </td>
      <td>{formatScore(row.score)}</td>
    </tr>
  ));
}

function SquadHead({ hidden = false }: { hidden?: boolean }) {
  return (
    <thead className={hidden ? "sr-only" : undefined}>
      <tr>
        <th scope="col">Squad, per game</th>
        <td />
        <Swatches per />
        <th scope="col">548 score</th>
      </tr>
    </thead>
  );
}

/** Who a team has, before and during a game, by minutes per game. */
function Squad({ side }: { side: Extract<SquadSide, { kind: "roster" }> }) {
  const team = teamDisplay(side.teamId);
  if (side.shown.length === 0) return <p className="v-gray ga-none">No {team.shortName} player is known from this season&apos;s box scores yet.</p>;
  return (
    <>
      <table className="ga-box ga-squad">
        <caption className="sr-only">{team.name}: minutes and points per game this season, and the 548 score, most minutes first</caption>
        <Columns last={1} />
        <SquadHead />
        <tbody>
          <SquadRows rows={side.shown} />
        </tbody>
      </table>
      {side.more.length > 0 ? (
        <details className="ga-more">
          <summary>{side.more.length} more</summary>
          <table className="ga-box ga-squad">
            <caption className="sr-only">{team.name}: the other {side.more.length} players</caption>
            <Columns last={1} />
            <SquadHead hidden />
            <tbody>
              <SquadRows rows={side.more} />
            </tbody>
          </table>
        </details>
      ) : null}
    </>
  );
}

function Rest({ rest }: { rest: NonNullable<Missing["rest"]> }) {
  return (
    <details className="ga-more">
      <summary>
        <span>{rest.label}</span>
        <span className="v-num">{rest.points}</span>
      </summary>
      {rest.groups.map((group) => (
        <div key={group.key} className="ga-more-group">
          <p className="v-gray v-small">{group.label}</p>
          <ul>
            {group.players.map((player, index) => (
              <li key={`${player.name}-${index}`}>
                <PlayerLink athleteId={player.athleteId} name={player.name} />
                {player.points === null ? null : <span className="v-gray v-num">{playerPoints(player.points)}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </details>
  );
}

/** Why nobody is on a side's list. */
function nobody(game: DayGame, side: AbsenceSide): string {
  if (game.forecast?.availabilityMissing) return "No injury report was in use, so nobody is counted.";
  if (side.filing === "unfiled-counted") return "Nobody missed its last game.";
  return "Nobody";
}

function Injuries({ game, side, color, today }: { game: DayGame; side: AbsenceSide; color: string; today: boolean }) {
  const missing = missingOf(side);
  // A seal that kept three players a side says so, unless the rest of its list weighed nothing.
  const others = othersNote(side);
  const notes = [filingNote(side, today, game.projection !== null), others].filter((note) => note !== null);
  const team = teamDisplay(side.teamId);
  return (
    <div className="ga-out" style={{ "--team": color } as CSSProperties}>
      <div className="ga-out-head">
        <h3>
          <SiteLink href={injuriesHref(side.teamId)} aria-label={`Injuries: the ${team.shortName} on the injury report`}>
            Injuries
          </SiteLink>
        </h3>
        <span>Points lost</span>
      </div>
      {missing.count === 0 ? <p className="v-gray ga-none">{nobody(game, side)}</p> : null}
      {missing.rows.length > 0 ? (
        <table>
          <caption className="sr-only">{team.name}: who was listed, and the points of margin 548 takes off for each</caption>
          <colgroup>
            <col className="ga-c-name" />
            <col className="ga-c-status" />
            <col />
            <col className="ga-c-lost" />
          </colgroup>
          <thead className="sr-only">
            <tr>
              <th scope="col">Player</th>
              <th scope="col">Status</th>
              <td />
              <th scope="col">Points lost</th>
            </tr>
          </thead>
          <tbody>
            {missing.rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">
                  <PlayerLink athleteId={row.athleteId} name={row.name} />
                </th>
                <td className="v-gray">{row.status}</td>
                <td>
                  <span aria-hidden className="ga-loss" data-out={row.out ? "" : undefined}>
                    <i style={{ width: `${row.width}%` }} />
                  </span>
                </td>
                <td className="v-num">{row.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {missing.rest ? <Rest rest={missing.rest} /> : null}
      {missing.count > 1 && missing.total !== "0.0" ? (
        <p className="ga-total">
          <span>Together</span>
          <b className="v-num">{missing.total}</b>
        </p>
      ) : null}
      {notes.map((note) => (
        <p key={note} className="v-small v-gray ga-under">
          {note}
        </p>
      ))}
    </div>
  );
}

export function GameTeam({
  game,
  side,
  absences,
  color,
  score,
  note,
  today,
}: {
  game: DayGame;
  side: SquadSide;
  absences: AbsenceSide | null;
  /** The color the team wears in this game. */
  color: string;
  /** Its final score. */
  score: number | null;
  /** "17–12. Playoffs 82% to 71%". */
  note: ReactNode;
  today: boolean;
}) {
  const team = teamDisplay(side.teamId);
  const id = `team-${team.slug}`;
  return (
    <section aria-labelledby={id} className="ga-team">
      <SectionHead
        id={id}
        title={
          <SiteLink href={teamHref(side.teamId)} className="ga-team-link">
            <TeamLogo teamId={side.teamId} size={40} />
            <span>{team.shortName}</span>
          </SiteLink>
        }
        note={note}
      />
      {side.kind === "played" ? <Box side={side} score={score} /> : null}
      {side.kind === "not-stored" ? <p className="v-gray ga-wait-box">The box score is not stored yet.</p> : null}
      {game.status === "in-progress" ? <p className="v-gray ga-wait-box">The box score comes with the final.</p> : null}
      {absences ? <Injuries game={game} side={absences} color={color} today={today} /> : null}
      {side.kind === "roster" ? <Squad side={side} /> : null}
      {side.kind === "unavailable" ? <p className="v-gray ga-none">Player stats could not be loaded just now.</p> : null}
    </section>
  );
}
