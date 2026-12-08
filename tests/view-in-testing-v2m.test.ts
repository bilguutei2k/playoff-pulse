// v2m on the site (registration-v2m.md, "Wiring as built"): the /record section's lines (its own
// running numbers, no comparison, no verdict word), the player page's one labelled line, and the
// player files' new keys: absent unless given, removable without changing a byte, and checked
// against v2m's numbers exactly as the job and `verify:live` check them.

import { describe, expect, it } from "vitest";
import type { StoredLine } from "@/lib/season/box-scores";
import type { ShadowV2mView } from "@/lib/live-data/published";
import type { ReportPoint } from "@/lib/season/injury-model";
import { replayFullStrength, type InjuryModel } from "@/lib/season/live-injury";
import { INJURY_PARAMS, INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_PARAMS } from "@/lib/season/params";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { derivePlayerFiles, withInTesting, type PlayerGamesDay, type PlayerIndexFile } from "@/lib/season/player-stats";
import { siteFileContent } from "@/lib/season/site-files";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { SeasonGame } from "@/lib/season/types";
import { buildPlayerPage, formatExpectedMinutes, inTestingText } from "@/lib/view/players";
import { SHADOW_V2M_HEADING, STAGE_B_CAVEAT, shadowV2mLines } from "@/lib/view/shadow-v2m";
import { expectedMinutesFrom, impactFrom } from "../scripts/live/model-views";
import { inTestingNumbers, inTestingOf, inTestingProblems } from "../scripts/live/v2m-shadow/in-testing";

function view(scored: number, stopEtDate: string | null = null, stageB: ShadowV2mView["stageB"] = null): ShadowV2mView {
  return {
    stageB,
    modelVersion: V2M_MODEL_VERSION,
    firstEtDate: "2026-12-12",
    stopEtDate,
    slate: "2026-12-20",
    record: { sealed: scored + 5, scored, pending: 5, missed: 0, brier: scored ? 0.21234 : null, logLoss: scored ? 0.6123 : null },
  };
}
const VERDICT = /\b(better|worse|beats?|beaten|more accurate|less accurate|outperform|improve|ahead|behind|v2\b|v1\b|v4\b|v5\b|market)/i;

describe("the /record section for v2m in testing", () => {
  it("renders nothing without a shadow file", () => {
    expect(shadowV2mLines(null)).toBeNull();
  });

  it("before a scored game: the dates and that nothing is scored yet", () => {
    const lines = shadowV2mLines(view(0));
    expect(lines?.heading).toBe(SHADOW_V2M_HEADING);
    expect(lines?.lead).toBe("Sealing since Dec 12; no scored games yet. Not the published forecast.");
    expect(lines?.scored).toBeNull();
  });

  it("its own running numbers with the small-sample label, labelled as not a reading", () => {
    const lines = shadowV2mLines(view(14));
    expect(lines?.scored).toEqual({
      games: 14,
      brier: "0.212",
      logLoss: "0.612",
      smallSample: "Small sample: 14 scored games. Below 500, results say little about skill.",
    });
    expect(lines?.notAReading).toMatch(/^Running numbers, not a reading\./);
    expect(shadowV2mLines(view(600))?.scored?.smallSample).toBeNull();
  });

  it("draws no comparison and uses no verdict word", () => {
    for (const lines of [shadowV2mLines(view(0)), shadowV2mLines(view(14)), shadowV2mLines(view(14, "2027-01-05"))]) {
      const text = [lines?.heading.replace("(v2 with a new rule for expected minutes)", ""), lines?.lead, lines?.notAReading].join(" ");
      expect(text).not.toMatch(VERDICT);
    }
  });

  it("Stage B: progress only, with no word, difference or interval, until the reading is formed", () => {
    const lines = shadowV2mLines(view(14, null, { registeredGames: 500, counted: 12, completeBy: null, reading: null }));
    expect(lines?.stageB).toEqual({ progress: "Stage B: 12 of 500 games counted toward v2m's one registered reading.", reading: null });
    expect(lines?.stageB?.progress).not.toMatch(VERDICT);
    expect(lines?.notAReading).toMatch(/^Running numbers, not a reading\./);
    expect(shadowV2mLines(view(14))?.stageB).toBeNull();
  });

  it("Stage B: the reading once formed, in its registered word, with D, its interval and the caveat", () => {
    const formed = { registeredGames: 500, counted: 500, completeBy: "games" as const, reading: { games: 500, estimate: 0.00021, lower: -0.00213, upper: 0.0024, word: "not worse than v2 over 500 games" } };
    const lines = shadowV2mLines(view(520, null, formed));
    expect(lines?.stageB?.reading).toEqual({
      word: "not worse than v2 over 500 games",
      statistic: "Over 500 games, D (v2m's mean Brier score minus v2's, on the same games, each on its own sealed forecast) is +0.0002, 95% interval −0.0021 to +0.0024.",
      shortSeason: null,
      caveat: STAGE_B_CAVEAT,
    });
    expect(lines?.notAReading).not.toMatch(/not a reading/);
    const short = shadowV2mLines(view(300, null, { ...formed, counted: 300, completeBy: "season-end", reading: { ...formed.reading, games: 300, word: "not settled" } }));
    expect(short?.stageB?.reading?.shortSeason).toBe("Counting closed at the end of the regular season with 300 games, fewer than 500.");
  });

  it("after the stop switch, names both dates", () => {
    expect(shadowV2mLines(view(14, "2027-01-05"))?.lead).toBe("Sealed from Dec 12 to Jan 5, then stopped. Not the published forecast.");
  });
});

