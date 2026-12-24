/**
 * Small charts for rows and tables. All of them print on the server and hold no state.
 *
 *   const scale = moveScale(rows.map((row) => row.change));
 *   <MoveBar change={0.08} scale={scale} color={teamColor(id)} />     right is up, left is down
 *   <SeedBars shares={seeds} color={teamColor(id)} />                 fifteen seeds in a table cell
 *   <SeedChart shares={seeds} color={teamColor(id)} />                the team page's, with numbers
 *   <Sparkline values={[...]} shares={dayShares(dates)} span={sparkSpan(allRows, 2)} />
 */
import type { CSSProperties } from "react";
import { moveBar, moveText, seedBars, sparkPath, type MoveScale } from "@/lib/view/charts/bars";

/** A change as a bar from a middle line, with its number at the end. Fills its box; 40px tall at least. */
export function MoveBar({ change, scale, color }: { change: number; scale: MoveScale; color: string }) {
  const { left, width } = moveBar(change, scale);
  return (
    <span className={`v-move ${change < 0 ? "v-move-down" : "v-move-up"}`} style={{ "--z": scale.zero, "--a": left, "--b": width } as CSSProperties}>
      <i style={{ background: color }} />
      <em>{moveText(change)}</em>
    </span>
  );
}

const seedText = (shares: readonly number[]) =>
  seedBars(shares)
    .filter((bar) => bar.percent > 0)
    .map((bar) => `${bar.seed}: ${bar.percent}%`)
    .join(", ");

/** The chance of each seed in a table cell: the likeliest is labelled when `label`. Fills its box; 46px tall at least. */
export function SeedBars({ shares, color, label = true }: { shares: readonly number[]; color: string; label?: boolean }) {
  return (
    <span className="v-seeds" role="img" aria-label={`Seeds: ${seedText(shares)}`}>
      {seedBars(shares).map((bar) => (
        <span key={bar.seed} style={{ "--b": bar.height } as CSSProperties}>
          {bar.height > 0 ? <i style={{ background: color }} /> : null}
          {label && bar.top && bar.percent > 0 ? <em>{bar.percent}%</em> : null}
        </span>
      ))}
    </span>
  );
}

/** Fifteen seeds with their numbers. The page adds what the places mean below it. */
export function SeedChart({ shares, color }: { shares: readonly number[]; color: string }) {
  return (
    <div className="v-seeds-big">
      {seedBars(shares).map((bar) => (
        <span key={bar.seed} style={{ "--b": bar.height } as CSSProperties}>
          {bar.percent > 0 ? (
            <b>
              {bar.percent}
              <span className="sr-only">% for seed</span>
            </b>
          ) : null}
          {bar.height > 0 ? <i style={{ background: color }} /> : null}
          {bar.seed}
        </span>
      ))}
    </div>
  );
}

/** A line in a table row. Fills its box. Decoration beside the printed number. */
export function Sparkline({ values, shares, span, color = "#111111" }: { values: readonly number[]; shares: readonly number[]; span: number; color?: string }) {
  return (
    <svg className="v-spark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <path d={sparkPath(values, shares, span)} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}
