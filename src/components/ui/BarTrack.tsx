/**
 * BarTrack: a bar filled to a share of its track, in a team's color or ink. The bar itself is
 * silent: print the number beside it.
 *
 *   <BarTrack percent={77} color={teamColor("13")} />
 *   <BarTrack percent={40} height={8} />
 */
export function BarTrack({ percent, color, height }: { percent: number; color?: string; height?: number }) {
  const width = `${Math.min(100, Math.max(0, percent))}%`;
  return (
    <span aria-hidden className="v-bar" style={height ? { height } : undefined}>
      <i style={{ width, background: color ?? "var(--color-ink)" }} />
    </span>
  );
}
