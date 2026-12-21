// One team's place on the ratings page's shared axis: the likely range as a line, the
// rating as a filled dot and the rating now as an open one, in the team's color, over a
// rule at every tick. Positions are percentages of the axis, so a strip fits any width and
// every row lines up with the labels in the table's head (RatingAxis). No state and no
// effects: usable from a server or a client component. Styles: src/app/styles/ratings.css.

import type { CSSProperties } from "react";
import { ELO_AVERAGE } from "@/lib/elo/scale";
import type { RatingsView } from "@/lib/view/ratings";

type Axis = RatingsView["axis"];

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
          // Between 768 and 1280 px every other label shows, always with 1500.
          className={`rs-label ${tick === ELO_AVERAGE ? "rs-label-average" : ""} ${((tick - ELO_AVERAGE) / 100) % 2 === 0 ? "" : "rs-label-extra"}`}
          style={{ left: place(axis, tick) }}
        >
          {tick}
        </span>
      ))}
    </span>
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
      {eloNow === null ? null : <i aria-hidden className="rs-now" style={{ left: place(axis, eloNow) }} />}
      <i aria-hidden className="rs-full" style={{ left: place(axis, elo) }} />
    </span>
  );
}
