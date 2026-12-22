// One team's place on the ratings table's shared axis: the likely range as a line, the
// rating as a filled dot and the rating now as an open one, in the team's color, over a
// rule at every tick. Positions are percentages of the axis, so a strip fits any width and
// every row lines up with the labels in the table's head (RatingAxis). No state and no
// effects: usable from a server or a client component. Styles: src/app/styles/ratings.css.

import type { CSSProperties } from "react";
import { ELO_AVERAGE } from "@/lib/elo/scale";
import type { RatingsView } from "@/lib/view/ratings";
import { LEGEND } from "@/lib/view/ratings-copy";

type Axis = RatingsView["axis"];

/**
 * Closer than this, in Elo points, the open mark would show only as an arc beside the filled
 * one, so the two are drawn as one. Below 1024 px the strips are narrower and it takes more.
 */
const APART = 8;
const APART_NARROW = 16;

/** A place on the axis as a percentage of its width, held inside it. */
function place({ domain: [low, high] }: Axis, elo: number): string {
  const share = ((elo - low) / (high - low)) * 100;
  return `${Math.min(100, Math.max(0, share)).toFixed(2)}%`;
}

/** The axis labels, over every strip below them. Decorative: each strip says its numbers. */
export function RatingAxis({ axis }: { axis: Axis }) {
  return (
    <span aria-hidden className="rs-axis tabular">
      {axis.ticks.map((tick) => (
        <span
          key={tick}
          // Where the strip is narrow every other label shows, always with 1500.
          className={`rs-label ${tick === ELO_AVERAGE ? "rs-label-average" : ""} ${((tick - ELO_AVERAGE) / 100) % 2 === 0 ? "" : "rs-label-extra"}`}
          style={{ left: place(axis, tick) }}
        >
          {tick}
        </span>
      ))}
    </span>
  );
}

/** The key to the marks. `brief` drops the words after "Now", for a page whose text says them. */
export function RatingLegend({ view, brief = false }: { view: Pick<RatingsView, "modeled" | "band">; brief?: boolean }) {
  return (
    <p aria-hidden className="rt-legend">
      <span>
        <i className="rt-key-full" />
        {LEGEND.full}
      </span>
      {view.modeled ? (
        <span>
          <i className="rt-key-now" />
          <span>
            {LEGEND.now}
            {brief ? null : <span className="max-sm:hidden">{LEGEND.nowDetail}</span>}
          </span>
        </span>
      ) : null}
      {view.band ? (
        <span>
          <i className="rt-key-range" />
          {LEGEND.range}
        </span>
      ) : null}
    </p>
  );
}

export function RatingStrip({
  elo,
  band,
  eloNow,
  axis,
  color,
  label,
}: {
  elo: number;
  band: number | null;
  eloNow: number | null;
  axis: Axis;
  /** The team's color (teamColor). */
  color: string;
  /** What the marks say, for screen readers; omit where the numbers are read already. */
  label?: string;
}) {
  const gap = eloNow === null ? 0 : Math.abs(eloNow - elo);
  return (
    <span className="rs" role={label ? "img" : undefined} aria-label={label} style={{ "--team": color } as CSSProperties}>
      {axis.ticks.map((tick) => (
        <i key={tick} aria-hidden className={tick === ELO_AVERAGE ? "rs-average" : "rs-tick"} style={{ left: place(axis, tick) }} />
      ))}
      {band === null ? null : (
        <i
          aria-hidden
          className="rs-range"
          style={{ left: place(axis, elo - band), right: `calc(100% - ${place(axis, elo + band)})` }}
        />
      )}
      {eloNow === null || gap < APART ? null : (
        <i aria-hidden className={gap < APART_NARROW ? "rs-now rs-near" : "rs-now"} style={{ left: place(axis, eloNow) }} />
      )}
      <i aria-hidden className="rs-full" style={{ left: place(axis, elo) }} />
    </span>
  );
}
