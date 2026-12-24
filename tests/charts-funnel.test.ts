import { describe, expect, it } from "vitest";
import type { Conference } from "@/lib/season/types";
import {
  FUNNEL_BOX,
  FUNNEL_FIELD,
  FUNNEL_MARGIN,
  NAME_LAYOUTS,
  TALL_NAMES,
  funnel,
  funnelPath,
  type FunnelSide,
  type FunnelTeam,
  type RoadChances,
} from "@/lib/view/charts/funnel";

const team = (teamId: string, conference: Conference, ...chances: number[]): FunnelTeam => ({
  teamId,
  conference,
  chances: chances as unknown as RoadChances,
});

/** Fifteen teams that add up as a conference does: 8 places, 4, 2, 1 and half a title. */
const SHAPE = [1, 0.99, 0.97, 0.94, 0.83, 0.76, 0.71, 0.62, 0.4, 0.4, 0.2, 0.1, 0.05, 0.03, 0];
function conference(name: Conference, prefix: string): FunnelTeam[] {
  const share = (value: number, places: number) => (value * places) / 8;
  return SHAPE.map((value, i) =>
    team(`${prefix}${String(i).padStart(2, "0")}`, name, value, share(value, 4), share(value, 2), share(value, 1), share(value, name === "West" ? 0.52 : 0.48)),
  );
}
const LEAGUE = [...conference("West", "w"), ...conference("East", "e")];
const widthAt = (side: FunnelSide, step: number) =>
  side.bands.reduce((sum, band) => sum + (band.edges ? band.edges[2 * step + 1] - band.edges[2 * step] : 0), 0) / FUNNEL_BOX;

describe("funnel", () => {
  const drawn = funnel(LEAGUE)!;

  it("puts the likeliest in the middle and the rest outward by turns", () => {
    expect(drawn.favorite).toBe("w00");
    expect(drawn.west.best).toBe("w00");
    expect(drawn.east.best).toBe("e00");
    expect(drawn.west.bands.map((band) => band.teamId)).toEqual(
      ["w13", "w11", "w09", "w07", "w05", "w03", "w01", "w00", "w02", "w04", "w06", "w08", "w10", "w12", "w14"],
    );
  });

  it("makes every band as wide as its chance, with no gap between neighbors", () => {
    for (const side of [drawn.west, drawn.east]) {
      expect(widthAt(side, 0)).toBeCloseTo(1, 2);
      expect(widthAt(side, 1)).toBeCloseTo(0.5, 2);
      expect(widthAt(side, 2)).toBeCloseTo(0.25, 2);
      expect(widthAt(side, 3)).toBeCloseTo(0.125, 2);
      const drawnBands = side.bands.filter((band) => band.edges);
      drawnBands.slice(1).forEach((band, i) => {
        for (const step of [0, 1, 2, 3]) expect(band.edges![2 * step]).toBe(drawnBands[i].edges![2 * step + 1]);
      });
      // Centered on the tile at every step.
      for (const step of [0, 1, 2, 3]) {
        expect((drawnBands[0].edges![2 * step] + drawnBands.at(-1)!.edges![2 * step + 1]) / 2).toBeCloseTo(FUNNEL_BOX / 2, -1);
      }
    }
  });

  it("leaves out a band thinner than its outline, but not the team", () => {
    const zero = drawn.west.bands.find((band) => band.teamId === "w14")!;
    expect(zero.edges).toBeNull();
    expect(zero.names.every((place) => place === null)).toBe(true);
    expect(drawn.west.bands).toHaveLength(15);
  });

  it("colors the eight likeliest champions of the league", () => {
    const lit = [...drawn.west.bands, ...drawn.east.bands].filter((band) => band.lit).map((band) => band.teamId);
    expect(lit.sort()).toEqual(["e00", "e01", "e02", "e03", "w00", "w01", "w02", "w03"]);
  });

  it("keeps names apart and inside in every layout", () => {
    expect(NAME_LAYOUTS).toBe(TALL_NAMES.length + 1);
    for (const side of [drawn.west, drawn.east]) {
      TALL_NAMES.forEach(({ width, gap, half }, layout) => {
        const at = side.bands.flatMap((band) => (band.names[layout] === null ? [] : [(band.names[layout]! / 10_000) * width]));
        expect(at.length).toBeGreaterThan(5);
        expect(at[0]).toBeGreaterThanOrEqual(half - 0.1);
        expect(at.at(-1)!).toBeLessThanOrEqual(width - half + 0.1);
        at.slice(1).forEach((x, i) => expect(x - at[i]).toBeGreaterThanOrEqual(gap - 0.1));
      });
      const down = side.bands.flatMap((band) => (band.names[NAME_LAYOUTS - 1] === null ? [] : [band.names[NAME_LAYOUTS - 1]! / 10]));
      expect(down).toHaveLength(13);
      expect(down[0]).toBeGreaterThanOrEqual(0);
      expect(down.at(-1)!).toBeLessThanOrEqual(FUNNEL_FIELD + 2 * FUNNEL_MARGIN);
      down.slice(1).forEach((y, i) => expect(y - down[i]).toBeGreaterThanOrEqual(26.9));
    }
  });

  it("is nothing without a team in each conference", () => {
    expect(funnel([])).toBeNull();
    expect(funnel(conference("West", "w"))).toBeNull();
  });

  it("orders teams level on the title by the round before, then by id", () => {
    const level = funnel([team("b", "West", 0.5, 0.2, 0.1, 0.05, 0), team("a", "West", 0.5, 0.2, 0.1, 0.05, 0), team("c", "West", 0.5, 0.2, 0.1, 0.06, 0), team("z", "East", 1, 1, 1, 1, 1)])!;
    expect(level.west.best).toBe("c");
    expect(level.west.bands.map((band) => band.teamId)).toEqual(["a", "c", "b"]);
  });

  it("draws near-certain and near-zero chances of late March without a color for the hopeless", () => {
    const late = funnel([team("a", "West", 1, 0.99, 0.9, 0.8, 0.7), team("b", "West", 0.0004, 0, 0, 0, 0), team("c", "East", 1, 0.8, 0.5, 0.2, 0.3), team("d", "East", 0.6, 0.1, 0.01, 0.002, 0.0001)])!;
    const [b] = late.west.bands.filter((band) => band.teamId === "b");
    expect(b.edges).toBeNull();
    expect(late.east.bands.find((band) => band.teamId === "d")).toMatchObject({ lit: false, out: false, settled: 0 });
  });
});

