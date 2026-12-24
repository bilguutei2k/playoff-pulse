// What /how-it-works says around its sum: the game it opens with, the address, the words beside
// each step, and the finished game it tells from its first seal to its score.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { METHOD_ANCHORS, METHOD_HREF, SECTIONS } from "@/app/how-it-works/method/sections";
import { METHOD_HREF as FOOTER_METHOD_HREF } from "@/components/layout/SiteFooter";
import { howInputs, type HowChoice } from "@/lib/season/how-sum";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { LiveState, SealRow, SeasonGame } from "@/lib/season/types";
import {
  exampleTitle,
  finalDays,
  howDay,
  isWhole,
  parseHow,
  pickTeam,
  sealedExample,
  sealStory,
  serializeHow,
  stepNote,
  sumNote,
  tileSide,
  wherePlayed,
} from "@/lib/view/how-page";
import { teamBySlug } from "@/lib/view/teams";

const id = (code: string) => {
  const team = teamBySlug(code);
  if (!team) throw new Error(`no team ${code}`);
  return team.id;
};
const [TOR, MEM, POR, BKN, MIN, GSW] = ["TOR", "MEM", "POR", "BKN", "MIN", "GSW"].map(id);

let next = 0;
function game(etDate: string, away: string, home: string, over: Partial<SeasonGame> = {}): SeasonGame {
  next += 1;
  return {
    id: String(401900000 + next),
    season: 2027,
    kind: "regular",
    tipUtc: `${etDate}T23:30Z`,
    etDate,
    awayId: away,
    homeId: home,
    neutral: false,
    status: "scheduled",
    awayScore: null,
    homeScore: null,
    ...over,
  };
}
const final = (etDate: string, away: string, home: string, awayScore: number, homeScore: number, over: Partial<SeasonGame> = {}) =>
  game(etDate, away, home, { status: "final", awayScore, homeScore, ...over });

const VERSION = "live-2026.27-v2m";
function seal(of: SeasonGame, homeWinProbability: number, over: Partial<SealRow> = {}): SealRow {
  return {
    type: "seal",
    gameId: of.id,
    etDate: of.etDate,
    tipUtc: of.tipUtc,
    issuedAt: `${of.etDate}T11:00:00.000Z`,
    modelVersion: VERSION,
    paramsHash: "p",
    ratingsHash: "r",
    homeId: of.homeId,
    awayId: of.awayId,
    homeWinProbability,
    expectedMargin: 0,
    inputsIncomplete: false,
    missingGameIds: [],
    runId: "1",
    market: null,
    sealKind: "morning",
    ...over,
  };
}

const ratings = [
  { teamId: TOR, rating: 2.1 },
  { teamId: MEM, rating: 7.4 },
  { teamId: POR, rating: 5.5 },
];
const NOON = "2026-12-23T20:00:00Z";

describe("the game the page opens with", () => {
  it("is the next day's first game with one tired team", () => {
    const games = [
      final("2026-12-22", TOR, BKN, 100, 99),
      game("2026-12-23", POR, BKN, { tipUtc: "2026-12-24T01:00Z" }),
      game("2026-12-23", MIN, GSW, { tipUtc: "2026-12-24T00:00Z" }),
      game("2026-12-23", TOR, MEM, { tipUtc: "2026-12-24T03:00Z" }),
    ];
    const day = howDay(games, "2026-12-23", ratings, NOON);
    // POR at BKN also has one: BKN played too, and it tips first.
    expect(day.opens).toEqual({ awayId: POR, homeId: BKN });
    expect(day.etDate).toBe("2026-12-23");
    expect(day.night).toEqual({ day: "Tuesday", past: true, done: [TOR, BKN] });
    expect([...day.tired].sort()).toEqual([BKN, TOR].sort());
  });

  it("takes the first game to tip when nobody, or both, are tired", () => {
    const games = [game("2026-12-23", POR, BKN, { tipUtc: "2026-12-24T02:00Z" }), game("2026-12-23", TOR, MEM, { tipUtc: "2026-12-24T00:30Z" })];
    expect(howDay(games, "2026-12-23", ratings, NOON).opens).toEqual({ awayId: TOR, homeId: MEM });
    const both = [final("2026-12-22", TOR, MEM, 90, 91), ...games];
    expect(howDay(both, "2026-12-23", ratings, NOON).opens).toEqual({ awayId: TOR, homeId: MEM });
  });

  it("skips a day whose games have all tipped, and says the night before is still ahead", () => {
    const games = [
      game("2026-12-23", POR, BKN),
      final("2026-12-23", GSW, MIN, 99, 90),
      game("2026-12-24", TOR, MEM),
      game("2026-12-24", POR, TOR, { tipUtc: "2026-12-25T03:00Z" }),
    ];
    const day = howDay(games, "2026-12-23", ratings, "2026-12-24T01:00:00Z");
    expect(day).toMatchObject({ etDate: "2026-12-24", opens: { awayId: POR, homeId: TOR }, night: { day: "Wednesday", past: false, done: [GSW, MIN] } });
  });

  it("leaves neutral floors and postponed games out", () => {
    const games = [game("2026-12-23", POR, BKN, { neutral: true }), game("2026-12-23", MIN, GSW, { status: "postponed" }), game("2026-12-25", TOR, MEM)];
    expect(howDay(games, "2026-12-23", ratings, NOON).opens).toEqual({ awayId: TOR, homeId: MEM });
  });

  it("falls back to the two highest-rated teams, the higher one at home", () => {
    expect(howDay([], "2027-07-01", ratings, "2027-07-01T20:00:00Z")).toMatchObject({ etDate: "2027-07-01", opens: { awayId: POR, homeId: MEM }, tired: [] });
  });
});

