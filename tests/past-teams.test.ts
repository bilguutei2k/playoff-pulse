// The past teams on /rankings: the data file is exactly what the builder works out from stored
// results, by the model the site publishes; the facts beside each team hold in those results;
// and today's highest- and lowest-rated teams land in their places.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PastTeam } from "@/lib/elo/past-teams";
import { PAST_TEAMS } from "@/lib/elo/past-teams-data";
import { eloRounded, toElo } from "@/lib/elo/scale";
import type { LiveState, SeasonGame } from "@/lib/season/types";
import { pastTeamsView, seasonLabel } from "@/lib/view/past-teams";
import { aboveToday, championLine, pastEnding, pastIntro, pastNotes, todayEnding } from "@/lib/view/ratings-copy";
import { buildPastTeams, madeShots, pastTeamsSource } from "../scripts/elo/past-teams";

const ROOT = path.join(__dirname, "..");
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), "utf8");

/** Whether a team won each of its games of one kind in a season, in order of tip-off. */
function results(season: number, teamId: string, kind: SeasonGame["kind"], round?: SeasonGame["round"]): boolean[] {
  return (JSON.parse(read("data", "season", "games", `${season}.json`)) as SeasonGame[])
    .filter((game) => game.status === "final" && game.kind === kind && (!round || game.round === round) && [game.homeId, game.awayId].includes(teamId))
    .sort((a, b) => Date.parse(a.tipUtc) - Date.parse(b.tipUtc))
    .map((game) => (game.homeScore! > game.awayScore! ? game.homeId : game.awayId) === teamId);
}
const won = (games: boolean[]) => games.filter(Boolean).length;
const team = (season: number, teamId: string) => PAST_TEAMS.teams.find((row) => row.season === season && row.teamId === teamId)!;
const recent = PAST_TEAMS.teams.filter(({ season }) => season >= PAST_TEAMS.seasons.first);
const isChampion = ({ ending }: PastTeam) => ending?.round === "finals" && ending.wins === 4;

describe("the past teams' data file", () => {
  it("is what pnpm elo:past-teams writes, rated by the model the site publishes", () => {
    const hint = "The published model or the stored results changed: run pnpm elo:past-teams";
    expect(read("src", "lib", "elo", "past-teams-data.ts"), hint).toBe(pastTeamsSource(buildPastTeams()));
  }, 60_000);

  it("stays close to the live job's own replay, which has no player lines before 2020-21", () => {
    // docs/claims-ledger.md, "Past teams": the same teams, each within 17 points, and the averages within 2.
    const job = buildPastTeams({ playerLines: false });
    const names = (rows: PastTeam[]) => rows.map(({ season, teamId }) => `${season}-${teamId}`);
    expect(names(job.teams)).toEqual(names(PAST_TEAMS.teams));
    const gap = (a: number, b: number) => Math.abs(toElo(a) - toElo(b));
    const most = Math.max(...job.teams.map(({ rating }, index) => gap(rating, PAST_TEAMS.teams[index].rating)));
    expect(most).toBeLessThan(17);
    expect(read("src", "app", "how-it-works", "method", "page.tsx").replace(/\s+/g, " ")).toContain(`move these numbers by up to ${Math.round(most)} points`);
    for (const key of ["highest", "champion", "playoffs", "missed"] as const) expect(gap(job.averages[key], PAST_TEAMS.averages[key]), key).toBeLessThan(2);
  }, 60_000);

  it("has each season's champion and highest-rated team, once each", () => {
    const { first, last } = PAST_TEAMS.seasons;
    for (let season = first; season <= last; season += 1) {
      const own = recent.filter((row) => row.season === season);
      expect(own.filter(isChampion), String(season)).toHaveLength(1);
      expect(own.filter(({ rank }) => rank === 1), String(season)).toHaveLength(1);
      expect(own.every((row) => isChampion(row) || row.rank === 1), String(season)).toBe(true);
    }
    expect(new Set(PAST_TEAMS.teams.map(({ season, teamId }) => `${season}-${teamId}`)).size).toBe(PAST_TEAMS.teams.length);
  });

  it("averages what it lists", () => {
    const mean = (rows: PastTeam[]) => rows.reduce((sum, { rating }) => sum + rating, 0) / rows.length;
    expect(PAST_TEAMS.averages.champion).toBeCloseTo(mean(recent.filter(isChampion)), 2);
    expect(PAST_TEAMS.averages.highest).toBeCloseTo(mean(recent.filter(({ rank }) => rank === 1)), 2);
    // Every season's 30 average zero.
    expect(16 * PAST_TEAMS.averages.playoffs + 14 * PAST_TEAMS.averages.missed).toBeCloseTo(0, 1);
  });

  it("has every record and last series as the stored results do", () => {
    for (const { season, teamId, wins, losses, ending } of PAST_TEAMS.teams) {
      const regular = results(season, teamId, "regular");
      expect([won(regular), regular.length - won(regular)], `${season} ${teamId}`).toEqual([wins, losses]);
      if (ending === null) {
        expect(results(season, teamId, "playoff")).toEqual([]);
        continue;
      }
      const series = results(season, teamId, "playoff", ending.round);
      expect([won(series), series.length - won(series)], `${season} ${teamId}`).toEqual([ending.wins, ending.losses]);
      // The last series: its last game is the team's last.
      expect(results(season, teamId, "playoff").slice(-series.length)).toEqual(series);
    }
  });
});