// A player index with three players: one with every new key, one the model has no record of, and
// one with the published minutes but no in-testing numbers.
const DAY: PlayerGamesDay = {
  version: 1,
  etDate: "2026-12-07",
  athletes: { "3975": { name: "Stephen Curry", position: "G" }, "77": { name: "Bench Player", position: "F" } },
  games: {
    g: {
      gameId: "g",
      etDate: "2026-12-07",
      homeId: "9",
      awayId: "1",
      homeScore: 110,
      awayScore: 100,
      teams: {
        "9": { lines: [["3975", 1, 31, 30, 0, 5, 6, 1, 0, 2, 2, 10, 20, 5, 11, 5, 5, 8], ["77", 0, 12, 4, 1, 2, 0, 0, 0, 1, 1, 2, 5, 0, 2, 0, 0, -2]], didNotPlay: [] },
      },
    },
  },
};
const base = {
  season: 2027,
  seasonLabel: "2026-27",
  days: [DAY],
  listings: [],
  impact: (athleteId: string) => (athleteId === "3975" ? 2.737 : null),
  score: () => null,
  scoreModel: null,
  nameOf: () => undefined,
};
const minutes = (athleteId: string) => (athleteId === "3975" ? 25.7 : null);
const v2m = (athleteId: string) => (athleteId === "3975" ? { expectedMinutes: 30.9, impact: 3.292 } : null);

describe("the player files' new keys", () => {
  it("are absent unless given: an index without them is byte for byte what it was", () => {
    const plain = derivePlayerFiles(base).index;
    expect(plain.players.every((player) => !("expectedMinutes" in player) && !("inTesting" in player))).toBe(true);
    expect("inTestingModel" in plain).toBe(false);
  });

  it("removing them gives back the index without them, byte for byte", () => {
    const plain = derivePlayerFiles(base).index;
    const full = derivePlayerFiles({ ...base, expectedMinutes: minutes, inTesting: { modelVersion: V2M_MODEL_VERSION, of: v2m } }).index;
    expect(full.inTestingModel).toBe(V2M_MODEL_VERSION);
    expect(full.players.map((player) => [player.name, player.expectedMinutes, player.inTesting])).toEqual([
      ["Bench Player", null, null],
      ["Stephen Curry", 25.7, { expectedMinutes: 30.9, impact: 3.292 }],
    ]);
    const stripped = JSON.parse(siteFileContent(full)) as PlayerIndexFile;
    delete stripped.inTestingModel;
    for (const player of stripped.players) {
      delete player.expectedMinutes;
      delete player.inTesting;
    }
    expect(siteFileContent(stripped)).toBe(siteFileContent(plain));
  });

  it("withInTesting adds v2m's keys to an index exactly as derivePlayerFiles would", () => {
    const withMinutes = derivePlayerFiles({ ...base, expectedMinutes: minutes }).index;
    const direct = derivePlayerFiles({ ...base, expectedMinutes: minutes, inTesting: { modelVersion: V2M_MODEL_VERSION, of: v2m } }).index;
    expect(siteFileContent(withInTesting(withMinutes, V2M_MODEL_VERSION, v2m))).toBe(siteFileContent(direct));
  });
});

describe("the player page's line", () => {
  const indexWith = (extra: Partial<PlayerIndexFile> = {}, of = v2m) =>
    ({ ...derivePlayerFiles({ ...base, expectedMinutes: minutes, inTesting: { modelVersion: V2M_MODEL_VERSION, of } }).index, ...extra }) as PlayerIndexFile;

  it("reads exactly as registered", () => {
    expect(inTestingText({ modelShort: "v2m", expectedMinutes: 30.9, impact: 3.292 })).toBe("In testing (v2m): expected minutes 30.9, impact 3.3");
    expect(inTestingText({ modelShort: "v2m", expectedMinutes: 14, impact: 0.357 })).toBe("In testing (v2m): expected minutes 14.0, impact 0.4");
  });

  it("shows the published minutes beside the published impact and v2m's line beneath", () => {
    const page = buildPlayerPage({ athleteId: "3975", index: indexWith(), teamFiles: [], lists: null });
    expect(page).toMatchObject({ impact: 2.737, expectedMinutes: 25.7, inTesting: { modelShort: "v2m", expectedMinutes: 30.9, impact: 3.292 } });
    expect(formatExpectedMinutes(page?.expectedMinutes)).toBe("25.7");
  });

  it("hides the line when the index carries no in-testing numbers, or none for him", () => {
    const withoutKeys = derivePlayerFiles({ ...base, expectedMinutes: minutes }).index;
    expect(buildPlayerPage({ athleteId: "3975", index: withoutKeys, teamFiles: [], lists: null })?.inTesting).toBeNull();
    expect(buildPlayerPage({ athleteId: "77", index: indexWith(), teamFiles: [], lists: null })?.inTesting).toBeNull();
    const older = derivePlayerFiles(base).index;
    const page = buildPlayerPage({ athleteId: "3975", index: older, teamFiles: [], lists: null });
    expect(page).toMatchObject({ impact: 2.737, expectedMinutes: null, inTesting: null });
    expect(formatExpectedMinutes(page?.expectedMinutes)).toBeNull();
  });
});

