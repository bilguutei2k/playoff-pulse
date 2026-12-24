// The game page's scoreboard: whose number the tile is and what kind, the clock or tip beside it,
// the words for every rare state, the lines under it, and the records on the day of the game.
// States no real game has shown yet (playoffs, play-in, canceled) are only covered here.

import { describe, expect, it } from "vitest";
import type { SeasonGame, SealRow } from "@/lib/season/types";
import type { DayGame } from "@/lib/view/day";
import { chartPair } from "@/lib/view/charts/team";
import { knownSeals } from "@/lib/view/day-wall";
import { boardAt, favoriteOf, favoriteText, gameBoard, gameFacts, lacksFinalSeal, noForecastText, placeLine, recordsAt, scoreMissing, withoutUnsealed } from "@/lib/view/game-board";

const [ATL, BOS, DEN] = ["1", "2", "7"];
const V2M = "live-2026.27-v2m";
const V2 = "live-2026.27-v2";
const V1 = "live-2026.27-v1";
const TIP = "2026-12-17T03:00:00Z"; // Wed, Dec 16, 7:00 PM PST

type Kind = "morning" | "reissued" | "final";
type Over = Partial<Omit<DayGame, "forecast">> & { p?: number | null; seal?: Kind; source?: "sealed" | "provisional"; forecast?: Partial<NonNullable<DayGame["forecast"]>> };

const sealRow = (modelVersion: string, sealKind?: Kind): SealRow => ({ modelVersion, sealKind, issuedAt: "2026-12-16T11:00:00Z" }) as unknown as SealRow;

/** Boston at home, 60%, sealed in the hour before tip, unless told otherwise. */
function game({ p = 0.6, seal = "final", source = "sealed", forecast, ...over }: Over = {}): DayGame {
  const kind = source === "sealed" ? seal : null;
  return {
    id: "g1",
    season: 2027,
    kind: "regular",
    tipUtc: TIP,
    etDate: "2026-12-16",
    homeId: BOS,
    awayId: ATL,
    neutral: false,
    status: "scheduled",
    statusDetail: "",
    homeScore: null,
    awayScore: null,
    round: null,
    series: null,
    seriesSummary: null,
    missed: false,
    beforeRecord: false,
    noFinalSeal: false,
    sealedFavoriteWon: null,
    inGameHomeProbability: null,
    market: null,
    marketLine: null,
    projection: null,
    extras: null,
    absences: null,
    sealRows: kind ? [sealRow(V2M, kind)] : [],
    forecast:
      p === null
        ? null
        : {
            source,
            homeWinProbability: p,
            expectedMargin: 3,
            modelVersion: V2M,
            sealKind: kind,
            issuedAt: source === "sealed" ? "2026-12-17T02:00:00Z" : null,
            inputsIncomplete: false,
            absencePoints: { home: 0, away: 0 },
            availabilityMissing: false,
            availabilityStale: false,
            ...forecast,
          },
    ...over,
  } as unknown as DayGame;
}

const final = (over: Over = {}) => game({ status: "final", statusDetail: "Final", homeScore: 110, awayScore: 100, sealedFavoriteWon: true, ...over });
const live = (over: Over = {}) => game({ status: "in-progress", statusDetail: "5:57 - 3rd", homeScore: 70, awayScore: 75, inGameHomeProbability: 0.44, ...over });
const projection = (p: number, withInjuries = false) => ({ homeWinProbability: p, expectedMargin: 6, withInjuries, basis: null }) as unknown as DayGame["projection"];
const board = (one: DayGame, over: Partial<Parameters<typeof gameBoard>[0]> = {}) =>
  gameBoard({ game: one, records: { [ATL]: "10–12", [BOS]: "15–8" }, pair: chartPair(ATL, BOS), todayEtDate: "2026-12-16", nowIso: "2026-12-16T20:00:00Z", ...over });
const lead = (one: DayGame) => gameFacts(one).map((fact) => fact.lead);
const text = (one: DayGame) => gameFacts(one).map((fact) => `${fact.lead ?? ""} ${fact.text}`.trim()).join(" | ");

