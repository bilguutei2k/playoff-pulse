import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { upgradeLiveState } from "@/lib/season/state-schema";
import type { TeamPlayer, TeamPlayersFile } from "@/lib/season/player-stats";
import type { TeamInjuryList, TeamInjuryRow } from "@/lib/season/projections";
import type { LiveState, SeasonGame, SeriesForecast } from "@/lib/season/types";
import type { PlayerTableRow } from "@/lib/view/players";
import { teamSchedule, type TeamGameRow } from "@/lib/view/team";
import {
  attendance,
  attendanceHead,
  attendanceText,
  favoriteOf,
  forecastColor,
  gameLine,
  gameNote,
  gamesAround,
  monthText,
  rosterMarks,
  scheduleMonths,
  seasonCounts,
  seasonGameText,
  seasonPicture,
  teamSeries,
  withScoreboard,
} from "@/lib/view/team-season";

// The Warriors ("9", GSW) at home to the Celtics ("2", BOS) unless a test says otherwise.
const TEAM = "9";
const MODEL = "live-2026.27-v2m";

type Extra = {
  home?: boolean;
  opponentId?: string;
  score?: [number, number];
  chance?: number;
  margin?: number;
  source?: "sealed" | "projection";
  model?: string;
  missed?: boolean;
  seal?: Partial<NonNullable<TeamGameRow["forecast"]>>;
  game?: Partial<SeasonGame>;
};

/** One game on `etDate`; `score` is this team's first. */
function row(etDate: string, extra: Extra = {}): TeamGameRow {
  const { home = true, opponentId = "2", score, chance, source = "projection" } = extra;
  const game: SeasonGame = {
    id: `${etDate}-${opponentId}`, season: 2027, kind: "regular", tipUtc: `${etDate}T23:30Z`, etDate,
    homeId: home ? TEAM : opponentId, awayId: home ? opponentId : TEAM, neutral: false,
    status: score ? "final" : "scheduled",
    homeScore: score ? score[home ? 0 : 1] : null, awayScore: score ? score[home ? 1 : 0] : null,
    ...extra.game,
  };
  return {
    game, opponentId, home,
    result: score ? { won: score[0] > score[1], teamScore: score[0], opponentScore: score[1] } : null,
    forecast: chance === undefined ? null : {
      probability: chance, expectedMargin: extra.margin ?? (chance - 0.5) * 30, source,
      modelVersion: source === "sealed" ? (extra.model ?? MODEL) : null, sealKind: null, withInjuries: false, absence: null, noFinalSeal: false, inputsIncomplete: false, ...extra.seal,
    },
    missed: extra.missed ?? false,
  };
}

