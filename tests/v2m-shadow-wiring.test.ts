// v2m's shadow wiring (registration-v2m.md, "Wiring as built"): the live copy of v2's live path,
// the first date and the stop switch, the ledger rules, the job's shared check, the watchdog's
// constants and incidents, and the site files that must never carry v2m's rows.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { StoredLine } from "@/lib/season/box-scores";
import { LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION } from "@/lib/season/params";
import { V2M_FIRST_ET_DATE, V2M_INJURY_PARAMS, V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { inV2mRange, V2M_MODEL, V2M_STOP_ET_DATE } from "@/lib/season/params-v2m-live";
import { V4_MODEL_VERSION } from "@/lib/season/params-v4";
import { V5_MODEL_VERSION } from "@/lib/season/params-v5";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { LedgerRow, MissedRow, SealRow, SeasonGame } from "@/lib/season/types";
import { expectedSiteFiles, isShadowPath, shadowV2mPath } from "../scripts/live/site-files";
import { shadowV2mFileOnDiskProblems, shadowV2mFileProblems } from "../scripts/live/v2m-shadow/check";
import { stageBSummary } from "@/lib/season/v2m-readout";
import { isV2mRow, SHADOW_V2M_FILE, shadowV2m, type ShadowV2mInput } from "../scripts/live/v2m-shadow/live-v2m";
import { isV4Row } from "../scripts/live/v4/live-v4";
import { isV5Row } from "../scripts/live/v5-shadow/live-v5";
import { ledgerProblems } from "../scripts/live/verify-ledger";
import { checkedKeys, decideWatchdog, V2M } from "../scripts/live/watchdog-decision.mjs";

const BEGIN = "// ---- v2m: begin ----";
const END = "// ---- v2m: end ----";
const FIRST = V2M_FIRST_ET_DATE;

const seal = (overrides: Partial<SealRow> = {}): SealRow => ({
  type: "seal",
  gameId: "g1",
  etDate: FIRST,
  tipUtc: "2026-12-13T00:30:00.000Z",
  issuedAt: "2026-12-12T15:00:00.000Z",
  modelVersion: V2M_MODEL_VERSION,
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
  tipUtc: "2026-12-13T00:30:00.000Z",
  homeId: "1",
  awayId: "2",
  recordedAt: "2026-12-13T01:00:00.000Z",
  modelVersion: V2M_MODEL_VERSION,
  ...overrides,
});
const has = (problems: readonly string[], text: string) => problems.some((problem) => problem.includes(text));

describe("live-injury-v2m is live-injury with the v2m engine", () => {
  it("equals live-injury.ts once its marked block is removed and the one import path is v2's", () => {
    const read = (file: string) => fs.readFileSync(path.join(process.cwd(), "src/lib/season", file), "utf-8");
    const copy = read("live-injury-v2m.ts").split("\n");
    const kept: string[] = [];
    let open = false;
    let blocks = 0;
    for (const line of copy) {
      if (line.trim() === BEGIN) {
        expect(open).toBe(false);
        open = true;
        blocks += 1;
      } else if (line.trim() === END) {
        expect(open).toBe(true);
        open = false;
      } else if (!open) kept.push(line);
    }
    expect(blocks).toBe(1);
    const text = kept.join("\n");
    expect(text.split('from "@/lib/season/injury-model-v2m";').length).toBe(2);
    expect(text.includes('from "@/lib/season/injury-model";')).toBe(false);
    expect(text.replace('from "@/lib/season/injury-model-v2m";', 'from "@/lib/season/injury-model";')).toBe(read("live-injury.ts"));
  });

  it("runs v2's model with v2m's injury parameters and nothing else changed", () => {
    expect(V2M_MODEL.injury).toBe(V2M_INJURY_PARAMS);
    expect(V2M_MODEL.injury.minutes?.halfLife).toBe(5);
    const { injury, ...rest } = V2M_MODEL;
    void injury;
    expect(rest).toEqual({ params: expect.any(Object), statusTable: expect.any(Object), survival: expect.any(Object) });
  });
});

describe("v2m's dates", () => {
  it("keeps the watchdog's v2m constants equal to the params files", () => {
    expect(V2M.modelVersion).toBe(V2M_MODEL_VERSION);
    expect(V2M.firstEtDate).toBe(V2M_FIRST_ET_DATE);
    expect(V2M.stopEtDate).toBe(V2M_STOP_ET_DATE);
  });

  it("the range: from the first ET date, and with the stop switch set, to the stop date inclusive", () => {
    expect(inV2mRange("2026-12-11", "2026-12-12", null)).toBe(false);
    expect(inV2mRange("2026-12-12", "2026-12-12", null)).toBe(true);
    expect(inV2mRange("2027-06-01", "2026-12-12", null)).toBe(true);
    expect(inV2mRange("2027-01-05", "2026-12-12", "2027-01-05")).toBe(true);
    expect(inV2mRange("2027-01-06", "2026-12-12", "2027-01-05")).toBe(false);
    expect(inV2mRange("2026-12-20", null, null)).toBe(false);
  });
});

describe("verify-ledger's v2m rules", () => {
  it("accepts a v2m seal on its first date in v2's shape", () => {
    expect(ledgerProblems([seal()])).toEqual([]);
  });

  it("rejects a v2m seal before V2M_FIRST_ET_DATE", () => {
    expect(has(ledgerProblems([seal({ etDate: "2026-12-11" })]), "v2m seal for g1 on 2026-12-11, outside v2m's ET dates")).toBe(true);
  });

  it("rejects a v2m seal that stores a policy revision, has no seal kind, or lacks v1's reference", () => {
    expect(has(ledgerProblems([seal({ policyRevision: 3 })]), "v2m seal for g1 stores a policy revision")).toBe(true);
    expect(has(ledgerProblems([seal({ sealKind: undefined })]), "v2m seal for g1 has no seal kind")).toBe(true);
    expect(has(ledgerProblems([seal({ referenceModelVersion: LIVE_MODEL_VERSION })]), "v2m seal for g1 does not carry v1's reference")).toBe(true);
  });

  it("rejects a v2m missed row before its first date", () => {
    expect(has(ledgerProblems([missed({ etDate: "2026-12-11" })]), "v2m missed row")).toBe(true);
    expect(ledgerProblems([missed()])).toEqual([]);
  });

  it("with the stop switch set, rejects a v2m seal or missed row after it and accepts one inside", async () => {
    vi.resetModules();
    vi.doMock("@/lib/season/params-v2m-live", async (original) => ({ ...(await original<object>()), V2M_STOP_ET_DATE: "2027-01-05" }));
    const { ledgerProblems: stopped } = await import("../scripts/live/verify-ledger");
    expect(stopped([seal({ etDate: "2027-01-05" })])).toEqual([]);
    expect(has(stopped([seal({ etDate: "2027-01-06" })]), "outside v2m's ET dates")).toBe(true);
    expect(has(stopped([missed({ etDate: "2027-01-06" })]), "v2m missed row")).toBe(true);
    vi.doUnmock("@/lib/season/params-v2m-live");
    vi.resetModules();
  });

  it("tells v2m's rows apart from every other version's", () => {
    const rows: LedgerRow[] = [
      seal(),
      seal({ modelVersion: LIVE_MODEL_VERSION }),
      seal({ modelVersion: REFERENCE_MODEL_VERSION }),
      seal({ modelVersion: V4_MODEL_VERSION }),
      seal({ modelVersion: V5_MODEL_VERSION }),
      missed(),
      { type: "result", gameId: "g1", homeScore: 100, awayScore: 90, recordedAt: "2026-12-13T03:00:00.000Z" },
    ];
    expect(rows.map(isV2mRow)).toEqual([true, false, false, false, false, true, false]);
    expect(rows.map(isV4Row)).toEqual([false, false, false, true, false, false, false]);
    expect(rows.map(isV5Row)).toEqual([false, false, false, false, true, false, false]);
  });
});

// A tiny season around v2m's first date: two finals before it, one tipped game on the slate that
// v2m never sealed, and one later game on the slate.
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
  game("before-a", "2026-12-10", "2026-12-11T00:30:00.000Z", "final", 0, 1),
  game("before-b", "2026-12-11", "2026-12-12T00:30:00.000Z", "final", 2, 3),
  game("first-early", "2026-12-12", "2026-12-12T14:00:00.000Z", "final", 4, 5),
  game("first-late", "2026-12-12", "2026-12-13T00:30:00.000Z", "scheduled", 0, 2),
];
const BOX: Record<string, Record<string, StoredLine[]>> = {
  "before-a": { [TEAM(0)]: [["p0", 34, 20]], [TEAM(1)]: [["p1", 34, 18]] },
  "before-b": { [TEAM(2)]: [["p2", 34, 20]], [TEAM(3)]: [["p3", 34, 18]] },
};
function baseInput(overrides: Partial<ShadowV2mInput> = {}): ShadowV2mInput {
  return {
    season: 2027,
    seasonLabel: "2026-27",
    slate: "2026-12-12",
    nowIso: "2026-12-12T15:00:00.000Z",
    runId: "t",
    history: [],
    seasonGames: GAMES,
    ledger: [],
    report: { point: null, stale: false, missing: true },
    source: { boxScores: (gameId) => BOX[gameId], availability: () => null },
    nameOf: (athleteId) => athleteId,
    marketFor: () => null,
    priorHomeWinRate: 0.58,
    firstEtDate: "2026-12-12",
    stopEtDate: null,
    ...overrides,
  };
}

