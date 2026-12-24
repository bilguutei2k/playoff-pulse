"use client";

/**
 * The road to the title: every team's chance to get that far, both conferences meeting at the
 * favorite's number. The server prints it whole; this only follows a team. Pointing at a band,
 * a name or a small one below follows it until the pointer leaves; a click keeps it (again to
 * let go), and Escape lets go of everything. From the keyboard the names are the buttons:
 * reaching one follows it, Enter keeps it. The kept team lives in the address (`?team=bos`),
 * where the day-by-day chart further down reads it too.
 *
 * Sideways from 1024px, up and down below it: one set of names and steps, two drawings of the
 * bands, one of them hidden by v-odds.css. Where a name stands is in custom properties: --x0 to
 * --x3 across a tall drawing by its width, --y down the wide one; --sw and --st place a step.
 */
import { useState, type CSSProperties, type PointerEvent } from "react";
import { ODDS_DEFAULT, parseOddsQuery, serializeOddsQuery, type OddsQuery } from "@/app/odds/query";
import { TeamLink } from "@/components/live/TeamLink";
import { useQueryState } from "@/components/live/useQueryState";
import { Tile } from "@/components/ui/Tile";
import { formatChance } from "@/lib/utils/format";
import {
  FUNNEL_BOX,
  FUNNEL_STEPS,
  NAME_LAYOUTS,
  funnelPath,
  type Funnel,
  type FunnelBand,
  type FunnelSide,
  type RoadChances,
} from "@/lib/view/charts/funnel";
import { allMissed, roadKey, roadText, roadWord, titleWords } from "@/lib/view/odds-road";
import { teamColor, teamDisplay } from "@/lib/view/teams";

const INK = "#111111";
const REST = "#e2e2e2";
const PALE = "#ececec";
/** Under this chance to make the playoffs a followed band also gets a line of its color, or the white lines would hide it. */
const THIN = 0.06;

type Chances = Record<string, RoadChances>;
type Shared = {
  chances: Chances;
  exact: boolean;
  /** The team followed now, or null at rest. */
  shown: string | null;
  kept: string | null;
  point: (teamId: string) => { onPointerEnter: (event: PointerEvent) => void; onClick: () => void };
  onFocus: (teamId: string) => void;
  onBlur: () => void;
};

const percent = (share: number) => `${Math.round(share * 1e4) / 100}%`;
/** The layouts a name or a list is absent from, for `data-no`. */
const absent = (test: (layout: number) => boolean) =>
  Array.from({ length: NAME_LAYOUTS }, (_, layout) => layout).filter(test).join(" ") || undefined;

function Bands({ side, upright, shared }: { side: FunnelSide; upright: boolean; shared: Shared }) {
  const { chances, shown, point } = shared;
  const mirrored = side.conference === "East";
  const followed = shown === null ? undefined : side.bands.find((band) => band.teamId === shown);
  const last = FUNNEL_STEPS.length - 1;
  const paint = (band: FunnelBand) => {
    const own = shown === null ? band.lit : band.teamId === shown;
    const quiet = shown === null ? REST : PALE;
    return { ahead: own && !band.out ? teamColor(band.teamId) : quiet, behind: shown === null || own ? INK : quiet };
  };
  const thin = followed?.edges && chances[followed.teamId][0] < THIN ? followed : null;
  return (
    <svg className={upright ? "od-draw od-tall" : "od-draw od-wide"} viewBox={`0 0 ${FUNNEL_BOX} ${FUNNEL_BOX}`} preserveAspectRatio="none">
      {side.bands.map((band) => {
        if (!band.edges) return null;
        const { ahead, behind } = paint(band);
        return (
          <g key={band.teamId} {...point(band.teamId)}>
            {band.settled < last ? <path d={funnelPath(band.edges, { upright, mirrored, from: band.settled })} fill={ahead} /> : null}
            {band.settled > 0 ? <path d={funnelPath(band.edges, { upright, mirrored, to: band.settled })} fill={behind} /> : null}
          </g>
        );
      })}
      {thin?.edges ? <path className="od-thin" d={funnelPath(thin.edges, { upright, mirrored })} style={{ stroke: thin.out ? INK : teamColor(thin.teamId) }} /> : null}
    </svg>
  );
}

function Side({ side, current, shared }: { side: FunnelSide; current: string; shared: Shared }) {
  const { chances, exact, shown, kept, point, onFocus, onBlur } = shared;
  const west = side.conference === "West";
  const here = side.bands.some((band) => band.teamId === current);
  // The side the tile speaks of shows that team's numbers, the other its own favorite's, in gray.
  const speaks = here ? current : side.best;
  return (
    <div className={`od-side ${west ? "od-west" : "od-east"}`}>
      <ol className="od-steps" data-on={here ? "" : undefined} aria-hidden>
        {FUNNEL_STEPS.map((step, i) => (
          <li key={step.label} style={{ "--sw": percent(step.wide), "--st": percent(step.tall) } as CSSProperties}>
            <span>{step.label}</span>
            <b>
              {i === 0 ? <i>{teamDisplay(speaks).shortName}</i> : null}
              {formatChance(chances[speaks][i], { exact })}
            </b>
          </li>
        ))}
      </ol>
      <ul className="od-names" aria-label={`${side.conference}ern Conference: follow a team`}>
        {side.bands
          .filter((band) => band.names.some((place) => place !== null))
          .map((band) => {
            const [x0, x1, x2, x3] = band.names.map((place) => (place === null ? undefined : `${place / 100}%`));
            const y = band.names[NAME_LAYOUTS - 1];
            const style = { "--x0": x0, "--x1": x1, "--x2": x2, "--x3": x3, "--y": y === null ? undefined : `${y / 10}px` };
            return (
              <li key={band.teamId} data-no={absent((layout) => band.names[layout] === null)} style={style as CSSProperties}>
                <button
                  type="button"
                  aria-pressed={kept === band.teamId}
                  data-off={(shown !== null && shown !== band.teamId) || (shown === null && band.out) ? "" : undefined}
                  data-shown={shown === band.teamId ? "" : undefined}
                  onFocus={() => onFocus(band.teamId)}
                  onBlur={onBlur}
                  {...point(band.teamId)}
                >
                  <TeamLink teamId={band.teamId} form={{ base: "code", xl: "short" }} logo={28} strong link={false} />
                  <span className="od-place">
                    <span className="sr-only">, playoffs: </span>
                    {roadWord(chances[band.teamId], exact)}
                  </span>
                </button>
              </li>
            );
          })}
      </ul>
      <Bands side={side} upright={false} shared={shared} />
      <Bands side={side} upright shared={shared} />
    </div>
  );
}

