"use client";

import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { SeasonBars } from "@/app/players/SeasonBars";
import { useSeason, type SeasonSeed } from "@/app/players/useSeason";
import { MIN_TRUE_SHOTS, positionWord, type PlayerRow } from "@/lib/view/player-rows";
import { playerHref } from "@/lib/view/players";
import { teamDisplay, teamHref } from "@/lib/view/teams";

/** How long the pointer must stay on a dot before his games are asked for. */
const REST = 120;

/**
 * The player the map is pointed at, in one line above it: his name (his page), his team and
 * position, three figures, and his season as bars. It keeps one height for everybody, so
 * pointing at the map never moves the map.
 */
export function PlayerLine({ row, seed, pointed }: { row: PlayerRow; seed: SeasonSeed; pointed: boolean }) {
  const season = useSeason(row.id, row.teamId, seed, pointed ? REST : 0);
  const position = positionWord(row.position);
  return (
    <div className="ply-line">
      <div className="ply-who">
        <TeamLogo teamId={row.teamId} size={48} />
        <span>
          <SiteLink href={playerHref(row.id)} className="ply-who-name">
            {row.name}
          </SiteLink>
          <SiteLink href={teamHref(row.teamId)} className="ply-who-team">
            {teamDisplay(row.teamId).shortName}
            {position ? `, ${position}` : ""}
          </SiteLink>
        </span>
      </div>
      <dl className="ply-figs">
        <div>
          <dt>points a game</dt>
          <dd>{row.points === null ? "–" : row.points.toFixed(1)}</dd>
        </div>
        {row.trueShots !== null && row.trueShooting !== null ? (
          <>
            <div>
              <dt>
                <span className="ply-wide">true </span>shots per 36
              </dt>
              <dd>{row.trueShots.toFixed(1)}</dd>
            </div>
            <div>
              <dt>true shooting</dt>
              <dd>{row.trueShooting.toFixed(1)}%</dd>
            </div>
          </>
        ) : (
          <div className="ply-figs-none">
            <dt>
              {row.games === 0 ? (
                "no shots yet, so not on the map"
              ) : (
                <>
                  <span className="ply-wide">fewer than {MIN_TRUE_SHOTS} true shots, so</span>
                  <span className="ply-tight">under {MIN_TRUE_SHOTS} shots,</span> not on the map
                </>
              )}
            </dt>
            <dd aria-hidden>&nbsp;</dd>
          </div>
        )}
      </dl>
      <SeasonBars key={row.id} name={row.name} season={season} games={row.games} size="line" />
    </div>
  );
}
