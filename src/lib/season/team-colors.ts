// Picks team colors that stay visible on a given background and distinct from the
// other team in the same mark. Display only: colors never carry meaning alone,
// because names or abbreviations always sit beside every colored mark.
//
// One team on its own wears its first color (`teamDisplayColor`); two teams in a game wear
// the pair `teamPairColors` picks; many teams in one line chart take `distinctTeamColors`.

import { teamById, teamIndex, type LeagueTeam } from "@/lib/season/teams";

/** WCAG contrast a non-text mark needs against its background. */
export const MIN_MARK_CONTRAST = 3;
/**
 * Two colors closer than this (OKLab distance x100) read as the same color to
 * full-color readers. It is the normal-vision floor of the dataviz palette check.
 */
export const MIN_COLOR_DISTANCE = 15;
/** Used when neither team color is visible on the background. Gray 500, 4.8:1 on white. */
export const NEUTRAL_TEAM_COLOR = "#6b7280";
/**
 * A second neutral for the rare pair where one team's only visible color sits too
 * close to the mid gray, such as two mid blues. Gray 800, 14.7:1 on white.
 */
export const DARK_NEUTRAL_TEAM_COLOR = "#1f2937";
const NEUTRALS = [NEUTRAL_TEAM_COLOR, DARK_NEUTRAL_TEAM_COLOR];
/**
 * OKLab lightness below which a color reads as near-black in a thin mark. Two such
 * colors (black beside navy, say) blur together even when their distance clears the
 * floor, so they also count as too close.
 */
export const DARK_LIGHTNESS = 0.36;