/** The teams too thin to name at the edge, with their chances: every one of the thirty can be followed. */
function Rest({ side, shared }: { side: FunnelSide; shared: Shared }) {
  const { chances, exact, shown, kept, point, onFocus, onBlur } = shared;
  const rest = side.bands
    .filter((band) => band.names.some((place) => place === null))
    .sort((a, b) => chances[b.teamId][0] - chances[a.teamId][0] || teamDisplay(a.teamId).shortName.localeCompare(teamDisplay(b.teamId).shortName));
  if (rest.length === 0) return null;
  const missed = allMissed(rest.map((band) => chances[band.teamId]), exact);
  return (
    <ul
      className={`od-rest ${side.conference === "West" ? "od-rest-west" : "od-rest-east"}`}
      data-no={absent((layout) => rest.every((band) => band.names[layout] !== null))}
      aria-label={`${side.conference}ern Conference, ${missed ? "missed the playoffs" : "smaller chances"}`}
    >
      <li aria-hidden>{missed ? `${side.conference}, missed the playoffs` : `Rest of the ${side.conference}`}</li>
      {rest.map((band) => (
        <li key={band.teamId} data-no={absent((layout) => band.names[layout] !== null)}>
          <button
            type="button"
            aria-pressed={kept === band.teamId}
            data-off={shown !== null && shown !== band.teamId ? "" : undefined}
            onFocus={() => onFocus(band.teamId)}
            onBlur={onBlur}
            {...point(band.teamId)}
          >
            {teamDisplay(band.teamId).shortName}
            {missed ? null : <span className="od-place">{roadWord(chances[band.teamId], exact)}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function TitleRoad({
  funnel,
  chances,
  exact,
  initial = ODDS_DEFAULT,
}: {
  funnel: Funnel;
  /** Every team's five chances, as published. */
  chances: Chances;
  /** Past the regular season, 0% and 100% are facts and print as such. */
  exact: boolean;
  /** The address's own state, read by the server. */
  initial?: OddsQuery;
}) {
  const [query, setQuery] = useQueryState(initial, parseOddsQuery, serializeOddsQuery);
  const [pointed, setPointed] = useState<string | null>(null);
  const kept = query.chart.team !== null && chances[query.chart.team] ? query.chart.team : null;
  const shown = pointed ?? kept;
  const current = shown ?? funnel.favorite;
  const keep = (team: string | null) => {
    setPointed(null);
    setQuery({ ...query, chart: { ...query.chart, team } }, "replace");
  };
  const shared: Shared = {
    chances,
    exact,
    shown,
    kept,
    point: (teamId) => ({
      // A finger has no way to point without pressing, and pressing keeps.
      onPointerEnter: (event) => event.pointerType === "mouse" && setPointed(teamId),
      onClick: () => keep(kept === teamId ? null : teamId),
    }),
    onFocus: setPointed,
    onBlur: () => setPointed(null),
  };
  const now = teamDisplay(current);
  const title = chances[current][4];
  return (
    <div
      className="od-road"
      onPointerLeave={(event) => event.pointerType === "mouse" && setPointed(null)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && shown !== null) keep(null);
      }}
    >
      <div className="od-road-in">
        <Side side={funnel.west} current={current} shared={shared} />
        <div className="od-mid">
          <Tile kind="sealed" size="xl" percent={formatChance(title, { exact }).replace("%", "")} label={`${now.name}, ${formatChance(title, { exact })}`} />
          <p className="od-who">
            <TeamLink teamId={current} strong logo={38} />
            <span>
              {exact && title === 1 ? null : <span className="v-wide">to </span>}
              {titleWords(title, exact)}
            </span>
          </p>
        </div>
        <Side side={funnel.east} current={current} shared={shared} />
      </div>
      <div className="od-under">
        <Rest side={funnel.west} shared={shared} />
        <p className="od-hue">
          {kept === null ? (
            roadKey(funnel)
          ) : (
            <button type="button" className="v-link" onClick={() => keep(null)}>
              Show every team
            </button>
          )}
        </p>
        <Rest side={funnel.east} shared={shared} />
      </div>
      <p className="sr-only" role="status">
        {shown === null ? "" : `${now.name}: ${roadText(chances[current], exact)}.`}
      </p>
    </div>
  );
}
