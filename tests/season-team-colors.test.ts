import { describe, expect, it } from "vitest";
import {
  DARK_LIGHTNESS,
  MIN_COLOR_DISTANCE,
  MIN_COLOR_VISION_DISTANCE,
  MIN_FILL_DISTANCE,
  MIN_MARK_CONTRAST,
  NEUTRAL_TEAM_COLOR,
  TRACK_COLOR,
  colorDistance,
  colorVisionDistance,
  contrastRatio,
  distinctTeamColors,
  inkOn,
  lightness,
  teamDisplayColor,
  teamPairColors,
  tooClose,
} from "@/lib/season/team-colors";
import { SEASON_TEAMS } from "@/lib/season/teams";

const WHITE = "#ffffff";
const id = (abbreviation: string) => {
  const team = SEASON_TEAMS.find((row) => row.abbreviation === abbreviation);
  if (!team) throw new Error(abbreviation);
  return team.id;
};

/** Every ordered pair of different teams: 870 of them. */
const PAIRS = SEASON_TEAMS.flatMap((first) =>
  SEASON_TEAMS.filter((second) => second.id !== first.id).map((second) => [first, second] as const),
);

describe("team colors", () => {
  it("stores two six-digit hex colors for every team", () => {
    expect(SEASON_TEAMS).toHaveLength(30);
    for (const team of SEASON_TEAMS) {
      expect(team.color).toMatch(/^[0-9a-f]{6}$/);
      expect(team.alternateColor).toMatch(/^[0-9a-f]{6}$/);
      expect(team.alternateCost).toBeGreaterThan(0);
    }
  });

  it("computes WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("ffffff", "ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio(NEUTRAL_TEAM_COLOR, WHITE)).toBeGreaterThan(4.5);
  });

  it("gives every team its own first color on white", () => {
    // v13: one color a team wherever it stands alone, so a line, a bar and a chip agree.
    for (const team of SEASON_TEAMS) {
      expect(teamDisplayColor(team.id, WHITE)).toBe(`#${team.color}`);
      expect(contrastRatio(team.color, WHITE)).toBeGreaterThanOrEqual(MIN_MARK_CONTRAST);
    }
    expect(teamDisplayColor(id("GS"), WHITE)).toBe("#1d428a");
  });

  it("falls back to the second color, then a neutral, where the first is not visible", () => {
    // Golden State's navy fails on its own blue, and its gold shows.
    expect(teamDisplayColor(id("GS"), "#1d428a")).toBe("#edb012");
    // Brooklyn is black and gray: on black only the gray shows.
    expect(teamDisplayColor(id("BKN"), "#000000")).toBe("#777d84");
    expect(teamDisplayColor(id("CHI"), "#a01030")).toBe(NEUTRAL_TEAM_COLOR);
  });

  it("puts readable words on every team color", () => {
    // 4.5:1 is WCAG AA for text of any size.
    for (const hex of SEASON_TEAMS.flatMap((team) => [team.color, team.alternateColor])) {
      expect(contrastRatio(hex, inkOn(hex))).toBeGreaterThanOrEqual(4.5);
    }
    expect(inkOn("#e8a916")).toBe("#111111");
    expect(inkOn("#552583")).toBe("#ffffff");
  });

  it("treats two near-black colors as too close even when their distance clears the floor", () => {
    // Black and Milwaukee's dark green are 20 apart in OKLab but blur side by side.
    expect(colorDistance("#111111", "#00471b")).toBeGreaterThan(MIN_COLOR_DISTANCE);
    expect(lightness("#00471b")).toBeLessThan(DARK_LIGHTNESS);
    expect(tooClose("#111111", "#00471b")).toBe(true);
  });

  it("assigns chart colors in order, avoiding colors already used", () => {
    const colors = distinctTeamColors([id("NY"), id("PHI"), id("DET")], WHITE);
    expect(colors[id("NY")]).toBe("#006bb6");
    // Philadelphia's first color is New York's, so it takes its second.
    expect(colors[id("PHI")]).toBe("#e3164a");
    expect(new Set(Object.values(colors)).size).toBe(3);
    for (const color of Object.values(colors)) {
      expect(contrastRatio(color, WHITE)).toBeGreaterThanOrEqual(MIN_MARK_CONTRAST);
    }
  });
});

