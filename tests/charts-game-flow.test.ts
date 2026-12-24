import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clockAbout, clockAt, periodBreaks, periodCount, periodName } from "@/lib/view/charts/clock";
import { favoredForGood, fieldLayers, fieldShape, flowEdge, flowSummary, thin } from "@/lib/view/charts/field";
import { marginCurve, marginSummary } from "@/lib/view/charts/margin-curve";
import { chanceAt, momentAt, packFlow, scoreAt } from "@/lib/view/charts/moment";
import { bandClass, bandVars, bands, mergeLayers, overlap, pageEdge, spanOf, spotStyle, spreadOut, STEPS, type Band, type Box, type Spot } from "@/lib/view/charts/place";
import { chartPair } from "@/lib/view/charts/team";
import { textWidth } from "@/lib/view/charts/text";
import type { GameFlow } from "@/lib/view/game-flow-types";

/** A made-up game with the shape a real one has: a repeatable random walk of baskets. */
function madeUp(seed: number, options: { overtimes?: number; now?: number; detail?: GameFlow["detail"]; tilt?: number } = {}): GameFlow {
  const { overtimes = 0, detail = "scores", tilt = 0 } = options;
  const length = 2880 + overtimes * 300;
  const now = Math.min(options.now ?? length, length);
  let state = seed * 7919 + 13;
  const random = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const scores = [{ t: 0, away: 0, home: 0 }];
  const chance = [{ t: 0, home: 0.5 + tilt }];
  const periods: GameFlow["periods"] = [{ away: 0, home: 0 }];
  let [away, home] = [0, 0];
  for (let t = 12 + Math.floor(random() * 15); t <= now; t += (detail === "scores" ? 12 : 130) + Math.floor(random() * 22)) {
    const points = random() < 0.35 ? 3 : 2;
    const forHome = random() < 0.5 + tilt * 0.6;
    if (forHome) home += points;
    else away += points;
    const index = t < 2880 ? Math.floor(t / 720) : 4 + Math.min(overtimes - 1, Math.floor((t - 2880) / 300));
    if (index >= 4 + overtimes) break;
    while (periods.length <= index) periods.push({ away: 0, home: 0 });
    periods[index][forHome ? "home" : "away"] += points;
    scores.push({ t, away, home });
    const z = (home - away + tilt * 25 * (1 - t / length)) / (12 * Math.sqrt(Math.max(0.004, 1 - t / length)));
    chance.push({ t, home: Math.round((1 / (1 + Math.exp(-1.7 * z))) * 10_000) / 10_000 });
  }
  const final = now === length;
  if (final && home === away) scores.push({ t: now, away, home: (home += 1) });
  if (chance[chance.length - 1].t < now) chance.push({ t: now, home: final ? Number(home > away) : chance[chance.length - 1].home });
  return { gameId: `made-up-${seed}`, detail, final, now, length, periods, scores, chance };
}

const pair = chartPair("22", "17"); // Trail Blazers at Nets: the longest name and the shortest.
const GAMES: Array<[string, GameFlow]> = [
  ...Array.from({ length: 10 }, (_, i): [string, GameFlow] => [`final ${i}`, madeUp(i + 1, { tilt: (i - 5) * 0.09 })]),
  ["one overtime", madeUp(21, { overtimes: 1 })],
  ["two overtimes", madeUp(22, { overtimes: 2 })],
  ["four overtimes", madeUp(23, { overtimes: 4 })],
  ["just tipped", madeUp(31, { now: 0 })],
  ["a minute in", madeUp(32, { now: 60 })],
  ["halftime", madeUp(33, { now: 1440 })],
  ["live late", madeUp(34, { now: 2700 })],
  ["live in overtime", madeUp(35, { overtimes: 2, now: 3300 })],
  ["lineup detail", madeUp(41, { detail: "lineups" })],
  ["lineup detail, overtime", madeUp(42, { detail: "lineups", overtimes: 1 })],
];
const at = <T extends { band: Band }>(layers: T[], width: number) =>
  layers.find(({ band }) => width >= band.from && (band.below === null || width < band.below)) as T;

describe("clock", () => {
  it("names periods, their breaks and the time left", () => {
    expect([0, 3, 4, 5].map(periodName)).toEqual(["1st", "4th", "OT", "2OT"]);
    expect(periodCount(2880)).toBe(4);
    expect(periodBreaks(3480)).toEqual([720, 1440, 2160, 2880, 3180]);
    expect(clockAt(0, 2880)).toBe("1st 12:00");
    expect(clockAt(1001, 2880)).toBe("2nd 7:19");
    expect(clockAt(720, 2880)).toBe("2nd 12:00");
    expect(clockAt(2880, 2880)).toBe("4th 0:00");
    expect(clockAt(2880, 3180)).toBe("OT 5:00");
    expect(clockAbout(1001, 2880)).toBe("about 2nd 7:00");
    expect(clockAbout(1430, 2880)).toBe("late 2nd");
  });
});