describe("the season as bars", () => {
  const schedule = [
    row("2026-11-04", { score: [120, 105], chance: 0.6, source: "sealed" }),
    row("2026-11-01", { score: [90, 128], opponentId: "24", home: false }),
    row("2026-12-15", { score: [100, 110], opponentId: "18", game: { kind: "cup-final", neutral: true } }),
    row("2026-12-20", { score: [101, 100] }),
    row("2026-12-22", { chance: 0.7, margin: 5.7 }),
    row("2026-12-24", { chance: 0.4, margin: -2.85 }),
    row("2026-12-26", { game: { status: "postponed" } }),
  ];
  const picture = seasonPicture(schedule);

  it("draws regular-season games only, in tip order, up for a win or an expected win", () => {
    expect(picture.bars.map((bar) => bar.state)).toEqual(["lost", "won", "won", "projected", "projected", "open"]);
    expect(picture.bars.map((bar) => bar.up)).toEqual([false, true, true, true, false, true]);
    expect(picture.counts).toEqual({ total: 6, played: 3, live: 0, left: 3 });
  });

  it("sizes every bar on one scale: the biggest margin, and never less than 30", () => {
    expect(picture.bars[0].size).toBe(1);
    expect(picture.bars[1].size).toBeCloseTo(15 / 38, 3);
    expect(picture.bars[3].size).toBeCloseTo(5.7 / 38, 3);
    expect(picture.bars[5].size).toBe(0);
    expect(seasonPicture([row("2026-11-04", { score: [103, 100] })]).bars[0].size).toBe(0.1);
  });

  it("names the biggest win and the biggest loss, and neither before there is one", () => {
    expect(picture.best).toMatchObject({ text: "Won by 15", against: "vs BOS", at: 1.5 / 6 });
    expect(picture.worst).toMatchObject({ text: "Lost by 38", against: "at SAS", at: 0.5 / 6 });
    const ahead = seasonPicture([row("2026-12-22", { chance: 0.7 })]);
    expect([ahead.best, ahead.worst]).toEqual([null, null]);
    expect(seasonPicture([])).toMatchObject({ bars: [], best: null, worst: null, months: [], counts: { total: 0 } });
  });

  it("clears a label of the tallest bar beside it, on its own side only", () => {
    const wins = seasonPicture([
      row("2026-11-01", { score: [130, 100] }),
      row("2026-11-03", { score: [128, 100] }),
      row("2026-11-05", { score: [100, 160] }),
    ]);
    // A 30 beside a 28: the label of the best win stands over the 30, not over the loss.
    expect(wins.best!.clear.wide).toBe(0.5);
    expect(wins.worst!.clear.wide).toBe(1);
  });

  it("names a month at its first game, and leaves out a name with no room", () => {
    expect(picture.months.map((month) => month.name)).toEqual(["Nov", "Dec"]);
    const long = seasonPicture([
      row("2026-10-31", { chance: 0.5 }),
      ...Array.from({ length: 30 }, (_, i) => row(`2026-11-${String(i + 1).padStart(2, "0")}`, { chance: 0.5 })),
    ]);
    expect(long.months).toMatchObject([{ name: "Oct", at: 0, room: "never" }, { name: "Nov", room: "always" }]);
  });

  it("counts in words, without a part that is nothing", () => {
    expect(seasonCounts({ total: 82, played: 28, live: 0, left: 54 })).toBe("28 played, 54 to play");
    expect(seasonCounts({ total: 82, played: 28, live: 1, left: 53 })).toBe("28 played, 1 on now, 53 to play");
    expect(seasonCounts({ total: 82, played: 82, live: 0, left: 0 })).toBe("82 played");
    expect(seasonCounts({ total: 82, played: 0, live: 0, left: 82 })).toBe("82 to play");
    expect(seasonCounts({ total: 80, played: 8, live: 0, left: 72 })).toBe("8 played, 72 to play, 2 not scheduled yet");
    expect(seasonCounts({ total: 80, played: 80, live: 0, left: 0 })).toBe("80 played");
    expect(seasonCounts({ total: 0, played: 0, live: 0, left: 0 })).toBe("No games yet");
  });

  it("says one game in words, a projection as one", () => {
    expect(seasonGameText(schedule[0])).toBe("Wed, Nov 4 vs Celtics, won 120–105, 548 gave them 60%");
    expect(seasonGameText(schedule[1])).toBe("Sun, Nov 1 at Spurs, lost 90–128");
    expect(seasonGameText(row("2026-11-04", { score: [101, 100], missed: true }))).toBe("Wed, Nov 4 vs Celtics, won 101–100, no forecast was sealed");
    expect(seasonGameText(schedule[4])).toBe("Tue, Dec 22 vs Celtics, projected 70%, margin +5.7");
    expect(seasonGameText(schedule[6])).toBe("Sat, Dec 26 vs Celtics, postponed");
    expect(seasonGameText(row("2026-12-22", { chance: 0.7, source: "sealed" }))).toBe("Tue, Dec 22 vs Celtics, 548 gives them 70%, sealed");
    expect(seasonGameText(row("2027-01-10", { chance: 0.5, game: { neutral: true } }))).toContain("vs Celtics on a neutral court, projected 50%");
  });

  it("turns a near-black team's forecast gray, and no other", () => {
    expect(forecastColor("#111111")).toBe("#777d84");
    expect(forecastColor("#1d428a")).toBe("#1d428a");
  });
});

