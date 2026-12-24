// The day pages' computed words and counts: which game leads, the day's sentence, the tiles and
// the "Game by game" rows (with the market beside finals only), how many tiles stand side by
// side, what moved, and the record's marks. The seal states a reader must see are each asked for.

import { describe, expect, it } from "vitest";
import type { OddsHistoryFile } from "@/lib/season/odds-history";
import type { SeasonGame } from "@/lib/season/types";
import type { DayGame } from "@/lib/view/day";
import { countWord, dayDefinitions, dayNote, lastNight, leadClock, missingLine, overtimeOf, resultsNote, tileClock } from "@/lib/view/day-copy";
import { leadGame } from "@/lib/view/day-lead";
import { dayMoves, modelMoveNote, moveGameText, movesTitle } from "@/lib/view/day-moves";
import { recordBlock, recordMarks } from "@/lib/view/day-record";
import { daySummary } from "@/lib/view/day-summary";
import { detailRow, hasLine, hillShape, kindsInUse, knownSeals, leadBoard, wallColumns, wallTile } from "@/lib/view/day-wall";
import type { AbsenceSide } from "@/lib/view/injuries";
import type { ScoredGame, VersionLedger } from "@/lib/view/record";

const [ATL, BOS, DEN, SAC, LAL, LAC] = ["1", "2", "7", "23", "13", "12"];
const MODEL = "live-2026.27-v2m";
const LINES = Object.fromEntries([ATL, BOS, DEN, SAC, LAL, LAC].map((id) => [id, { wins: 17, losses: 12, rating: 0, rank: 1 }]));

type Over = Partial<Omit<DayGame, "forecast">> & { p?: number | null; seal?: "morning" | "final" | "reissued"; source?: "sealed" | "provisional"; incomplete?: boolean };

/** A game of November 9 with a final seal at 60% for the home side, unless told otherwise. */
function game({ p = 0.6, seal = "final", source = "sealed", incomplete = false, ...over }: Over = {}): DayGame {
  return {
    id: "g1",
    season: 2027,
    kind: "regular",
    tipUtc: "2026-11-10T03:00:00Z",
    etDate: "2026-11-09",
    homeId: BOS,
    awayId: ATL,
    neutral: false,
    status: "scheduled",
    statusDetail: "",
    homeScore: null,
    awayScore: null,
    missed: false,
    beforeRecord: false,
    noFinalSeal: false,
    inGameHomeProbability: null,
    seriesSummary: null,
    market: null,
    projection: null,
    extras: null,
    absences: null,
    sealRows: [],
    forecast:
      p === null
        ? null
        : {
            source,
            homeWinProbability: p,
            expectedMargin: 13 * (p - 0.5) * 4,
            modelVersion: MODEL,
            sealKind: source === "sealed" ? seal : undefined,
            issuedAt: "2026-11-10T02:05:00Z",
            inputsIncomplete: incomplete,
            absencePoints: { home: 0, away: 0 },
          },
    ...over,
  } as unknown as DayGame;
}
const final = (over: Over = {}) => game({ status: "final", statusDetail: "Final", homeScore: 110, awayScore: 100, ...over });
const live = (over: Over = {}) =>
  game({ status: "in-progress", statusDetail: "5:57 - 3rd", homeScore: 70, awayScore: 75, inGameHomeProbability: 0.44, ...over });
const projected = (over: Over = {}) =>
  game({ p: null, projection: { homeWinProbability: 0.7, expectedMargin: 6, withInjuries: true, basis: null } as unknown as DayGame["projection"], ...over });
const at = (hour: number) => `2026-11-10T0${hour}:00:00Z`;
const market = { homeWinProbability: 0.55, provider: "DraftKings" } as DayGame["market"];
const tile = (one: DayGame, kind: "past" | "today" | "future" = "today") => wallTile(one, { lines: LINES, modelVersion: MODEL, kind });
const row = (one: DayGame, kind: "past" | "today" | "future" = "today") => detailRow(one, { lines: LINES, modelVersion: MODEL, kind });
const board = (one: DayGame) => leadBoard(one, { lines: LINES, modelVersion: MODEL });

