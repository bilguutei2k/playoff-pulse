"use client";

import { useState } from "react";
import { markAt, tipStyle, usePointing } from "@/components/charts/usePointing";

/**
 * Pointing at a chart of this page with a mouse, a finger or the arrow keys: a tag with the
 * words the server wrote for that game or day. It covers the plot it stands in.
 *
 * `bars`: each stop is a column, and the others fade. Otherwise a line marks the stop, with a
 * dot on the chart's own line where `tops` says how far down it is.
 */
export function ChartPointer({
  label,
  texts,
  stops,
  tops,
  bars = false,
  rest,
  near,
}: {
  /** What the slider moves through: "Game", "Day". */
  label: string;
  texts: readonly string[];
  /** Each stop's place, 0 to 1; left out when they share the width evenly. */
  stops?: readonly number[];
  tops?: readonly number[];
  bars?: boolean;
  /** Where the arrow keys start; the last stop when left out. */
  rest?: number;
  /** How close to an end, as a share, a tag turns inward. */
  near: number;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const last = texts.length - 1;
  const at = (i: number) => (stops ? stops[i] : (i + 0.5) / texts.length);
  const nearest = (share: number) => {
    if (!stops) return Math.min(last, Math.floor(share * texts.length));
    let best = 0;
    stops.forEach((stop, i) => {
      if (Math.abs(stop - share) < Math.abs(stops[best] - share)) best = i;
    });
    return best;
  };
  const handlers = usePointing(index !== null, (share) => setIndex(share === null ? null : nearest(share)));
  // The texts change under an open page when a new day is published.
  const shown = Math.min(index ?? rest ?? last, last);
  return (
    <div className="v-point" {...handlers}>
      <input
        className="v-point-range"
        type="range"
        min={0}
        max={last}
        step={1}
        value={shown}
        aria-label={label}
        aria-valuetext={texts[shown]}
        onChange={(event) => setIndex(Number(event.target.value))}
        onBlur={() => setIndex(null)}
      />
      {index === null ? null : (
        <>
          {bars ? (
            <>
              <span className="te-fade" style={{ left: 0, width: `${(shown / texts.length) * 100}%` }} />
              <span className="te-fade" style={{ right: 0, width: `${((last - shown) / texts.length) * 100}%` }} />
            </>
          ) : (
            <span className="v-point-line" style={{ left: markAt(at(shown), 1), top: 0, bottom: 0 }} />
          )}
          {tops ? <span className="v-point-dot" style={{ left: markAt(at(shown), 7), top: `${tops[shown] * 100}%` }} /> : null}
          <span className="v-point-tip te-tip" style={tipStyle(at(shown), near)}>
            {texts[shown]}
          </span>
        </>
      )}
    </div>
  );
}
