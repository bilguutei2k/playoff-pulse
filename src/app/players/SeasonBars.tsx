"use client";

import { useState } from "react";
import { usePointing } from "@/components/charts/usePointing";
import { barHeights, bestGame, bestText, monthStarts, pointsText, seasonCount, seasonGameName, type PlayerSeason } from "@/lib/view/player-season";

/**
 * A player's season: a bar a game, as tall as his points, and a hollow mark for one he missed.
 * A pointer, a finger or the arrow keys name each game under the bars, where "16 of 28 games"
 * stands at rest; across a page the heading has that count, and the place is empty.
 *
 *   <SeasonBars name="Luka Dončić" season={season} size="row" />
 *
 * `season` undefined: on its way, `games` says how many he played until then. Null: it could
 * not be loaded. Sizes: "line" beside the map, "row" in an opened row, "page" across a page,
 * where the months stand under it.
 */
export function SeasonBars({
  name,
  season,
  games,
  size,
}: {
  name: string;
  season: PlayerSeason | null | undefined;
  /** Games played, from the player index. */
  games: number;
  size: "line" | "row" | "page";
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const count = season?.length ?? 0;
  // Another player's season may be shorter than the place still held.
  const at = picked !== null && picked < count ? picked : null;
  const point = (share: number | null) => setPicked(share === null || count === 0 ? null : Math.min(count - 1, Math.floor(share * count)));
  const area = usePointing(at !== null, point);

  if (!season || count === 0) {
    const words =
      season === null ? "His games could not be loaded" : games === 0 ? "No games this season" : `${games} ${games === 1 ? "game" : "games"}`;
    return (
      <div className="ply-season" data-size={size}>
        <div className="ply-bars" />
        <p className="ply-season-note">{words}</p>
      </div>
    );
  }

  const best = bestGame(season);
  const heights = barHeights(season);
  const spoken = (index: number) => `${seasonGameName(season[index])}, ${pointsText(season[index][3])}`;
  const middle = (index: number) => `${((index + 0.34) / count) * 100}%`;
  return (
    <div className="ply-season" data-size={size} style={{ "--n": count } as React.CSSProperties}>
      <p className="sr-only">
        {name}, points by game: {seasonCount(season)}
        {best === null ? "" : `. ${bestText(season)}`}.
      </p>
      <div {...area} className="ply-bars" data-pointing={at === null ? undefined : ""}>
        {heights.map((height, index) => (
          <i
            key={index}
            aria-hidden
            className={height === null ? "ply-missed" : undefined}
            data-on={index === at ? "" : undefined}
            style={height === null ? undefined : { height: `${Math.round(height * 1000) / 10}%` }}
          />
        ))}
        {best !== null && at === null ? (
          <b aria-hidden className="ply-best" style={{ left: middle(best), bottom: `${(heights[best] as number) * 100}%` }}>
            {season[best][3]}
          </b>
        ) : null}
        <input
          type="range"
          className="v-point-range"
          min={0}
          max={count - 1}
          value={at ?? count - 1}
          aria-label={`${name}, game by game`}
          aria-valuetext={spoken(at ?? count - 1)}
          onChange={(event) => setPicked(Number(event.target.value))}
          onFocus={() => setPicked((held) => held ?? count - 1)}
          onBlur={() => setPicked(null)}
        />
      </div>
      {size === "page" ? (
        <div aria-hidden className="ply-months">
          {monthStarts(season).map(({ at: first, month }) => (
            <span key={first} style={{ left: `${(first / count) * 100}%` }}>
              {month}
            </span>
          ))}
        </div>
      ) : null}
      <p className="ply-season-note">{at !== null ? spoken(at) : size === "page" ? null : seasonCount(season)}</p>
    </div>
  );
}
