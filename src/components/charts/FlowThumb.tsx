/**
 * A game in a list: its chance field without words, as wide and tall as its box.
 * Decoration beside printed scores and chances, so hidden from screen readers.
 *
 *   <span className="..." style={{ height: 66 }}><FlowThumb flow={flow} awayId homeId /></span>
 */
import { BOX, fieldShape } from "@/lib/view/charts/field";
import { chartPair } from "@/lib/view/charts/team";
import type { GameFlow } from "@/lib/view/game-flow-types";

export function FlowThumb({ flow, awayId, homeId }: { flow: Pick<GameFlow, "chance" | "length" | "now">; awayId: string; homeId: string }) {
  const pair = chartPair(awayId, homeId);
  // 8 units in 1000 are half a pixel in a 66 px field: a wall of games stays light.
  const shape = fieldShape(flow, 8);
  return (
    <span className="v-thumb v-thumb-line">
      <svg viewBox={`0 0 ${BOX} ${BOX}`} preserveAspectRatio="none" aria-hidden>
        <rect width={BOX} height={BOX} fill="#ececec" />
        <rect width={shape.end} height={BOX} fill={pair.home.color} />
        <path d={shape.away} fill={pair.away.color} />
        <path d={shape.line} fill="none" stroke="#ffffff" strokeWidth={2.5} strokeLinejoin="round" />
      </svg>
    </span>
  );
}
