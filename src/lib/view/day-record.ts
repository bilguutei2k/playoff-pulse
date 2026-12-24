// The day page's "Track record" block: one mark for each game the published model has scored,
// in the order they were played, on a wall that ends at 500, and the counts that must stand
// beside it. No new numbers: the record's own scored seals and `favoriteSummary`. Pure; tests in
// tests/view-day-page.test.ts.

import type { RecordSummary } from "@/lib/season/types";
import { SMALL_SAMPLE_GAMES, type VersionLedger } from "@/lib/view/record";
import { favoriteLost, favoriteSummary } from "@/lib/view/record-page";

/** Marks in a row, and the wall's box: a mark is 16.4 by 9.2 with 3.25 and 3.2 between them. */
const ACROSS = 25;
const MARK = { width: 16.4, height: 9.2, right: 3.25, below: 3.2 };

export type RecordMarks = {
  width: number;
  height: number;
  rows: number;
  /** One path each: the favorite won, it lost, an even seal had none, the game is still to come. */
  won: string;
  lost: string;
  even: string;
  next: string;
};

const at = (value: number) => String(Math.round(value * 100) / 100);

/** Every scored game as a small box, first game first. The wall grows by whole rows past 500. */
export function recordMarks(ledger: Pick<VersionLedger, "scored">, total: number = SMALL_SAMPLE_GAMES): RecordMarks {
  // `scored` is latest first; games that tipped together keep the ledger's order.
  const games = [...ledger.scored].sort((a, b) => Date.parse(a.seal.tipUtc) - Date.parse(b.seal.tipUtc));
  const count = Math.ceil(Math.max(total, games.length) / ACROSS) * ACROSS;
  const paths = { won: "", lost: "", even: "", next: "" };
  for (let index = 0; index < count; index += 1) {
    const game = games[index];
    const kind = !game ? "next" : game.seal.homeWinProbability === 0.5 ? "even" : favoriteLost(game) ? "lost" : "won";
    // A hollow mark's 1.5 px line stays inside its box.
    const inset = kind === "lost" ? 0.75 : 0;
    const x = (index % ACROSS) * (MARK.width + MARK.right) + inset;
    const y = Math.floor(index / ACROSS) * (MARK.height + MARK.below) + inset;
    paths[kind] += `M${at(x)} ${at(y)}h${at(MARK.width - 2 * inset)}v${at(MARK.height - 2 * inset)}h${at(2 * inset - MARK.width)}z`;
  }
  const rows = count / ACROSS;
  return {
    width: ACROSS * (MARK.width + MARK.right) - MARK.right,
    height: rows * (MARK.height + MARK.below) - MARK.below,
    rows,
    ...paths,
  };
}

export type RecordBlock = {
  marks: RecordMarks;
  scored: number;
  won: number;
  decided: number;
  /** How many of those favorites the seals expected to win, as a whole number. */
  expected: number;
  /** "Small sample."; null from the 500th scored game on. */
  label: string | null;
  /** "77 of 500 games scored, none missed." */
  note: string;
};

/** The block, or null before the published model has scored a game. */
export function recordBlock(ledger: VersionLedger, record: Pick<RecordSummary, "missed" | "noFinalSeal" | "incomplete">): RecordBlock | null {
  const scored = ledger.scored.length;
  if (scored === 0) return null;
  const { decided, won, expected } = favoriteSummary(ledger.scored);
  const small = scored < SMALL_SAMPLE_GAMES;
  const parts = [
    small ? `${scored} of ${SMALL_SAMPLE_GAMES} games scored` : `${scored} games scored`,
    record.missed > 0 ? `${record.missed} missed` : "none missed",
    record.noFinalSeal ? `${record.noFinalSeal} without a final seal` : null,
    record.incomplete > 0 ? `${record.incomplete} with incomplete inputs` : null,
    scored > decided ? `${scored - decided} even` : null,
  ].filter((part) => part !== null);
  return {
    marks: recordMarks(ledger),
    scored,
    won,
    decided,
    expected: Math.round(expected),
    label: small ? "Small sample." : null,
    note: `${parts.join(", ")}.`,
  };
}
