import { describe, expect, it } from "vitest";
import type { OddsHistoryFile } from "@/lib/season/odds-history";
import { SEASON_TEAMS } from "@/lib/season/teams";
import { oddsChartData, packSeries, sinceMonth, unpackTeam } from "@/lib/view/odds-chart";

const ids = SEASON_TEAMS.map((team) => team.id);

describe("odds chart data", () => {
  it("keeps title odds from the state's history, sorted, missing teams at zero", () => {
    const data = oddsChartData(
      [
        { date: "2026-11-03", champion: { [ids[0]]: 0.2 } },
        { date: "2026-11-02", champion: { [ids[0]]: 0.1, [ids[1]]: 0.05 } },
      ],
      null,
    );
    expect(data.champion.dates).toEqual(["2026-11-02", "2026-11-03"]);
    expect(data.champion.values[0][0]).toBe(0.1);
    expect(data.champion.values[1][1]).toBe(0);
    expect(data.makePlayoffs).toBeNull();
    expect(data.projectedWins).toBeNull();
  });

  it("takes playoff odds and projected wins from the view, untouched", () => {
    const row = ids.map((_, j) => j / 100);
    const view = {
      version: 1,
      season: 2027,
      seasonLabel: "2026-27",
      teamIds: ids,
      dates: ["2026-11-02"],
      makePlayoffs: [row],
      topSix: [row],
      playIn: [row],
      champion: [row],
      projectedWins: [ids.map(() => 41.25)],
      rating: [row],
    } satisfies OddsHistoryFile;
    const data = oddsChartData([], view);
    expect(data.makePlayoffs!.values).toBe(view.makePlayoffs);
    expect(data.projectedWins!.values[0][3]).toBe(41.25);
    expect(data.champion.dates).toEqual([]);
  });
});

describe("packing for the browser", () => {
  const series = { dates: ["2026-11-02", "2026-11-03"], teamIds: ["1", "2"], values: [[0.0823, 0], [0.99995, 1]] };

  it("sends whole numbers and gives back what was published", () => {
    const packed = packSeries(series, "champion");
    expect(packed.dates).toBe(series.dates);
    expect(packed.teams).toEqual({ "1": [823, 10000], "2": [0, 10000] });
    expect(unpackTeam(packed, "1", "champion")[0]).toBe(0.0823);
    const wins = { ...series, values: [[41.25, 60.6], [41.3, 0.07]] };
    expect(unpackTeam(packSeries(wins, "projectedWins"), "1", "projectedWins")).toEqual([41.25, 41.3]);
    expect(unpackTeam(packSeries(wins, "projectedWins"), "2", "projectedWins")).toEqual([60.6, 0.07]);
  });

  it("has nothing for a team that is not in the file", () => {
    expect(unpackTeam(packSeries(series, "champion"), "99", "champion")).toEqual([]);
  });

  it("names the month a history starts in", () => {
    expect(sinceMonth(["2026-10-31", "2026-11-01"])).toBe("October");
    expect(sinceMonth(["2026-11-01"])).toBe("November");
    expect(sinceMonth([])).toBeNull();
  });
});
