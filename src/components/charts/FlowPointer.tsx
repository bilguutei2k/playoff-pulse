"use client";

import { momentAt, type GameMoment, type PackedFlow } from "@/lib/view/charts/moment";
import { useMomentState } from "@/components/charts/GameMoment";
import { markAt, tipStyle, usePointing } from "@/components/charts/usePointing";

/** Seconds an arrow key moves. */
const STEP = 30;

/**
 * The pointing layer over a game's chart: a line through the field and the margin, a dot on
 * the chance, the clock above, and a slider for the keyboard. `margin` says there is a curve
 * under the field for the line to run through.
 */
export function FlowPointer({ flow, away, home, margin }: { flow: PackedFlow; away: string; home: string; margin: boolean }) {
  const [moment, setMoment] = useMomentState();
  const handlers = usePointing(moment !== null, (share) => setMoment(share === null ? null : momentAt(flow, share * flow.length)));

  // A flow known only at lineup changes steps from one stored change to the next.
  const points = flow.detail === "lineups" ? flow.scores.filter((_, i) => i % 3 === 0) : null;
  const max = points ? points.length - 1 : Math.ceil(flow.now / STEP);
  const secondOf = (value: number) => (points ? points[value] : Math.min(flow.now, value * STEP));
  const valueOf = (at: GameMoment) => (points ? Math.max(0, points.indexOf(at.t)) : Math.round(at.t / STEP));
  const shown = moment ?? momentAt(flow, flow.now);
  const say = (at: GameMoment) => {
    const leader = at.homePercent >= at.awayPercent ? `${home} ${at.homePercent}%` : `${away} ${at.awayPercent}%`;
    const over = flow.final && at.t >= flow.now;
    return `${over ? "Final" : at.clock}: ${away} ${at.away}, ${home} ${at.home}${over ? "" : `, chance to win ${leader}`}`;
  };

  const share = moment ? moment.t / flow.length : 0;
  const line = { left: markAt(share, 1) };
  return (
    <div className="v-point" {...handlers}>
      <input
        className="v-point-range"
        type="range"
        min={0}
        max={max}
        step={1}
        value={moment ? valueOf(moment) : max}
        aria-label="Move through the game"
        aria-valuetext={say(shown)}
        onChange={(event) => setMoment(momentAt(flow, secondOf(Number(event.target.value))))}
        onBlur={() => setMoment(null)}
      />
      {moment ? (
        <>
          <span className="v-point-line v-point-line-white" style={{ ...line, top: 0, height: "var(--h)" }} />
          {margin ? <span className="v-point-line v-flow-through" style={line} /> : null}
          <span className="v-point-dot" style={{ left: markAt(share, 7), top: `calc(var(--h) * ${1 - moment.chance})` }} />
          <span className="v-point-tip v-from-640" style={tipStyle(share)}>
            {moment.clock}
          </span>
        </>
      ) : null}
    </div>
  );
}