describe("the address", () => {
  const opens = { awayId: TOR, homeId: MEM };
  const all = { court: true, rest: true, injuries: true };

  it("reads what it writes, for every pair of switches", () => {
    for (const court of [true, false]) {
      for (const rest of [true, false]) {
        for (const injuries of [true, false]) {
          const choice: HowChoice = { awayId: POR, homeId: MIN, court, rest, injuries };
          expect(parseHow(serializeHow(choice), opens)).toEqual(choice);
        }
      }
    }
    expect(serializeHow({ ...opens, ...all })).toBe("?away=TOR&home=MEM");
    expect(serializeHow({ ...opens, ...all, rest: false, court: false })).toBe("?away=TOR&home=MEM&court=off&rest=off");
  });

  it("opens with the day's teams, every step on", () => {
    expect(parseHow("", opens)).toEqual({ ...opens, ...all });
  });

  it("reads lower case, and turns a step off only for the word off", () => {
    expect(parseHow("?away=por&home=min&rest=OFF&injuries=0", opens)).toEqual({ awayId: POR, homeId: MIN, ...all, rest: false });
  });

  it("keeps two different teams, whatever it is given", () => {
    expect(parseHow("?away=XYZ&home=", opens)).toEqual({ ...opens, ...all });
    // The same team twice: it stays at home, and the page's visitor comes.
    expect(parseHow("?away=POR&home=POR", opens)).toMatchObject({ awayId: TOR, homeId: POR });
    // One team alone keeps its side, and the other side is never the same team.
    expect(parseHow("?away=MEM", opens)).toMatchObject({ awayId: MEM, homeId: TOR });
    expect(parseHow("?home=TOR", opens)).toMatchObject({ awayId: MEM, homeId: TOR });
    expect(parseHow("?home=POR", opens)).toMatchObject({ awayId: TOR, homeId: POR });
  });

  it("swaps the sides when the other side's team is picked", () => {
    const choice = { ...opens, ...all };
    expect(pickTeam(choice, "awayId", MEM)).toEqual({ ...choice, awayId: MEM, homeId: TOR });
    expect(pickTeam(choice, "homeId", POR)).toEqual({ ...choice, homeId: POR });
  });
});

