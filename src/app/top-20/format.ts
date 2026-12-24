// Display formatting for the 548 Top 20 page. Formatting only: every figure arrives computed
// in data/rankings/{month}/page.json.

import { PILLAR_KEYS, type Card, type PillarKey } from "@/lib/rankings/page-data";
import { ordinal } from "@/lib/view/teams";

export { ordinal };

/** A number to `digits` decimals, or an en dash when missing. */
export function fixed(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "–";
  const text = Math.abs(value).toFixed(digits);
  return value < 0 && Number(text) !== 0 ? `−${text}` : text;
}

/** With a plus sign for positive values: "+2.19", "−0.23". */
export function signed(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined) return "–";
  return value > 0 ? `+${fixed(value, digits)}` : fixed(value, digits);
}

/** A share 0 to 1 as a percentage with one decimal: "62.1". */
export function pct(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined ? "–" : (value * 100).toFixed(digits);
}

/** "5th of 240", or the reason there is none. */
export function poolPlace(rank: number | null, size: number): string {
  return rank === null ? "no pool rank" : `${ordinal(rank)} of ${size}`;
}

/** A term of the score's arithmetic: "+ 25.87 Impact", "− 0.23 Production". */
export function term(value: number, label: string): string {
  return `${value < 0 ? "−" : "+"} ${Math.abs(value).toFixed(2)} ${label}`;
}

/** The four pillars in grays, darkest first, wherever a bar stacks them. Never a team's color: they are parts of one score. */
export const PILLAR_SHADES: Record<PillarKey, string> = { impact: "#111111", production: "#6f6f6f", winning: "#a8a8a8", eyeTest: "#d2d2d2" };

/** "50 + 23.76 + 3.76 + 10.37 + 10.12 = 98.01": the published score, to the hundredth. */
export function scoreSum({ arithmetic: { base, pillars, score } }: Pick<Card, "arithmetic">): string {
  const parts = PILLAR_KEYS.map((key) => `${pillars[key] < 0 ? "−" : "+"} ${Math.abs(pillars[key]).toFixed(2)}`);
  return `${base} ${parts.join(" ")} = ${score.toFixed(2)}`;
}
