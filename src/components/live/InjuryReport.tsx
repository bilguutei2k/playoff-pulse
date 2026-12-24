import type { CSSProperties } from "react";
import { SiteLink } from "@/components/layout/SiteLink";
import { PlayerLink } from "@/components/live/PlayerLink";
import { TeamLink } from "@/components/live/TeamLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { Key } from "@/components/ui/Key";
import { OpenRow } from "@/components/ui/OpenRow";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { inkOn } from "@/lib/season/team-colors";
import {
  injuryMarks,
  type ChanceLost,
  type InjuryDay,
  type InjuryGame,
  type InjuryOther,
  type InjuryScale,
  type InjurySide,
} from "@/lib/view/injury-page";
import { teamColor } from "@/lib/view/teams";

/**
 * The injuries page's bars and lists. All of it prints on the server and works without a
 * script: a row is a <details>, a name shows inside its block only where the block is wide
 * enough (CSS decides, at any width), and pointing at a block names the player.
 *
 *   InjuryDaySection   a day's games, two facing bars each (one over the other below 1024px)
 *   InjuryOthers       teams that play on neither day, one bar each
 *   ChancesLost        what the absences cost, solid what is left, outlined what they take
 */

const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;

function Bar({ side, span, facing = false }: { side: InjurySide; span: number; facing?: boolean }) {
  const color = teamColor(side.teamId);
  return (
    <span className={facing ? "inj-bar inj-bar-facing" : "inj-bar"} style={vars({ "--c": color, "--k": inkOn(color) })}>
      {injuryMarks(side, span).map((mark) => (
        <span
          key={mark.key}
          className={["inj-block", mark.certain ? "" : "inj-open", mark.joined ? "inj-joined" : "", mark.outer ? "inj-outer" : ""].filter(Boolean).join(" ")}
          style={vars({ "--p": mark.points })}
          data-tip={mark.tip}
        >
          {mark.name ? (
            <span className="inj-name" style={vars({ "--w": `${mark.em}em` })}>
              {mark.name}
            </span>
          ) : null}
        </span>
      ))}
    </span>
  );
}

/** One team's list: who, his status, why, and his points. */
function SideList({ side }: { side: InjurySide }) {
  return (
    <div className="inj-side">
      <h3>
        <TeamLink teamId={side.teamId} strong />
        {side.filing === "not-submitted" ? <span className="inj-flag">Not yet submitted</span> : null}
      </h3>
      {side.people.length > 0 ? (
        <ul className="inj-list" style={vars({ "--c": teamColor(side.teamId) })}>
          {side.people.map((row) => (
            <li key={row.key}>
              <i aria-hidden className={row.certain ? "inj-mark" : "inj-mark inj-mark-open"} />
              <PlayerLink athleteId={row.athleteId} name={row.name} className="inj-player" />
              <span className="inj-detail">
                <span className={row.certain ? "inj-status" : "inj-status v-gray"}>{row.label}</span>{" "}
                <span className="inj-reason">
                  {row.reason}
                  {row.back ? <span className="inj-back">{row.back}</span> : null}
                </span>
              </span>
              <b className="inj-points">
                {row.pointsText}
                <span className="sr-only"> points</span>
              </b>
            </li>
          ))}
        </ul>
      ) : side.filing === "unpublished" ? null : (
        <p className="v-gray">{side.filing === "filed" || side.filing === "not-listed" ? "Nobody is listed." : "Nobody is counted as out."}</p>
      )}
      {side.note ? <p className="inj-side-note">{side.note}</p> : null}
    </div>
  );
}

function Foot({ gameId, title, time, source }: { gameId: string; title: string; time: string; source: string }) {
  return (
    <p className="inj-foot">
      <TextLink href={`/game/${gameId}`}>{title}</TextLink>
      <span className="v-gray">
        <span className="inj-foot-time">{time}. </span>
        {source}
      </span>
    </p>
  );
}

function GameRow({ game, span, open }: { game: InjuryGame; span: number; open: boolean }) {
  const { away, home } = game;
  return (
    <li id={`game-${game.gameId}`}>
      <OpenRow
        open={open}
        summary={
          <>
            <span className="sr-only">
              {`${game.title}, ${game.timeZoned}. Missing ${away.total} and ${home.total} points.`}
            </span>
            <span aria-hidden className="inj-row">
              <Bar side={away} span={span} facing />
              <b className="inj-total inj-at">{away.total}</b>
              <span className="inj-logo inj-al"><TeamLogo teamId={away.teamId} size={24} /></span>
              <TeamLink teamId={away.teamId} form="code" link={false} className="inj-code inj-ac" />
              <span className="inj-time">{game.time}</span>
              <TeamLink teamId={home.teamId} form="code" link={false} className="inj-code inj-hc" />
              <span className="inj-logo inj-hl"><TeamLogo teamId={home.teamId} size={24} /></span>
              <b className="inj-total inj-ht">{home.total}</b>
              <Bar side={home} span={span} />
            </span>
          </>
        }
      >
        <div className="inj-sides">
          <SideList side={away} />
          <SideList side={home} />
        </div>
        <Foot gameId={game.gameId} title={game.title} time={game.timeZoned} source={game.source} />
      </OpenRow>
    </li>
  );
}