describe("the side a chance names", () => {
  it("is the likelier one, however the percents round, and nobody at exactly one half", () => {
    expect(favoriteOf(0.849, BOS, ATL)).toEqual({ code: "BOS", percent: 85 });
    expect(favoriteOf(0.151, BOS, ATL)).toEqual({ code: "ATL", percent: 85 });
    expect(favoriteOf(0.5, BOS, ATL)).toEqual({ code: "Even", percent: 50 });
    expect(favoriteOf(0.502, BOS, ATL)).toEqual({ code: "BOS", percent: 50 });
    expect(favoriteText(favoriteOf(0.498, BOS, ATL))).toBe("ATL 50%");
    expect(favoriteText(favoriteOf(0.5, BOS, ATL))).toBe("Even");
    expect(favoriteText(favoriteOf(0.4, BOS, ATL))).toBe("ATL 60%");
  });
});

describe("the tile", () => {
  it("says sealed, and won or lost only on a final", () => {
    expect(board(game())).toMatchObject({ kind: "sealed", percent: 60, code: "BOS", caption: "sealed" });
    expect(board(final())).toMatchObject({ kind: "sealed", caption: "sealed, won" });
    expect(board(final({ sealedFavoriteWon: false }))).toMatchObject({ code: "BOS", caption: "sealed, lost" });
  });

  it("never says an even number won or lost", () => {
    expect(board(final({ p: 0.5, sealedFavoriteWon: true }))).toMatchObject({ code: "Even", percent: 50, caption: "sealed" });
  });

  it("names the morning seal when that is the number, whichever version made it", () => {
    const one = final({ seal: "morning", sealRows: [sealRow(V2, "morning")], forecast: { modelVersion: V2 } });
    expect(board(one).caption).toBe("morning seal, won");
    expect(board(final({ seal: "reissued" })).caption).toBe("reissued seal, won");
    // v1 seals once, in the morning: its seal is simply its seal.
    const v1 = final({ seal: "morning", sealRows: [sealRow(V1)], forecast: { modelVersion: V1, sealKind: null } });
    expect(board(v1).caption).toBe("sealed, won");
    expect(lacksFinalSeal(v1)).toBe(false);
  });

  it("is a live estimate during the game, with the forecast from before tip beside it", () => {
    const one = board(live());
    expect(one).toMatchObject({ kind: "live", code: "ATL", percent: 56, caption: "live estimate", sub: "Sealed before tip", day: null });
    expect(one.before).toEqual({ code: "BOS", percent: 60 });
  });

  it("falls back to the seal when a live game has no estimate", () => {
    const one = board(live({ inGameHomeProbability: null }));
    expect(one).toMatchObject({ kind: "sealed", caption: "sealed" });
    expect(one.before).toBeNull();
  });

  it("marks a projection and a provisional number on the number itself", () => {
    expect(board(game({ p: null, projection: projection(0.7) }))).toMatchObject({ kind: "projected", percent: 70, caption: "projection" });
    expect(board(game({ source: "provisional" }))).toMatchObject({ kind: "projected", caption: "provisional" });
  });

  it("stays empty with the reason when there is no number", () => {
    const none = (one: DayGame) => {
      const { kind, percent, code, caption, home, away } = board(one);
      expect([kind, percent, home.chance, away.chance]).toEqual(["none", null, 0, 0]);
      return `${code} ${caption}`;
    };
    expect(none(final({ p: null, missed: true }))).toBe("Missed, no seal before tip");
    expect(none(final({ p: null, beforeRecord: true }))).toBe("No number, before the record");
    expect(none(game({ p: null }))).toBe("No number yet");
    expect(none(game({ p: null, status: "postponed" }))).toBe("No number, not sealed");
    expect(none(game({ p: null, status: "canceled" }))).toBe("No number, not sealed");
  });
});