describe("the game that leads a day", () => {
  it("is the first live game to have tipped, whatever the others do", () => {
    const games = [final({ id: "f", p: 0.95, homeScore: 90 }), live({ id: "l2", tipUtc: at(4) }), live({ id: "l1", tipUtc: at(3) }), game({ id: "s", tipUtc: at(5) })];
    expect(leadGame(games, "today")?.id).toBe("l1");
    // Its estimate moves; the choice does not.
    expect(leadGame(games.map((one) => ({ ...one, inGameHomeProbability: 0.99 })), "today")?.id).toBe("l1");
  });

  it("is the next to tip when nothing is on, and the closer of two that tip together", () => {
    const games = [final({ id: "f" }), game({ id: "b", tipUtc: at(5), p: 0.8 }), game({ id: "a", tipUtc: at(5), p: 0.52 }), game({ id: "c", tipUtc: at(6), p: 0.5 })];
    expect(leadGame(games, "today")?.id).toBe("a");
    expect(leadGame([...games].reverse(), "today")?.id).toBe("a");
  });

  it("does not change its mind when a final seal replaces the morning's", () => {
    const morning = { modelVersion: MODEL, homeWinProbability: 0.52 };
    const a = game({ id: "a", p: 0.8, sealRows: [morning] as never });
    const b = game({ id: "b", p: 0.6, sealRows: [{ ...morning, homeWinProbability: 0.6 }] as never });
    expect(leadGame([a, b], "today")?.id).toBe("a");
  });

  it("is the biggest miss once all are final, and the shakiest favorite when none missed", () => {
    expect(leadGame([final({ id: "a", p: 0.9 }), final({ id: "b", p: 0.3 }), final({ id: "c", p: 0.2 })], "today")?.id).toBe("c");
    expect(leadGame([final({ id: "a", p: 0.9 }), final({ id: "b", p: 0.55 })], "past")?.id).toBe("b");
  });

  it("never is a game without a number or one that is not being played", () => {
    expect(leadGame([live({ p: null, missed: true })], "today")).toBeNull();
    // Nor one that tipped unsealed and still carries its provisional number.
    expect(leadGame([live({ source: "provisional", missed: true })], "today")).toBeNull();
    expect(leadGame([game({ status: "postponed" })], "today")).toBeNull();
    expect(leadGame([], "today")).toBeNull();
    // On a past day a game that never tipped is not next.
    expect(leadGame([game({ id: "s" }), final({ id: "f" })], "past")?.id).toBe("f");
  });
});

