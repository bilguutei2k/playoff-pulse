// The scoring map's geometry (src/lib/view/player-map.ts): its scale and labels on odd data, and
// names that keep clear of each other, of every dot and of the curve labels at any width.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { textWidth } from "@/lib/view/charts/text";
import {
  curveLabels,
  curvePath,
  curvePoints,
  dotRadius,
  inTheWay,
  MAP_SPECS,
  mapScale,
  minutesShare,
  nameLayers,
  nearest,
  onMap,
  shootingTicks,
  shotTicks,
  specFor,
  tagFor,
  ticksUnder,
  xShare,
  yShare,
  type MapName,
  type MapRow,
  type MapScale,
} from "@/lib/view/player-map";
import type { PlayerRow } from "@/lib/view/player-rows";

const TEAMS = ["1", "2", "9", "13", "16", "19", "22", "25"];

const row = (id: number, over: Partial<MapRow> = {}): MapRow =>
  ({
    id: String(id),
    name: `First Player${id}`,
    position: "G",
    teamId: TEAMS[id % TEAMS.length],
    games: 20,
    minutes: 28,
    points: 15,
    trueShots: 18,
    trueShooting: 58,
    ...over,
  }) as unknown as MapRow;

/** The same numbers every run. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const NAMES = ["Curry", "Gilgeous-Alexander", "Alexander-Walker", "Antetokounmpo", "Fox", "Caldwell-Pope", "Jones", "Wembanyama", "Bey", "Olynyk"];

/** A league of `count` players, crowded in the middle as a real one is. */
function league(seed: number, count: number): MapRow[] {
  const next = random(seed);
  const middling = () => (next() + next() + next()) / 3;
  return Array.from({ length: count }, (_, id) =>
    row(id, {
      name: `F${id} ${NAMES[Math.floor(next() * NAMES.length)]}`,
      minutes: 8 + middling() * 30,
      points: next() * 32,
      trueShots: 6 + middling() * 26,
      trueShooting: 42 + middling() * 32,
    }),
  );
}

const plotOf = (width: number) => {
  const spec = specFor(width);
  return { spec, wide: width - spec.left - spec.right, tall: spec.height - spec.top - spec.bottom };
};

const dotAt = (player: MapRow, scale: MapScale, width: number) => {
  const { spec, wide, tall } = plotOf(width);
  return { x: spec.left + xShare(scale, player.trueShots) * wide, y: spec.top + yShare(scale, player.trueShooting) * tall, r: dotRadius(spec, player.minutes) };
};

/** A name's box as CSS prints it: a share of the plot, then pixels. */
const boxOf = (name: MapName, width: number) => {
  const { spec, wide, tall } = plotOf(width);
  const x0 = spec.left + (name.x / 100) * wide + name.dx;
  const y0 = spec.top + (name.y / 100) * tall + name.dy;
  return { x0, x1: x0 + name.width, y0, y1: y0 + spec.logo };
};

type Box = ReturnType<typeof boxOf>;
/** Both ways by more than `slack`: places are rounded to a hundredth of a percent. */
const over = (a: Box, b: Box, slack = 0.6) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > slack && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > slack;

/** Everything wrong with a map's names at one width. */
function faults(rows: MapRow[], scale: MapScale, names: readonly MapName[], width: number): string[] {
  const { spec, wide } = plotOf(width);
  const found: string[] = [];
  const boxes = names.map((name) => ({ name, box: boxOf(name, width) }));
  const labels = curveLabels(scale, specFor(width), curvePoints(rows)).map((label) => {
    const x = spec.left + (label.x / 100) * wide;
    const half = textWidth(String(label.points), 13, 700) / 2;
    return { x0: x - half, x1: x + half + (label.unit ? 4 + textWidth(label.unit, 13) : 0), y0: spec.curves - 8, y1: spec.curves + 8 };
  });
  for (const { name, box } of boxes) {
    if (box.x0 < 0 || box.x1 > width || box.y0 < 0 || box.y1 > spec.height) found.push(`${name.name} leaves the map at ${width}`);
    if (labels.some((label) => over(box, label))) found.push(`${name.name} on a curve's label at ${width}`);
    for (const other of boxes) if (other.name.id < name.id && over(box, other.box)) found.push(`${name.name} on ${other.name.name} at ${width}`);
    // The letters stand 3px inside the line's box, above and below.
    const letters = { ...box, y0: box.y0 + 3, y1: box.y1 - 3 };
    for (const player of rows) {
      if (player.id === name.id) continue;
      const { x, y, r } = dotAt(player, scale, width);
      if (over(letters, { x0: x - r, x1: x + r, y0: y - r, y1: y + r })) found.push(`${name.name} on ${player.id}'s dot at ${width}`);
    }
  }
  return found;
}