describe("shadowV2m", () => {
  it("writes nothing before its first ET date, or with no first date", () => {
    const before = baseInput({ slate: "2026-12-11", nowIso: "2026-12-11T15:00:00.000Z" });
    expect(shadowV2m(before)).toEqual({ seals: [], missed: [], shadow: null });
    expect(shadowV2m({ ...baseInput(), firstEtDate: null })).toEqual({ seals: [], missed: [], shadow: null });
  });

  it("from its first date seals the later game in v2's shape with no policy revision", () => {
    const out = shadowV2m(baseInput());
    expect(out.seals.map((row) => [row.gameId, row.sealKind])).toEqual([["first-late", "morning"]]);
    const [row] = out.seals;
    expect(row.modelVersion).toBe(V2M_MODEL_VERSION);
    expect(row.policyRevision).toBeUndefined();
    expect(row.referenceModelVersion).toBe(REFERENCE_MODEL_VERSION);
    expect(row.driversComplete).toBe(true);
    // The tipped game is not missed: a version misses only games after its own first seal.
    expect(out.missed).toEqual([]);
    // Nothing before the first date is ever v2m's, sealed or missed.
    expect([...out.seals, ...out.missed].every((entry) => entry.type !== "result" && entry.etDate >= "2026-12-12")).toBe(true);
    expect(ledgerProblems([...out.seals, ...out.missed])).toEqual([]);
    expect(out.shadow).toMatchObject({ version: 1, modelVersion: V2M_MODEL_VERSION, firstEtDate: "2026-12-12", stopEtDate: null, slate: "2026-12-12" });
    expect(out.shadow?.record).toMatchObject({ modelVersion: V2M_MODEL_VERSION, sealed: 1, scored: 0, missed: 0, brier: null });
  });

  it("a later run seals the final, and v2's rows in the ledger never count as v2m's", () => {
    const first = shadowV2m(baseInput());
    const v2Morning = seal({ gameId: "first-late", modelVersion: LIVE_MODEL_VERSION, policyRevision: undefined });
    const later = shadowV2m(baseInput({ nowIso: "2026-12-13T00:00:00.000Z", ledger: [v2Morning, ...first.seals, ...first.missed] }));
    expect(later.seals.map((row) => [row.gameId, row.sealKind])).toEqual([["first-late", "final"]]);
    expect(later.missed).toEqual([]);
    expect(later.shadow?.record.sealed).toBe(1);
  });

  it("with the stop switch set, a game after it gets no v2m seal and no missed row; the file names the stop", () => {
    // v2m sealed before-a on the 10th; the stop switch is the 11th.
    const earlier = seal({ gameId: "before-a", etDate: "2026-12-10", tipUtc: "2026-12-11T00:30:00.000Z", issuedAt: "2026-12-10T15:00:00.000Z" });
    const out = shadowV2m(baseInput({ ledger: [earlier], firstEtDate: "2026-12-10", stopEtDate: "2026-12-11" }));
    expect(out.seals).toEqual([]);
    // before-b (the 11th) is inside the range and was never sealed; first-early and first-late are after the stop.
    expect(out.missed.map((row) => row.gameId)).toEqual(["before-b"]);
    expect(out.shadow?.stopEtDate).toBe("2026-12-11");
    expect(out.shadow?.record.sealed).toBe(1);
  });

  it("the shared check accepts the file on its own ledger and rejects a wrong version, date or an overcounted record", () => {
    const out = shadowV2m(baseInput({ firstEtDate: V2M_FIRST_ET_DATE, stopEtDate: V2M_STOP_ET_DATE }));
    const all = [...out.seals, ...out.missed];
    const file = JSON.parse(JSON.stringify(out.shadow));
    expect(shadowV2mFileProblems(file, all)).toEqual([]);
    expect(has(shadowV2mFileProblems({ ...file, modelVersion: V5_MODEL_VERSION }, all), "not v2m's")).toBe(true);
    expect(has(shadowV2mFileProblems({ ...file, firstEtDate: "2026-12-01" }, all), "first ET date")).toBe(true);
    expect(has(shadowV2mFileProblems({ ...file, stopEtDate: "2026-12-20" }, all), "stop date")).toBe(true);
    expect(has(shadowV2mFileProblems(file, []), "more than v2m sealed")).toBe(true);
    expect(has(shadowV2mFileProblems({ ...file, record: { ...file.record, scored: 1, brier: null } }, all), "Brier")).toBe(true);
  });

  it("carries Stage B's standing, and the check holds it to the ledger", () => {
    const out = shadowV2m(baseInput({ firstEtDate: V2M_FIRST_ET_DATE, stopEtDate: V2M_STOP_ET_DATE }));
    const all = [...out.seals, ...out.missed];
    expect(out.shadow?.stageB).toEqual(stageBSummary(all));
    expect(out.shadow?.stageB).toMatchObject({ firstEtDate: "2026-12-12", lastEtDate: "2027-04-11", registeredGames: 500, counted: 0, completeBy: null, reading: null });
    const file = JSON.parse(JSON.stringify(out.shadow));
    expect(has(shadowV2mFileProblems({ ...file, stageB: undefined }, all), "no Stage B")).toBe(true);
    expect(has(shadowV2mFileProblems({ ...file, stageB: { ...file.stageB, counted: 3 } }, all), "more than the ledger gives")).toBe(true);
    expect(has(shadowV2mFileProblems({ ...file, stageB: { ...file.stageB, registeredGames: 400 } }, all), "registered")).toBe(true);
    const fake = { games: 1, firstGameEtDate: "2026-12-12", lastGameEtDate: "2026-12-12", d: { estimate: 0, lower: 0, upper: 0, draws: 10000, dates: 1 }, word: "not settled", prefixRows: 1 };
    expect(has(shadowV2mFileProblems({ ...file, stageB: { ...file.stageB, reading: fake, completeBy: "games" } }, all), "not the one the ledger gives")).toBe(true);
    expect(has(shadowV2mFileProblems({ ...file, stageB: { ...file.stageB, completeBy: "games" } }, all), "exactly when")).toBe(true);
    // A stored file written before later results counts fewer games than the ledger now gives: still accepted.
    expect(shadowV2mFileProblems(file, [...all, seal({ gameId: "x", modelVersion: LIVE_MODEL_VERSION })])).toEqual([]);
  });

  it("checks the file already on disk the same way, without throwing", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "v2m-shadow-stored-"));
    try {
      const stored = path.join(directory, "shadow-v2m.json");
      expect(shadowV2mFileOnDiskProblems(stored, [])).toBeNull();
      const out = shadowV2m(baseInput({ firstEtDate: V2M_FIRST_ET_DATE, stopEtDate: V2M_STOP_ET_DATE }));
      const all = [...out.seals, ...out.missed];
      fs.writeFileSync(stored, `${JSON.stringify(out.shadow)}\n`);
      expect(shadowV2mFileOnDiskProblems(stored, all)).toEqual([]);
      // A file written before the stop switch was set no longer matches the constant.
      const stopped = shadowV2m(baseInput({ firstEtDate: V2M_FIRST_ET_DATE, stopEtDate: "2026-12-12" }));
      fs.writeFileSync(stored, `${JSON.stringify(stopped.shadow)}\n`);
      expect(has(shadowV2mFileOnDiskProblems(stored, all) ?? [], "stop date")).toBe(true);
      fs.writeFileSync(stored, "{ not json");
      expect(has(shadowV2mFileOnDiskProblems(stored, all) ?? [], "could not be checked")).toBe(true);
      fs.rmSync(stored);
      fs.mkdirSync(stored);
      expect(has(shadowV2mFileOnDiskProblems(stored, all) ?? [], "could not be checked")).toBe(true);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("site files never carry v2m's rows", () => {
  it("names v2m's shadow file as a shadow path", () => {
    expect(shadowV2mPath("2026-27")).toBe(SHADOW_V2M_FILE("2026-27"));
    expect(isShadowPath("site/2026-27/shadow-v2m.json", "2026-27")).toBe(true);
  });

  it("derives the same day and month files with or without v2m's rows in the ledger", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "v2m-site-files-"));
    try {
      const write = (rows: LedgerRow[]) => {
        fs.mkdirSync(path.join(directory, "ledger"), { recursive: true });
        fs.writeFileSync(path.join(directory, "ledger", "2026-27.jsonl"), `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
        fs.writeFileSync(path.join(directory, "state.json"), "{}\n");
      };
      const v2 = seal({ modelVersion: LIVE_MODEL_VERSION, gameId: "g1", policyRevision: 3 });
      const result: LedgerRow = { type: "result", gameId: "g1", homeScore: 100, awayScore: 90, recordedAt: "2026-12-13T03:00:00.000Z" };
      write([v2, result]);
      const without = expectedSiteFiles(directory, 2027, "2026-27");
      write([v2, seal({ gameId: "g1" }), missed({ gameId: "g2" }), result]);
      const withV2m = expectedSiteFiles(directory, 2027, "2026-27");
      expect([...withV2m.keys()]).toEqual([...without.keys()]);
      for (const [relative, content] of without) expect(withV2m.get(relative)).toBe(content);
      expect([...withV2m.values()].some((content) => content.includes(V2M_MODEL_VERSION))).toBe(false);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("the watchdog's missing-seal check for v2m", () => {
  const now = "2026-12-13T15:00:00.000Z";
  const games = [
    { id: "before", etDate: "2026-12-11", tipUtc: "2026-12-12T01:00:00.000Z", status: "final", homeId: "1", awayId: "2" },
    { id: "first", etDate: "2026-12-12", tipUtc: "2026-12-13T01:00:00.000Z", status: "final", homeId: "3", awayId: "4" },
    { id: "later", etDate: "2026-12-13", tipUtc: "2026-12-13T14:00:00.000Z", status: "final", homeId: "5", awayId: "6" },
  ];
  const ledger = games.flatMap((entry) => [
    { type: "seal", gameId: entry.id, modelVersion: LIVE_MODEL_VERSION, sealKind: "final" },
    { type: "seal", gameId: entry.id, modelVersion: V4_MODEL_VERSION, sealKind: "final" },
    { type: "seal", gameId: entry.id, modelVersion: V5_MODEL_VERSION, sealKind: "final" },
  ]);
  const keysWith = (v2m: { modelVersion: string; firstEtDate: string | null; stopEtDate: string | null }, rows: object[] = ledger) =>
    decideWatchdog({ now, workflowState: "active", runs: [], state: null, games, ledger: rows, v2m })
      .alerts.map((alert: { key: string }) => alert.key)
      .filter((key: string) => key.includes("unsealed"));

  it("reports a missing v2m seal under its own key, only from its first date and up to the stop switch", () => {
    const open = { ...V2M, firstEtDate: "2026-12-12", stopEtDate: null };
    expect(keysWith(open)).toEqual(["shadow-v2m-unsealed-first", "shadow-v2m-unsealed-later"]);
    expect(keysWith({ ...open, stopEtDate: "2026-12-12" })).toEqual(["shadow-v2m-unsealed-first"]);
    expect(keysWith({ ...open, firstEtDate: null })).toEqual([]);
    const sealed = [...ledger, { type: "seal", gameId: "first", modelVersion: V2M_MODEL_VERSION, sealKind: "morning" }];
    expect(keysWith(open, sealed)).toEqual(["shadow-v2m-unsealed-later"]);
    const alert = decideWatchdog({ now, workflowState: "active", runs: [], state: null, games, ledger, v2m: open }).alerts.find(
      (entry: { key: string }) => entry.key === "shadow-v2m-unsealed-first",
    );
    expect(alert.kind).toBe("state");
    expect(alert.text).toMatch(/^Shadow model v2m \(in testing, not published\): game first/);
  });

  it("checks an open v2m key while its game is watched, and retires it after", () => {
    const site = { enabled: false, health: null, publication: null, pages: [] };
    const checked = checkedKeys({ now, workflowState: "active", runs: [], state: null, games, ledger, attempted: [], site });
    expect(checked.has("shadow-v2m-unsealed-first")).toBe(true);
    const later = checkedKeys({ now: "2026-12-16T15:00:00.000Z", workflowState: "active", runs: [], state: null, games, ledger, attempted: [], site });
    expect(later.retired("shadow-v2m-unsealed-first")).toBe(true);
  });
});