describe("the day's sentence", () => {
  const note = (games: DayGame[], kind: "past" | "today" | "future" = "today") => dayNote({ games, kind, etDate: "2026-11-09" });
  const said = (games: DayGame[], kind: "past" | "today" | "future" = "today") => {
    const { lead, rest } = note(games, kind);
    return `${lead} ${rest}`.trim();
  };

  it("counts favorites and names the biggest miss, as drawn", () => {
    const games = [final({ id: "a", homeId: DEN, awayId: SAC, p: 0.85, homeScore: 90 }), final({ id: "b", p: 0.7, homeScore: 90 }), final({ id: "c" }), live({ id: "d" })];
    expect(note(games)).toEqual({
      lead: "Favorites have won 1 of 3.",
      rest: "The biggest miss was Denver, sealed at 85% and beaten by Sacramento.",
    });
    // The same finals with nothing left to play.
    expect(note(games.slice(0, 3)).lead).toBe("Favorites won 1 of 3.");
  });

  it("reads well for one, two and all", () => {
    expect(said([final()])).toBe("The favorite won.");
    expect(said([final(), game({ id: "x" })])).toBe("The first favorite won.");
    expect(said([final({ homeScore: 90 })])).toBe("The favorite lost. Boston was sealed at 60% and beaten by Atlanta.");
    expect(said([final({ homeId: LAL, awayId: LAC, homeScore: 90 })])).toBe("The favorite lost. The Lakers were sealed at 60% and beaten by the Clippers.");
    expect(said([final(), final({ id: "b" })])).toBe("Both favorites won.");
    expect(said([final(), final({ id: "b" }), final({ id: "c" })])).toBe("All three favorites won.");
    expect(note([final({ homeScore: 90 }), final({ id: "b", homeScore: 90 })]).lead).toBe("Both favorites lost.");
    expect(note([1, 2, 3].map((n) => final({ id: String(n), homeScore: 90 }))).lead).toBe("All three favorites lost.");
  });

  it("does not call a favorite where 548 had none", () => {
    expect(said([final({ p: 0.5 })])).toBe("One final. 548 had it even, so there was no favorite.");
    expect(resultsNote(daySummary([final({ p: 0.5 })]))).toBeNull();
    // The record counts the slightest lean, so the day does too.
    expect(resultsNote(daySummary([final({ p: 0.501 })]))).not.toBeNull();
  });

  it("says what a day before its first tip rests on, without claiming that every game is sealed", () => {
    expect(said([game({ seal: "morning" }), game({ id: "b", tipUtc: at(5), seal: "morning" })])).toBe(
      "Two games, from 7:00 PM PST. Sealed this morning. 548 aims to seal each again in the hour before tip.",
    );
    expect(said([game({ seal: "morning" }), game({ id: "b", source: "provisional" })])).toMatch(/One is not sealed yet\.$/);
    expect(said([game({ source: "provisional" })])).toBe("One game, at 7:00 PM PST. Not sealed yet: until the morning run, the numbers are provisional and never scored.");
    expect(said([game()])).toBe("One game, at 7:00 PM PST. Sealed in the hour before tip.");
    expect(said([projected()], "future")).toBe("One game, at 7:00 PM PST. Projections, never scored. 548 aims to seal each game on its day.");
  });

  it("counts the live ones until a favorite is in", () => {
    expect(said([live(), game({ id: "b" }), game({ id: "c" })])).toBe("One game on now. Two still to tip.");
  });

  it("never leaves out a missed or a postponed game", () => {
    expect(said([final(), final({ id: "b", p: null, missed: true })])).toBe("The favorite won. One tipped without a seal and counts as missed.");
    expect(said([live({ p: null, missed: true }), game({ id: "b" })])).toBe("One game on now. One still to tip. One tipped without a seal and counts as missed.");
    // Said once when it is the whole day.
    expect(said([final({ p: null, missed: true })])).toBe("One final. Tipped before a seal, so it counts as missed.");
    expect(said([final(), game({ id: "b", status: "postponed" })])).toBe("The favorite won. One is postponed.");
    expect(said([game({ status: "postponed" })])).toBe("One game, postponed.");
    expect(said([game({ status: "postponed" }), game({ id: "b", status: "canceled" })])).toBe("Two games. One is postponed. One is canceled.");
  });

  it("tells a day before the record and a past game that was not played apart", () => {
    expect(said([final({ p: null, beforeRecord: true }), final({ id: "b", p: null, beforeRecord: true })], "past")).toBe(
      "Two finals. They tipped before the first seal, so they were never in the record.",
    );
    expect(said([game()], "past")).toBe("One game not played.");
  });

  it("points to what is next on a day without games", () => {
    const next = { etDate: "2026-11-11", games: 5, firstTipUtc: "2026-11-11T20:00:00Z" };
    expect(dayNote({ games: [], kind: "today", etDate: "2026-11-09" }, next)).toEqual({ lead: "No games today.", rest: "Five on Wednesday, from 12:00 PM PST." });
    expect(dayNote({ games: [], kind: "today", etDate: "2026-11-09" }, { ...next, etDate: "2026-11-20", games: 1 }).rest).toBe("One on Friday, Nov 20, at 12:00 PM PST.");
    expect(dayNote({ games: [], kind: "past", etDate: "2026-11-09" }).rest).toBe("The schedule has no later games this season.");
  });

  it("repeats the last game day under a link to it", () => {
    const summary = daySummary([final({ homeScore: 90 }), final({ id: "b" })]);
    expect(lastNight(summary, "2026-11-08", "2026-11-09")).toEqual({
      day: "Sunday",
      short: ": favorites won 1 of 2.",
      full: ": favorites won 1 of 2. The biggest miss was Boston, sealed at 60% and beaten by Atlanta.",
    });
    expect(lastNight(daySummary([]), "2026-11-08", "2026-11-09")).toBeNull();
    expect(countWord(0)).toBe("No");
    expect(countWord(16)).toBe("16");
  });
});

