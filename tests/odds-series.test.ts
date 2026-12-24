import { describe, expect, it } from "vitest";
import type { SeriesForecast } from "@/lib/season/types";
import { seriesCall, seriesRounds } from "@/lib/view/odds-series";

const series = (over: Partial<SeriesForecast>): SeriesForecast =>
  ({
    id: "s",
    round: "first-round",
    homeCourtId: "2",
    otherId: "8",
    homeCourtWins: 0,
    otherWins: 0,
    homeCourtSeriesProbability: 0.62,
    ...over,
  }) as SeriesForecast;

describe("playoff series", () => {
  it("lists the round being played first and leaves out the empty ones", () => {
    const rows = [series({ id: "a" }), series({ id: "b", round: "conference-semifinal" }), series({ id: "c" })];
    expect(seriesRounds(rows).map(({ label, rows: list }) => [label, list.map(({ id }) => id)])).toEqual([
      ["Conference semifinals", ["b"]],
      ["First round", ["a", "c"]],
    ]);
    expect(seriesRounds([])).toEqual([]);
  });

  it("names the likelier winner and its own chance", () => {
    expect(seriesCall(series({}))).toEqual({ winner: null, favorite: "2", percent: "62" });
    expect(seriesCall(series({ homeCourtSeriesProbability: 0.31 }))).toEqual({ winner: null, favorite: "8", percent: "69" });
    expect(seriesCall(series({ homeCourtSeriesProbability: 0.5 }))).toMatchObject({ favorite: "2", percent: "50" });
    expect(seriesCall(series({ homeCourtWins: 3, homeCourtSeriesProbability: 0.998 })).percent).toBe(">99");
  });

  it("knows a series that is over", () => {
    expect(seriesCall(series({ homeCourtWins: 4, otherWins: 2, homeCourtSeriesProbability: 1 })).winner).toBe("2");
    expect(seriesCall(series({ homeCourtWins: 1, otherWins: 4, homeCourtSeriesProbability: 0 })).winner).toBe("8");
  });
});