describe("made shots worked out from the player lines", () => {
  it("add up to the points", () => {
    // Paul Millsap, Oct 27, 2015: 19 points on 7 of 15, 2 threes and 3 of 4 free throws.
    expect(madeShots(19, 15, 4, 2)).toEqual({ fieldGoalsMade: 7, freeThrowsMade: 3 });
    // LeBron James, Oct 25, 2016: 19 points on 9 of 14, no threes and 1 of 2 free throws.
    expect(madeShots(19, 14, 2, 0)).toEqual({ fieldGoalsMade: 9, freeThrowsMade: 1 });
    expect(madeShots(0, 0, 0, 0)).toEqual({ fieldGoalsMade: 0, freeThrowsMade: 0 });
  });

  it("are null when nothing adds up", () => {
    expect(madeShots(7, 1, 0, 1)).toBeNull();
    expect(madeShots(1, 5, 0, 0)).toBeNull();
  });
});

describe("how each season ended", () => {
  const ending = (season: number, teamId: string) => pastEnding(team(season, teamId));

  it("reads the last series", () => {
    expect(ending(2014, "24")).toBe("Champions, 4–1 over the Heat");
    expect(ending(2021, "15")).toBe("Champions, 4–2 over the Suns");
    expect(ending(2021, "26")).toBe("Lost in round two, 4–2 to the Clippers");
    expect(ending(2022, "2")).toBe("Lost the Finals, 4–2 to the Warriors");
    expect(ending(2023, "2")).toBe("Lost the East finals, 4–3 to the Heat");
    expect(ending(2026, "25")).toBe("Lost the West finals, 4–3 to the Spurs");
    expect(pastEnding({ season: 2025, teamId: "2", ending: null })).toBe("Missed the playoffs");
  });

  it("says what the famous seasons are remembered for, as the results have it", () => {
    let run = 0;
    const streaks = results(2013, "14", "regular").map((win) => (run = win ? run + 1 : 0));
    expect([ending(2013, "14"), Math.max(...streaks)]).toEqual(["Champions, with 27 straight wins", 27]);

    // The first four games of the 2016 Finals went three to one Golden State's way, the last three Cleveland's.
    const finals = results(2016, "9", "playoff", "finals");
    expect([won(finals.slice(0, 4)), won(finals.slice(4)), finals.length]).toEqual([3, 0, 7]);
    expect([ending(2016, "9"), ending(2016, "5")]).toEqual(["Lost the Finals from 3–1 up", "Champions, from 3–1 down"]);

    const start = results(2016, "20", "regular");
    expect([ending(2016, "20"), start.indexOf(true)]).toEqual(["Missed the playoffs; started 0–18", 18]);

    const playoffs = results(2017, "9", "playoff");
    expect([ending(2017, "9"), won(playoffs), playoffs.length]).toEqual(["Champions, 16–1 in the playoffs", 16, 17]);
  });

  it("calls every champion one, and nobody else", () => {
    for (const row of PAST_TEAMS.teams) expect(pastEnding(row).startsWith("Champions")).toBe(isChampion(row));
  });

  it("follows a team of today through its season", () => {
    expect([todayEnding("regular-season"), todayEnding("playoffs"), todayEnding("complete")]).toEqual(["Season in progress", "Season in progress", "Season complete"]);
  });
});