describe("clocks", () => {
  it("shortens ESPN's words for the board and for a tile", () => {
    const words = (statusDetail: string) => [leadClock({ statusDetail }), tileClock({ statusDetail })];
    expect(words("5:57 - 3rd")).toEqual(["3rd 5:57", "3rd 5:57"]);
    expect(words("Halftime")).toEqual(["Halftime", "Half"]);
    expect(leadClock({ statusDetail: "" })).toBe("Live");
  });

  it("finds overtime in a final's words only", () => {
    expect(["Final", "Final/OT", "Final/2OT"].map((statusDetail) => overtimeOf({ statusDetail }))).toEqual([null, "OT", "2OT"]);
  });
});

describe("a tile of the wall", () => {
  it("is sealed, live or dashed by what its number is", () => {
    expect(tile(final())).toMatchObject({ kind: "sealed", code: "BOS", percent: 60, draw: "line", status: "Final", strong: false, note: null });
    expect(tile(live())).toMatchObject({ kind: "live", code: "ATL", percent: 56, draw: "line", status: "3rd 5:57", note: "live estimate" });
    expect(tile(game({ seal: "morning" }))).toMatchObject({ kind: "sealed", draw: "hill", status: "7:00 PM", note: "morning seal" });
    expect(tile(game({ source: "provisional" }))).toMatchObject({ kind: "projected", draw: "hill", note: "provisional" });
    expect(tile(projected(), "future")).toMatchObject({ kind: "projected", percent: 70, draw: "hill", note: "projection" });
  });

  it("calls an upset and overtime, and only a final has a loser", () => {
    expect(tile(final({ homeScore: 90, statusDetail: "Final/OT" }))).toMatchObject({ status: "Upset, OT", strong: true, home: { lost: true }, away: { lost: false } });
    expect(tile(live()).home.lost).toBe(false);
  });

  it("always says when a seal is missing, not the last one, or incomplete", () => {
    expect(tile(final({ p: null, missed: true }))).toMatchObject({ code: null, percent: null, none: "No seal", draw: "empty", note: "Missed" });
    expect(tile(final({ noFinalSeal: true, seal: "morning" })).note).toBe("No final seal");
    expect(tile(final({ incomplete: true })).note).toBe("Incomplete inputs");
    // Over the state of a series, which only fills an empty place.
    expect(tile(final({ incomplete: true, seriesSummary: "BOS leads series 2-1" })).note).toBe("Incomplete inputs");
    expect(tile(final({ seriesSummary: "BOS leads series 2-1" })).note).toBe("BOS leads series 2-1");
  });

  it("draws nothing and gives no number for a missed game that tipped with a provisional one", () => {
    const missed = live({ source: "provisional", missed: true, market });
    expect(hasLine(missed)).toBe(false);
    expect(tile(missed)).toMatchObject({ code: null, none: "No seal", draw: "empty", note: "Missed" });
    expect(row(missed)).toMatchObject({ number: "Missed, no seal", home: { percent: null, market: null, out: null } });
  });

  it("does not call a game missed on a copy of the data older than its tip", () => {
    const games = [final({ p: null, missed: true }), final({ id: "b", p: null, beforeRecord: true })];
    const [unknown, before] = knownSeals(games, "2026-11-03T12:00:00Z");
    expect(tile(unknown)).toMatchObject({ none: "Not in this copy", note: null, draw: "empty" });
    expect(row(unknown)).toMatchObject({ number: "Not in this copy", notes: [] });
    expect(tile(before).none).toBe("Not in the record");
    // Written after the tip, the copy knows.
    expect(knownSeals(games, "2026-11-10T03:10:00Z")[0].missed).toBe(true);
  });

  it("does not call a final seal missing, or count the game, on a copy older than its tip", () => {
    const sealRows = [{ modelVersion: MODEL, sealKind: "morning", homeWinProbability: 0.6 }] as never;
    const one = final({ seal: "morning", noFinalSeal: true, sealRows });
    const [unknown] = knownSeals([one], "2026-11-09T12:00:00Z");
    expect(unknown).toMatchObject({ noFinalSeal: false, finalSealUnknown: true });
    expect(tile(unknown)).toMatchObject({ status: "Final", note: null, percent: 60 });
    expect(row(unknown).number).not.toMatch(/No final seal/);
    expect(daySummary([unknown]).decided).toBe(0);
    expect(dayNote({ games: [unknown], kind: "today", etDate: "2026-11-09" }).rest).toMatch(/may be missing from this older copy/);
    // Written after the tip, the copy knows.
    expect(tile(knownSeals([one], "2026-11-10T03:10:00Z")[0]).note).toBe("No final seal");
  });

  it("names a change of model beside a day's moves", () => {
    expect(modelMoveNote({ from: "2026-10-31", to: "2026-11-01" })).toMatch(/model changed that day/);
    expect(modelMoveNote({ from: "2026-12-14", to: "2026-12-15" })).toMatch(/model changed that day/);
    expect(modelMoveNote({ from: "2026-12-20", to: "2026-12-21" })).toBeNull();
  });

  it("keeps the seal and its hill for a game under way whose score did not load", () => {
    expect(tile(live({ homeScore: null, awayScore: null, inGameHomeProbability: null, statusDetail: "" }))).toMatchObject({
      kind: "sealed",
      draw: "hill",
      status: "Live",
      note: "sealed",
      home: { score: null, record: "17–12" },
    });
  });

  it("says so too where an earlier version's final seal is missing", () => {
    // December 7: sealed by v2, which also seals twice; the slate's own flag speaks for the published model only.
    const v2 = "live-2026.27-v2";
    const one = final({ sealRows: [{ modelVersion: v2, sealKind: "morning", homeWinProbability: 0.6 }] as never });
    const lost = { ...one, forecast: { ...one.forecast!, modelVersion: v2, sealKind: "morning" as const } };
    expect(tile(lost, "past").note).toBe("No final seal");
    expect(row(lost, "past")).toMatchObject({ number: "No final seal", notes: ["Scored on the morning seal"] });
    expect(board(lost)).toMatchObject({ caption: "sealed by v2, won", sub: "No final seal" });
    const whole = { ...lost, forecast: { ...lost.forecast, sealKind: "final" as const } };
    expect(tile(whole, "past").note).toBeNull();
    expect(row(whole, "past").number).toBe("Sealed 6:05 PM by v2");
  });

  it("keeps the seal of a postponed game and gives a game before the record none", () => {
    expect(tile(game({ status: "postponed", seal: "morning" }))).toMatchObject({ status: "Postponed", code: "BOS", percent: 60, draw: "hill" });
    expect(tile(final({ p: null, beforeRecord: true }), "past")).toMatchObject({ none: "Not in the record", draw: "empty", note: null });
    expect(tile(game({ p: null }), "past")).toMatchObject({ status: "Not played", none: "No number yet" });
  });

  it("reads as one sentence", () => {
    expect(tile(final()).label).toBe("Hawks at Celtics, 100 to 110. Final. 548 sealed: BOS 60%");
    expect(tile(final({ noFinalSeal: true, seal: "morning" })).label).toMatch(/No final seal$/);
    expect(tile(final({ p: null, missed: true })).label).toBe("Hawks at Celtics, 100 to 110. Final. No seal");
  });

  it("names in the key only the kinds in use", () => {
    expect(kindsInUse([tile(final()), tile(final({ p: null, missed: true }))])).toEqual(["sealed"]);
    expect(kindsInUse([tile(live()), tile(projected(), "future")])).toEqual(["live", "projected"]);
    expect(kindsInUse([tile(final({ p: null, missed: true }))])).toEqual([]);
  });
});

