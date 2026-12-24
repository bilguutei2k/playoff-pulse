import { ChartPointer } from "@/components/teams/ChartPointer";
import { bandPath, depth, lineDays, linePath, type LineScale } from "@/lib/view/team-lines";
import { dayShares } from "@/lib/view/charts/days";

/**
 * One line over the season's days in a half column: quiet, its scale at the left and its days
 * under it. Printed whole on the server; pointing adds the day's words. Say what it shows, and
 * where it stands now, in words above it.
 */
export function TeamLine({
  label,
  dates,
  values,
  texts,
  color,
  scale,
  tick,
  bands = [],
  mark,
  tall = false,
}: {
  /** For a screen reader: "Rating by game day". */
  label: string;
  dates: readonly string[];
  values: readonly number[];
  /** Each day in words, for the tag. */
  texts: readonly string[];
  color: string;
  scale: LineScale;
  tick: (value: number) => string;
  /** Grounds behind the line, wide ones first. */
  bands?: ReadonlyArray<{ low: readonly number[]; high: readonly number[]; ink: number }>;
  /** A value at the last day that is not on the line, as an open dot. */
  mark?: number;
  tall?: boolean;
}) {
  const shares = dayShares(dates);
  return (
    <div className="te-plot" data-tall={tall ? "" : undefined} role="group" aria-label={label}>
      <div className="te-plot-in">
        {scale.ticks.map((value) => (
          <span key={value} aria-hidden className="te-tick" style={{ top: `${depth(value, scale) * 100}%` }}>
            {tick(value)}
          </span>
        ))}
        <div className="te-plot-area">
          {scale.ticks.map((value) => (
            <i key={value} aria-hidden className="te-grid" style={{ top: `${depth(value, scale) * 100}%` }} />
          ))}
          <svg aria-hidden className="v-draw te-draw" viewBox="0 0 1000 1000" preserveAspectRatio="none">
            {bands.map((band, index) => (
              <path key={index} d={bandPath(dates, band.low, band.high, scale)} fill="#111111" fillOpacity={band.ink} />
            ))}
            <path d={linePath(dates, values, scale)} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <i aria-hidden className="te-dot" style={{ top: `${depth(values[values.length - 1], scale) * 100}%`, background: color }} />
          {mark === undefined ? null : <i aria-hidden className="te-dot te-dot-open" style={{ top: `${depth(mark, scale) * 100}%` }} />}
          {dates.length > 1 ? (
            <ChartPointer label="Day" texts={texts} stops={shares} tops={values.map((value) => Math.round(depth(value, scale) * 1000) / 1000)} near={0.3} />
          ) : null}
        </div>
      </div>
      <div aria-hidden className="te-plot-days">
        {lineDays(dates).map((day) => (
          <span key={`${day.text}-${day.at}`} style={{ left: `${day.at * 100}%`, transform: day.at === 0 ? undefined : day.at === 1 ? "translateX(-100%)" : "translateX(-50%)" }}>
            {day.text}
          </span>
        ))}
      </div>
    </div>
  );
}
