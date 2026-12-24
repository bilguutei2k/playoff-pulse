// The lines between two orders of the same teams (/rankings): a team's row at the left joined
// to its row at the right. Most are gray; a team that moves far keeps its color, so the eye
// lands on who moved. Drawn in a box 100 wide and one unit a row high, which the page stretches
// (preserveAspectRatio="none", non-scaling strokes). Tests: tests/rank-lines.test.ts.

import { DARK_LIGHTNESS, colorDistance, lightness } from "@/lib/season/team-colors";

export type RankLine = {
  id: string;
  /** The row it leaves and the row it reaches, from 0. */
  from: number;
  to: number;
  path: string;
  /** It moves at least LIT_FROM places and wears its team's color. */
  lit: boolean;
  /** Lit, and drawn with a white core because it crosses another lit line of nearly its color. */
  core: boolean;
};

/** Places a team must move for its line to be in color. */
export const LIT_FROM = 4;

/** Colors closer than this (OKLab distance x100) look like one where two lines cross: the blues of Orlando and Philadelphia. */
export const NEARLY_ONE_COLOR = 6;
/** Two near-blacks blur together from farther off: the navies of Indiana and Denver. */
const NEARLY_ONE_DARK = 12;

/** How far apart two lines' colors look, with 1 the least that tells them apart where they cross. */
export function apart(a: string, b: string): number {
  const dark = lightness(a) < DARK_LIGHTNESS && lightness(b) < DARK_LIGHTNESS;
  return colorDistance(a, b) / (dark ? NEARLY_ONE_DARK : NEARLY_ONE_COLOR);
}

/** A row to a row: level at both ends, so a line leaves and reaches its number straight. */
export function rankPath(from: number, to: number): string {
  const [a, b] = [from + 0.5, to + 0.5];
  return a === b ? `M0 ${a}H100` : `M0 ${a}C42 ${a} 58 ${b} 100 ${b}`;
}

export function crosses(a: Pick<RankLine, "from" | "to">, b: Pick<RankLine, "from" | "to">): boolean {
  return (a.from - b.from) * (a.to - b.to) < 0;
}

const moved = ({ from, to }: Pick<RankLine, "from" | "to">) => Math.abs(from - to);

/** Every line, in drawing order: the longest moves last, on top. Teams missing from either list are left out. */
export function rankLines(left: readonly string[], right: readonly string[], colorOf: (id: string) => string): RankLine[] {
  const lines = right
    .map((id, to): RankLine => {
      const from = left.indexOf(id);
      return { id, from, to, path: rankPath(from, to), lit: Math.abs(from - to) >= LIT_FROM, core: false };
    })
    .filter(({ from }) => from >= 0)
    .sort((a, b) => moved(a) - moved(b));

  // From the longest move down: the one that moved less gives way. When both looks are taken
  // by near colors, it takes the look whose nearest color is farther off.
  const placed: RankLine[] = [];
  for (const line of [...lines].reverse().filter(({ lit }) => lit)) {
    const nearest = (core: boolean) =>
      Math.min(Infinity, ...placed.filter((other) => other.core === core && crosses(line, other)).map((other) => apart(colorOf(line.id), colorOf(other.id))));
    line.core = nearest(false) < 1 && nearest(true) > nearest(false);
    placed.push(line);
  }
  return lines;
}