describe("tiles side by side", () => {
  it("leaves the fullest last row, five across as drawn", () => {
    expect(wallColumns(10)).toEqual({ wide: 5, laptop: 4, tablet: 2 });
    expect(wallColumns(15)).toEqual({ wide: 5, laptop: 4, tablet: 3 });
    expect(wallColumns(4).wide).toBe(4);
    expect(wallColumns(6).wide).toBe(3);
    expect([1, 2, 3].map((count) => wallColumns(count).wide)).toEqual([1, 2, 3]);
  });

  it("never leaves a tile alone in a row on a desktop, and stays within five", () => {
    for (let count = 2; count <= 15; count += 1) {
      const { wide, laptop, tablet } = wallColumns(count);
      expect(wide).toBeLessThanOrEqual(5);
      expect(laptop).toBeLessThanOrEqual(4);
      expect(tablet).toBeLessThanOrEqual(3);
      expect(count % wide).not.toBe(1);
    }
  });
});

describe("the big matchup", () => {
  it("has no board for a game without a number", () => {
    expect(board(final({ p: null, missed: true }))).toBeNull();
  });

  it("puts the seal beside a live estimate, with its own favorite", () => {
    expect(board(live())).toMatchObject({
      kind: "live",
      code: "ATL",
      percent: 56,
      caption: "live estimate",
      headline: "3rd 5:57",
      seal: { kind: "sealed", code: "BOS", percent: 60, words: "Sealed before tip" },
    });
    expect(board(live({ noFinalSeal: true, seal: "morning" }))?.seal?.words).toBe("Morning seal");
    expect(board(live({ incomplete: true }))?.seal?.words).toBe("Incomplete inputs");
    // A provisional number is never dressed as a seal.
    expect(board(live({ source: "provisional" }))?.seal).toMatchObject({ kind: "projected", words: "Provisional" });
  });

  it("says how a final went and what was wrong with its seal", () => {
    expect(board(final({ homeScore: 90, statusDetail: "Final/OT" }))).toMatchObject({ caption: "sealed, lost", headline: "Final, OT", sub: "Mon, Nov 9, 7:00 PM PST", seal: null });
    expect(board(final({ incomplete: true }))?.sub).toBe("Incomplete inputs");
    expect(board(game({ seal: "morning" }))).toMatchObject({ caption: "morning seal", headline: "7:00 PM PST", sub: "Sealed 6:05 PM" });
    expect(board(projected())).toMatchObject({ kind: "projected", caption: "projection" });
  });

  it("draws the bell of the shown number", () => {
    expect(hillShape(game({ p: null }))).toBeNull();
    expect(hillShape(projected())?.expectedMargin).toBe(6);
  });
});

