import { describe, expect, it } from "vitest";
import { tooClose } from "@/lib/season/team-colors";
import { SEASON_TEAMS } from "@/lib/season/teams";
import { lineEnds, linePath, lineScale, lineStyles } from "@/lib/view/charts/lines";
import { teamBySlug, teamColor } from "@/lib/view/teams";

describe("lineScale", () => {
  it("ends on a round step above the highest value", () => {
    expect(lineScale(0.21, "chance")).toEqual({ max: 0.25, ticks: [0, 0.05, 0.1, 0.15, 0.2, 0.25] });
    expect(lineScale(0.27, "chance")).toEqual({ max: 0.3, ticks: [0, 0.1, 0.2, 0.3] });
    expect(lineScale(60.4, "wins")).toEqual({ max: 80, ticks: [0, 20, 40, 60, 80] });
    expect(lineScale(44, "wins")).toEqual({ max: 50, ticks: [0, 10, 20, 30, 40, 50] });
  });

  it("never runs a chance past 100%, nor shrinks to nothing", () => {
    expect(lineScale(1, "chance")).toEqual({ max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] });
    expect(lineScale(0.999, "chance").max).toBe(1);
    expect(lineScale(0, "chance")).toEqual({ max: 0.05, ticks: [0, 0.01, 0.02, 0.03, 0.04, 0.05] });
    expect(lineScale(0, "wins").max).toBe(10);
  });
});

describe("linePath", () => {
  it("runs from corner to corner of the box by date", () => {
    expect(linePath([0, 0.5, 1], ["2026-11-01", "2026-11-02", "2026-11-05"], 1)).toBe("M0 1000L250 500L1000 0");
  });

  it("draws a single day as a level line and nothing for none", () => {
    expect(linePath([0.5], ["2026-11-01"], 1)).toMatch(/^M\d+ 500h1000$/);
    expect(linePath([], [], 1)).toBe("");
  });

  it("holds a value above the axis at its top", () => {
    expect(linePath([0.2, 0.4], ["2026-11-01", "2026-11-02"], 0.25)).toBe("M0 200L1000 0");
  });
});

describe("lineEnds", () => {
  it("lists labels from the top, each in its own row", () => {
    const ends = lineEnds(
      [
        { teamId: "a", value: 0.97 },
        { teamId: "b", value: 1 },
        { teamId: "c", value: 0.98 },
      ],
      1,
      380,
      32,
    );
    expect(ends.map(({ teamId }) => teamId)).toEqual(["b", "c", "a"]);
    expect(ends[0]).toMatchObject({ from: 0, to: 0 });
    expect(ends[1].to - ends[0].to).toBeGreaterThanOrEqual(32);
    expect(ends[2].to - ends[1].to).toBeGreaterThanOrEqual(32);
    expect(ends[2].from).toBeCloseTo(11.4);
  });
});

describe("lineStyles", () => {
  const ids = (...slugs: string[]) => slugs.map((slug) => teamBySlug(slug)!.id);

  it("gives a team the color it has everywhere, solid while that is free", () => {
    const [celtics, spurs, rockets, raptors] = ids("bos", "sas", "hou", "tor");
    const styles = lineStyles([celtics, spurs, rockets, raptors]);
    for (const id of [celtics, spurs, rockets, raptors]) expect(styles[id].color).toBe(teamColor(id));
    expect(styles[celtics].dash).toBeNull();
    expect(styles[rockets].dash).toBeNull();
    expect(styles[raptors].dash).not.toBeNull();
  });

  it("keeps any nine teams apart, by color or by pattern", () => {
    const all = SEASON_TEAMS.map((team) => team.id);
    for (let start = 0; start < all.length; start += 1) {
      for (const step of [1, 7, 11]) {
        const set = Array.from({ length: 9 }, (_, i) => all[(start + i * step) % all.length]);
        if (new Set(set).size < 9) continue;
        const styles = lineStyles(set);
        set.forEach((a, i) =>
          set.slice(i + 1).forEach((b) => {
            if (tooClose(styles[a].color, styles[b].color)) expect(styles[a].dash).not.toBe(styles[b].dash);
          }),
        );
      }
    }
  });
});