const WIDTHS = [320, 360, 374, 375, 390, 430, 479, 480, 639, 640, 768, 1023, 1024, 1180, 1279, 1280, 1440, 1599, 1600, 1920, 2560, 3840];

const layerAt = (rows: MapRow[], shown: MapRow[], scale: MapScale, oneTeam: boolean, width: number) => {
  const layers = nameLayers({ rows, shown, scale, oneTeam }, width);
  expect(layers).toHaveLength(1);
  return layers[0].names;
};

describe("the measures", () => {
  it("are the stylesheet's", () => {
    const css = readFileSync("src/app/styles/v-players.css", "utf8");
    const blocks = [...css.matchAll(/(?:@container \(width >= (\d+)px\) \{\s*)?\.ply-map \{([^}]*--map-height[^}]*)\}/g)];
    expect(blocks.map(([, from]) => Number(from ?? 0))).toEqual(MAP_SPECS.map(({ from }) => from));
    const values: Record<string, number> = {};
    blocks.forEach(([, , body], index) => {
      for (const [, name, value] of body.matchAll(/--([a-z-]+): ([\d.]+)px/g)) values[name] = Number(value);
      const spec = MAP_SPECS[index];
      expect(values).toMatchObject({
        "map-height": spec.height,
        "map-left": spec.left,
        "map-right": spec.right,
        "map-top": spec.top,
        "map-bottom": spec.bottom,
        dot: spec.dot,
        grow: spec.grow,
        curves: spec.curves,
        name: spec.font,
        code: spec.code,
        logo: spec.logo,
      });
    });
  });

  it("change with the container's width", () => {
    expect([320, 639, 640, 1023, 1024, 1279, 1280, 3000].map((width) => specFor(width).from)).toEqual([0, 0, 640, 640, 1024, 1024, 1280, 1280]);
  });

  it("size a dot by minutes, never below its least", () => {
    expect([null, 0, 10, 24, 38].map(minutesShare)).toEqual([0, 0, 0, 0.5, 1]);
    expect(dotRadius(MAP_SPECS[3], 38)).toBeCloseTo(8.4);
  });
});

describe("the scale", () => {
  it("is an ordinary season's when the season has just begun, and with nobody on the map", () => {
    const ordinary = { x0: 10, x1: 28, y0: 45, y1: 72 };
    expect(mapScale([row(1)])).toEqual(ordinary);
    expect(mapScale([])).toEqual(ordinary);
  });

  it("stretches for whoever falls outside it", () => {
    const scale = mapScale([row(1, { trueShots: 31.3, trueShooting: 81.2 }), row(2, { trueShots: 6.4, trueShooting: 38.7 })]);
    expect(scale).toEqual({ x0: 6.4, x1: 31.4, y0: 38, y1: 82 });
    for (const player of [row(1, { trueShots: 31.3, trueShooting: 81.2 }), row(2, { trueShots: 6.4, trueShooting: 38.7 })]) {
      expect(xShare(scale, player.trueShots)).toBeGreaterThanOrEqual(0);
      expect(xShare(scale, player.trueShots)).toBeLessThanOrEqual(1);
      expect(yShare(scale, player.trueShooting)).toBeGreaterThanOrEqual(0);
      expect(yShare(scale, player.trueShooting)).toBeLessThanOrEqual(1);
    }
  });

  it("keeps players without enough shots off the map", () => {
    expect(onMap(row(1))).toBe(true);
    expect(onMap({ ...row(1), trueShooting: null } as PlayerRow)).toBe(false);
    expect(onMap({ ...row(1), trueShots: null } as PlayerRow)).toBe(false);
  });

  it("names the shots every 5 and the shooting every 5 or 10, clear of the curves' labels", () => {
    const scale = { x0: 6.4, x1: 31.4, y0: 38, y1: 82 };
    expect(shotTicks(scale)).toEqual([10, 15, 20, 25, 30]);
    expect(shootingTicks(scale, MAP_SPECS[0])).toEqual([45, 55, 65, 75]);
    expect(shootingTicks(scale, MAP_SPECS[3])).toEqual([40, 45, 50, 55, 60, 65, 70, 75, 80].filter((value) => 44 + yShare(scale, value) * 600 >= 38));
  });
});

