/**
 * The bell itself, in the box around it: the visitors' color left of even, the home team's
 * right of it, a white line between. One path, moved and stretched, so it can slide.
 */
import { BELL } from "@/lib/view/charts/hill";
import type { ChartPair } from "@/lib/view/charts/team";

export function Bell({ pair, transform }: { pair: ChartPair; transform: string }) {
  return (
    <svg className="v-draw" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
      <svg x={0} y={0} width={500} height={1000} viewBox="0 0 500 1000" preserveAspectRatio="none">
        <path className="v-bell" d={BELL} fill={pair.away.color} style={{ transform }} />
      </svg>
      <svg x={500} y={0} width={500} height={1000} viewBox="500 0 500 1000" preserveAspectRatio="none">
        <path className="v-bell" d={BELL} fill={pair.home.color} style={{ transform }} />
      </svg>
      <line x1={500} x2={500} y1={0} y2={1000} stroke="#ffffff" className="v-bell-even" />
    </svg>
  );
}