describe("the words beside the sum", () => {
  const state = JSON.parse(readFileSync(new URL("./fixtures/how-sum-2026-12-21.json", import.meta.url), "utf8")) as Pick<
    LiveState,
    "ratings" | "params" | "teamOrder" | "absencePoints"
  >;
  const choice: HowChoice = { awayId: TOR, homeId: MEM, court: true, rest: true, injuries: true };
  const past = { day: "Tuesday", past: true, done: [] as string[] };
  const note = (step: Parameters<typeof stepNote>[0], over: Partial<HowChoice> = {}, tired: string[] = [], night = past) =>
    stepNote(step, { ...choice, ...over }, howInputs(state, tired), night);

  it("says what each step counts, and what the game is without it", () => {
    expect(note("ratings")).toBe("TOR 1559, MEM 1558");
    expect(note("court")).toBe("Grizzlies at home");
    expect(note("court", { court: false })).toBe("Neutral floor");
    expect(note("injuries")).toBe("TOR missing 8.7, MEM 2.9");
    expect(note("injuries", { injuries: false })).toBe("Everyone plays");
  });

  it("names who played the night before, or will", () => {
    expect(note("rest", {}, [TOR])).toBe("Raptors played Tuesday");
    expect(note("rest", {}, [TOR, MEM])).toBe("Both played Tuesday");
    expect(note("rest")).toBe("Neither played Tuesday");
    expect(note("rest", { rest: false }, [TOR])).toBe("Both rested");
    const ahead = { day: "Tuesday", past: false, done: [TOR] };
    expect(note("rest", {}, [TOR], ahead)).toBe("Raptors played Tuesday");
    expect(note("rest", {}, [MEM], ahead)).toBe("Grizzlies play Tuesday");
    expect(note("rest", {}, [TOR, MEM], ahead)).toBe("Both play Tuesday");
    expect(note("rest", {}, [], ahead)).toBe("Neither plays Tuesday");
  });

  it("puts the game in the home team's city", () => {
    expect(wherePlayed(choice)).toBe("In Memphis");
    expect(wherePlayed({ ...choice, homeId: GSW })).toBe("In San Francisco");
    expect(wherePlayed({ ...choice, homeId: MIN })).toBe("In Minneapolis");
    expect(wherePlayed({ ...choice, court: false })).toBe("Neutral floor");
    // A state is not a city: every team whose place is one has its own.
    const places = SEASON_TEAMS.map((team) => wherePlayed({ ...choice, homeId: team.id }).slice(3));
    expect(places).toHaveLength(30);
    for (const place of ["Minnesota", "Utah", "Indiana", "Golden State", "LA"]) expect(places).not.toContain(place);
  });

  it("names the favored side on the tile, and neither at exactly one half", () => {
    expect(tileSide({ homeWinProbability: 0.79 }, choice)).toEqual({ code: "MEM", percent: 79 });
    expect(tileSide({ homeWinProbability: 0.214 }, choice)).toEqual({ code: "TOR", percent: 79 });
    expect(tileSide({ homeWinProbability: 0.5004 }, choice)).toEqual({ code: "MEM", percent: 50 });
    expect(tileSide({ homeWinProbability: 0.5 }, choice)).toEqual({ code: "Even", percent: 50 });
    expect(tileSide({ homeWinProbability: 0.999 }, choice)).toEqual({ code: "MEM", percent: 99 });
  });

  it("calls the sum a projection, with its day", () => {
    expect(sumNote("2026-12-23")).toMatch(/^A projection for a game on Wednesday, December 23, never sealed or scored\./);
  });
});