describe("game by game", () => {
  it("shows the market beside a scored final only", () => {
    expect(row(final({ market }))).toMatchObject({ home: { market: 55 }, away: { market: 45 } });
    for (const one of [live({ market }), game({ market }), game({ market, source: "provisional" }), projected({ market }), final({ market, p: null, missed: true })]) {
      expect(row(one).home.market).toBeNull();
      expect(row(one).away.market).toBeNull();
    }
  });

  it("keeps the seal, not the live estimate, in the 548 column", () => {
    expect(row(live())).toMatchObject({ home: { percent: 60 }, away: { percent: 40 } });
  });

  it("says when, where and which seal", () => {
    const extras = { venue: "TD Garden", city: "Boston, MA", broadcast: "NBCSN" } as DayGame["extras"];
    expect(row(game({ extras }))).toMatchObject({ status: "7:00 PM PST", when: "NBCSN", where: "TD Garden, Boston, MA", number: "Sealed 6:05 PM" });
    expect(row(final({ extras, statusDetail: "Final/2OT", homeScore: 90 }))).toMatchObject({ status: "Final, 2OT", when: "7:00 PM PST" });
    expect(row(game({ status: "postponed", extras })).when).toBe("was 7:00 PM PST");
    expect(row(final({ p: null, missed: true }))).toMatchObject({ number: "Missed, no seal", notes: ["Counted as missed. Never backfilled."] });
    expect(row(projected(), "future").number).toBe("Projection");
    expect(row(game({ source: "provisional" })).number).toBe("Provisional");
  });

  const absence = (over: Partial<AbsenceSide>): AbsenceSide =>
    ({ teamId: BOS, points: 0, filing: "filed", players: [], groups: [], others: null, ...over }) as AbsenceSide;
  const player = (name: string, status: string | null, points: number | null) => ({ name, status, points, athleteId: null }) as unknown as AbsenceSide["players"][number];

  it("counts a side's points, and tells none listed from none filed", () => {
    const away = absence({ teamId: ATL, points: 0.03, filing: "unfiled-nobody" });
    const home = absence({ points: 3.2, players: [player("Jayson Tatum", "O", 3.2)] });
    expect(row(game({ absences: { away, home } }))).toMatchObject({ away: { out: 0, unfiled: true, names: null }, home: { out: 3.2, unfiled: false } });
    expect(row(game()).home.out).toBeNull();
  });

  it("names who a side is without, never calling it healthy", () => {
    const line = (...players: AbsenceSide["players"]) => missingLine(absence({ players }));
    expect(line(player("Jayson Tatum", "O", 3), player("Derrick White", "D", 1), player("Al Horford", "O", 0.5))).toBe("BOS without Tatum, White (doubtful)");
    expect(line(player("Jayson Tatum", "Q", 3), player("Al Horford", "O", 0.1))).toBe("BOS without Horford");
    expect(line(player("Jayson Tatum", "Q", 3))).toBe("BOS: Tatum questionable");
    expect(line(player("Jayson Tatum", "P", 1))).toBe("BOS: nobody listed out");
    expect(line()).toBe("BOS: nobody listed out");
  });
});

