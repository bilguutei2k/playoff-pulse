// A team's two ratings on one scale: a ring at full strength, a dot where the players now out
// leave it, a line between them in the team's color, and behind the ring the likely range in
// gray. Past teams use the same marks for the end of a regular season and after the playoffs.
// Positions are percentages, so every row lines up at any width. No state: usable from a server
// or a client component. Styles: src/app/styles/v-rankings.css.

import type { CSSProperties } from "react";
import { ELO_AVERAGE } from "@/lib/elo/scale";
import { dotPlace, type DotScale } from "@/lib/view/ratings-list";

export function RatingDots({
  elo,
  eloNow,
  band,
  scale,
  color,
  label,
  ticks = [ELO_AVERAGE],
}: {
  /** The ring. */
  elo: number;
  /** The dot; null when there is no second rating. */
  eloNow: number | null;
  /** Half the likely range, or null for none. */
  band: number | null;
  scale: DotScale;
  color: string;
  /** What the marks say, for screen readers. */
  label: string;
  /** Rules down the rows, one the average. */
  ticks?: readonly number[];
}) {
  const at = (value: number) => dotPlace(value, scale);
  const [ring, dot] = [at(elo), eloNow === null ? null : at(eloNow)];
  return (
    <span className="rk-dots" role="img" aria-label={label} style={{ "--team": color } as CSSProperties}>
      {ticks.map((tick) => (
        <i key={tick} className={tick === ELO_AVERAGE ? "rk-rule rk-rule-average" : "rk-rule"} style={{ left: `${at(tick)}%` }} />
      ))}
      {band === null ? null : <i className="rk-band" style={{ left: `${at(elo - band)}%`, width: `${at(elo + band) - at(elo - band)}%` }} />}
      {dot === null ? null : <i className="rk-span" style={{ left: `${Math.min(ring, dot)}%`, width: `${Math.abs(ring - dot)}%` }} />}
      <i className="rk-ring" style={{ left: `${ring}%` }} />
      {dot === null ? null : <i className="rk-dot" style={{ left: `${dot}%` }} />}
    </span>
  );
}
