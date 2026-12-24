/**
 * Why a forecast says what it says: the points it added up, standing on every margin the game
 * could land on, with where it landed. One scale for all of it. For a column of any width.
 *
 *   const why = whyInput(game, detail, chartPair(game.awayId, game.homeId), today);
 *   {why ? <WhyChart why={why} /> : null}
 *
 * A projection shows its steps and their sum. A seal stands on its hill. The market's mark
 * appears on a final only; `whyInput` (lib/view/charts/why.ts) sees to that.
 */
import { Bell } from "@/components/charts/Bell";
import { bandClass, mergeLayers, spotStyle } from "@/lib/view/charts/place";
import { whyChart, whyLines, type WhyInput, type WhyLayer, type WhyRow } from "@/lib/view/charts/why";

function Step({ row, mode }: { row: WhyRow; mode: WhyLayer["mode"] }) {
  const { bar, value, joint } = row;
  const right = value.spot === null;
  const tone = `${bar.zero ? "v-why-value-zero" : ""} ${value.ink ? "v-why-value-on" : ""}`;
  return (
    <>
      {joint ? <i className="v-why-joint" style={{ left: `${joint.pct}%`, top: joint.top, height: joint.height }} /> : null}
      <span className="v-why-step" style={{ top: row.top }}>
        <span>
          {row.strong ? <b>{row.label}</b> : row.label}
          {row.note ? <small>{row.note}</small> : null}
        </span>
      </span>
      <i
        style={{
          left: `${bar.left}%`,
          width: bar.zero ? 1 : `max(2px, ${bar.width}%)`,
          top: bar.top,
          height: bar.height,
          background: bar.color,
        }}
      />
      <span
        className={`${right ? "v-why-value v-why-value-right" : "v-word v-why-value"} ${tone}`}
        style={value.spot ? { ...spotStyle(value.spot), top: mode === "inline" ? bar.top : row.top, color: value.ink ?? undefined } : { top: row.top }}
      >
        {value.text}
      </span>
    </>
  );
}

export function WhyChart({ why }: { why: WhyInput }) {
  const { transform, layers } = whyChart(why);
  return (
    <div className="v-chart">
      <ul className="sr-only">
        {whyLines(why).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {mergeLayers(layers).map(({ band, mode, height, rows, even, hill }) => (
        <div key={band.from} className={bandClass(band)} aria-hidden>
          <div className="v-why-layer" style={{ height }}>
            <i className="v-why-even" style={{ top: even.top, height: even.height }} />
            {hill ? (
              <div className="v-why-hill" style={{ top: hill.top, height: hill.height + 1 }}>
                <Bell pair={why.pair} transform={transform} />
              </div>
            ) : null}
            {rows.map((row) => (
              <Step key={row.key} row={row} mode={mode} />
            ))}
            {hill ? (
              <>
                <span
                  className="v-word v-why-total"
                  style={{ ...spotStyle(hill.total.spot), width: hill.total.spot.width, top: hill.total.top, fontSize: mode === "inline" ? 15 : 14 }}
                >
                  {hill.total.text}
                </span>
                {hill.landed ? (
                  <>
                    <i className="v-why-landed-line" style={{ left: `${hill.landed.pct}%`, top: hill.landed.line.top, height: hill.landed.line.height }} />
                    <span
                      className="v-word v-why-landed"
                      style={{ ...spotStyle(hill.landed.spot), top: hill.landed.top, fontSize: mode === "inline" ? 15 : 14 }}
                    >
                      <b>{hill.landed.text}</b> <span className="v-word-gray">final</span>
                    </span>
                  </>
                ) : null}
                {hill.ticks.map((tick) => (
                  <span key={tick.pct} className="v-why-tick" style={{ left: `${tick.pct}%`, top: hill.tickTop }}>
                    {tick.text}
                  </span>
                ))}
                {hill.market ? (
                  <>
                    <i className="v-why-market-mark" style={{ left: `${hill.market.pct}%`, top: hill.market.mark }} />
                    <span className="v-word v-why-market" style={{ ...spotStyle(hill.market.spot), top: hill.market.top }}>
                      {hill.market.text}
                    </span>
                  </>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
