// The small charts: bars from a middle line, a row of seed bars, and a line in a table row.

/** One scale for a list of changes: right is up, left is down, and the longest bars fill it. */
export type MoveScale = {
  /** The middle line, as a share of the bars' room. */
  zero: number;
  /** Share of the bars' room for a change of 1 (100 points). */
  per: number;
};

/** `least` is the smallest span drawn full width, so a quiet week's tenths do not look like landslides. */
export function moveScale(changes: readonly number[], least = 0.1): MoveScale {
  const up = Math.max(0, ...changes);
  const down = Math.max(0, ...changes.map((change) => -change));
  const span = Math.max(least, up + down);
  // Slack goes to the sides in proportion, so the middle line does not jump when a list is one-sided.
  const zero = up + down > 0 ? (down + (span - up - down) / 2) / span : 0.5;
  return { zero, per: 1 / span };
}

/** A bar's place in shares of the bars' room. */
export function moveBar(change: number, scale: MoveScale): { left: number; width: number } {
  const width = Math.abs(change) * scale.per;
  return { left: change >= 0 ? scale.zero : scale.zero - width, width };
}

/** "+4", "−8", "0": a change in whole points. The change is cleaned first, so 0.034999999 still says 4. */
export function moveText(change: number): string {
  const points = Math.round(Number(Math.abs(change * 100).toFixed(6)));
  return points === 0 ? "0" : `${change > 0 ? "+" : "−"}${points}`;
}

export type SeedBar = { seed: number; height: number; percent: number; top: boolean };

/** Fifteen bars, a share of the full height each. A team with no likely seed keeps low bars: the scale starts at 20%. */
export function seedBars(shares: readonly number[], least = 0.2): SeedBar[] {
  const most = Math.max(...shares);
  const scale = Math.max(most, least);
  const top = shares.indexOf(most);
  return shares.map((share, i) => ({
    seed: i + 1,
    // Under half a percent there is no bar and no number.
    height: share < 0.005 ? 0 : share / scale,
    percent: share < 0.005 ? 0 : Math.round(share * 100),
    top: i === top,
  }));
}

/**
 * A line for a table row in a 100 x 100 box, centered on its own middle. `span` is what the
 * full height stands for: give every row the same one and their slopes compare.
 */
export function sparkPath(values: readonly number[], shares: readonly number[], span: number): string {
  if (values.length === 0) return "";
  const middle = (Math.max(...values) + Math.min(...values)) / 2;
  const at = (value: number) => String(Math.round(value * 100) / 100);
  const spots = values.map((value, i) => `${at(shares[i] * 100)} ${at(50 - ((value - middle) / span) * 100)}`);
  return `M${spots.length === 1 ? `0 50L100 50` : spots.join("L")}`;
}

/** The widest swing in a set of rows: the shared `span`, never less than `least`. */
export function sparkSpan(rows: ReadonlyArray<readonly number[]>, least: number): number {
  return Math.max(least, ...rows.filter((row) => row.length > 0).map((row) => Math.max(...row) - Math.min(...row)));
}