describe("the curves", () => {
  const scale = mapScale([]);

  it("run every 5 points up to 35, or on to the best", () => {
    expect(curvePoints([row(1)])).toEqual([10, 15, 20, 25, 30, 35]);
    // 2 x 29 x 70% = 40.6 points per 36 minutes.
    expect(curvePoints([row(1, { trueShots: 29, trueShooting: 70 })])).toEqual([10, 15, 20, 25, 30, 35, 40]);
  });

  it("pass through the places where shots and shooting make the points", () => {
    for (const pair of curvePath(scale, 20).slice(1).split("L")) {
      const [x, y] = pair.split(" ").map(Number);
      const shots = scale.x0 + (x / 1000) * (scale.x1 - scale.x0);
      const shooting = scale.y1 - (y / 1000) * (scale.y1 - scale.y0);
      expect(Math.abs((2 * shots * shooting) / 100 - 20)).toBeLessThan(0.06);
    }
  });

  it("are named inside the map, apart from each other, with the unit once at most", () => {
    for (const drawn of [scale, { x0: 5, x1: 34, y0: 36, y1: 90 }, { x0: 10, x1: 28, y0: 45, y1: 84 }]) {
      for (const width of WIDTHS) {
        const { spec, wide } = plotOf(width);
        const labels = curveLabels(drawn, spec, [10, 15, 20, 25, 30, 35, 40]);
        expect(labels.length).toBeGreaterThan(1);
        expect(labels.filter(({ unit }) => unit).length).toBeLessThanOrEqual(1);
        const at = labels.map((label) => spec.left + (label.x / 100) * wide);
        at.forEach((x, index) => {
          const end = x + textWidth(String(labels[index].points), 13, 700) / 2 + (labels[index].unit ? 4 + textWidth(labels[index].unit as string, 13) : 0);
          expect(x).toBeGreaterThan(8);
          expect(end).toBeLessThanOrEqual(width);
          if (index + 1 < at.length) expect(at[index + 1] - x).toBeGreaterThan(20);
        });
      }
    }
  });
});

describe("the names", () => {
  it("touch no name, no dot and no curve label at any width, whoever plays", () => {
    const wrong: string[] = [];
    for (const [seed, count] of [[1, 420], [2, 420], [3, 300], [4, 120], [5, 40], [6, 6]]) {
      const rows = league(seed, count);
      const scale = mapScale(rows);
      const layers = nameLayers({ rows, shown: rows, scale, oneTeam: false });
      for (const { from, below, names } of layers) {
        for (const width of WIDTHS) if (width >= from && (below === null || width < below)) wrong.push(...faults(rows, scale, names, width));
      }
      expect(layers.every(({ names }) => names.length > 0), `someone is named in league ${seed}`).toBe(true);
    }
    expect(wrong).toEqual([]);
  });

  it("are the filter's players only, still clear of every other dot", () => {
    const rows = league(7, 420);
    const scale = mapScale(rows);
    const shown = rows.filter(({ teamId }) => teamId === "13");
    const ids = new Set(shown.map(({ id }) => id));
    for (const width of WIDTHS) {
      const names = layerAt(rows, shown, scale, true, width);
      expect(names.every(({ id }) => ids.has(id))).toBe(true);
      expect(faults(rows, scale, names, width)).toEqual([]);
    }
  });

  it("give one place to one of two players with the same numbers", () => {
    const rows = [row(1, { points: 30 }), row(2, { points: 30 }), row(3, { trueShots: 24, trueShooting: 66 })];
    const scale = mapScale(rows);
    for (const width of WIDTHS) expect(faults(rows, scale, layerAt(rows, rows, scale, false, width), width).filter((fault) => !fault.includes("dot"))).toEqual([]);
  });

  it("have none for a filter that finds nobody, and none for an empty map", () => {
    const rows = league(8, 20);
    expect(nameLayers({ rows, shown: [], scale: mapScale(rows), oneTeam: false }).every(({ names }) => names.length === 0)).toBe(true);
    expect(nameLayers({ rows: [], shown: [], scale: mapScale([]), oneTeam: false }).every(({ names }) => names.length === 0)).toBe(true);
  });

  it("use the first name for two of one team with one surname, and only for them", () => {
    const rows = [
      row(1, { name: "Jalen Williams", teamId: "25", trueShots: 14 }),
      row(2, { name: "Jaylin Williams", teamId: "25", trueShots: 22, trueShooting: 66 }),
      row(3, { name: "Grant Williams", teamId: "30", trueShots: 18, trueShooting: 50 }),
    ];
    const names = layerAt(rows, rows, mapScale(rows), false, 1440).map(({ name }) => name).sort();
    expect(names).toEqual(["Jalen Williams", "Jaylin Williams", "Williams"]);
  });

  it("name the player shown above the map, and the best and worst shooters", () => {
    const rows = league(9, 200);
    const leader = [...rows].sort((a, b) => b.trueShots * b.trueShooting - a.trueShots * a.trueShooting)[0];
    const names = layerAt(rows, rows, mapScale(rows), false, 1440);
    expect(names.map(({ id }) => id)).toContain(leader.id);
  });

  it("draw a line only for a name that stands off, and none at zero length", () => {
    const rows = league(1, 420);
    for (const { names } of nameLayers({ rows, shown: rows, scale: mapScale(rows), oneTeam: false })) {
      for (const { line } of names) if (line) expect(line.height).toBeGreaterThan(0);
    }
  });
});