describe("a game's margin on both teams' pages", () => {
  const live = path.join(process.cwd(), "data/live");
  const state = upgradeLiveState(JSON.parse(fs.readFileSync(path.join(live, "state.json"), "utf8"))) as LiveState;
  const games = JSON.parse(fs.readFileSync(path.join(live, "games", `${state.season}.json`), "utf8")) as SeasonGame[];

  it("is one number seen from two sides, and agrees with the chance beside it", () => {
    const seen = new Map<string, number>();
    for (const teamId of new Set(games.map((game) => game.homeId))) {
      for (const { game, forecast } of teamSchedule({ state, games, ledger: [], teamId })) {
        if (!forecast) continue;
        if (Math.abs(forecast.probability - 0.5) > 0.005) expect(Math.sign(forecast.expectedMargin)).toBe(Math.sign(forecast.probability - 0.5));
        const other = seen.get(game.id);
        if (other === undefined) seen.set(game.id, forecast.expectedMargin);
        else expect(forecast.expectedMargin).toBeCloseTo(-other, 6);
      }
    }
    expect(seen.size).toBeGreaterThan(500);
  });
});

describe("last and next", () => {
  const past = ["2026-12-01", "2026-12-03", "2026-12-05", "2026-12-07", "2026-12-09", "2026-12-11", "2026-12-13"].map((day) => row(day, { score: [100, 90] }));
  const next = ["2026-12-22", "2026-12-24", "2026-12-26", "2026-12-28", "2026-12-30", "2027-01-01", "2027-01-03"].map((day) => row(day, { chance: 0.6 }));
  const days = (rows: TeamGameRow[]) => rows.map((item) => item.game.etDate.slice(5));

  it("takes three of each, in order", () => {
    expect(days(gamesAround([...next, ...past]))).toEqual(["12-09", "12-11", "12-13", "12-22", "12-24", "12-26"]);
  });
  it("fills in from the other side at the season's two ends", () => {
    expect(days(gamesAround(next))).toEqual(["12-22", "12-24", "12-26", "12-28", "12-30", "01-01"]);
    expect(days(gamesAround([...past, next[0]]))).toEqual(["12-05", "12-07", "12-09", "12-11", "12-13", "12-22"]);
    expect(days(gamesAround([past[0], ...next]))).toHaveLength(6);
    expect(gamesAround([])).toEqual([]);
  });
  it("leaves a postponed game out until it has a date", () => {
    expect(days(gamesAround([row("2026-12-21", { game: { status: "postponed" } }), ...next]))[0]).toBe("12-22");
  });
});