// The live functions on a synthetic season: a star who leaves hurt and is listed Out next game.
const [A, B] = SEASON_TEAMS.map((team) => team.id);
const games: SeasonGame[] = [];
const box = new Map<string, Record<string, StoredLine[]>>();
for (let day = 0; day < 12; day += 1) {
  const etDate = new Date(Date.UTC(2026, 10, 1 + day)).toISOString().slice(0, 10);
  const id = `it-${day}`;
  games.push({ id, season: 2027, kind: "regular", tipUtc: `${etDate}T23:30Z`, etDate, homeId: A, awayId: B, neutral: false, status: "final", homeScore: 105, awayScore: 100 });
  const star = day < 10 ? 34 : day === 10 ? 6 : null;
  box.set(id, { [A]: [...(star === null ? [] : ([["star", star, 22]] as StoredLine[])), ["wing", 30, 12]], [B]: [["other", 32, 15]] });
}
const out: ReportPoint = { at: "2026-11-12T18:30", notSubmitted: [], rows: [{ teamId: A, athleteId: "star", status: "O", reason: "Injury/Illness - Hamstring" }] };
const source = { boxScores: (gameId: string) => box.get(gameId), availability: (gameId: string) => (gameId === "it-11" ? { morning: null, final: out } : null) };
const V2: InjuryModel = { params: LIVE_PARAMS, injury: INJURY_PARAMS, statusTable: INJURY_STATUS_TABLE, survival: INJURY_SURVIVAL };

describe("v2m's numbers and the published minutes", () => {
  const numbers = inTestingNumbers(games, source);
  const v2 = replayFullStrength(games, V2, source).tracker;

  it("the published minutes come from the published book, and equal v2's minutes kept in v2m's book", () => {
    const published = expectedMinutesFrom(v2);
    expect(published("star")).toBe(numbers.get("star")?.v2ExpectedMinutes);
    expect(published("wing")).toBe(30);
    expect(published("nobody")).toBeNull();
    expect(impactFrom(v2, V2)("nobody")).toBeNull();
  });

  it("v2m throws the injury exit out; v2 does not", () => {
    expect(numbers.get("star")?.expectedMinutes).toBe(34);
    expect(numbers.get("star")?.v2ExpectedMinutes).toBeLessThan(30);
    expect(numbers.get("star")?.impact).toBeGreaterThan(impactFrom(v2, V2)("star") as number);
  });

  it("the shared check accepts the index the job builds and rejects one that differs", () => {
    const index = withInTesting(
      { ...derivePlayerFiles({ ...base, impact: impactFrom(v2, V2), expectedMinutes: expectedMinutesFrom(v2) }).index, players: [] },
      V2M_MODEL_VERSION,
      (athleteId) => inTestingOf(numbers, athleteId),
    );
    const entry = (athleteId: string, name: string) => ({
      ...derivePlayerFiles(base).index.players[0],
      athleteId,
      name,
      impact: impactFrom(v2, V2)(athleteId),
      expectedMinutes: expectedMinutesFrom(v2)(athleteId),
      inTesting: inTestingOf(numbers, athleteId),
    });
    const good: PlayerIndexFile = { ...index, players: [entry("star", "Star"), entry("wing", "Wing"), entry("nobody", "Nobody")] };
    expect(inTestingProblems(good, numbers)).toEqual([]);
    expect(inTestingProblems({ ...good, inTestingModel: "live-2026.27-v5" }, numbers)).toHaveLength(1);
    const wrongImpact = { ...good, players: good.players.map((player) => (player.athleteId === "star" ? { ...player, inTesting: { expectedMinutes: 34, impact: 9 } } : player)) };
    expect(inTestingProblems(wrongImpact, numbers)[0]).toMatch(/^Star \(star\): in testing/);
    const wrongMinutes = { ...good, players: good.players.map((player) => (player.athleteId === "wing" ? { ...player, expectedMinutes: 29.9 } : player)) };
    expect(inTestingProblems(wrongMinutes, numbers)[0]).toMatch(/published expected minutes 29.9/);
    const missingKey = { ...good, players: good.players.map((player) => (player.athleteId === "wing" ? { ...player, inTesting: undefined } : player)) };
    expect(inTestingProblems(missingKey, numbers)).toHaveLength(1);
  });
});