/** The scale's lines and figures, behind the facing bars. */
function Axis({ scale }: { scale: InjuryScale }) {
  const last = scale.ticks.at(-1);
  return (
    <div aria-hidden className="inj-axis">
      {scale.ticks.map((tick) => (
        <span key={tick} style={vars({ "--v": tick })}>
          <i /> <em>{tick === last ? `${tick} points` : tick}</em> <i /> <em>{tick === last ? `${tick} points` : tick}</em>
        </span>
      ))}
    </div>
  );
}

export function InjuryDaySection({
  day,
  scale,
  open,
  withKey = false,
  href,
  children,
}: {
  day: InjuryDay;
  scale: InjuryScale;
  /** The game open on arrival. */
  open: string | null;
  /** What solid and hollow mean, once a page. */
  withKey?: boolean;
  /** The day's page. */
  href: string;
  /** A last line under the bars. */
  children?: React.ReactNode;
}) {
  const id = `day-${day.etDate}`;
  const { text, narrow } = day.note;
  return (
    <section aria-labelledby={id} className="inj-day">
      <SectionHead
        id={id}
        title={day.title}
        note={narrow ? (<><span className="v-wide">{text}</span><span className="v-narrow">{narrow}</span></>) : text}
        right={withKey ? <Key items={[{ mark: "sealed", label: "Out" }, { mark: "live", label: "Not certain" }]} /> : undefined}
      />
      <div className="inj-chart" style={vars({ "--span": scale.span })}>
        <Axis scale={scale} />
        <ul className="inj-games" aria-label={`Points missing, ${day.title}`}>
          {day.games.map((game) => (
            <GameRow key={game.gameId} game={game} span={scale.span} open={game.gameId === open} />
          ))}
        </ul>
      </div>
      {day.rest || children ? (
        <p className="inj-more">
          {day.rest ? (
            <>
              {day.rest.text} {day.rest.games ? <SiteLink href={href}>{`${day.title.split(",")[0]}'s games`}</SiteLink> : null}{" "}
            </>
          ) : null}
          {children}
        </p>
      ) : null}
    </section>
  );
}

function OtherRow({ other, span, open }: { other: InjuryOther; span: number; open: boolean }) {
  const { side } = other;
  return (
    <li id={`game-${other.gameId}-${side.teamId}`}>
      <OpenRow
        open={open}
        summary={
          <>
            <span className="sr-only">{`${side.name}, ${other.when}. Missing ${side.total} points.`}</span>
            <span aria-hidden className="inj-row inj-row-one">
              <span className="inj-logo"><TeamLogo teamId={side.teamId} size={24} /></span>
              <TeamLink teamId={side.teamId} form="code" link={false} className="inj-code" />
              <span className="inj-when">{other.whenShort}</span>
              <Bar side={side} span={span} />
              <b className="inj-total">{side.total}</b>
            </span>
          </>
        }
      >
        <SideList side={side} />
        <Foot gameId={other.gameId} title={other.title} time={`${other.when.split(", ").slice(1).join(", ")}, ${other.timeZoned}`} source={other.source} />
      </OpenRow>
    </li>
  );
}

/** Teams that play on neither day above: quieter, one bar each on the same scale. */
export function InjuryOthers({ others, scale, open }: { others: InjuryOther[]; scale: InjuryScale; open: string | null }) {
  if (others.length === 0) return null;
  const half = Math.ceil(others.length / 2);
  return (
    <section aria-labelledby="others" className="inj-day">
      <SectionHead id="others" title="Not playing on these days" note={others.length === 1 ? "For its next game" : "Each for its next game"} />
      <div className="inj-chart inj-others" style={vars({ "--span": scale.span })}>
        {[others.slice(0, half), others.slice(half)].map((part, index) =>
          part.length > 0 ? (
            <ul key={index} className="inj-games" aria-label={index === 0 ? "Points missing, next game" : "Points missing, next game, continued"}>
              {part.map((other) => (
                <OtherRow key={other.side.teamId} other={other} span={scale.span} open={other.side.teamId === open} />
              ))}
            </ul>
          ) : null,
        )}
      </div>
    </section>
  );
}

/** For each game the side its absences cost more: the chance left, then the chance lost. */
export function ChancesLost({ rows }: { rows: ChanceLost[] }) {
  if (rows.length === 0) return <p className="v-gray">No team loses a whole percent to injuries in these games.</p>;
  return (
    <>
      <div aria-hidden className="inj-lost-head">
        <span>Team</span>
        <span className="inj-lost-healthy">Healthy</span>
        <span className="inj-lost-now">Projected</span>
      </div>
      <ul className="inj-lost">
        {rows.map((row) => (
          <li key={`${row.gameId}-${row.teamId}`}>
            <SiteLink href={`/game/${row.gameId}`} className="v-go">
              <span className="inj-lost-logo"><TeamLogo teamId={row.teamId} size={30} /></span>
              <TeamLink teamId={row.teamId} strong link={false} className="inj-lost-team" />
              <span className="inj-lost-game">
                <span className="inj-lost-long">{row.game}</span>
                <span className="inj-lost-short">{row.gameShort}</span>
              </span>
              <span aria-hidden className="inj-lost-bar" style={vars({ "--c": teamColor(row.teamId), "--now": `${row.now}%`, "--gap": `${row.healthy - row.now}%` })}>
                <i />
                <i />
              </span>
              <span className="inj-lost-healthy v-num">
                <span className="sr-only">Healthy </span>
                {`${row.healthy}%`}
              </span>
              <b className="inj-lost-now v-num">
                <span className="sr-only">Projected </span>
                {`${row.now}%`}
              </b>
            </SiteLink>
          </li>
        ))}
      </ul>
    </>
  );
}