describe("a moment of a game", () => {
  const flow: GameFlow = {
    gameId: "g",
    detail: "scores",
    final: false,
    now: 600,
    length: 2880,
    periods: [{ away: 5, home: 2 }],
    scores: [{ t: 0, away: 0, home: 0 }, { t: 100, away: 3, home: 0 }, { t: 300, away: 3, home: 2 }, { t: 600, away: 5, home: 2 }],
    chance: [{ t: 0, home: 0.63496 }, { t: 100, home: 0.6 }, { t: 300, home: 0.7 }, { t: 600, home: 0.5049 }],
  };
  const packed = packFlow(flow);

  it("reads the score in force and the drawn chance", () => {
    expect(scoreAt(packed, 299)).toEqual({ away: 3, home: 0 });
    expect(scoreAt(packed, 300)).toEqual({ away: 3, home: 2 });
    expect(chanceAt(packed, 200)).toBeCloseTo(0.65, 10);
    expect(momentAt(packed, 5000)).toMatchObject({ t: 600, away: 5, home: 2, clock: "1st 2:00" });
  });

  it("prints the percents the rest of the page prints, never rounded twice", () => {
    expect(momentAt(packed, 0)).toMatchObject({ homePercent: 63, awayPercent: 37 });
    for (const [, game] of GAMES) {
      for (let t = 0; t <= game.now; t += 97) {
        const { homePercent, awayPercent } = momentAt(packFlow(game), t);
        expect(homePercent + awayPercent).toBe(100);
        expect(Math.min(homePercent, awayPercent)).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("answers with a stored lineup change, not with a second between two of them", () => {
    const coarse = packFlow({ ...flow, detail: "lineups" });
    expect(momentAt(coarse, 180).t).toBe(100);
    expect(momentAt(coarse, 220).t).toBe(300);
  });
});

describe("placing words", () => {
  it("keeps a label inside the column, or inside the gutter when it is tied to a moment", () => {
    const spot: Spot = { pct: 0, px: 0, width: 100, align: "center" };
    expect(spanOf(spot, 1920, 304)).toEqual([304, 404]);
    expect(spanOf({ ...spot, free: true }, 1920, 304)).toEqual([64, 164]);
    expect(spanOf({ ...spot, pct: 100, align: "right" }, 390, 18)).toEqual([272, 372]);
    expect(spotStyle(spot)).toEqual({ left: "clamp(var(--v-edge) + 50px, 0%, 100% - var(--v-edge) - 50px)", translate: "-50% 0" });
  });

  it("spreads labels apart without changing their order or leaving the column", () => {
    const spots = [10, 12, 14, 200, 201, 398];
    const spread = spreadOut(spots, 30, 13, 387);
    spread.slice(1).forEach((y, i) => expect(y - spread[i]).toBeGreaterThanOrEqual(30 - 1e-9));
    expect(spread[0]).toBeGreaterThanOrEqual(13);
    expect(spread[5]).toBeLessThanOrEqual(387);
    expect(spreadOut([50, 150, 250], 30, 0, 300)).toEqual([50, 150, 250]);
    expect(spreadOut([5, 5, 5], 30, 0, 40)).toEqual([0, 20, 40]);
    expect(spreadOut([], 30, 0, 40)).toEqual([]);
  });

  it("has a rule in the stylesheet for every width where a layout may change", () => {
    const css = readFileSync("src/app/styles/v-charts.css", "utf8");
    for (const step of STEPS) {
      expect(css).toMatch(new RegExp(`@container \\(width < ${step}px\\) \\{\\s*\\.v-from-${step} \\{\\s*display: none !important`));
      expect(css).toMatch(new RegExp(`@container \\(width >= ${step}px\\) \\{\\s*\\.v-below-${step} \\{\\s*display: none !important`));
      expect(css).toMatch(new RegExp(`@container \\(width >= ${step}px\\) \\{\\s*\\.v-bands \\{\\s*--h: var\\(--h-${step}\\);\\s*--r: var\\(--r-${step}\\);\\s*--t: var\\(--t-${step}\\);`));
    }
  });

  it("knows the page's gutter, also when a scrollbar makes the page narrower than its window", () => {
    expect([320, 700, 1100, 1300, 1440, 1920].map(pageEdge)).toEqual([18, 32, 40, 64, 64, 304]);
    // Windows of 640, 1024 and 1280 px with a 15 px scrollbar.
    expect([625, 1009, 1265].map(pageEdge)).toEqual([32, 40, 64]);
  });

  it("prints equal neighboring layers once and names the widths they show at", () => {
    const list = bands([0, 640, 1024], 320).map((band, i) => ({ band, text: i === 0 ? "a" : "b" }));
    const merged = mergeLayers(list);
    expect(merged.map(({ band }) => bandClass(band))).toEqual(["v-below-640", "v-from-640"]);
    expect(bandVars("h", bands([0, 640], 320), [150, 210])).toMatchObject({ "--h-0": "150px", "--h-480": "150px", "--h-640": "210px", "--h-1340": "210px", "--h-1930": "210px" });
  });
});

describe("the chance field", () => {
  it("draws the line from tip to now and the visitors above it", () => {
    const shape = fieldShape({ chance: [{ t: 0, home: 0.4 }, { t: 1440, home: 0.75 }], length: 2880, now: 1440 });
    expect(shape).toEqual({ end: 500, endY: 250, away: "M0 0L0 600L500 250V0Z", line: "M0 600L500 250", breaks: [250, 500, 750] });
  });

  it("drops only points nobody could see", () => {
    const points = Array.from({ length: 200 }, (_, i): [number, number] => [i, i === 100 ? 50 : Math.sin(i / 9)]);
    const kept = thin(points, 2);
    expect(kept.length).toBeLessThan(12);
    expect(kept).toContainEqual([100, 50]);
    expect(thin(points, 0)).toHaveLength(200);
  });

  it("says since when the winner was the favorite", () => {
    const base = madeUp(1);
    const flow = (chance: number[], home = 1): GameFlow => ({
      ...base,
      scores: [{ t: 0, away: 0, home: 0 }, { t: 2880, away: 1 - home, home }],
      chance: chance.map((value, i) => ({ t: (i * 2880) / (chance.length - 1), home: value })),
    });
    expect(favoredForGood(flow([0.4, 0.6, 0.45, 0.7, 1]))).toEqual({ t: 2160, winner: "home" });
    expect(favoredForGood(flow([0.6, 0.7, 0.8, 0.9, 1]))).toBeNull();
    expect(favoredForGood(flow([0.6, 0.4, 0.3, 0.2, 0], 0))).toEqual({ t: 720, winner: "away" });
    expect(favoredForGood({ ...flow([0.4, 0.6, 0.45, 0.7, 1]), final: false })).toBeNull();
    // Won at the buzzer: there was no moment before the end.
    expect(favoredForGood(flow([0.4, 0.4, 0.45, 0.4, 1]))).toBeNull();
  });

  it("keeps every word off the line, the rules, the other words and the window's sides, at any width", () => {
    const wrong: string[] = [];
    let names = 0;
    for (const [label, flow] of GAMES) {
      const packed = packFlow(flow);
      const edgeAt = flowEdge(flow).at;
      const breaks = periodBreaks(flow.length).map((t) => t / flow.length);
      const curve = marginCurve(flow, pair);
      for (const size of ["game", "lead"] as const) {
        const layers = fieldLayers(flow, pair, size);
        for (let width = 320; width <= 3840; width += 31) {
          const layer = at(layers, width);
          const edge = edgeAt(width);
          const box = (spot: Spot, y0: number, y1: number): Box => {
            const [x0, x1] = spanOf(spot, width, edge);
            return { x0, x1, y0, y1 };
          };
          const say = (what: string) => wrong.push(`${label} ${size} ${width}: ${what}`);
          const words = [...layer.names, ...(layer.even ? [layer.even] : [])].map((word) => ({ text: word.text, ...box(word.spot, word.top, word.top + word.line) }));
          if (layer.note && layer.note.top !== null) words.push({ text: "note", ...box(layer.note.spot, layer.note.top, layer.note.top + 40) });
          names += layer.names.length;
          for (const word of words) {
            if (word.x0 < 0 || word.x1 > width) say(`${word.text} leaves the window`);
            if (breaks.some((x) => x * width > word.x0 && x * width < word.x1)) say(`${word.text} on a period's rule`);
            const rule = layer.note?.rule;
            if (rule && word.text !== "note" && (rule.pct / 100) * width > word.x0 && (rule.pct / 100) * width < word.x1 && word.y0 < rule.top + rule.height && word.y1 > rule.top)
              say(`${word.text} on the note's rule`);
            const grounds = new Set<string>();
            for (let x = word.x0; x <= word.x1; x += 3) {
              const t = (x / width) * flow.length;
              const y = (1 - chanceAt(packed, t)) * layer.height;
              grounds.add(t > flow.now ? "open" : y >= word.y1 ? "away" : y <= word.y0 ? "home" : "line");
            }
            if (grounds.size !== 1 || grounds.has("line")) say(`${word.text} on ${[...grounds].join(" and ")}`);
          }
          words.forEach((a, i) => words.slice(i + 1).forEach((b) => overlap(a, b, 1) && say(`${a.text} over ${b.text}`)));
          const periods = layer.periods.map((entry) => box(entry.spot, 0, 19));
          periods.forEach((a, i) => i > 0 && periods[i - 1].x1 + 2 > a.x0 && say("two periods touch"));
          const margin = at(curve.layers, width).labels.map((entry) => box(entry.spot, 0, 19));
          margin.forEach((a) => (a.x0 < 0 || a.x1 > width) && say("a margin label leaves the window"));
        }
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(names).toBeGreaterThan(1000);
  });

  it("says a word on a color in ink or white, whichever reads", () => {
    const [layer] = fieldLayers(madeUp(3), pair, "game").slice(-1);
    for (const word of layer.names) expect(["#ffffff", "#111111"]).toContain(word.ink);
  });

  it("puts the game in words", () => {
    expect(flowSummary(madeUp(2), pair)).toMatch(/^Chance to win through the game\. Before the tip: .*After the 1st: .*Final: Trail Blazers \d+, Nets \d+\.$/);
    expect(flowSummary(madeUp(33, { now: 1440 }), pair)).toContain("Now, 3rd 12:00: ");
    expect(flowSummary(madeUp(31, { now: 0 }), pair)).toBe("Chance to win through the game. Before the tip: even. Now, 1st 12:00: Trail Blazers 0, Nets 0, even.");
    // A hair over even has a favorite, as its tile does.
    expect(flowSummary(madeUp(31, { now: 0, tilt: 0.003 }), pair)).toContain("Before the tip: Nets 50%.");
  });
});

describe("the score margin", () => {
  it("steps with the score, visitors up, and names the biggest lead each way", () => {
    const flow: GameFlow = {
      ...madeUp(1),
      scores: [{ t: 0, away: 0, home: 0 }, { t: 720, away: 3, home: 0 }, { t: 1440, away: 3, home: 12 }, { t: 2880, away: 20, home: 25 }],
    };
    const curve = marginCurve(flow, pair);
    expect(curve).toMatchObject({ away: 3, home: 9, line: "M0 0H250V-3H500V9H1000V5H1000", breaks: [250, 500, 750] });
    const widest = curve.layers[curve.layers.length - 1];
    expect(widest.labels.map(({ text, clock }) => [text, clock])).toEqual([["Trail Blazers by 3", "2nd 12:00"], ["Nets by 9", "3rd 12:00"]]);
    expect(marginSummary(flow, pair)).toBe("The score margin through the game. Biggest leads: Trail Blazers by 3, 2nd 12:00; Nets by 9, 3rd 12:00.");
  });

  it("says final for a lead first reached at the end", () => {
    const flow: GameFlow = { ...madeUp(1), scores: [{ t: 0, away: 0, home: 0 }, { t: 100, away: 2, home: 0 }, { t: 2880, away: 2, home: 5 }] };
    expect(marginCurve(flow, pair).layers.at(-1)?.labels.map(({ clock }) => clock)).toEqual(["1st 10:20", "final"]);
  });

  it("draws a level line before anybody scores", () => {
    const curve = marginCurve(madeUp(31, { now: 0 }), pair);
    expect(curve).toMatchObject({ away: 1, home: 1, line: "M0 0H0" });
    expect(curve.layers.every((layer) => layer.labels.length === 0)).toBe(true);
    expect(marginSummary(madeUp(31, { now: 0 }), pair)).toBe("The score margin through the game: level so far.");
  });
});

describe("the width of words", () => {
  it("grows with the text, the size and the weight", () => {
    expect(textWidth("Timberwolves", 15)).toBeGreaterThan(textWidth("Heat", 15));
    expect(textWidth("Heat", 18, 700)).toBeGreaterThan(textWidth("Heat", 15, 700));
    expect(textWidth("Heat", 15, 700)).toBeGreaterThan(textWidth("Heat", 15));
    expect(textWidth("", 15)).toBe(0);
  });
});
