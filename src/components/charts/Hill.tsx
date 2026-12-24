/**
 * Every margin a game can land on, before it does. Two colors split at even: each side's area
 * is its chance. After a final without a stored line it also marks where the game landed.
 *
 *   <Hill awayId homeId expectedMargin={-4.5} spread={impliedSpread(margin, chance)} />      to the window's edges
 *   <Hill ... place="column" />                                                             in a column
 *   <Hill ... landed={finalHomeMargin} />
 *   <Hill ... size="calculation" percents={splitPercents(chance)} bracket slide />          /how-it-works, under <HillSteps>
 *
 * It holds no state and works in a server or a client component. The numbers come from the
 * forecast; `impliedSpread` is in lib/season/spread.ts.
 */
import { Bell } from "@/components/charts/Bell";
import { hillChart, hillSummary, type HillPlace, type HillSize } from "@/lib/view/charts/hill";
import { bandClass, bandVars, mergeLayers, spotStyle } from "@/lib/view/charts/place";
import { chartPair } from "@/lib/view/charts/team";

export function Hill({
  awayId,
  homeId,
  expectedMargin,
  spread,
  landed = null,
  percents = null,
  place = "page",
  size = "regular",
  bracket = false,
  slide = false,
}: {
  awayId: string;
  homeId: string;
  /** Points for the home side. */
  expectedMargin: number;
  /** Standard deviation of the final margin, in points. */
  spread: number;
  /** The final home margin. */
  landed?: number | null;
  /** Prints each side's chance with its name. */
  percents?: { away: number; home: number } | null;
  place?: HillPlace;
  size?: HillSize;
  /** Marks where 548 expects two of three games to land. */
  bracket?: boolean;
  /** Slides to a new forecast instead of jumping. */
  slide?: boolean;
}) {
  const pair = chartPair(awayId, homeId);
  const input = { pair, expectedMargin, spread, landed, percents, place, size };
  const { reach, transform, landedPct, layers } = hillChart(input);
  const list = layers.map((layer) => layer.band);
  const pct = (margin: number) => ((margin + reach) / (2 * reach)) * 100;
  return (
    <div className={`v-chart ${place === "page" ? "v-chart-page" : ""} ${slide ? "v-slide" : ""}`}>
      <p className="sr-only">{hillSummary(input)}</p>
      <div
        className={`v-hill v-bands ${bracket ? "v-hill-bracketed" : ""}`}
        style={{ ...bandVars("h", list, layers.map((layer) => layer.height)), ...bandVars("r", list, layers.map((layer) => layer.above)) }}
        aria-hidden
      >
        <div className="v-hill-box">
          <Bell pair={pair} transform={transform} />
        </div>
        {landedPct === null ? null : <span className="v-hill-landed" style={{ left: `${landedPct}%` }} />}
        {mergeLayers(layers).map(({ band, above, names, expected, landed: mark, ticks, within }) => (
          <div key={band.from} className={bandClass(band)}>
            {names.map((word) => (
              <span
                key={word.text}
                className="v-word v-hill-name"
                style={{ ...spotStyle(word.spot), top: above + word.top, color: word.ink, fontSize: word.size, lineHeight: `${word.line}px` }}
              >
                {word.percent === null ? null : <b>{word.percent}%</b>}
                {word.text}
              </span>
            ))}
            <span
              className="v-word v-hill-expected"
              style={{ ...spotStyle(expected.spot), width: expected.spot.width, top: expected.top, fontSize: expected.size, lineHeight: `${expected.line}px` }}
            >
              {expected.text}
            </span>
            {mark ? (
              <span className="v-word" style={{ ...spotStyle(mark.spot), top: 0, fontSize: mark.size, lineHeight: `${mark.line}px` }}>
                <b>{mark.text}</b> <span className="v-word-gray">final</span>
              </span>
            ) : null}
            <div className="v-hill-under">
              {ticks.map((tick) => (
                <span key={tick.pct}>
                  {tick.pct === 50 ? null : <i className="v-hill-tick" style={{ left: `${tick.pct}%` }} />}
                  <span className="v-hill-tick-word" style={{ left: `${tick.pct}%` }}>
                    {tick.text}
                  </span>
                </span>
              ))}
              {bracket ? (
                <span className="v-word v-hill-bracket-word" style={spotStyle(within.spot)}>
                  {within.text}
                </span>
              ) : null}
            </div>
          </div>
        ))}
        {bracket ? (
          <div className="v-hill-under">
            <i className="v-hill-bracket" style={{ left: `${pct(expectedMargin - spread)}%`, width: `${2 * (pct(spread) - 50)}%` }} />
          </div>
        ) : null}
      </div>
      {percents ? (
        <div className="v-hill-ends" aria-hidden>
          <span>
            <b>
              {percents.away}
              <sup>%</sup>
            </b>
            {pair.away.name} win
          </span>
          <span>
            <b>
              {percents.home}
              <sup>%</sup>
            </b>
            {pair.home.name} win
          </span>
        </div>
      ) : null}
    </div>
  );
}