describe("a game as a row", () => {
  it("prints the favorite's number, sealed or projected", () => {
    expect(gameLine(row("2026-12-20", { score: [116, 101], chance: 0.7, source: "sealed" }), TEAM, MODEL)).toMatchObject({
      day: "Dec 20", state: "won", text: "Won 116–101", number: { kind: "sealed", code: "GSW", percent: 70 }, none: null, seal: [],
    });
    expect(gameLine(row("2026-12-22", { chance: 0.47 }), TEAM, MODEL)).toMatchObject({
      state: "ahead", text: "3:30 PM PST", number: { kind: "projected", code: "BOS", percent: 53 },
    });
    expect(favoriteOf(TEAM, "2", 0.5, "projected")).toEqual({ kind: "projected", code: "Even", percent: 50 });
  });
  it("names the earlier model that sealed it, and what is wrong with a seal", () => {
    const seal = (extra: Extra) => gameLine(row("2026-11-02", { score: [99, 100], chance: 0.6, source: "sealed", ...extra }), TEAM, MODEL).seal;
    expect(seal({ model: "live-2026.27-v1" })).toEqual(["sealed by v1"]);
    expect(seal({ model: "live-2026.27-v2", seal: { noFinalSeal: true } })).toEqual(["sealed by v2", "no final seal"]);
    const later = (extra: Extra) => gameLine(row("2026-12-16", { score: [99, 100], chance: 0.6, source: "sealed", ...extra }), TEAM, MODEL).seal;
    expect(later({ seal: { inputsIncomplete: true } })).toEqual(["incomplete inputs"]);
    // The published model's own seals from before it was published.
    expect(gameLine(row("2026-12-13", { score: [99, 100], chance: 0.6, source: "sealed" }), TEAM, MODEL).seal).toEqual(["sealed in testing"]);
    expect(gameLine(row("2026-12-22", { chance: 0.6 }), TEAM, MODEL).seal).toEqual([]);
  });
  it("says why a played game has no number", () => {
    expect(gameLine(row("2026-10-22", { score: [99, 100] }), TEAM, MODEL)).toMatchObject({ number: null, none: "Not in record" });
    expect(gameLine(row("2026-11-22", { score: [99, 100], missed: true }), TEAM, MODEL)).toMatchObject({ number: null, none: "Missed" });
    expect(gameLine(row("2026-12-22", { game: { status: "postponed" } }), TEAM, MODEL)).toMatchObject({ text: "Postponed", none: null });
  });
  it("shows a game on now with the scoreboard's clock and the live estimate, else its seal", () => {
    const on = row("2026-12-21", { chance: 0.6, source: "sealed", game: { status: "in-progress" } });
    const live = { gameId: on.game.id, teamScore: 70, opponentScore: 66, clock: "3rd 5:57", probability: 0.774 };
    expect(gameLine(on, TEAM, MODEL, live)).toMatchObject({ day: "Today", state: "live", text: "3rd 5:57, 70–66", number: { kind: "live", code: "GSW", percent: 77 }, seal: [] });
    expect(gameLine(on, TEAM, MODEL, { ...live, probability: null }).number).toMatchObject({ kind: "sealed", percent: 60 });
    expect(gameLine(on, TEAM, MODEL).text).toBe("On now");
  });
  it("notes the games that are not like the others", () => {
    const note = (game: Partial<SeasonGame>) => gameNote(row("2026-12-15", { game }).game);
    expect(note({})).toBeNull();
    expect(note({ neutral: true })).toBe("Neutral court");
    expect(note({ kind: "cup-final", neutral: true })).toBe("NBA Cup final, not in the standings");
    expect(note({ kind: "play-in" })).toBe("Play-in");
    expect(note({ kind: "play-in", playIn: "7v8" })).toBe("Play-in, 7th against 8th");
    expect(note({ kind: "playoff" })).toBe("Playoffs");
    expect(note({ kind: "playoff", round: "finals" })).toBe("NBA Finals");
  });
});

describe("the scoreboard over the schedule", () => {
  const stored = row("2026-12-21", { home: false, chance: 0.6, source: "sealed" });
  const board = { id: stored.game.id, status: "in-progress" as const, statusDetail: "5:57 - 3rd Quarter", homeScore: 66, awayScore: 70, inGameHomeProbability: 0.23 };

  it("puts a started game on, for this team's side", () => {
    const { schedule, live } = withScoreboard([stored], [board]);
    expect(schedule[0].game.status).toBe("in-progress");
    expect(live).toMatchObject({ teamScore: 70, opponentScore: 66, clock: "3rd 5:57" });
    expect(live!.probability).toBeCloseTo(0.77);
    expect(stored.game.status).toBe("scheduled");
  });
  it("gives an ended game its result before the store has it, and leaves the rest alone", () => {
    const { schedule, live } = withScoreboard([stored], [{ ...board, status: "final", homeScore: 99, awayScore: 104 }]);
    expect(live).toBeNull();
    expect(schedule[0].result).toEqual({ won: true, teamScore: 104, opponentScore: 99 });
    const before = { ...board, status: "scheduled" as const, homeScore: null, awayScore: null };
    expect(withScoreboard([stored], [before]).schedule[0]).toBe(stored);
    expect(withScoreboard([stored], [])).toEqual({ schedule: [stored], live: null });
  });
});