describe("how to read these games", () => {
  it("explains the marks in use and no others", () => {
    const none = { line: false, hill: false, market: null, out: false, moved: false, lead: false };
    expect(dayDefinitions(none).map(({ term }) => term)).toEqual(["Tile"]);
    const all = dayDefinitions({ line: true, hill: true, market: "DraftKings", out: true, moved: true, lead: true });
    expect(all.map(({ term }) => term)).toEqual(["Field", "Hill", "Tile", "Market", "Out", "Moved", "The game at the top"]);
    // The caveat a curve drawn afterwards must carry (docs/claims-ledger.md).
    expect(all[0].text).toContain("It was not a forecast issued during the game, it is never scored");
    expect(all[3].text).toContain("Beside finals only");
  });
});

describe("what moved", () => {
  const ids = ["1", "2", "3"];
  const history = (rows: number[][]): OddsHistoryFile =>
    ({ version: 1, season: 2027, seasonLabel: "2026-27", teamIds: ids, dates: rows.map((_, day) => `2026-11-0${day + 5}`), makePlayoffs: rows }) as unknown as OddsHistoryFile;
  const played = (over: Partial<SeasonGame>): SeasonGame =>
    ({ id: "m", etDate: "2026-11-07", tipUtc: "2026-11-08T01:00:00Z", homeId: "1", awayId: "2", status: "final", homeScore: 110, awayScore: 100, ...over }) as SeasonGame;
  const rows = [[0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.53, 0.4, 0.5299]];

  it("keeps moves of three points and up, risers first, each beside its own game", () => {
    const moved = dayMoves(history(rows), [played({})])!;
    expect(moved).toMatchObject({ from: "2026-11-06", to: "2026-11-07", open: true });
    expect(moved.moves.map(({ teamId, change }) => [teamId, change])).toEqual([["1", 0.03], ["2", -0.1]]);
    expect(moved.moves.map(moveGameText)).toEqual(["beat the Celtics 110–100", "lost to the Hawks 110–100"]);
    expect(movesTitle(moved, "2026-11-07")).toBe("Moved since Friday");
  });

  it("shows the last slate until tonight's has a final, and a past day's own", () => {
    const early = dayMoves(history(rows), [played({ status: "scheduled", homeScore: null, awayScore: null })])!;
    expect(early).toMatchObject({ from: "2026-11-05", to: "2026-11-06", open: false, moves: [] });
    expect(movesTitle(early, "2026-11-07")).toBe("Moved on Friday");
    const past = dayMoves(history(rows), [], "2026-11-07")!;
    expect(past).toMatchObject({ to: "2026-11-07", open: false });
    expect(movesTitle(past, "2026-12-20")).toBe("Moved on Nov 7");
    expect(moveGameText(past.moves[0])).toBe("did not play");
  });

  it("does not say a team sat out while its game is on", () => {
    const moved = dayMoves(history(rows), [played({ homeId: "3", awayId: "9" }), played({ id: "n", status: "in-progress" })])!;
    expect(moveGameText(moved.moves[0])).toBe("game not over yet");
  });

  it("is null for a day the history does not hold", () => {
    expect(dayMoves(null, [])).toBeNull();
    expect(dayMoves(history(rows.slice(0, 1)), [])).toBeNull();
    expect(dayMoves(history(rows), [], "2026-11-05")).toBeNull();
    expect(dayMoves(history(rows), [], "2026-10-25")).toBeNull();
  });
});

