import { Suspense, type CSSProperties } from "react";
import { FlowThumb } from "@/components/charts/FlowThumb";
import { HillThumb } from "@/components/charts/HillThumb";
import type { Flows } from "@/components/games/DayLead";
import { SiteLink } from "@/components/layout/SiteLink";
import { Key } from "@/components/ui/Key";
import { SmallMatchup } from "@/components/ui/SmallMatchup";
import type { DayGame } from "@/lib/view/day";
import { hillShape, landedMargin, wallColumns, type NumberKind, type WallTile } from "@/lib/view/day-wall";
import type { GameFlow } from "@/lib/view/game-flow-types";
import { gameHref } from "@/lib/view/routes";

/** The lines already at hand, and a promise of the ones ESPN has to answer for. */
export type WallLines = { ready: Flows; pending: Promise<Flows> | null; pendingIds: ReadonlySet<string> };

/** A game's line, or for a final without one the forecast and where the game landed. */
function Line({ flow, game }: { flow: GameFlow | null; game: DayGame }) {
  if (flow && flow.chance.length > 0) return <FlowThumb flow={flow} awayId={game.awayId} homeId={game.homeId} />;
  const hill = landedMargin(game) === null ? null : hillShape(game);
  return hill ? <HillThumb awayId={game.awayId} homeId={game.homeId} {...hill} landed={landedMargin(game)} /> : null;
}

async function PendingLine({ pending, game }: { pending: Promise<Flows>; game: DayGame }) {
  return <Line flow={(await pending)[game.id] ?? null} game={game} />;
}

function Drawing({ game, tile, lines }: { game: DayGame; tile: WallTile; lines: WallLines | null }) {
  if (tile.draw === "empty") return null;
  if (tile.draw === "hill" || !lines) {
    const hill = hillShape(game);
    return hill ? <HillThumb awayId={game.awayId} homeId={game.homeId} {...hill} /> : null;
  }
  if (lines.pending && lines.pendingIds.has(game.id)) {
    return (
      <Suspense fallback={null}>
        <PendingLine pending={lines.pending} game={game} />
      </Suspense>
    );
  }
  return <Line flow={lines.ready[game.id] ?? null} game={game} />;
}

/** A game of the wall: the small matchup, its field or hill, and what the number is. On a phone, a row. */
export function DayTile({
  game,
  tile,
  lines = null,
  zone,
  under = null,
}: {
  game: DayGame;
  tile: WallTile;
  lines?: WallLines | null;
  /** "PST" after the clock, where no key says it. */
  zone?: string;
  /** Lines under the tile: who is missing. */
  under?: readonly string[] | null;
}) {
  return (
    <SiteLink href={gameHref(game.id)} className="v-cell gs-tile" aria-label={under ? `${tile.label}. ${under.join(". ")}` : tile.label}>
      <SmallMatchup
        kind={tile.kind}
        away={tile.away}
        home={tile.home}
        code={tile.code ?? undefined}
        percent={tile.percent ?? undefined}
        none={tile.none ?? undefined}
      />
      <span className="gs-tile-draw">
        <Drawing game={game} tile={tile} lines={lines} />
      </span>
      <span className="v-mm-foot">
        <span className={tile.strong ? "gs-strong" : "v-gray"}>
          {tile.status}
          {zone && game.status === "scheduled" ? ` ${zone}` : null}
        </span>
        {tile.note ? <span className="v-gray">{tile.note}</span> : null}
      </span>
      {under ? (
        <span className="gs-tile-under">
          {under.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      ) : null}
    </SiteLink>
  );
}

/** Tiles side by side, as many as leave the fullest last row (day-wall.ts); rows on a phone. */
export function Wall({
  count,
  label,
  tall = false,
  bare = false,
  children,
}: {
  count: number;
  label: string;
  tall?: boolean;
  /** No tile has anything to draw: no fields. */
  bare?: boolean;
  children: React.ReactNode;
}) {
  const { wide, laptop, tablet } = wallColumns(count);
  return (
    <div className="gs-wall-box">
      <ul
        aria-label={label}
        className="gs-wall"
        data-bare={bare ? "" : undefined}
        data-few={count <= 3 ? "" : undefined}
        data-tall={tall ? "" : undefined}
        style={{ "--wide": wide, "--laptop": laptop, "--tablet": tablet } as CSSProperties}
      >
        {children}
      </ul>
    </div>
  );
}

const KEY_WORDS: Record<NumberKind, { wide: string; narrow: string }> = {
  sealed: { wide: "Sealed before tip", narrow: "Sealed before tip" },
  live: { wide: "Live estimate, never scored", narrow: "Live, never scored" },
  projected: { wide: "Projection, never scored", narrow: "Projection" },
};

/** What the tiles' looks mean: the kinds this page uses, and the zone of the tip times. */
export function WallKey({ kinds, provisional, zone, place }: { kinds: readonly NumberKind[]; provisional: boolean; zone: string | null; place: "wide" | "narrow" }) {
  const items: Array<{ mark?: NumberKind; label: string }> = kinds.map((mark) => ({
    mark,
    label: provisional && mark === "projected" ? (place === "wide" ? "Provisional, never scored" : "Provisional") : KEY_WORDS[mark][place],
  }));
  if (zone) items.push({ label: `Times ${zone}` });
  return items.length === 0 ? null : (
    <div className={`v-${place}`}>
      <Key items={items} />
    </div>
  );
}