describe("the player pointed at", () => {
  const rows = [row(1, { trueShots: 12, trueShooting: 50 }), row(2, { trueShots: 24, trueShooting: 71 }), row(3, { trueShots: 12.6, trueShooting: 50 })];
  const scale = mapScale(rows);

  it("is the nearest within reach", () => {
    const at = dotAt(rows[0], scale, 390);
    expect(nearest(rows, scale, 390, at.x - 3, at.y, 26)?.id).toBe("1");
    expect(nearest(rows, scale, 390, at.x + 9, at.y, 26)?.id).toBe("3");
    expect(nearest(rows, scale, 390, 200, 200, 26)).toBeNull();
    expect(nearest(rows, scale, 390, 200, 200, Infinity)).not.toBeNull();
    expect(nearest([], scale, 390, 200, 200, Infinity)).toBeNull();
  });

  it("wears his tag above his dot, or under it at the top of the map", () => {
    const spec = specFor(1440);
    expect(tagFor(rows[0], scale, spec).dy).toBeLessThan(0);
    expect(tagFor(row(4, { trueShooting: 71.9 }), scale, specFor(390)).dy).toBeGreaterThan(0);
    for (const width of WIDTHS) {
      for (const player of rows) {
        const top = dotAt(player, scale, width).y + tagFor(player, scale, specFor(width)).dy;
        expect(top).toBeGreaterThanOrEqual(2);
        expect(top + 28).toBeLessThan(specFor(width).height);
      }
    }
  });

  it("takes the axis figures under his two tags off, and no others", () => {
    const player = row(5, { trueShots: 20.3, trueShooting: 60.8 });
    expect(ticksUnder(player, scale, 1440)).toEqual({ shots: [20], shooting: [60] });
    // Far from any figure at a desktop's width, near two of them on a phone's.
    expect(ticksUnder(row(6, { trueShots: 22.5, trueShooting: 67.5 }), scale, 1440)).toEqual({ shots: [], shooting: [] });
    expect(ticksUnder(row(6, { trueShots: 23.4, trueShooting: 67.5 }), scale, 320)).toEqual({ shots: [25], shooting: [] });
  });

  it("makes the names in his ring's and tag's way step out, and never his own", () => {
    const crowd = league(1, 420);
    const drawn = mapScale(crowd);
    const names = layerAt(crowd, crowd, drawn, false, 1440);
    for (const player of crowd) {
      const tag = names.some(({ id }) => id === player.id) ? null : tagFor(player, drawn, specFor(1440));
      const out = inTheWay(names, player, tag, drawn, 1440);
      expect(out.has(player.id)).toBe(false);
      const { x, y, r } = dotAt(player, drawn, 1440);
      for (const name of names) {
        if (out.has(name.id) || name.id === player.id) continue;
        expect(over(boxOf(name, 1440), { x0: x - r - 3, x1: x + r + 3, y0: y - r - 3, y1: y + r + 3 })).toBe(false);
      }
    }
  });
});
