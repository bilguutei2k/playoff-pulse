// The game page's seals: which model was the published one on a slate, the table's rows and
// tiles, the words for a seal that is not there, and the full list with its chart's points.

import { describe, expect, it } from "vitest";
import type { LiveState, SealRow } from "@/lib/season/types";
import type { DayGame } from "@/lib/view/day";
import { buildGameDetail, publishedVersionOn, versionRoleOn } from "@/lib/view/game";
import { sealSeries } from "@/lib/view/game-page";
import { sealHeadNote, sealNote, sealRecords, sealTable, versionWords } from "@/lib/view/game-seals";

const [ATL, BOS] = ["1", "2"];
const V1 = "live-2026.27-v1";
const V2 = "live-2026.27-v2";
const V2M = "live-2026.27-v2m";
const MORNING = "2026-12-16T11:00:00Z"; // 3:00 AM PST
const FINAL = "2026-12-17T02:00:00Z"; // 6:00 PM PST

type Kind = "morning" | "reissued" | "final";
/** One seal; without a kind it is a v1 row, which carries no injury fields either. */
const seal = (modelVersion: string, p: number, kind?: Kind, issuedAt = kind === "final" ? FINAL : MORNING): SealRow =>
  ({
    type: "seal",
    gameId: "g1",
    etDate: "2026-12-16",
    tipUtc: "2026-12-17T03:00:00Z",
    issuedAt,
    modelVersion,
    paramsHash: "p",
    ratingsHash: `r-${modelVersion}`,
    homeId: BOS,
    awayId: ATL,
    homeWinProbability: p,
    expectedMargin: (p - 0.5) * 30,
    inputsIncomplete: false,
    missingGameIds: [],
    runId: "42",
    market: null,
    ...(kind ? { sealKind: kind, reportAt: "2026-12-16T18:00:00", absencePoints: { home: 1, away: 2 } } : {}),
  }) as SealRow;

/** Level ratings: enough for a margin to be split, and nothing here reads the split. */
const state = {
  teamGameDates: {},
  ratings: { mean: new Array(31).fill(0), cov: new Array(31 * 31).fill(0) },
  params: { sigma: 12, b2b: 1.5, hcaPlayoffDelta: 0 },
  ratingsHash: "r",
} as unknown as LiveState;

function gameOf(rows: SealRow[], over: Partial<DayGame> = {}): DayGame {
  return {
    id: "g1",
    kind: "regular",
    tipUtc: "2026-12-17T03:00:00Z",
    etDate: "2026-12-16",
    homeId: BOS,
    awayId: ATL,
    neutral: false,
    status: "final",
    statusDetail: "Final",
    homeScore: 110,
    awayScore: 100,
    projection: null,
    sealRows: rows,
    forecast: null,
    ...over,
  } as unknown as DayGame;
}
/** The detail without a shown number: the published version comes first. */
const detailOf = (game: DayGame) => buildGameDetail({ state, game, storeGames: [] });
const tableOf = (rows: SealRow[], over: Partial<DayGame> = {}) => {
  const game = gameOf(rows, over);
  const detail = detailOf(game);
  return { game, detail, table: sealTable(game, detail) };
};
const full = [seal(V1, 0.52), seal(V2, 0.6, "morning"), seal(V2, 0.64, "final"), seal(V2M, 0.62, "morning"), seal(V2M, 0.66, "final")];

describe("the model published on a slate", () => {
  it("was v1 for the first day, then v2, then v2m from December 15", () => {
    expect(publishedVersionOn("2026-11-01")).toBe(V1);
    expect(publishedVersionOn("2026-11-02")).toBe(V2);
    expect(publishedVersionOn("2026-12-14")).toBe(V2);
    expect(publishedVersionOn("2026-12-15")).toBe(V2M);
    expect(publishedVersionOn("2027-04-01")).toBe(V2M);
  });

  it("gives every version its role on that day, not today's", () => {
    expect(versionRoleOn(V2, "2026-12-07")).toBe("published");
    expect(versionRoleOn(V2, "2026-12-16")).toBe("reference");
    expect(versionRoleOn(V2M, "2026-12-13")).toBe("testing");
    expect(versionRoleOn(V2M, "2026-12-16")).toBe("published");
    expect(versionRoleOn(V1, "2026-11-01")).toBe("published");
    expect(versionRoleOn(V1, "2026-12-16")).toBe("reference");
  });

  it("is in words, with v1's missing injuries said even when it was the published one", () => {
    expect(versionWords("published", [seal(V2, 0.5, "final")])).toBe("published");
    expect(versionWords("testing", [seal(V2M, 0.5, "final")])).toBe("in testing then");
    expect(versionWords("reference", [null, seal(V1, 0.5)])).toBe("no injuries");
    expect(versionWords("published", [seal(V1, 0.5)])).toBe("published, no injuries");
  });
});

