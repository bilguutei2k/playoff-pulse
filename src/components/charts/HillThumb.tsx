/**
 * A game in a list before it is played: the hill without words, as wide and tall as its box.
 * With `landed`, a mark where a final without a stored line landed.
 */
import { bellTransform, BELL, hillReach } from "@/lib/view/charts/hill";
import { chartPair } from "@/lib/view/charts/team";

export function HillThumb({
  awayId,
  homeId,
  expectedMargin,
  spread,
  landed = null,
}: {
  awayId: string;
  homeId: string;
  /** Points for the home side. */
  expectedMargin: number;
  spread: number;
  landed?: number | null;
}) {
  const pair = chartPair(awayId, homeId);
  const reach = hillReach(landed, 34);
  const transform = bellTransform(expectedMargin, spread, reach, 0.93);
  const x = landed === null ? 0 : ((landed + reach) / (2 * reach)) * 1000;
  return (
    <svg className="v-thumb" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
      <rect width={1000} height={1000} fill="#ececec" />
      <svg x={0} y={0} width={500} height={1000} viewBox="0 0 500 1000" preserveAspectRatio="none">
        <path d={BELL} fill={pair.away.color} style={{ transform }} />
      </svg>
      <svg x={500} y={0} width={500} height={1000} viewBox="500 0 500 1000" preserveAspectRatio="none">
        <path d={BELL} fill={pair.home.color} style={{ transform }} />
      </svg>
      <line x1={500} x2={500} y1={0} y2={1000} stroke="#ffffff" strokeWidth={3} />
      {landed === null ? null : <line x1={x} x2={x} y1={0} y2={1000} stroke="#111111" strokeWidth={3} />}
    </svg>
  );
}
