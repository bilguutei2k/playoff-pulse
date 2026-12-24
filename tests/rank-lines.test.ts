// The lines between the two orders on /rankings: where they run, which are in color, and that
// two of nearly one color are told apart where they cross.
import { describe, expect, it } from "vitest";
import { LIT_FROM, apart, crosses, rankLines, rankPath } from "@/lib/view/charts/rank-lines";
import { SEASON_TEAMS } from "@/lib/season/teams";
import { teamColor } from "@/lib/view/teams";

const RED = "#c8102e";
const BLUE = "#0077c0";
const NEAR_BLUE = "#006bb6";
const NAVY = "#002d62";
const NEAR_NAVY = "#0e2240";
const byId = (lines: ReturnType<typeof rankLines>) => new Map(lines.map((line) => [line.id, line]));

describe("a line between two rows", () => {
  it("runs between the middles of its rows, level at both ends", () => {
    expect(rankPath(0, 4)).toBe("M0 0.5C42 0.5 58 4.5 100 4.5");
    expect(rankPath(3, 3)).toBe("M0 3.5H100");
  });

  it("crosses another when the two swap order", () => {
    expect(crosses({ from: 0, to: 4 }, { from: 2, to: 1 })).toBe(true);
    expect(crosses({ from: 0, to: 1 }, { from: 2, to: 4 })).toBe(false);
  });
});

describe("the lines", () => {
  it("are in color from four places up, and drawn longest last", () => {
    const lines = rankLines(["a", "b", "c", "d", "e", "f"], ["b", "c", "d", "e", "a", "f"], () => RED);
    expect(lines.map(({ id }) => id).at(-1)).toBe("a");
    expect(byId(lines).get("a")).toMatchObject({ from: 0, to: LIT_FROM, lit: true });
    expect(lines.filter(({ lit }) => lit)).toHaveLength(1);
    expect(byId(lines).get("f")).toMatchObject({ from: 5, to: 5, lit: false, path: "M0 5.5H100" });
  });

  it("leave out a team only one side has", () => {
    expect(rankLines(["a", "b"], ["b", "x"], () => RED).map(({ id }) => id)).toEqual(["b"]);
    expect(rankLines([], [], () => RED)).toEqual([]);
  });

  const left = ["a", "b", "c", "d", "e", "f", "g"];
  // a falls six places, g rises five: they cross.
  const right = ["b", "g", "c", "d", "e", "f", "a"];
  const cored = (colors: Record<string, string>) => rankLines(left, right, (id) => colors[id] ?? RED).filter(({ core }) => core).map(({ id }) => id);

  it("give the shorter of two crossing lines of nearly one color a white core", () => {
    expect(cored({ a: BLUE, g: NEAR_BLUE })).toEqual(["g"]);
    expect(cored({ a: NAVY, g: NEAR_NAVY })).toEqual(["g"]);
  });

  it("leave lines alone whose colors tell them apart, or that do not cross", () => {
    expect(cored({ a: RED, g: BLUE })).toEqual([]);
    const side = rankLines(["a", "b", "c", "d", "e", "f"], ["e", "f", "a", "b", "c", "d"], () => BLUE);
    // e and f rise four together and never meet.
    expect(side.filter(({ lit }) => lit).map(({ id }) => id).sort()).toEqual(["e", "f"]);
    expect(side.some(({ core }) => core)).toBe(false);
  });

  it("measure the site's own colors: no team is too close to itself only", () => {
    const [magic, sixers, pacers, nuggets, raptors] = ["19", "20", "11", "7", "28"].map(teamColor);
    expect(apart(magic, sixers)).toBeLessThan(1);
    expect(apart(pacers, nuggets)).toBeLessThan(1);
    expect(apart(raptors, magic)).toBeGreaterThan(1);
    for (const { id } of SEASON_TEAMS) expect(apart(teamColor(id), teamColor(id))).toBe(0);
  });
});