describe("the finished game it tells", () => {
  const upset = final("2026-12-21", POR, BKN, 95, 112);
  const expected = final("2026-12-21", TOR, MEM, 90, 110);
  const pair = (of: SeasonGame, morning: number, last: number) => [
    seal(of, morning),
    seal(of, last, { sealKind: "final", issuedAt: `${of.etDate}T23:30:00.000Z` }),
  ];

  it("is the day's most surprising final with both seals", () => {
    const rows = [...pair(upset, 0.26, 0.15), ...pair(expected, 0.7, 0.8)];
    const example = sealedExample([expected, upset], rows, VERSION)!;
    expect(example).toMatchObject({ gameId: upset.id, morning: { homeWinProbability: 0.26 }, final: { homeWinProbability: 0.15 } });
    expect(example.brier).toBeCloseTo(0.7225, 9);
    expect(isWhole(example)).toBe(true);
  });

  it("prefers a whole game to a bigger surprise without a final seal", () => {
    const rows = [seal(upset, 0.1), ...pair(expected, 0.7, 0.8)];
    expect(sealedExample([upset, expected], rows, VERSION)!.gameId).toBe(expected.id);
    const alone = sealedExample([upset], rows, VERSION)!;
    expect(isWhole(alone)).toBe(false);
    expect(alone.scored).toBe(alone.morning);
  });

  it("tells only the published model's seals, and only finals", () => {
    expect(sealedExample([upset], pair(upset, 0.26, 0.15).map((row) => ({ ...row, modelVersion: "live-2026.27-v2" })), VERSION)).toBeNull();
    expect(sealedExample([{ ...upset, status: "scheduled", homeScore: null, awayScore: null }], pair(upset, 0.26, 0.15), VERSION)).toBeNull();
    expect(sealedExample([upset], [], VERSION)).toBeNull();
    expect(isWhole(null)).toBe(false);
  });

  it("has the newest days first", () => {
    const games = [final("2026-12-19", TOR, MEM, 1, 2), upset, expected, final("2026-12-20", POR, MIN, 1, 2), game("2026-12-23", TOR, MEM)];
    expect(finalDays(games, 2)).toEqual(["2026-12-21", "2026-12-20"]);
    expect(finalDays([], 7)).toEqual([]);
  });

  it("has five stops, and marks the seal that counts and the score", () => {
    const steps = sealStory(sealedExample([upset], pair(upset, 0.26, 0.1456), VERSION)!, 4);
    expect(steps.map(({ key, head, counts }) => [key, head, counts])).toEqual([
      ["morning", "POR 74%", false],
      ["final", "POR 85%", true],
      ["tip", "Locked", false],
      ["result", "BKN 112, POR 95", false],
      ["scored", "0.730", true],
    ]);
    expect(steps.map(({ tile }) => tile)).toEqual([null, { code: "POR", percent: 85 }, null, null, null]);
    expect(steps[0].when).toEqual({ at: "2026-12-21T11:00:00.000Z" });
    expect(steps[3]).toMatchObject({ when: { word: "Final" }, note: "548 gave the winner 15%." });
  });

  it("says overtime only when the score by period is known", () => {
    const example = sealedExample([upset], pair(upset, 0.26, 0.15), VERSION)!;
    const when = (periods: number | null) => sealStory(example, periods)[3].when;
    expect(when(null)).toEqual({ word: "Final" });
    expect(when(5)).toEqual({ word: "Final, overtime" });
    expect(when(6)).toEqual({ word: "Final, 2 overtimes" });
  });

  it("says what is missing: no final seal, no morning seal, no report, an earlier result", () => {
    const steps = (rows: SealRow[]) => sealStory(sealedExample([upset], rows, VERSION)!, 4);
    const noFinal = steps([seal(upset, 0.26)]);
    expect(noFinal[0]).toMatchObject({ counts: true, tile: { code: "POR", percent: 74 } });
    expect(noFinal[1]).toMatchObject({ head: "No seal", counts: false, tile: null, when: { word: "Before tip" }, note: "This game got no final seal, so its morning seal counts." });
    const noMorning = steps([seal(upset, 0.15, { sealKind: "final" })]);
    expect(noMorning[0]).toMatchObject({ head: "No seal", when: { word: "Morning" }, note: "This game has no morning seal." });
    expect(steps([seal(upset, 0.26, { availabilityMissing: true })])[0].note).toBe("Morning seal, from ratings alone: no injury report could be used yet.");
    expect(steps([seal(upset, 0.26, { inputsIncomplete: true })])[0].note).toMatch(/An earlier result was not in yet\.$/);
    // A reissued morning number stands for the original.
    const reissued = steps([seal(upset, 0.26, { availabilityMissing: true }), seal(upset, 0.3, { sealKind: "reissued", issuedAt: "2026-12-21T17:00:00.000Z" })]);
    expect(reissued[0]).toMatchObject({ head: "POR 70%", when: { at: "2026-12-21T17:00:00.000Z" } });
  });

  it("calls an exact 50% even", () => {
    expect(sealStory(sealedExample([upset], pair(upset, 0.5, 0.5), VERSION)!, 4)[0].head).toBe("Even 50%");
  });

  it("names the day while it is fresh, then the date", () => {
    const example = sealedExample([upset], pair(upset, 0.26, 0.15), VERSION)!;
    expect(exampleTitle(example, "2026-12-21")).toBe("Trail Blazers at Nets, Monday");
    expect(exampleTitle(example, "2026-12-27")).toBe("Trail Blazers at Nets, Monday");
    expect(exampleTitle(example, "2026-12-28")).toBe("Trail Blazers at Nets, Dec 21");
  });
});

describe("the full method's address and anchors", () => {
  it("is the same in the footer", () => {
    expect(FOOTER_METHOD_HREF).toBe(METHOD_HREF);
  });

  it("has a section on the page for every anchor another page can link to", () => {
    const page = readFileSync(path.join("src", "app", "how-it-works", "method", "page.tsx"), "utf8");
    for (const { id: section } of SECTIONS) expect(page, section).toContain(`<Section id="${section}">`);
    expect(page).toContain('id="terms"');
  });

  it("keeps its anchors off the short page, which would stop the redirect of old links", () => {
    const short = ["page.tsx", "SealedStory.tsx", "Calculation.tsx"].map((file) => readFileSync(path.join("src", "app", "how-it-works", file), "utf8")).join("\n");
    const own = [...short.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1].replace(/-title$/, ""));
    expect(own.length).toBeGreaterThan(4);
    expect(own.filter((anchor) => METHOD_ANCHORS.includes(anchor))).toEqual([]);
  });
});
