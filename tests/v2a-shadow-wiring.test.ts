// v2a's shadow wiring (registration-v2a.md, "Wiring as built"), ported from v2m's (PR #50): the
// model it runs, the first date and the stop switch, the ledger rules, the job's shared check
// (the game page's charges included), the watchdog's constants and incidents, and the site files
// that must never carry v2a's rows.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { StoredLine } from "@/lib/season/box-scores";
import { LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION } from "@/lib/season/params";
import { V2A_FIRST_ET_DATE, V2A_MODEL_VERSION, V2A_STATUS_TABLE } from "@/lib/season/params-v2a";
import { V2M_INJURY_PARAMS, V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { V2M_MODEL } from "@/lib/season/params-v2m-live";
import { inV2aRange, V2A_MODEL, V2A_STOP_ET_DATE } from "@/lib/season/params-v2a-live";
import { V4_MODEL_VERSION } from "@/lib/season/params-v4";
import { V5_MODEL_VERSION } from "@/lib/season/params-v5";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { LedgerRow, MissedRow, SealRow, SeasonGame } from "@/lib/season/types";
import { expectedSiteFiles, isShadowPath, shadowV2aPath } from "../scripts/live/site-files";
import { shadowV2aFileOnDiskProblems, shadowV2aFileProblems } from "../scripts/live/v2a-shadow/check-v2a";
import { stageBSummary } from "@/lib/season/v2a-readout";
import { inTestingCharges, isV2aRow, SHADOW_V2A_FILE, shadowV2a, type ShadowV2aInput } from "../scripts/live/v2a-shadow/live-v2a";
import { isV2mRow } from "../scripts/live/v2m-shadow/live-v2m";
import { isV4Row } from "../scripts/live/v4/live-v4";
import { isV5Row } from "../scripts/live/v5-shadow/live-v5";
import { ledgerProblems } from "../scripts/live/verify-ledger";
// @ts-expect-error -- the watchdog is plain .mjs with no declaration file (one of the known tsc errors in v2m's, v4's and v5's wiring tests).
import { checkedKeys, decideWatchdog, V2A } from "../scripts/live/watchdog-decision.mjs";

const FIRST = V2A_FIRST_ET_DATE;

const seal = (overrides: Partial<SealRow> = {}): SealRow => ({
  type: "seal",
  gameId: "g1",
  etDate: FIRST,
  tipUtc: "2026-12-17T00:30:00.000Z",
  issuedAt: "2026-12-16T15:00:00.000Z",
  modelVersion: V2A_MODEL_VERSION,
  paramsHash: "x",
  ratingsHash: "y",
  homeId: "1",
  awayId: "2",
  homeWinProbability: 0.6,
  expectedMargin: 3,
  inputsIncomplete: false,
  missingGameIds: [],
  runId: "t",
  market: null,
  sealKind: "morning",
  reportAt: null,
  availabilityStale: false,
  availabilityMissing: true,
  absence: { home: 0, away: 0 },
  absencePoints: { home: 0, away: 0 },
  drivers: { home: [], away: [] },
  driversComplete: true,
  unfiled: { home: false, away: false },
  referenceModelVersion: REFERENCE_MODEL_VERSION,
  referenceHomeWinProbability: 0.55,
  ...overrides,
});
const missed = (overrides: Partial<MissedRow> = {}): MissedRow => ({
  type: "missed",
  gameId: "g9",
  etDate: FIRST,
  tipUtc: "2026-12-17T00:30:00.000Z",
  homeId: "1",
  awayId: "2",
  recordedAt: "2026-12-17T01:00:00.000Z",
  modelVersion: V2A_MODEL_VERSION,
  ...overrides,
});
const has = (problems: readonly string[], text: string) => problems.some((problem) => problem.includes(text));

describe("v2a runs v2m's model with the banded status table", () => {
  it("is V2M_MODEL with statusBands added and nothing else changed", () => {
    const { statusBands, ...rest } = V2A_MODEL;
    expect(statusBands).toBe(V2A_STATUS_TABLE);
    expect(rest).toEqual(V2M_MODEL);
    expect(V2A_MODEL.injury).toBe(V2M_INJURY_PARAMS);
  });
});

describe("v2a's dates", () => {
  it("keeps the watchdog's v2a constants equal to the params files", () => {
    expect(V2A.modelVersion).toBe(V2A_MODEL_VERSION);
    expect(V2A.firstEtDate).toBe(V2A_FIRST_ET_DATE);
    expect(V2A.stopEtDate).toBe(V2A_STOP_ET_DATE);
  });

  it("the range: from the first ET date, and with the stop switch set, to the stop date inclusive", () => {
    expect(inV2aRange("2026-12-15", "2026-12-16", null)).toBe(false);
    expect(inV2aRange("2026-12-16", "2026-12-16", null)).toBe(true);
    expect(inV2aRange("2027-06-01", "2026-12-16", null)).toBe(true);
    expect(inV2aRange("2027-01-05", "2026-12-16", "2027-01-05")).toBe(true);
    expect(inV2aRange("2027-01-06", "2026-12-16", "2027-01-05")).toBe(false);
    expect(inV2aRange("2026-12-20", null, null)).toBe(false);
  });
});

describe("verify-ledger's v2a rules", () => {
  it("accepts a v2a seal on its first date in v2's shape", () => {
    expect(ledgerProblems([seal()])).toEqual([]);
  });

  it("rejects a v2a seal before V2A_FIRST_ET_DATE", () => {
    expect(has(ledgerProblems([seal({ etDate: "2026-12-15" })]), "v2a seal for g1 on 2026-12-15, outside v2a's ET dates")).toBe(true);
  });

  it("rejects a v2a seal that stores a policy revision, has no seal kind, or lacks v1's reference", () => {
    expect(has(ledgerProblems([seal({ policyRevision: 3 })]), "v2a seal for g1 stores a policy revision")).toBe(true);
    expect(has(ledgerProblems([seal({ sealKind: undefined })]), "v2a seal for g1 has no seal kind")).toBe(true);
    expect(has(ledgerProblems([seal({ referenceModelVersion: LIVE_MODEL_VERSION })]), "v2a seal for g1 does not carry v1's reference")).toBe(true);
  });

  it("rejects a v2a missed row before its first date", () => {
    expect(has(ledgerProblems([missed({ etDate: "2026-12-15" })]), "v2a missed row")).toBe(true);
    expect(ledgerProblems([missed()])).toEqual([]);
  });

  it("with the stop switch set, rejects a v2a seal or missed row after it and accepts one inside", async () => {
    vi.resetModules();
    vi.doMock("@/lib/season/params-v2a-live", async (original) => ({ ...(await original<object>()), V2A_STOP_ET_DATE: "2027-01-05" }));
    const { ledgerProblems: stopped } = await import("../scripts/live/verify-ledger");
    expect(stopped([seal({ etDate: "2027-01-05" })])).toEqual([]);
    expect(has(stopped([seal({ etDate: "2027-01-06" })]), "outside v2a's ET dates")).toBe(true);
    expect(has(stopped([missed({ etDate: "2027-01-06" })]), "v2a missed row")).toBe(true);
    vi.doUnmock("@/lib/season/params-v2a-live");
    vi.resetModules();
  });

  it("tells v2a's rows apart from every other version's", () => {
    const rows: LedgerRow[] = [
      seal(),
      seal({ modelVersion: LIVE_MODEL_VERSION }),
      seal({ modelVersion: REFERENCE_MODEL_VERSION }),
      seal({ modelVersion: V4_MODEL_VERSION }),
      seal({ modelVersion: V5_MODEL_VERSION }),
      missed(),
      { type: "result", gameId: "g1", homeScore: 100, awayScore: 90, recordedAt: "2026-12-17T03:00:00.000Z" },
      seal({ modelVersion: V2M_MODEL_VERSION }),
    ];
    expect(rows.map(isV2aRow)).toEqual([true, false, false, false, false, true, false, false]);
    expect(rows.map(isV4Row)).toEqual([false, false, false, true, false, false, false, false]);
    expect(rows.map(isV5Row)).toEqual([false, false, false, false, true, false, false, false]);
    expect(rows.map(isV2mRow)).toEqual([false, false, false, false, false, false, false, true]);
  });
});

// A tiny season around v2a's first date: two finals before it, one tipped game on the slate that
// v2a never sealed, and one later game on the slate.
const TEAM = (index: number) => SEASON_TEAMS[index].id;
const game = (id: string, etDate: string, tipUtc: string, status: SeasonGame["status"], home: number, away: number): SeasonGame => ({
  id,
  season: 2027,
  kind: "regular",
  tipUtc,
  etDate,
  homeId: TEAM(home),
  awayId: TEAM(away),
  neutral: false,
  status,
  homeScore: status === "final" ? 101 : null,
  awayScore: status === "final" ? 99 : null,
});
const GAMES: SeasonGame[] = [
  game("before-a", "2026-12-14", "2026-12-15T00:30:00.000Z", "final", 0, 1),
  game("before-b", "2026-12-15", "2026-12-16T00:30:00.000Z", "final", 2, 3),
  game("first-early", "2026-12-16", "2026-12-16T14:00:00.000Z", "final", 4, 5),
  game("first-late", "2026-12-16", "2026-12-17T00:30:00.000Z", "scheduled", 0, 2),
];
const BOX: Record<string, Record<string, StoredLine[]>> = {
  "before-a": { [TEAM(0)]: [["p0", 34, 20]], [TEAM(1)]: [["p1", 34, 18]] },
  "before-b": { [TEAM(2)]: [["p2", 34, 20]], [TEAM(3)]: [["p3", 34, 18]] },
};
function baseInput(overrides: Partial<ShadowV2aInput> = {}): ShadowV2aInput {
  return {
    season: 2027,
    seasonLabel: "2026-27",
    slate: "2026-12-16",
    nowIso: "2026-12-16T15:00:00.000Z",
    runId: "t",
    history: [],
    seasonGames: GAMES,
    ledger: [],
    report: { point: null, stale: false, missing: true },
    source: { boxScores: (gameId) => BOX[gameId], availability: () => null },
    nameOf: (athleteId) => athleteId,
    marketFor: () => null,
    priorHomeWinRate: 0.58,
    firstEtDate: "2026-12-16",
    stopEtDate: null,
    ...overrides,
  };
}

describe("shadowV2a", () => {
  it("writes nothing before its first ET date, or with no first date", () => {
    const before = baseInput({ slate: "2026-12-15", nowIso: "2026-12-15T15:00:00.000Z" });
    expect(shadowV2a(before)).toEqual({ seals: [], missed: [], shadow: null });
    expect(shadowV2a({ ...baseInput(), firstEtDate: null })).toEqual({ seals: [], missed: [], shadow: null });
  });

  it("from its first date seals the later game in v2's shape with no policy revision", () => {
    const out = shadowV2a(baseInput());
    expect(out.seals.map((row) => [row.gameId, row.sealKind])).toEqual([["first-late", "morning"]]);
    const [row] = out.seals;
    expect(row.modelVersion).toBe(V2A_MODEL_VERSION);
    expect(row.policyRevision).toBeUndefined();
    expect(row.referenceModelVersion).toBe(REFERENCE_MODEL_VERSION);
    expect(row.driversComplete).toBe(true);
    // The tipped game is not missed: a version misses only games after its own first seal.
    expect(out.missed).toEqual([]);
    // Nothing before the first date is ever v2a's, sealed or missed.
    expect([...out.seals, ...out.missed].every((entry) => entry.type !== "result" && entry.etDate >= "2026-12-16")).toBe(true);
    expect(ledgerProblems([...out.seals, ...out.missed])).toEqual([]);
    expect(out.shadow).toMatchObject({ version: 1, modelVersion: V2A_MODEL_VERSION, firstEtDate: "2026-12-16", stopEtDate: null, slate: "2026-12-16" });
    expect(out.shadow?.record).toMatchObject({ modelVersion: V2A_MODEL_VERSION, sealed: 1, scored: 0, missed: 0, brier: null });
  });

  it("a later run seals the final, and v2's rows in the ledger never count as v2a's", () => {
    const first = shadowV2a(baseInput());
    const v2Morning = seal({ gameId: "first-late", modelVersion: LIVE_MODEL_VERSION, policyRevision: undefined });
    const later = shadowV2a(baseInput({ nowIso: "2026-12-17T00:00:00.000Z", ledger: [v2Morning, ...first.seals, ...first.missed] }));
    expect(later.seals.map((row) => [row.gameId, row.sealKind])).toEqual([["first-late", "final"]]);
    expect(later.missed).toEqual([]);
    expect(later.shadow?.record.sealed).toBe(1);
  });

  it("with the stop switch set, a game after it gets no v2a seal and no missed row; the file names the stop", () => {
    // v2a sealed before-a on the 10th; the stop switch is the 11th.
    const earlier = seal({ gameId: "before-a", etDate: "2026-12-14", tipUtc: "2026-12-15T00:30:00.000Z", issuedAt: "2026-12-14T15:00:00.000Z" });
    const out = shadowV2a(baseInput({ ledger: [earlier], firstEtDate: "2026-12-14", stopEtDate: "2026-12-15" }));
    expect(out.seals).toEqual([]);
    // before-b (the 11th) is inside the range and was never sealed; first-early and first-late are after the stop.
    expect(out.missed.map((row) => row.gameId)).toEqual(["before-b"]);
    expect(out.shadow?.stopEtDate).toBe("2026-12-15");
    expect(out.shadow?.record.sealed).toBe(1);
  });

  it("the shared check accepts the file on its own ledger and rejects a wrong version, date or an overcounted record", () => {
    const out = shadowV2a(baseInput({ firstEtDate: V2A_FIRST_ET_DATE, stopEtDate: V2A_STOP_ET_DATE }));
    const all = [...out.seals, ...out.missed];
    const file = JSON.parse(JSON.stringify(out.shadow));
    expect(shadowV2aFileProblems(file, all)).toEqual([]);
    expect(has(shadowV2aFileProblems({ ...file, modelVersion: V5_MODEL_VERSION }, all), "not v2a's")).toBe(true);
    expect(has(shadowV2aFileProblems({ ...file, firstEtDate: "2026-12-01" }, all), "first ET date")).toBe(true);
    expect(has(shadowV2aFileProblems({ ...file, stopEtDate: "2026-12-20" }, all), "stop date")).toBe(true);
    expect(has(shadowV2aFileProblems(file, []), "more than v2a sealed")).toBe(true);
    expect(has(shadowV2aFileProblems({ ...file, record: { ...file.record, scored: 1, brier: null } }, all), "Brier")).toBe(true);
  });

  it("carries Stage B's standing, and the check holds it to the ledger", () => {
    const out = shadowV2a(baseInput({ firstEtDate: V2A_FIRST_ET_DATE, stopEtDate: V2A_STOP_ET_DATE }));
    const all = [...out.seals, ...out.missed];
    expect(out.shadow?.stageB).toEqual(stageBSummary(all));
    expect(out.shadow?.stageB).toMatchObject({ firstEtDate: "2026-12-16", lastEtDate: "2027-04-11", registeredGames: 500, counted: 0, completeBy: null, reading: null });
    const file = JSON.parse(JSON.stringify(out.shadow));
    expect(has(shadowV2aFileProblems({ ...file, stageB: undefined }, all), "no Stage B")).toBe(true);
    expect(has(shadowV2aFileProblems({ ...file, stageB: { ...file.stageB, counted: 3 } }, all), "more than the ledger gives")).toBe(true);
    expect(has(shadowV2aFileProblems({ ...file, stageB: { ...file.stageB, registeredGames: 400 } }, all), "registered")).toBe(true);
    const fake = { games: 1, firstGameEtDate: "2026-12-16", lastGameEtDate: "2026-12-16", d: { estimate: 0, lower: 0, upper: 0, draws: 10000, dates: 1 }, word: "not settled", prefixRows: 1 };
    expect(has(shadowV2aFileProblems({ ...file, stageB: { ...file.stageB, reading: fake, completeBy: "games" } }, all), "not the one the ledger gives")).toBe(true);
    expect(has(shadowV2aFileProblems({ ...file, stageB: { ...file.stageB, completeBy: "games" } }, all), "exactly when")).toBe(true);
    // A stored file written before later results counts fewer games than the ledger now gives: still accepted.
    expect(shadowV2aFileProblems(file, [...all, seal({ gameId: "x", modelVersion: LIVE_MODEL_VERSION })])).toEqual([]);
  });

  it("checks the file already on disk the same way, without throwing", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "v2a-shadow-stored-"));
    try {
      const stored = path.join(directory, "shadow-v2a.json");
      expect(shadowV2aFileOnDiskProblems(stored, [])).toBeNull();
      const out = shadowV2a(baseInput({ firstEtDate: V2A_FIRST_ET_DATE, stopEtDate: V2A_STOP_ET_DATE }));
      const all = [...out.seals, ...out.missed];
      fs.writeFileSync(stored, `${JSON.stringify(out.shadow)}\n`);
      expect(shadowV2aFileOnDiskProblems(stored, all)).toEqual([]);
      // A file written before the stop switch was set no longer matches the constant.
      const stopped = shadowV2a(baseInput({ firstEtDate: V2A_FIRST_ET_DATE, stopEtDate: "2026-12-16" }));
      fs.writeFileSync(stored, `${JSON.stringify(stopped.shadow)}\n`);
      expect(has(shadowV2aFileOnDiskProblems(stored, all) ?? [], "stop date")).toBe(true);
      fs.writeFileSync(stored, "{ not json");
      expect(has(shadowV2aFileOnDiskProblems(stored, all) ?? [], "could not be checked")).toBe(true);
      fs.rmSync(stored);
      fs.mkdirSync(stored);
      expect(has(shadowV2aFileOnDiskProblems(stored, all) ?? [], "could not be checked")).toBe(true);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("the game page's in-testing charges", () => {
  const driver = (athleteId: string, status: "O" | "Q" | "P", points: number) => ({ athleteId, name: athleteId.toUpperCase(), status, points });
  const withDrivers = (modelVersion: string, home: ReturnType<typeof driver>[], overrides: Partial<SealRow> = {}) =>
    seal({ modelVersion, sealKind: "final", runId: "r1", drivers: { home, away: [] }, ...overrides });
  const v2 = withDrivers(LIVE_MODEL_VERSION, [driver("a", "Q", 2.0)], { policyRevision: 3 });
  const v2m = withDrivers(V2M_MODEL_VERSION, [driver("a", "Q", 2.0), driver("b", "O", 1.0), driver("c", "P", 0.4)]);
  const v2a = withDrivers(V2A_MODEL_VERSION, [driver("a", "Q", 1.2), driver("b", "O", 1.0), driver("c", "P", 0.35)]);

  it("keeps the players whose v2a charge differs by 0.1 points or more from v2's or v2m's seal of the same run and kind", () => {
    expect(inTestingCharges([v2, v2m, v2a])).toEqual({
      g1: [
        {
          sealKind: "final",
          runId: "r1",
          players: [
            { athleteId: "a", name: "A", side: "home", status: "Q", points: 1.2 },
            // v2 does not charge b: 1.0 against 0 differs; v2m's 1.0 does not.
            { athleteId: "b", name: "B", side: "home", status: "O", points: 1 },
            // c: 0.35 against v2m's 0.4 (under 0.1) and v2's 0 (0.35): kept for v2.
            { athleteId: "c", name: "C", side: "home", status: "P", points: 0.35 },
          ],
        },
      ],
    });
  });

  it("a player v2a does not charge but another seal does is kept at 0; nothing without a seal of the same run and kind", () => {
    const v2aNone = withDrivers(V2A_MODEL_VERSION, []);
    expect(inTestingCharges([v2, v2aNone])).toEqual({ g1: [{ sealKind: "final", runId: "r1", players: [{ athleteId: "a", name: "A", side: "home", status: "Q", points: 0 }] }] });
    expect(inTestingCharges([v2, withDrivers(V2A_MODEL_VERSION, [driver("a", "Q", 1.2)], { runId: "r2" })])).toEqual({});
    expect(inTestingCharges([v2, withDrivers(V2A_MODEL_VERSION, [driver("a", "Q", 1.2)], { sealKind: "morning" })])).toEqual({});
    expect(inTestingCharges([withDrivers(V2A_MODEL_VERSION, [driver("a", "Q", 1.95)]), v2])).toEqual({});
  });

  it("the shared check holds the stored charges to the ledger, and accepts a file that predates later seals", () => {
    const ledger = [v2, v2m, v2a];
    const out = shadowV2a(baseInput({ firstEtDate: V2A_FIRST_ET_DATE, stopEtDate: V2A_STOP_ET_DATE }));
    const all = [...out.seals, ...out.missed, ...ledger];
    const file = { ...JSON.parse(JSON.stringify(out.shadow)), inTesting: inTestingCharges(all) };
    expect(Object.keys(file.inTesting)).toEqual(["g1"]);
    expect(shadowV2aFileProblems(file, all)).toEqual([]);
    expect(shadowV2aFileProblems({ ...file, inTesting: {} }, all)).toEqual([]);
    const tampered = JSON.parse(JSON.stringify(file.inTesting));
    tampered.g1[0].players[0].points = 1.3;
    expect(has(shadowV2aFileProblems({ ...file, inTesting: tampered }, all), "not the ones the ledger gives")).toBe(true);
    expect(has(shadowV2aFileProblems({ ...file, inTesting: { zz: [{ sealKind: "final", runId: "r1", players: [] }] } }, all), "not the ones the ledger gives")).toBe(true);
    expect(has(shadowV2aFileProblems({ ...file, inTesting: undefined }, all), "no in-testing charges")).toBe(true);
  });
});

describe("site files never carry v2a's rows", () => {
  it("names v2a's shadow file as a shadow path", () => {
    expect(shadowV2aPath("2026-27")).toBe(SHADOW_V2A_FILE("2026-27"));
    expect(isShadowPath("site/2026-27/shadow-v2a.json", "2026-27")).toBe(true);
  });

  it("derives the same day and month files with or without v2a's rows in the ledger", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "v2a-site-files-"));
    try {
      const write = (rows: LedgerRow[]) => {
        fs.mkdirSync(path.join(directory, "ledger"), { recursive: true });
        fs.writeFileSync(path.join(directory, "ledger", "2026-27.jsonl"), `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
        fs.writeFileSync(path.join(directory, "state.json"), "{}\n");
      };
      const v2 = seal({ modelVersion: LIVE_MODEL_VERSION, gameId: "g1", policyRevision: 3 });
      const result: LedgerRow = { type: "result", gameId: "g1", homeScore: 100, awayScore: 90, recordedAt: "2026-12-17T03:00:00.000Z" };
      write([v2, result]);
      const without = expectedSiteFiles(directory, 2027, "2026-27");
      write([v2, seal({ gameId: "g1" }), missed({ gameId: "g2" }), result]);
      const withV2a = expectedSiteFiles(directory, 2027, "2026-27");
      expect([...withV2a.keys()]).toEqual([...without.keys()]);
      for (const [relative, content] of without) expect(withV2a.get(relative)).toBe(content);
      expect([...withV2a.values()].some((content) => content.includes(V2A_MODEL_VERSION))).toBe(false);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it("keeps v2a's rows out of the day and month files once v2m is published", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "v2a-site-files-v2m-"));
    try {
      const write = (rows: LedgerRow[]) => {
        fs.mkdirSync(path.join(directory, "ledger"), { recursive: true });
        fs.writeFileSync(path.join(directory, "ledger", "2026-27.jsonl"), `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
        fs.writeFileSync(path.join(directory, "state.json"), `${JSON.stringify({ modelVersion: V2M_MODEL_VERSION })}\n`);
      };
      const v2m = seal({ modelVersion: V2M_MODEL_VERSION, gameId: "g1", policyRevision: 3 });
      const result: LedgerRow = { type: "result", gameId: "g1", homeScore: 100, awayScore: 90, recordedAt: "2026-12-17T03:00:00.000Z" };
      write([v2m, result]);
      const without = expectedSiteFiles(directory, 2027, "2026-27");
      expect([...without.values()].some((content) => content.includes(V2M_MODEL_VERSION))).toBe(true);
      write([v2m, seal({ gameId: "g1" }), missed({ gameId: "g2" }), result]);
      const withV2a = expectedSiteFiles(directory, 2027, "2026-27");
      expect([...withV2a.keys()]).toEqual([...without.keys()]);
      for (const [relative, content] of without) expect(withV2a.get(relative)).toBe(content);
      expect([...withV2a.values()].some((content) => content.includes(V2A_MODEL_VERSION))).toBe(false);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("the watchdog's missing-seal check for v2a", () => {
  const now = "2026-12-17T15:00:00.000Z";
  const games = [
    { id: "before", etDate: "2026-12-15", tipUtc: "2026-12-16T01:00:00.000Z", status: "final", homeId: "1", awayId: "2" },
    { id: "first", etDate: "2026-12-16", tipUtc: "2026-12-17T01:00:00.000Z", status: "final", homeId: "3", awayId: "4" },
    { id: "later", etDate: "2026-12-17", tipUtc: "2026-12-17T14:00:00.000Z", status: "final", homeId: "5", awayId: "6" },
  ];
  const ledger = games.flatMap((entry) => [
    { type: "seal", gameId: entry.id, modelVersion: LIVE_MODEL_VERSION, sealKind: "final" },
    { type: "seal", gameId: entry.id, modelVersion: V4_MODEL_VERSION, sealKind: "final" },
    { type: "seal", gameId: entry.id, modelVersion: V5_MODEL_VERSION, sealKind: "final" },
    { type: "seal", gameId: entry.id, modelVersion: V2M_MODEL_VERSION, sealKind: "final" },
  ]);
  const keysWith = (v2a: { modelVersion: string; firstEtDate: string | null; stopEtDate: string | null }, rows: object[] = ledger) =>
    decideWatchdog({ now, workflowState: "active", runs: [], state: null, games, ledger: rows, v2a })
      .alerts.map((alert: { key: string }) => alert.key)
      .filter((key: string) => key.includes("unsealed"));

  it("reports a missing v2a seal under its own key, only from its first date and up to the stop switch", () => {
    const open = { ...V2A, firstEtDate: "2026-12-16", stopEtDate: null };
    expect(keysWith(open)).toEqual(["shadow-v2a-unsealed-first", "shadow-v2a-unsealed-later"]);
    expect(keysWith({ ...open, stopEtDate: "2026-12-16" })).toEqual(["shadow-v2a-unsealed-first"]);
    expect(keysWith({ ...open, firstEtDate: null })).toEqual([]);
    const sealed = [...ledger, { type: "seal", gameId: "first", modelVersion: V2A_MODEL_VERSION, sealKind: "morning" }];
    expect(keysWith(open, sealed)).toEqual(["shadow-v2a-unsealed-later"]);
    const alert = decideWatchdog({ now, workflowState: "active", runs: [], state: null, games, ledger, v2a: open }).alerts.find(
      (entry: { key: string }) => entry.key === "shadow-v2a-unsealed-first",
    );
    expect(alert.kind).toBe("state");
    expect(alert.text).toMatch(/^Shadow model v2a \(in testing, not published\): game first/);
  });

  it("checks an open v2a key while its game is watched, and retires it after", () => {
    const site = { enabled: false, health: null, publication: null, pages: [] };
    const checked = checkedKeys({ now, workflowState: "active", runs: [], state: null, games, ledger, attempted: [], site });
    expect(checked.has("shadow-v2a-unsealed-first")).toBe(true);
    const later = checkedKeys({ now: "2026-12-20T15:00:00.000Z", workflowState: "active", runs: [], state: null, games, ledger, attempted: [], site });
    expect(later.retired("shadow-v2a-unsealed-first")).toBe(true);
  });
});