describe("the track record", () => {
  const scored = (p: number, homeWon: boolean, tipUtc: string): ScoredGame => ({ seal: { homeWinProbability: p, tipUtc }, homeWon }) as unknown as ScoredGame;
  const ledger = (games: ScoredGame[]): VersionLedger => ({ scored: games, missed: [], pending: [] });
  const count = (path: string) => path.split("M").length - 1;
  const games = [scored(0.7, false, at(5)), scored(0.5, true, at(4)), scored(0.6, true, at(3))];

  it("draws one mark a game to 500, first game first", () => {
    const marks = recordMarks(ledger(games));
    expect([marks.won, marks.even, marks.lost, marks.next].map(count)).toEqual([1, 1, 1, 497]);
    expect(marks.rows).toBe(20);
    // `scored` is latest first: the first mark is the first game played.
    expect(marks.won.startsWith("M0 0")).toBe(true);
    expect(recordMarks(ledger(Array.from({ length: 501 }, () => games[0]))).rows).toBe(21);
  });

  it("always carries the small-sample label below 500 and the misses", () => {
    const record = { missed: 0, noFinalSeal: 0, incomplete: 0 };
    expect(recordBlock(ledger(games), record)).toMatchObject({
      won: 1,
      decided: 2,
      expected: 1,
      label: "Small sample.",
      note: "3 of 500 games scored, none missed, 1 even.",
    });
    expect(recordBlock(ledger(games), { missed: 2, noFinalSeal: 1, incomplete: 1 })?.note).toBe(
      "3 of 500 games scored, 2 missed, 1 without a final seal, 1 with incomplete inputs, 1 even.",
    );
    const many = Array.from({ length: 500 }, () => games[2]);
    expect(recordBlock(ledger(many), record)).toMatchObject({ label: null, note: "500 games scored, none missed." });
    expect(recordBlock(ledger([]), record)).toBeNull();
  });
});