function normalizeHex(hex: string): string {
  const value = hex.trim().replace(/^#/, "").toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(value)) throw new Error(`Not a six-digit hex color: ${hex}`);
  return `#${value}`;
}

function channels(hex: string): [number, number, number] {
  const value = normalizeHex(hex);
  return [1, 3, 5].map((start) => parseInt(value.slice(start, start + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
}

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two hex colors, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

function toOklab(hex: string): [number, number, number] {
  const [r, g, b] = channels(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Perceptual distance between two colors: Euclidean OKLab distance x100. */
export function colorDistance(a: string, b: string): number {
  const first = toOklab(a);
  const second = toOklab(b);
  return 100 * Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);
}

/** OKLab lightness, 0 for black to 1 for white. */
export function lightness(hex: string): number {
  return toOklab(hex)[0];
}

/** True when two colors are hard to tell apart in a thin mark. */
export function tooClose(a: string, b: string): boolean {
  if (colorDistance(a, b) < MIN_COLOR_DISTANCE) return true;
  return lightness(a) < DARK_LIGHTNESS && lightness(b) < DARK_LIGHTNESS;
}

function visible(color: string, background: string): boolean {
  return contrastRatio(color, background) >= MIN_MARK_CONTRAST;
}

function distinct(color: string, others: readonly string[]): boolean {
  return others.every((other) => !tooClose(color, other));
}

/** The team's colors that are visible on the background, in preference order. */
function candidates(teamId: string, background: string): string[] {
  const team = teamById(teamId);
  const options = [
    normalizeHex(team.color),
    normalizeHex(team.alternateColor),
    NEUTRAL_TEAM_COLOR,
    DARK_NEUTRAL_TEAM_COLOR,
  ].filter((color) => visible(color, background));
  // On a surface where every option fails, still return something drawable.
  return options.length > 0 ? [...new Set(options)] : [NEUTRAL_TEAM_COLOR];
}

/**
 * A display color for one team on a background: the primary if it reaches 3:1,
 * else the alternate if that does, else a neutral gray. Returned as `#rrggbb`.
 */
export function teamDisplayColor(teamId: string, background: string): string {
  return candidates(teamId, normalizeHex(background))[0];
}

/**
 * The least OKLab distance, x100, between a game color and what lies behind it: white paper
 * or the gray of an empty bar. A game color fills a large area with its number printed beside
 * it, so a gold that is only 2:1 on white may be worn there; it may not carry a thin line or
 * a small mark (`teamDisplayColor` keeps those at 3:1).
 */
export const MIN_FILL_DISTANCE = 20;
/** The gray of an empty bar and of time not yet played. */
export const TRACK_COLOR = "#ececec";

/**
 * The least distance between a game's two colors as readers with red-green color blindness
 * see them (OKLab x100, the worse of protanopia and deuteranopia). About one man in twelve.
 */
export const MIN_COLOR_VISION_DISTANCE = 8;

// Machado, Oliveira and Fernandes (2009), full severity, on linear RGB.
const PROTANOPIA = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998],
];
const DEUTERANOPIA = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
];

function seenWith(matrix: number[][], hex: string): string {
  const [r, g, b] = channels(hex).map(toLinear);
  const seen = matrix.map((row) => fromLinear(row[0] * r + row[1] * g + row[2] * b));
  return `#${seen.map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0")).join("")}`;
}

/** How far apart two colors look with red-green color blindness: the worse of its two kinds. */
export function colorVisionDistance(a: string, b: string): number {
  return Math.min(
    ...[PROTANOPIA, DEUTERANOPIA].map((matrix) => colorDistance(seenWith(matrix, a), seenWith(matrix, b))),
  );
}

/** Two blues, or two reds, look closer than they measure: their distance counts for less. */
function apartness(a: string, b: string): number {
  const [, a1, b1] = toOklab(a);
  const [, a2, b2] = toOklab(b);
  const turn = (Math.abs(Math.atan2(b1, a1) - Math.atan2(b2, a2)) * 180) / Math.PI;
  const sameHue = Math.min(Math.hypot(a1, b1), Math.hypot(a2, b2)) > 0.03 && Math.min(turn, 360 - turn) < 30;
  return colorDistance(a, b) * (sameHue ? 0.65 : 1);
}

type PairChoice = { colors: [string, string]; clear: boolean; cost: number; distance: number };

function pairChoices(first: LeagueTeam, second: LeagueTeam): PairChoice[] {
  const worn = (team: LeagueTeam) =>
    [
      { hex: normalizeHex(team.color), cost: 0 },
      { hex: normalizeHex(team.alternateColor), cost: team.alternateCost },
    ] as const;
  return worn(first).flatMap((a) =>
    worn(second).map((b) => {
      const vision = colorVisionDistance(a.hex, b.hex);
      return {
        colors: [a.hex, b.hex] as [string, string],
        clear: !tooClose(a.hex, b.hex) && vision >= MIN_COLOR_VISION_DISTANCE,
        // What each second color costs its team, plus what a close pair costs the reader.
        cost: a.cost + b.cost + 4 * Math.max(0, 20 - apartness(a.hex, b.hex)) + Math.max(0, 14 - vision),
        distance: colorDistance(a.hex, b.hex),
      };
    }),
  );
}

const PAIRS = new Map<string, [string, string]>();

/**
 * The colors two teams wear in a game, in the order given: each its first color where the two
 * cannot be confused, otherwise whichever second color costs least (v13's rule, with two more
 * conditions: never two near-blacks, and always apart for readers with red-green color
 * blindness). The same two teams wear the same colors whoever is at home. Every pair in the
 * league is checked in tests/season-team-colors.test.ts.
 */
export function teamPairColors(firstId: string, secondId: string): [string, string] {
  const key = `${firstId}:${secondId}`;
  const known = PAIRS.get(key);
  if (known) return [...known];
  // Chosen once per pair, in one fixed order, so a swap of sides never repaints a team.
  const swap = teamIndex(firstId) > teamIndex(secondId);
  const [one, two] = swap ? [teamById(secondId), teamById(firstId)] : [teamById(firstId), teamById(secondId)];
  const [best] = pairChoices(one, two).sort(
    (x, y) => Number(y.clear) - Number(x.clear) || x.cost - y.cost || y.distance - x.distance,
  );
  const colors: [string, string] = swap ? [best.colors[1], best.colors[0]] : best.colors;
  PAIRS.set(key, colors);
  return [...colors];
}

/** Ink or white, whichever reads better on a color. */
export function inkOn(hex: string): "#111111" | "#ffffff" {
  return contrastRatio(hex, "#111111") > contrastRatio(hex, "#ffffff") ? "#111111" : "#ffffff";
}

function fromLinear(channel: number): number {
  const clipped = Math.min(1, Math.max(0, channel));
  return clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
}

function fromOklab([lightness, a, b]: [number, number, number]): string {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${rgb
    .map((channel) => Math.round(fromLinear(channel) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Lightness steps for a team's own shades when both its colors are taken, nearest first. */
const SHADE_STEPS = [-0.14, 0.14, -0.24, 0.24];
const SHADE_MIN_LIGHTNESS = 0.3;
const SHADE_MAX_LIGHTNESS = 0.8;

/** Darker, then lighter, versions of a team's colors: same hue, still that team's color. */
function shades(teamId: string, background: string): string[] {
  const team = teamById(teamId);
  const output: string[] = [];
  for (const base of [team.color, team.alternateColor]) {
    const [lightness, a, b] = toOklab(normalizeHex(base));
    for (const step of SHADE_STEPS) {
      const next = lightness + step;
      // Near-black shades read as axis ink, not as a team.
      if (next < SHADE_MIN_LIGHTNESS || next > SHADE_MAX_LIGHTNESS) continue;
      output.push(fromOklab([next, a, b]));
    }
  }
  return output.filter((color) => visible(color, background));
}

/**
 * Colors for several teams in one chart, in the given order (pass the most prominent
 * team first). Each team takes its primary or alternate if that is visible and
 * distinct from every color already assigned. Teams left over then take a darker or
 * lighter shade of their own colors, then a neutral; if nothing is distinct, a team
 * takes whichever option sits farthest from the colors already used, and the legend,
 * hover and table view carry its identity.
 */
export function distinctTeamColors(
  teamIds: readonly string[],
  background: string,
): Record<string, string> {
  const surface = normalizeHex(background);
  const assigned: Record<string, string> = {};
  const used: string[] = [];
  const tiers: Array<(teamId: string) => string[]> = [
    (teamId) => candidates(teamId, surface).filter((color) => !NEUTRALS.includes(color)),
    (teamId) => shades(teamId, surface),
    (teamId) => candidates(teamId, surface).filter((color) => NEUTRALS.includes(color)),
  ];
  let remaining = [...teamIds];
  for (const options of tiers) {
    remaining = remaining.filter((teamId) => {
      const color = options(teamId).find((option) => distinct(option, used));
      if (!color) return true;
      assigned[teamId] = color;
      used.push(color);
      return false;
    });
  }
  // Nothing is fully distinct: take the option farthest from the colors already used.
  for (const teamId of remaining) {
    const options = [...tiers[0](teamId), ...tiers[1](teamId), ...tiers[2](teamId)];
    const nearest = (color: string) =>
      Math.min(Number.POSITIVE_INFINITY, ...used.map((other) => colorDistance(color, other)));
    const color =
      options.sort((a, b) => nearest(b) - nearest(a))[0] ?? teamDisplayColor(teamId, surface);
    assigned[teamId] = color;
    used.push(color);
  }
  return assigned;
}
