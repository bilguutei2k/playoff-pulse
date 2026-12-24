import { TeamLogo } from "@/components/live/TeamLogo";
import { Tile, type TileKind } from "@/components/ui/Tile";
import { teamDisplay } from "@/lib/view/teams";

/**
 * SmallMatchup: a game in a wall of games. Two teams by code with their scores, or their
 * records before a game; the bracket; the tile. It holds no links: put it in one, and shade it.
 *
 *   <SiteLink href={gameHref(id)} className="v-cell">
 *     <SmallMatchup kind="sealed" code="POR" percent={85}
 *       away={{ teamId: "22", score: 95, lost: true }} home={{ teamId: "17", score: 112 }} />
 *     … the game's chart …
 *     <span className="v-mm-foot"><b>Upset</b></span>
 *   </SiteLink>
 *
 * It needs 200px (236 in the wall of five). `size="big"` has nicknames and a 122px tile, both
 * smaller on a phone, and fits 280px. `none` prints instead of the tile when a game has no number ("No seal").
 */
export type SmallSide = { teamId: string; score?: number | null; record?: string | null; lost?: boolean };

function Team({ side, big }: { side: SmallSide; big: boolean }) {
  const team = teamDisplay(side.teamId);
  const scored = side.score !== undefined && side.score !== null;
  return (
    <span className="v-mm-team" data-lost={side.lost ? "" : undefined}>
      <TeamLogo teamId={side.teamId} size={big ? 34 : 26} />
      <span aria-hidden>{big ? team.shortName : team.code}</span>
      <span className="sr-only">{team.name}</span>
      {scored ? (
        <span className="v-mm-value">{side.score}</span>
      ) : side.record ? (
        <span className="v-mm-record">{side.record}</span>
      ) : null}
    </span>
  );
}

export function SmallMatchup({
  kind,
  away,
  home,
  code,
  percent,
  none,
  size = "normal",
}: {
  kind: TileKind;
  away: SmallSide;
  home: SmallSide;
  code?: string;
  percent?: number | string;
  none?: string;
  size?: "normal" | "big";
}) {
  const big = size === "big";
  // "Timberwolves" and "Trail Blazers" beside three figures: both names give way together.
  const long = [away, home].some((side) => teamDisplay(side.teamId).shortName.length > 11);
  return (
    <span className={big ? "v-mm v-mm-big" : "v-mm"} data-kind={kind} data-fit={big && long ? "long" : undefined}>
      <span>
        <Team side={away} big={big} />
        <Team side={home} big={big} />
      </span>
      <span aria-hidden className="v-mm-joint" />
      <span aria-hidden className="v-mm-stem" />
      {percent === undefined ? (
        <span className="v-mm-none">{none}</span>
      ) : (
        <Tile kind={kind} code={code} percent={percent} />
      )}
    </span>
  );
}