describe("the table", () => {
  it("has a row a version, the published one first and v1 last, with both seals and a Brier score", () => {
    const { table } = tableOf(full);
    expect(table.rows.map((row) => [row.name, row.note])).toEqual([["v2m", "published"], ["v2", "reference"], ["v1", "no injuries"]]);
    expect([table.morningAt, table.finalAt]).toEqual(["3:00 AM", "6:00 PM"]);
    expect(table.rows[0].morning?.favorite).toEqual({ code: "BOS", percent: 62 });
    expect(table.rows[0].final?.favorite).toEqual({ code: "BOS", percent: 66 });
    // (1 - 0.66)^2
    expect(table.rows[0].brier).toBe("0.116");
  });

  it("puts one seal a version in the tile: the final one, or a single seal", () => {
    const { table } = tableOf(full);
    expect(table.rows.map((row) => [row.morning?.scored, row.final?.scored])).toEqual([[false, true], [false, true], [true, undefined]]);
    expect(sealHeadNote(table)).toBe("Never edited. Only the number in the tile counts.");
  });

  it("scores the morning seal, and says None, when no final seal was made", () => {
    const { table } = tableOf([seal(V1, 0.52), seal(V2M, 0.62, "morning")]);
    expect(table.rows[0]).toMatchObject({ final: null, noFinal: "None", brier: "0.144" });
    expect(table.rows[0].morning?.scored).toBe(true);
    // v1 makes no final seal, so none is missing.
    expect(table.rows[1].noFinal).toBe("");
  });

  it("has the final seal due before tip, with no tile until it is made", () => {
    const { game, table } = tableOf([seal(V1, 0.52), seal(V2M, 0.62, "morning")], { status: "scheduled", homeScore: null, awayScore: null });
    expect(table.rows[0]).toMatchObject({ noFinal: "Due", brier: null });
    expect(table.rows[0].morning?.scored).toBe(false);
    expect(table.rows[1].morning?.scored).toBe(true);
    expect(sealNote(game, table)).toBe("Scored when the game ends.");
  });

  it("gives a reissued seal its own line and time, and keeps the first", () => {
    const again = seal(V2M, 0.7, "reissued", "2026-12-16T16:30:00Z");
    const { game, table } = tableOf([seal(V2M, 0.62, "morning"), again]);
    expect(table.rows[0].morning).toMatchObject({ favorite: { percent: 62 }, scored: false });
    expect(table.rows[0].reissued).toMatchObject({ favorite: { percent: 70 }, scored: true, clock: "8:30 AM", at: "8:30 AM PST" });
    expect(sealNote(game, table)).toMatch(/reissued once a usable injury report arrived; both stay\.$/);
  });

  it("prints a seal's own time when it is not the column's", () => {
    const { table } = tableOf([seal(V2M, 0.62, "final"), seal(V2, 0.6, "final", "2026-12-17T02:20:00Z")]);
    expect(table.rows[0].final?.clock).toBeNull();
    expect(table.rows[1].final?.clock).toBe("6:20 PM");
  });

  it("scores nothing while a game is off", () => {
    const { game, table } = tableOf(full.slice(0, 2), { status: "postponed", homeScore: null, awayScore: null });
    expect(table.rows.flatMap((row) => [row.morning?.scored, row.final?.scored]).filter(Boolean)).toEqual([]);
    expect(table.rows[0].noFinal).toBe("None");
    expect(sealHeadNote(table)).toBe("Never edited");
    expect(sealNote(game, table)).toMatch(/has not been played/);
    const canceled = tableOf(full, { status: "canceled", homeScore: null, awayScore: null });
    expect(sealNote(canceled.game, canceled.table)).toMatch(/was not played/);
  });
});

describe("every seal, for the last section", () => {
  it("lists each row as it was written, with its report, ratings and run", () => {
    const { game, detail } = tableOf(full);
    const records = sealRecords(game, detail);
    expect(records.map((row) => [row.version, row.kind, row.scored])).toEqual([
      ["v2m", "Morning", false],
      ["v2m", "Final", true],
      ["v2", "Morning", false],
      ["v2", "Final", true],
      ["v1", "Only seal", true],
    ]);
    expect(records[0]).toMatchObject({ ratingsHash: `r-${V2M}`, runId: "42", reportAt: "2026-12-16T18:00:00" });
    expect(records[4].reportAt).toBeNull();
    expect(new Set(records.map((row) => row.key)).size).toBe(records.length);
  });

  it("joins the first version's seals and leaves the others as open squares", () => {
    const { game, detail } = tableOf(full, {
      forecast: { source: "sealed", modelVersion: V2, expectedMargin: 4, homeWinProbability: 0.64, absencePoints: null, issuedAt: FINAL } as unknown as DayGame["forecast"],
    });
    // The number shown is v2's, so v2 leads here although v2m was the published one.
    expect(detail.versions[0].modelVersion).toBe(V2);
    const series = sealSeries(game, detail)!;
    expect(series.teamId).toBe(BOS);
    expect(series.points.filter((point) => !point.reference).map((point) => [point.label, point.percent])).toEqual([["Morning", 60], ["Final", 64]]);
    expect(new Set(series.points.filter((point) => point.reference).map((point) => point.label))).toEqual(new Set(["v1", "v2m"]));
    expect(series.min).toBe(50);
  });

  it("is nothing when nothing was sealed", () => {
    const { game, detail, table } = tableOf([]);
    expect(sealSeries(game, detail)).toBeNull();
    expect(table.rows).toEqual([]);
    expect(sealRecords(game, detail)).toEqual([]);
  });
});
