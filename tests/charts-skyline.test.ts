// The skyline's geometry: a floor and a ceiling that move by whole hundreds, and every column's
// solid and outlined part on that scale.
import { describe, expect, it } from "vitest";
import { skyline, type SkylineTeam } from "@/lib/view/charts/skyline";

const team = (elo: number, eloNow: number | null = elo, teamId = String(elo)): SkylineTeam => ({ teamId, elo, eloNow });
/** `count` teams evenly from `best` down to `worst`, each `out` points lower now. */
const league = (count: number, best = 1662, worst = 1275, out = 40) =>
  Array.from({ length: count }, (_, i) => {
    const elo = Math.round(best - ((best - worst) * i) / Math.max(1, count - 1));
    return team(elo, elo - out, String(i));
  });

describe("the skyline's scale", () => {
  it("runs from 1100 to 1700 on an ordinary day, with a line each hundred and the average's own", () => {
    const { floor, ceiling, lines } = skyline(league(30));
    expect([floor, ceiling]).toEqual([1100, 1700]);
    expect(lines.map(({ value }) => value)).toEqual([1200, 1300, 1400, 1500, 1600, 1700]);
    expect(lines.filter(({ average }) => average).map(({ value, at }) => [value, at])).toEqual([[1500, 66.67]]);
    expect(lines.at(-1)?.at).toBe(100);
  });

  it("lowers the floor by a whole hundred before a column is too short for its figure", () => {
    expect(skyline([team(1600), team(1200, 1135)]).floor).toBe(1100);
    expect(skyline([team(1600), team(1200, 1134)]).floor).toBe(1000);
    expect(skyline([team(1600), team(1100, 1010)]).floor).toBe(900);
    // The lowest full strength counts too, where there is no rating now.
    expect(skyline([team(1600, null), team(1020, null)]).floor).toBe(900);
    const { lines } = skyline([team(1600), team(1200, 1134)]);
    expect(lines[0]).toEqual({ value: 1100, at: 14.29, average: false });
  });

  it("raises the ceiling by a whole hundred before a column reaches its line", () => {
    expect(skyline([team(1690), team(1400)]).ceiling).toBe(1700);
    expect(skyline([team(1691), team(1400)]).ceiling).toBe(1800);
    expect(skyline([team(1795), team(1400)]).ceiling).toBe(1900);
    // A team better now than at full strength counts at its rating now.
    expect(skyline([team(1688, 1693), team(1400)]).ceiling).toBe(1800);
  });

  it("keeps every column inside the plot, whatever the ratings", () => {
    for (const teams of [league(30), league(30, 1980, 700, 150), league(30, 1510, 1490, 0), league(1), league(7, 1500, 1500, 0)]) {
      for (const { solid, outline, top } of skyline(teams).columns) {
        expect(solid).toBeGreaterThan(0);
        expect(top).toBeLessThan(100);
        expect(top).toBeGreaterThanOrEqual(Math.max(solid, outline ?? 0));
      }
    }
  });
});

describe("the skyline's columns", () => {
  it("fills to the rating now and outlines what the absent players would add", () => {
    const { columns } = skyline([team(1662, 1483, "13"), team(1300, 1165, "27")]);
    expect(columns).toEqual([
      { teamId: "13", solid: 63.83, outline: 93.67, top: 93.67 },
      { teamId: "27", solid: 10.83, outline: 33.33, top: 33.33 },
    ]);
  });

  it("draws no outline for a team with nothing out, or in a model without absences", () => {
    expect(skyline([team(1600, 1600)]).columns[0]).toEqual({ teamId: "1600", solid: 83.33, outline: null, top: 83.33 });
    expect(skyline([team(1600, null)]).columns[0]).toEqual({ teamId: "1600", solid: 83.33, outline: null, top: 83.33 });
    // One point is the least the page can print, so it is the least it draws.
    expect(skyline([team(1600, 1599)]).columns[0].outline).toBe(83.33);
  });

  it("stands a team rated higher now than at full strength at its rating now", () => {
    expect(skyline([team(1500, 1506)]).columns[0]).toEqual({ teamId: "1500", solid: 67.67, outline: null, top: 67.67 });
  });

  it("draws the teams there are, in the order given", () => {
    expect(skyline(league(30)).columns.map(({ teamId }) => teamId)).toEqual(Array.from({ length: 30 }, (_, i) => String(i)));
    expect(skyline(league(7)).columns).toHaveLength(7);
    const none = skyline([]);
    expect([none.floor, none.ceiling, none.columns]).toEqual([1100, 1700, []]);
  });

  it("names the average only where the last columns leave its line clear", () => {
    expect(skyline(league(30)).nameAverage).toBe(true);
    // The 26th of 30 at 1471 would stand in the word's way, its figure above it.
    const close = league(30, 1700, 1300, 0).map((one, i) => (i === 25 ? team(1471, 1471, one.teamId) : one));
    expect(skyline(close).nameAverage).toBe(false);
    expect(skyline(league(30, 1520, 1480, 0)).nameAverage).toBe(false);
    // A rating now counts as well: the column stands that high.
    expect(skyline([team(1600), team(1400, 1480)]).nameAverage).toBe(false);
  });
});