describe("the colors two teams wear in a game", () => {
  it("keeps both first colors when they cannot be confused", () => {
    expect(teamPairColors(id("POR"), id("BKN"))).toEqual(["#da3439", "#111111"]);
    expect(teamPairColors(id("TOR"), id("MEM"))).toEqual(["#ce1141", "#5d76a9"]);
  });

  it("puts one team in its second color when the first ones are close", () => {
    // Navy against purple: Indiana's gold is the cheapest way out, as drawn in v13.
    expect(teamPairColors(id("IND"), id("LAL"))).toEqual(["#e8a916", "#552583"]);
    // The same blue on both sides: one of the two changes.
    const [knicks, sixers] = teamPairColors(id("NY"), id("PHI"));
    expect([knicks, sixers].filter((hex) => hex === "#006bb6")).toHaveLength(1);
  });

  it("never sets two near-blacks against each other", () => {
    // v13 drew Milwaukee's dark green on San Antonio's black; the bar could not be read.
    expect(teamPairColors(id("MIL"), id("SA"))).toEqual(["#0077c0", "#111111"]);
  });

  it("never relies on red against green", () => {
    expect(colorVisionDistance("#007a33", "#c8102e")).toBeLessThan(MIN_COLOR_VISION_DISTANCE);
    const [celtics, hawks] = teamPairColors(id("BOS"), id("ATL"));
    expect(colorVisionDistance(celtics, hawks)).toBeGreaterThanOrEqual(MIN_COLOR_VISION_DISTANCE);
  });

  it("wears only the two teams' own colors, the same ones whoever is at home", () => {
    expect(PAIRS).toHaveLength(870);
    for (const [first, second] of PAIRS) {
      const [a, b] = teamPairColors(first.id, second.id);
      expect([`#${first.color}`, `#${first.alternateColor}`]).toContain(a);
      expect([`#${second.color}`, `#${second.alternateColor}`]).toContain(b);
      expect(teamPairColors(second.id, first.id)).toEqual([b, a]);
    }
  });

  it("tells all 870 ordered pairs apart, with red-green color blindness too", () => {
    for (const [first, second] of PAIRS) {
      const [a, b] = teamPairColors(first.id, second.id);
      const pair = `${first.abbreviation}-${second.abbreviation} ${a} ${b}`;
      expect(colorDistance(a, b), pair).toBeGreaterThanOrEqual(MIN_COLOR_DISTANCE);
      expect(tooClose(a, b), pair).toBe(false);
      expect(colorVisionDistance(a, b), pair).toBeGreaterThanOrEqual(MIN_COLOR_VISION_DISTANCE);
    }
  });

  it("keeps every game color clear of white paper and of an empty bar's gray", () => {
    // A game color fills a large area beside its printed number, so a gold at 2:1 may be
    // worn; what it must do is look different from the paper and the empty bar.
    for (const [first, second] of PAIRS) {
      const colors = teamPairColors(first.id, second.id);
      for (const hex of colors) {
        expect(colorDistance(hex, WHITE)).toBeGreaterThanOrEqual(MIN_FILL_DISTANCE);
        expect(colorDistance(hex, TRACK_COLOR)).toBeGreaterThanOrEqual(MIN_FILL_DISTANCE);
      }
      // At least one side always has 3:1 on white, so the line between them is never lost.
      expect(Math.max(...colors.map((hex) => contrastRatio(hex, WHITE)))).toBeGreaterThanOrEqual(MIN_MARK_CONTRAST);
    }
  });
});