describe("the schedule by month", () => {
  it("counts the standings' games, and opens the month of the next game", () => {
    const months = scheduleMonths([
      row("2026-11-30", { score: [100, 90] }),
      row("2026-12-01", { score: [90, 100] }),
      row("2026-12-15", { score: [100, 90], game: { kind: "cup-final" } }),
      row("2026-12-22", { chance: 0.5 }),
      row("2027-01-02", { chance: 0.5 }),
    ]);
    expect(months.map((month) => [month.name, monthText(month), month.current])).toEqual([
      ["November 2026", "1–0", false],
      ["December 2026", "0–1, 1 to play", true],
      ["January 2027", "1 game", false],
    ]);
  });
  it("opens the last month once the season is over, and prints playoffs without a record", () => {
    const months = scheduleMonths([row("2027-04-10", { score: [100, 90] }), row("2027-05-01", { score: [100, 90], game: { kind: "playoff" } })]);
    expect(months.map((month) => month.current)).toEqual([false, true]);
    expect(monthText(months[1])).toBe("1 played");
    expect(scheduleMonths([])).toEqual([]);
  });
});

describe("playoff series", () => {
  const series = (extra: Partial<SeriesForecast>): SeriesForecast => ({
    id: "s", round: "first-round", conference: "West", homeCourtId: TEAM, otherId: "7", homeCourtWins: 0, otherWins: 0, homeCourtSeriesProbability: 0.61, ...extra,
  });
  const text = (extra: Partial<SeriesForecast>) => teamSeries([series(extra)], TEAM).map((line) => `${line.text}: ${line.result}`);

  it("says where it stands from this team's side", () => {
    expect(text({})).toEqual(["First round against the Nuggets, not started: 61% to win it"]);
    expect(text({ homeCourtWins: 2, otherWins: 2 })).toEqual(["First round against the Nuggets, tied 2–2: 61% to win it"]);
    expect(text({ homeCourtWins: 1, otherWins: 2 })).toEqual(["First round against the Nuggets, trail 2–1: 61% to win it"]);
    expect(text({ homeCourtId: "7", otherId: TEAM, homeCourtWins: 1, otherWins: 3 })).toEqual(["First round against the Nuggets, lead 3–1: 39% to win it"]);
  });
  it("ends with the result, first round first, and leaves out other teams' series", () => {
    const lines = teamSeries(
      [
        series({ id: "b", round: "conference-semifinal", homeCourtId: "25", otherId: TEAM, homeCourtWins: 4, otherWins: 1, homeCourtSeriesProbability: 1 }),
        series({ id: "x", homeCourtId: "2", otherId: "18" }),
        series({ id: "a", homeCourtWins: 4, otherWins: 2, homeCourtSeriesProbability: 1 }),
      ],
      TEAM,
    );
    expect(lines.map((line) => [line.id, line.result])).toEqual([["a", "Won"], ["b", "Lost"]]);
    expect(lines[0].text).toBe("First round against the Nuggets, 4–2");
  });
});

