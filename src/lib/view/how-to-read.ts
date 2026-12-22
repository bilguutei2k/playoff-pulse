// The sentences that explain 548's tile and the "Out" figure, in one place. The "How to
// read a card" section at the foot of the day pages, the key above the cards, and the
// tooltips on the cards and the game page all reuse them word for word, so a reader
// meets one explanation and the claims ledger review covers one text.

import type { TileKind } from "@/lib/view/bracket";

/** Each tile style and what it means, as the day page's key and tooltips say it. */
export const TILE_GLYPHS: Record<TileKind, { word: string; text: string }> = {
  sealed: { word: "Solid", text: "sealed before tip and scored." },
  live: { word: "Outline", text: "the live estimate, from the score and the clock." },
  dash: { word: "Dashed", text: "never scored (a provisional number or a projection)." },
};

/** Over today's games when ESPN's scoreboard does not answer. */
export const SCORES_NOTICE = "Live scores could not be loaded just now. Sealed forecasts still show, and this page keeps retrying.";

export const SEALS_SENTENCE =
  "Games are sealed in the morning and again in the hour before tip, and the final seal is the one scored. A game without one is scored on its last earlier seal, and a game that tips unsealed is counted as missed.";

/** The "Tile" entry of "How to read a card": the three styles, then how sealing works. */
export const TILE_DEFINITION = `${TILE_GLYPHS.sealed.word}: ${TILE_GLYPHS.sealed.text} ${TILE_GLYPHS.live.word}: ${TILE_GLYPHS.live.text} ${TILE_GLYPHS.dash.word}: ${TILE_GLYPHS.dash.text} ${SEALS_SENTENCE}`;

/** The "Out" entry: what the points beside a team code are, and what is not modeled. */
export const OUT_DEFINITION =
  "Points of margin each side gives up to players on the NBA injury report, weighted by status. A team that has not filed counts the players who missed its last game. Unknown future injuries, minutes shifting to teammates and matchups are not modeled.";

/** "Sealed before tip and scored. Games are sealed…": one tile's meaning as a tooltip. */
export function tileHelp(kind: TileKind): string {
  const { text } = TILE_GLYPHS[kind];
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return kind === "sealed" ? `${sentence} ${SEALS_SENTENCE}` : sentence;
}

/**
 * The "Out" entry of the key above the cards: the first sentence of `OUT_DEFINITION`,
 * shortened, and how a card names the players (as /how-it-works describes it).
 */
export const OUT_KEY = {
  word: "Out",
  text: "points of margin each side gives up to players on the injury report, the largest named first, then how many more.",
};

/** The status letters a card's named players carry. */
export const OUT_STATUS_WORDS: Record<"Q" | "D", string> = { Q: "questionable", D: "doubtful" };
