import fs from "node:fs";
import path from "node:path";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { upgradeLiveState } from "@/lib/season/state-schema";
import type { LiveState, SeasonGame, SeriesForecast } from "@/lib/season/types";

// The team page at the season's edges, which no live scene can show: nothing played, nothing
// published yet, the playoffs, and the season over. The page is rendered from the bundled
// state with its loaders replaced.

const live = path.join(process.cwd(), "data/live");
const bundled = upgradeLiveState(JSON.parse(fs.readFileSync(path.join(live, "state.json"), "utf8"))) as LiveState;
const schedule = JSON.parse(fs.readFileSync(path.join(live, "games", `${bundled.season}.json`), "utf8")) as SeasonGame[];

const data: { state: LiveState; games: SeasonGame[] } = { state: bundled, games: schedule };

vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("not found"); },
  permanentRedirect: (to: string) => { throw new Error(`redirect ${to}`); },
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, prefetch() {} }),
  usePathname: () => "/teams/gs",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/live-data/published", () => ({
  getLiveState: async () => data.state,
  getSeasonGames: async () => data.games,
  getSeasonLedger: async () => [],
  getProjections: async () => null,
  getTeamInjuryLists: async () => null,
  getTeamPlayers: async () => null,
  getPlayerIndex: async () => null,
  getOddsHistory: async () => null,
}));
vi.mock("@/lib/live-data/day-loader", () => ({ todayEtDate: () => "2030-01-01", loadDayView: async () => ({ games: [] }) }));
vi.mock("@/lib/view/rating-history", () => ({ ratingHistory: async () => [] }));

async function page(abbr = "gs"): Promise<string> {
  const { default: TeamPage } = await import("@/app/teams/[abbr]/page");
  const element = (await TeamPage({ params: Promise.resolve({ abbr }) })) as ReactElement;
  return renderToStaticMarkup(createElement("div", null, element));
}
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

const unplayed = (game: SeasonGame): SeasonGame => ({ ...game, status: "scheduled", homeScore: null, awayScore: null });
const played = (game: SeasonGame): SeasonGame => (game.status === "final" ? game : { ...game, status: "final", homeScore: 110, awayScore: 101 });

describe("the team page at the season's edges", () => {
  beforeEach(() => {
    data.state = bundled;
    data.games = schedule;
  });

  it("stands without any published view beside the forecast", async () => {
    const text = words(await page());
    expect(text).toContain("Injury lists are not published yet.");
    expect(text).toContain("Player stats are not published yet.");
    expect(text).toContain("The rating history could not be rebuilt this time.");
    expect(text).toContain("The odds by day appear here from their second published day.");
    expect(text).not.toMatch(/NaN|undefined|null|Infinity/);
  });

  it("has a page before the first game", async () => {
    data.games = schedule.map(unplayed);
    data.state = {
      ...bundled, seals: {}, absences: [],
      forecast: { ...bundled.forecast, teams: bundled.forecast.teams.map((team) => ({ ...team, wins: 0, losses: 0 })) },
    };
    const text = words(await page());
    expect(text).toContain("0–0 in the West");
    expect(text).toMatch(/80 games 80 to play, 2 not scheduled yet/);
    expect(text).not.toMatch(/Won by|Lost by|NaN|undefined|Infinity/);
  });

  it("has a page before the schedule is out", async () => {
    data.games = [];
    const text = words(await page());
    expect(text).toContain("No games are scheduled.");
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
  });

  it("prints a series in the playoffs, and settled chances as settled", async () => {
    const series: SeriesForecast = {
      id: "s", round: "first-round", conference: "West", homeCourtId: "9", otherId: "7", homeCourtWins: 3, otherWins: 2, homeCourtSeriesProbability: 0.7,
    };
    data.games = schedule.map(played);
    data.state = {
      ...bundled,
      forecast: {
        ...bundled.forecast, phase: "playoffs", series: [series],
        teams: bundled.forecast.teams.map((team) => (team.teamId === "9" ? { ...team, makePlayoffs: 1, playIn: 0, champion: 0.04 } : team)),
      },
    };
    const text = words(await page());
    expect(text).toContain("First round against the Nuggets, lead 3–2 70% to win it");
    expect(text).toContain("Playoffs 100 %");
    expect(text).toContain("Play-in 0 %");
    expect(text).toMatch(/(\d+) games \1 played Won/);
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
  });

  it("sends another spelling to the team's address, and an unknown one nowhere", async () => {
    await expect(page("gsw")).rejects.toThrow("redirect /teams/gs");
    await expect(page("nope")).rejects.toThrow("not found");
  });
});