describe("the past teams' table", () => {
  const published = JSON.parse(read("tests", "fixtures", "ratings-state-2026-12-21.json")) as Pick<LiveState, "forecast">;
  const state = { forecast: { ...published.forecast, phase: "regular-season" as const } };
  const view = pastTeamsView(state);

  it("puts today's highest- and lowest-rated teams in their places", () => {
    expect(view.rows).toHaveLength(PAST_TEAMS.teams.length + 2);
    const elos = view.rows.map(({ elo }) => elo);
    expect(elos).toEqual([...elos].sort((a, b) => b - a));
    const today = view.rows.filter(({ season }) => season === null);
    expect(today.map(({ teamId, elo, rank, after, ending }) => ({ teamId, elo, rank, after, ending }))).toEqual([
      { teamId: "24", elo: 1665, rank: 1, after: null, ending: "Season in progress" },
      { teamId: "23", elo: 1290, rank: 30, after: null, ending: "Season in progress" },
    ]);
    // Between the 2022-23 Celtics (1672) and the 2020-21 Jazz (1659); below the 2015-16 76ers (1303).
    const at = view.rows.indexOf(today[0]);
    expect([view.rows[at - 1], view.rows[at + 1]].map((row) => `${row.season} ${row.teamId} ${row.elo}`)).toEqual(["2022-23 2 1672", "2020-21 26 1659"]);
    expect(view.rows.at(-1)).toBe(today[1]);
  });

  it("counts today's teams above each average, by the printed numbers", () => {
    const count = (elo: number) => state.forecast.teams.filter(({ rating }) => eloRounded(rating) > elo).length;
    expect(view.averages.map(({ label, elo }) => `${label} ${elo}`)).toEqual(["Highest-rated team 1692", "Champion 1628", "Playoff team 1569", "Missed the playoffs 1421"]);
    for (const { above, elo } of view.averages) expect(above).toBe(count(elo));
    expect([0, 1, 7].map(aboveToday)).toEqual(["No team above it today", "1 team above it today", "7 teams above it today"]);
  });

  it("keeps every mark inside the axis", () => {
    const [low, high] = view.axis.domain;
    for (const { elo, after } of view.rows) for (const mark of [elo, after ?? elo]) expect(mark > low && mark < high).toBe(true);
    expect(view.axis.ticks).toContain(1500);
  });

  it("writes its sentences from the numbers", () => {
    expect(championLine(view)).toBe("The last 6 champions averaged 1628 at the end of the regular season");
    expect(pastIntro(view)).toContain("since 2020-21,");
    const [, champions, method] = pastNotes(view);
    expect(champions.text).toBe(
      "The highest-rated team at the end of the regular season won 2 of the last 6 titles. The other champions ranked as low as 8th. The biggest rise in the playoffs is the 2025-26 Knicks', from 1591 to 1717.",
    );
    expect(method.text).toContain("Teams within about 60 points");
    const knicks = team(2026, "18");
    expect([eloRounded(knicks.rating), eloRounded(knicks.after)]).toEqual([1591, 1717]);
  });

  it("labels a season by both years", () => {
    expect([2001, 2010, 2017, 2100].map(seasonLabel)).toEqual(["2000-01", "2009-10", "2016-17", "2099-00"]);
  });
});