describe("a game that tipped without a seal", () => {
  const unsealed = live({ missed: true, source: "provisional", absences: {} as DayGame["absences"] });

  // What the page does: the day pages' rule for a miss, then no number that nobody sealed.
  const shown = (one: DayGame, generatedAt: string) => withoutUnsealed(knownSeals([one], generatedAt)[0]);

  it("is missed when the data are from after its tip, and shows no number nobody sealed", () => {
    const one = shown(unsealed, "2026-12-17T03:10:00Z");
    expect(one).toMatchObject({ missed: true, forecast: null, projection: null, inGameHomeProbability: null, absences: null });
    expect(board(one)).toMatchObject({ kind: "none", code: "Missed,", home: { score: 70, chance: 0 } });
    expect(gameFacts(one)).toEqual([]);
  });

  it("is not called missed by a copy from before its tip", () => {
    const one = shown(unsealed, "2026-11-04T08:00:00Z");
    expect(one).toMatchObject({ missed: false, forecast: null, inGameHomeProbability: null });
    expect(board(one)).toMatchObject({ kind: "none", code: "Not in this copy", caption: "" });
    expect(noForecastText(one)).toMatch(/copy of 548's data is from before the game tipped/);
    expect(board(shown(final({ missed: true, p: null }), "2026-11-04T08:00:00Z")).code).toBe("Not in this copy");
    // The minute of the tip itself is enough to know.
    expect(shown(final({ missed: true, p: null }), TIP).missed).toBe(true);
  });

  it("leaves every other game as it is", () => {
    for (const one of [game(), final(), live(), game({ p: null }), game({ source: "provisional" })]) expect(shown(one, "2026-11-04T08:00:00Z")).toBe(one);
  });
});

describe("why there is no number", () => {
  it("has its own words for each reason", () => {
    const words = (over: Partial<DayGame>) => noForecastText({ missed: false, beforeRecord: false, status: "scheduled", ...over });
    expect(words({ missed: true, status: "final" })).toMatch(/counts as missed in the record and is never filled in/);
    expect(words({ beforeRecord: true, status: "final" })).toMatch(/not in the record/);
    expect(words({ status: "postponed" })).toMatch(/postponed before it was sealed/);
    expect(words({ status: "canceled" })).toMatch(/canceled/);
    expect(words({})).toMatch(/yet\.$/);
  });
});

describe("the clock and the date", () => {
  it("prints the tip in Pacific time and when the game seals", () => {
    expect(board(game({ source: "provisional" }))).toMatchObject({ headline: "7:00 PM PST", sub: "Seal due by 7:00 PM", day: null });
    expect(board(game({ seal: "morning" })).sub).toBe("Final seal due by 7:00 PM");
    expect(board(game()).sub).toBe("Sealed at 6:00 PM");
  });

  it("adds the date to a game on another day", () => {
    const one = board(game({ p: null, projection: projection(0.7) }), { todayEtDate: "2026-12-14" });
    expect(one.day?.label).toBe("Wed, Dec 16");
    expect(one.sub).toBe(", seal due by 7:00 PM");
  });

  it("counts overtimes from the scoreboard, else from the stored line", () => {
    expect(board(final()).headline).toBe("Final");
    expect(board(final({ statusDetail: "Final/OT" })).headline).toBe("Final, OT");
    expect(board(final({ statusDetail: "Final/2OT" }), { overtimes: 2 }).headline).toBe("Final, 2OT");
    expect(board(final(), { overtimes: 1 }).headline).toBe("Final, OT");
    expect(board(final(), { overtimes: 3 }).headline).toBe("Final, 3OT");
  });

  it("says a game is off, and when it was to be", () => {
    expect(board(game({ status: "postponed", seal: "morning" }))).toMatchObject({ headline: "Postponed", sub: ", was 7:00 PM", caption: "morning seal" });
    expect(board(game({ status: "canceled" })).headline).toBe("Canceled");
  });

  it("notices a tip long past without a score, but not one just past", () => {
    expect(scoreMissing(game(), "2026-12-17T03:19:00Z")).toBe(false);
    expect(scoreMissing(game(), "2026-12-17T03:21:00Z")).toBe(true);
    expect(scoreMissing(final(), "2026-12-18T00:00:00Z")).toBe(false);
    expect(board(game(), { nowIso: "2026-12-17T04:00:00Z" }).sub).toBe(", score not loaded");
  });
});

describe("the sides", () => {
  it("shows scores only once the game has them, and grays the loser of a final only", () => {
    expect(board(game()).home).toMatchObject({ score: null, lost: false, record: "15–8", chance: 60 });
    expect(board(final()).away).toMatchObject({ score: 100, lost: true });
    expect(board(final()).home.lost).toBe(false);
    expect(board(live()).home).toMatchObject({ score: 70, lost: false });
    // A postponed game's 0-0 is not a score.
    expect(board(game({ status: "postponed", homeScore: 0, awayScore: 0 })).home.score).toBeNull();
  });

  it("has two chances that add to 100", () => {
    for (const p of [0.005, 0.155, 0.5, 0.505, 0.845, 0.995]) {
      const { home, away } = board(game({ p }));
      expect(home.chance + away.chance).toBe(100);
    }
  });
});

describe("the board at a moment of the line", () => {
  const moment = { t: 0, clock: "2nd 4:48", away: 39, home: 53, chance: 0.69, awayPercent: 31, homePercent: 69 } as unknown as Parameters<typeof boardAt>[1];

  it("shows that moment's clock, score and estimate, and calls it an estimate", () => {
    const one = boardAt(board(final({ sealedFavoriteWon: false })), moment);
    expect(one).toMatchObject({ kind: "live", percent: 69, code: "BOS", caption: "live estimate", headline: "2nd 4:48" });
    expect(one.away).toMatchObject({ score: 39, chance: 31, lost: false });
  });

  it("is even at 50 and 50", () => {
    expect(boardAt(board(final()), { ...moment, awayPercent: 50, homePercent: 50 })).toMatchObject({ code: "Even", percent: 50 });
  });
});

describe("the lines under the board", () => {
  it("has none for an ordinary final", () => {
    expect(gameFacts(final())).toEqual([]);
  });

  it("explains a missing final seal for any version that makes one", () => {
    const old = final({ seal: "morning", noFinalSeal: false, sealRows: [sealRow(V2, "morning")], forecast: { modelVersion: V2, issuedAt: "2026-12-16T11:00:00Z" } });
    expect(lacksFinalSeal(old)).toBe(true);
    expect(text(old)).toBe("No final seal. None was made in the hour before tip, so the game is scored on its morning seal of 3:00 AM PST.");
    expect(text(final({ seal: "reissued" }))).toMatch(/scored on its reissued morning seal/);
    // Before tip the final seal may still come.
    expect(lacksFinalSeal(game({ seal: "morning" }))).toBe(false);
  });

  it("says when inputs were incomplete, and that the game still counts", () => {
    expect(text(final({ forecast: { inputsIncomplete: true } }))).toMatch(/^Incomplete inputs\..*It still counts\.$/);
  });

  it("says when a number does not know of injuries, in the version's own name", () => {
    expect(text(final({ forecast: { modelVersion: V1, absencePoints: null } }))).toBe("Before injuries. This number is v1's, which does not account for injuries.");
    expect(lead(final({ forecast: { modelVersion: V2 } }))).toEqual([]);
    expect(lead(final({ forecast: { availabilityMissing: true } }))).toEqual(["No injury report."]);
  });

  it("explains a reissued seal before tip", () => {
    expect(lead(game({ seal: "reissued" }))).toEqual(["Reissued."]);
  });

  it("keeps the projection's and the provisional number's whole labels", () => {
    expect(text(game({ p: null, projection: projection(0.7) }))).toMatch(/^Projection from current ratings, before injuries\./);
    expect(text(game({ p: null, projection: projection(0.7, true) }))).toMatch(/^Projection, not a sealed forecast:.*Never scored\.$/);
    expect(text(game({ source: "provisional" }))).toMatch(/^Provisional, not sealed yet\..*never scored\.$/);
  });

  it("says a postponed game's seal stays, and nothing of the kind without one", () => {
    expect(text(game({ status: "postponed" }))).toBe("The seal stays as it was written.");
    expect(gameFacts(game({ status: "postponed", p: null }))).toEqual([]);
  });

  it("gives place and broadcast before tip, and only a neutral court after it", () => {
    const extras = { venue: "Accor Arena", city: "Paris", broadcast: "Prime Video" } as DayGame["extras"];
    expect(text(game({ extras, neutral: true }))).toBe("Accor Arena, Paris, a neutral court. On Prime Video.");
    expect(text(game({ extras: { broadcast: "ESPN" } as DayGame["extras"] }))).toBe("On ESPN.");
    expect(text(final({ extras, neutral: true }))).toBe("Neutral court. Accor Arena, Paris.");
    expect(gameFacts(final({ extras }))).toEqual([]);
    expect(placeLine(final({ extras }))).toBe("Played at Accor Arena, Paris.");
    expect(placeLine(game({ extras, neutral: true }))).toBe("At Accor Arena, Paris, a neutral court.");
    expect(placeLine(final())).toBeNull();
  });

  it("names the Cup final, the play-in and the playoff round", () => {
    expect(text(final({ kind: "cup-final" }))).toBe("NBA Cup final. It counts in no team's record.");
    expect(lead(final({ kind: "play-in" }))).toEqual(["Play-in game."]);
    expect(lead(final({ kind: "playoff" }))).toEqual(["Playoffs."]);
    expect(lead(final({ kind: "playoff", round: "finals" }))).toEqual(["NBA Finals."]);
  });

  it("says where a playoff series stands, and stops giving a chance once it is won", () => {
    const series = (homeWins: number, awayWins: number, homeWinsSeries: number) => text(game({ kind: "playoff", round: "first-round", series: { homeWins, awayWins, homeWinsSeries } }));
    expect(series(0, 0, 0.7)).toBe("Playoffs, first round. The series starts here. 548's chance to win it: BOS 70%.");
    expect(series(2, 2, 0.5)).toBe("Playoffs, first round. The series is tied 2–2. 548's chance to win it: even.");
    expect(series(1, 3, 0.1)).toBe("Playoffs, first round. The Hawks lead 3–1. 548's chance to win it: ATL 90%.");
    expect(series(4, 2, 1)).toBe("Playoffs, first round. The Celtics won the series 4–2.");
    expect(text(game({ kind: "playoff", round: "first-round", seriesSummary: "BOS leads series 1-0" }))).toBe("Playoffs, first round. BOS leads series 1-0.");
  });
});

describe("the records on the day of the game", () => {
  const row = (id: string, etDate: string, homeScore: number | null, awayScore: number | null, over: Partial<SeasonGame> = {}): SeasonGame =>
    ({ id, season: 2027, kind: "regular", tipUtc: `${etDate}T23:00:00Z`, etDate, homeId: BOS, awayId: ATL, neutral: false, status: homeScore === null ? "scheduled" : "final", homeScore, awayScore, ...over }) as SeasonGame;
  const store = [
    row("a", "2026-12-01", 100, 90),
    row("cup", "2026-12-11", 80, 90, { kind: "cup-final" }),
    row("b", "2026-12-16", null, null),
    row("c", "2026-12-18", 90, 100),
    row("d", "2026-12-02", 90, 100, { homeId: DEN, awayId: ATL }),
  ];

  it("count the game itself once it is final, and no later one", () => {
    const at = { etDate: "2026-12-16", homeId: BOS, awayId: ATL };
    expect(recordsAt(store, [], at)).toEqual({ [ATL]: "1–1", [BOS]: "1–0" });
    // The scoreboard has the final before the store does.
    const fresh = [{ id: "b", status: "final" as const, homeScore: 99, awayScore: 101 }];
    expect(recordsAt(store, fresh, at)).toEqual({ [ATL]: "2–1", [BOS]: "1–1" });
    expect(recordsAt(store, [{ id: "b", status: "in-progress", homeScore: 50, awayScore: 40 }], at)).toEqual({ [ATL]: "1–1", [BOS]: "1–0" });
  });

  it("leave out the Cup final, the play-in and the playoffs", () => {
    const spring = [...store, row("pi", "2027-04-14", 100, 90, { kind: "play-in" }), row("po", "2027-04-18", 100, 90, { kind: "playoff" })];
    expect(recordsAt(spring, [], { etDate: "2027-04-18", homeId: BOS, awayId: ATL })).toEqual({ [ATL]: "2–1", [BOS]: "1–1" });
    expect(recordsAt(store, [], { etDate: "2026-12-11", homeId: BOS, awayId: ATL })).toEqual({ [ATL]: "1–1", [BOS]: "1–0" });
  });
});
