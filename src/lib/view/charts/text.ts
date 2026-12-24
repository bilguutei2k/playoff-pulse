// How wide a chart's label prints, worked out on the server: a label that must sit on one
// color, or clear of another label, is placed before any browser has drawn it.
//
// Advance widths of Schibsted Grotesk in thousandths of an em for the printable ASCII
// characters in order, at the weights the charts use, read from the font file on 2026-12-23.
// Kerning is left out: it only ever makes a word narrower here. Re-measure if the font changes.

export type LabelWeight = 400 | 700 | 800;

const ASCII: Record<LabelWeight, readonly number[]> = {
  400: [
    254, 240, 353, 654, 564, 850, 686, 199, 309, 309, 443, 635, 265, 488, 280, 444, 611, 343, 572, 576,
    584, 580, 595, 531, 579, 594, 280, 268, 635, 635, 635, 529, 885, 700, 645, 703, 697, 585, 561, 718,
    720, 354, 536, 660, 545, 868, 729, 770, 615, 770, 633, 613, 644, 673, 678, 935, 652, 623, 595, 310,
    444, 310, 635, 500, 500, 551, 589, 551, 589, 573, 341, 555, 567, 242, 272, 552, 262, 873, 581, 597,
    590, 590, 401, 513, 340, 581, 554, 812, 559, 548, 504, 327, 239, 327, 635,
  ],
  700: [
    210, 281, 400, 719, 600, 911, 695, 221, 348, 348, 406, 635, 292, 463, 304, 479, 632, 404, 597, 603,
    627, 616, 616, 568, 612, 617, 304, 296, 635, 635, 635, 564, 922, 738, 679, 717, 736, 605, 584, 730,
    753, 426, 589, 726, 579, 936, 768, 768, 672, 768, 689, 648, 689, 718, 714, 1008, 735, 659, 634, 362,
    479, 362, 635, 500, 500, 596, 628, 583, 627, 597, 370, 579, 604, 284, 303, 607, 298, 913, 617, 611,
    628, 628, 458, 544, 380, 617, 604, 880, 606, 609, 542, 360, 273, 359, 635,
  ],
  800: [
    192, 297, 418, 746, 614, 936, 699, 230, 364, 364, 392, 635, 304, 454, 314, 494, 640, 429, 606, 614,
    645, 631, 624, 583, 626, 626, 314, 307, 635, 635, 635, 578, 937, 754, 693, 723, 752, 614, 594, 735,
    767, 456, 610, 753, 593, 962, 783, 767, 695, 767, 712, 663, 707, 736, 729, 1038, 769, 673, 650, 383,
    494, 383, 635, 500, 500, 614, 644, 595, 643, 606, 381, 588, 618, 301, 315, 630, 312, 929, 632, 617,
    644, 644, 481, 557, 396, 632, 625, 908, 626, 634, 558, 373, 287, 373, 635,
  ],
};

/** En dash, minus sign and right quote, which the site prints; [400, 700, 800]. */
const EXTRA: Record<string, readonly [number, number, number]> = {
  "–": [500, 500, 500],
  "−": [635, 635, 635],
  "’": [265, 292, 304],
};
/** A character not listed above counts as a wide capital, so a label is never placed too tight. */
const UNKNOWN = 800;

/** The label's width in pixels, rounded up. */
export function textWidth(text: string, size: number, weight: LabelWeight = 400): number {
  let units = 0;
  for (const char of text) {
    const known = ASCII[weight][char.charCodeAt(0) - 32];
    units += known ?? EXTRA[char]?.[weight === 400 ? 0 : weight === 700 ? 1 : 2] ?? UNKNOWN;
  }
  return Math.ceil((units * size) / 1000);
}
