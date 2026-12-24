/**
 * The steps of a forecast on the scale of the hill under them, for /how-it-works: each bar
 * starts where the last one ended. The page brings a label for each step (words, a switch);
 * it gets the content column's width, on a phone above its bar.
 *
 *   <HillSteps awayId homeId steps={[{ key: "ratings", points: 1.2, label: <b>Ratings</b> }, ...]} slide />
 *   <Hill ... size="calculation" slide />
 *
 * Points are for the home side and come from the caller; nothing here computes a forecast.
 */
import type { ReactNode } from "react";
import { hillSteps } from "@/lib/view/charts/hill";
import { bandClass, mergeLayers, spotStyle } from "@/lib/view/charts/place";
import { chartPair } from "@/lib/view/charts/team";

export function HillSteps({
  awayId,
  homeId,
  steps,
  slide = false,
}: {
  awayId: string;
  homeId: string;
  steps: Array<{
    key: string;
    points: number;
    label: ReactNode;
    /** The step is switched off: "Off" instead of its points. */
    off?: boolean;
  }>;
  /** Bars slide to a new sum instead of jumping. */
  slide?: boolean;
}) {
  const drawn = hillSteps(
    steps.map((step) => step.points),
    chartPair(awayId, homeId),
  );
  return (
    <div className={`v-chart v-chart-page v-steps ${slide ? "v-slide" : ""}`}>
      {steps.map((step, i) => {
        const { bar, end, value, zero } = drawn[i];
        return (
          <div key={step.key} className="v-steps-row">
            <i className="v-steps-even" />
            <i className="v-steps-bar" style={{ left: `${bar.left}%`, width: zero ? 0 : `max(2px, ${bar.width}%)`, background: bar.color }} />
            <i className="v-steps-joint" style={{ left: `${end}%` }} />
            <div className="v-steps-label">{step.label}</div>
            {mergeLayers(value).map(({ band, text, spot }) => (
              <span key={band.from} className={`v-word v-steps-value ${zero ? "v-steps-zero" : ""} ${bandClass(band)}`} style={spotStyle(spot)}>
                {zero && step.off ? "Off" : text}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}
