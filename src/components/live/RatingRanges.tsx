// All 30 ratings on one scale, best first: the ring at full strength, the dot now, and in gray
// the likely range, which the two orders above cannot show; under each team the same rating in
// points per game. From 1024px, where the list with its own dots gives way to the two tables.
// Server-rendered, no state. Styles: src/app/styles/v-rankings.css.

import type { CSSProperties } from "react";
import { TeamLogo } from "@/components/live/TeamLogo";
import { ELO_AVERAGE } from "@/lib/elo/scale";
import { formatRating } from "@/lib/view/odds";
import type { RatingsView } from "@/lib/view/ratings";
import { stripLabel } from "@/lib/view/ratings-copy";
import { dotPlace } from "@/lib/view/ratings-list";
import { teamColor, teamDisplay } from "@/lib/view/teams";

export function RatingRanges({ view: { rows, axis } }: { view: Pick<RatingsView, "rows" | "axis"> }) {
  const [low, high] = axis.domain;
  const at = (elo: number) => dotPlace(elo, { low, high });
  return (
    <div className="rk-ranges">
      <div className="rk-plot" aria-hidden>
        {axis.ticks.map((tick) => (
          <span key={tick} className={tick === ELO_AVERAGE ? "rk-tick rk-tick-average" : "rk-tick"} style={{ bottom: `${at(tick)}%` }}>
            <span>{tick}</span>
          </span>
        ))}
      </div>
      <ol>
        {rows.map(({ teamId, elo, eloNow, band, points }) => {
          const team = teamDisplay(teamId);
          const [ring, dot] = [at(elo), eloNow === null ? null : at(eloNow)];
          return (
            <li key={teamId} style={{ "--team": teamColor(teamId) } as CSSProperties}>
              <span className="rk-col" aria-hidden>
                {band === null ? null : <i className="rk-band" style={{ bottom: `${at(elo - band)}%`, height: `${at(elo + band) - at(elo - band)}%` }} />}
                {dot === null ? null : <i className="rk-span" style={{ bottom: `${Math.min(ring, dot)}%`, height: `${Math.abs(ring - dot)}%` }} />}
                <i className="rk-ring" style={{ bottom: `${ring}%` }} />
                {dot === null ? null : <i className="rk-dot" style={{ bottom: `${dot}%` }} />}
              </span>
              <TeamLogo teamId={teamId} size={24} />
              <span aria-hidden>{team.code}</span>
              <span className="sr-only">{`${team.name}: ${stripLabel({ elo, band, eloNow })}. Points per game: `}</span>
              <b>{formatRating(points)}</b>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
