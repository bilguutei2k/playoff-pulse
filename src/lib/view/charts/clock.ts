// A game's clock in the words the charts print. Seconds count from the tip: 720 a quarter,
// 300 an overtime (GameSecond in game-flow-types.ts).

import { gameClock, periodStart as startOf, REGULATION_PERIODS } from "@/lib/season/game-flow-store";
import type { GameSecond } from "@/lib/view/game-flow-types";

/** "1st" ... "4th", "OT", "2OT", from 0. */
export function periodName(index: number): string {
  if (index < 4) return ["1st", "2nd", "3rd", "4th"][index];
  return index === 4 ? "OT" : `${index - 3}OT`;
}

/** The second a period starts: 0 is the first quarter. */
export const periodStart = (index: number): GameSecond => startOf(index + 1);

/** How many periods a game this long has: at least four. */
export function periodCount(length: GameSecond): number {
  let count = REGULATION_PERIODS;
  while (periodStart(count) < length) count += 1;
  return count;
}

/** The seconds where one period gives way to the next. */
export function periodBreaks(length: GameSecond): GameSecond[] {
  return Array.from({ length: periodCount(length) - 1 }, (_, i) => periodStart(i + 1));
}

/** "2nd 7:19": the period and the time left in it. A second on a break opens the next period. */
export function clockAt(t: GameSecond, length: GameSecond): string {
  const { period, clockSeconds } = gameClock(t, periodCount(length));
  const left = Math.floor(clockSeconds);
  return `${periodName(period - 1)} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/** "about 2nd 7:00", "late 2nd": a time known only to the nearest lineup change. */
export function clockAbout(t: GameSecond, length: GameSecond): string {
  const { period, clockSeconds } = gameClock(t, periodCount(length));
  const minutes = Math.round(clockSeconds / 60);
  return minutes === 0 ? `late ${periodName(period - 1)}` : `about ${periodName(period - 1)} ${minutes}:00`;
}