describe("who has played", () => {
  const games = ["g1", "g2", "g3"].map((gameId, index) => ({
    gameId, etDate: `2026-11-0${index + 1}`, opponentId: "2", home: true, teamScore: 100, opponentScore: 90,
  }));
  const player = (athleteId: string, log: Array<[string, boolean]>, injured: string[] = []) =>
    ({
      athleteId, name: `Player ${athleteId}`, position: "G",
      log: log.map(([gameId, played]) => ({ gameId, played })),
      injuries: injured.map((gameId) => ({ gameId })),
    }) as unknown as TeamPlayer;
  const table = (athleteId: string, minutes: number | null, nowWith: string | null = null) =>
    ({ athleteId, name: `Player ${athleteId}`, position: "G", nowWith, perGame: minutes === null ? null : { minutes, points: 1, rebounds: 1, assists: 1 } }) as unknown as PlayerTableRow;
  const listed = (athleteId: string | null, extra: Partial<TeamInjuryRow>): TeamInjuryRow => ({
    athleteId, name: athleteId ? `Player ${athleteId}` : "Surname, Name", source: "report", status: "O", reason: null, gamesMissed: 0, points: 0, ...extra,
  });

  it("tells a game played, one he sat out, and one nothing lists him for", () => {
    const marks = attendance(player("1", [["g1", true], ["g2", false]]), games);
    expect(marks).toEqual(["played", "out", "unlisted"]);
    expect(attendance(player("1", [["g1", true]], ["g3"]), games)).toEqual(["played", "unlisted", "out"]);
    expect(attendanceText(marks)).toBe("Played 1 of 3 games, not listed for 1");
    expect(attendanceText(["played"])).toBe("Played 1 of 1 game");
    expect(attendanceText([])).toBe("Played 0 of 0 games");
  });

  it("heads the marks with the games in them", () => {
    const of = (...kinds: SeasonGame["kind"][]) =>
      attendanceHead(games.slice(0, kinds.length), kinds.map((kind, index) => row(games[index].etDate, { game: { id: games[index].gameId, kind } })));
    expect(of("regular")).toBe("1 game");
    expect(of("regular", "regular")).toBe("2 games");
    expect(of("regular", "cup-final")).toBe("2 games, Cup final included");
    expect(of("cup-final", "play-in", "playoff")).toBe("3 games, Cup final, play-in and playoffs included");
  });

  it("orders by minutes, then the injured who never played by cost, then those who left", () => {
    const file = { games, players: [player("1", [["g1", true]]), player("2", [["g1", true]]), player("3", [["g1", true]])] } as unknown as TeamPlayersFile;
    const list = {
      rows: [
        listed("2", { status: "Q", points: 0.6 }),
        listed("8", { points: 1.1 }),
        listed("9", { points: 3, source: "earlier-report" }),
        listed(null, { status: null, source: "box-score", gamesMissed: 4 }),
        listed("3", { points: 2 }),
      ],
    } as unknown as TeamInjuryList;
    const rows = rosterMarks({ file, roster: [table("3", 34, "CHI"), table("1", 20), table("2", 30)], list });
    expect(rows.map((item) => item.name)).toEqual(["Player 2", "Player 1", "Player 9", "Player 8", "Name Surname", "Player 3"]);
    expect(rows.map((item) => item.status)).toEqual(["Questionable", null, "Out", "Out", "Missed last 4", "Now with CHI"]);
    expect(rows.map((item) => item.strong)).toEqual([false, false, true, true, false, false]);
    expect(rows[2].earlier).toBe(true);
    // Points of a player who left are his new team's, never this one's.
    expect(rows.at(-1)!.points).toBe(0);
  });

  it("works without a list and says a season is over for a player not expected back", () => {
    const file = { games, players: [player("1", [["g1", true]])] } as unknown as TeamPlayersFile;
    expect(rosterMarks({ file, roster: [table("1", 20)], list: null })).toHaveLength(1);
    const list = { rows: [listed("1", { notExpectedBack: { since: "2026-12-01", label: "Season-ending surgery" }, status: null })] } as unknown as TeamInjuryList;
    expect(rosterMarks({ file, roster: [table("1", 20)], list })[0]).toMatchObject({ status: "Not expected back", strong: true });
  });
});