describe("funnel past the regular season", () => {
  const teams = [
    team("a", "West", 1, 1, 1, 0.6, 0.35),
    team("b", "West", 1, 1, 1, 0.4, 0.2),
    team("c", "West", 1, 1, 0, 0, 0),
    team("d", "West", 1, 0, 0, 0, 0),
    team("m", "West", 0, 0, 0, 0, 0),
    team("e", "East", 1, 1, 1, 1, 0.45),
    team("f", "East", 1, 1, 1, 0, 0),
  ];
  const drawn = funnel(teams, { exact: true })!;
  const band = (id: string) => [...drawn.west.bands, ...drawn.east.bands].find((row) => row.teamId === id)!;

  it("settles the steps a team has reached and marks the ones that are out", () => {
    expect(band("a")).toMatchObject({ settled: 2, out: false, lit: true });
    expect(band("e")).toMatchObject({ settled: 3, out: false, lit: true });
    expect(band("c")).toMatchObject({ settled: 0, out: true, lit: false });
    expect(band("d").out).toBe(true);
    expect(band("m")).toMatchObject({ out: true, edges: null });
  });

  it("claims no result from the same numbers during the regular season", () => {
    const midseason = funnel(teams)!;
    expect([...midseason.west.bands, ...midseason.east.bands].every((row) => !row.out && row.settled === 0)).toBe(true);
  });

  it("calls no team out because the simulations never saw it win", () => {
    const behind = funnel([team("a", "West", 1, 1, 0.02, 0.0004, 0), team("p", "West", 0.26, 0.04, 0.01, 0, 0), team("e", "East", 1, 1, 1, 1, 0.45)], { exact: true })!;
    expect(behind.west.bands.every((row) => !row.out)).toBe(true);
    expect(behind.west.bands.find((row) => row.teamId === "a")).toMatchObject({ settled: 1, lit: false });
  });

  it("knows the champion", () => {
    const done = funnel([team("a", "West", 1, 1, 1, 1, 1), team("e", "East", 1, 1, 1, 1, 0)], { exact: true })!;
    expect(done.favorite).toBe("a");
    expect(done.west.bands[0]).toMatchObject({ settled: 3, out: false, lit: true });
    expect(done.east.bands[0]).toMatchObject({ out: true, lit: false });
  });
});

describe("funnelPath", () => {
  const edges = [0, 1000, 200, 800, 400, 600, 450, 550];

  it("runs across from the outer edge to the tile and back", () => {
    const path = funnelPath(edges);
    expect(path.startsWith("M0 0C1750 0 1750 200 3500 200")).toBe(true);
    expect(path).toContain("10000 450L10000 550");
    expect(path.endsWith("0 1000Z")).toBe(true);
    expect(path).not.toMatch(/NaN|undefined|\./);
  });

  it("starts from the far edge when mirrored", () => {
    const path = funnelPath(edges, { mirrored: true });
    expect(path.startsWith("M10000 0")).toBe(true);
    expect(path).toContain("0 450L0 550");
  });

  it("runs on straight from the last step to the tile when upright", () => {
    const path = funnelPath(edges, { upright: true });
    expect(path.startsWith("M0 0C0 ")).toBe(true);
    expect(path).toContain("450 9493L450 10000L550 10000L550 9493");
  });

  it("draws a part, for the steps that are facts", () => {
    const behind = funnelPath(edges, { to: 1 });
    const ahead = funnelPath(edges, { from: 1 });
    expect(behind).toBe("M0 0C1750 0 1750 200 3500 200L3500 800C1750 800 1750 1000 0 1000Z");
    expect(ahead.startsWith("M3500 200")).toBe(true);
    expect(ahead.endsWith("3500 800Z")).toBe(true);
  });
});
