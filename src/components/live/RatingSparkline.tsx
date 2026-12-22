// A team's rating over the season as a small line in its color, ending in a dot. Every team
// has the same units: `span` Elo points fill the height, centered on the team's own range,
// so a steeper line is a bigger move and a quiet team reads as flat. No axis and no
// interaction; the table around it says so in its heading.

const WIDTH = 96;
const HEIGHT = 28;
const EDGE = 3;

export function RatingSparkline({
  values,
  x,
  span,
  color,
  label,
}: {
  /** Elo-scale ratings, oldest first. */
  values: readonly number[];
  /** Each value's place in time, 0 to 1. */
  x: readonly number[];
  /** Elo points from the bottom of the line to its top. */
  span: number;
  color: string;
  label: string;
}) {
  const middle = (Math.min(...values) + Math.max(...values)) / 2;
  const points = values.map((value, index) => [
    EDGE + x[index] * (WIDTH - 2 * EDGE),
    HEIGHT / 2 - ((value - middle) / span) * (HEIGHT - 2 * EDGE),
  ]);
  const [endX, endY] = points[points.length - 1];
  return (
    <svg role="img" aria-label={label} width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="rs-spark">
      <polyline
        points={points.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={endX.toFixed(1)} cy={endY.toFixed(1)} r={2.5} fill={color} />
    </svg>
  );
}
