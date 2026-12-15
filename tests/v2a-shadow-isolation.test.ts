// v2a's shadow wiring cannot move v2 or v2m (registration-v2a.md, "Wiring as built"): running v2a
// changes none of the inputs their seals are made from and none of their rows; v2a's seals differ
// from v2m's only through the status weights (with v2m's weights in every band, v2a's live path
// seals exactly v2m's numbers); and the job keeps v2a's rows out of v1's and v2's path, runs it
// last in its own guard, and writes its rows after every other version's.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import type { StoredLine } from "@/lib/season/box-scores";
import type { ReportPoint } from "@/lib/season/injury-model";
import { sealInjuryGames, type InjuryModel, type InjurySealDecision } from "@/lib/season/live-injury";
import { sealInjuryGames as sealV2mGames } from "@/lib/season/live-injury-v2m";
import { sealInjuryGames as sealV2aGames } from "@/lib/season/live-injury-v2a";
import { INJURY_PARAMS, INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_MODEL_VERSION, LIVE_PARAMS, REFERENCE_MODEL_VERSION } from "@/lib/season/params";
import type { V2aStatusTable } from "@/lib/season/injury-model-v2a";
import { V2A_MODEL_VERSION, V2A_STATUS_TABLE } from "@/lib/season/params-v2a";
import { V2A_MODEL } from "@/lib/season/params-v2a-live";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { V2M_MODEL } from "@/lib/season/params-v2m-live";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { LedgerRow, SeasonGame } from "@/lib/season/types";
import { shadowV2a } from "../scripts/live/v2a-shadow/live-v2a";

const V2_MODEL: InjuryModel = { params: LIVE_PARAMS, injury: INJURY_PARAMS, statusTable: INJURY_STATUS_TABLE, survival: INJURY_SURVIVAL };
const [A, B, C, D] = SEASON_TEAMS.map((team) => team.id);
const etDateOf = (day: number) => new Date(Date.UTC(2026, 11, 1 + day)).toISOString().slice(0, 10);

// Three weeks of games with stars who leave hurt, blowouts and listed absences, so v2m's rule
// and v2's differ; then two games on the slate.
const finals: SeasonGame[] = [];
const box = new Map<string, Record<string, StoredLine[]>>();
for (let day = 0; day < 21; day += 1) {
  const etDate = etDateOf(day);
  for (const [index, [home, away]] of [
    [A, B],
    [C, D],
  ].entries()) {
    const id = `iso-${day}-${index}`;
    const blowout = day % 5 === 0 ? 30 : 4;
    finals.push({ id, season: 2027, kind: "regular", tipUtc: `${etDate}T23:30Z`, etDate, homeId: home, awayId: away, neutral: false, status: "final", homeScore: 100 + blowout, awayScore: 100 });
    const star = (team: string) => (day === 9 && team === A ? 6 : day === 10 && team === A ? null : 34 - (day % 3));
    box.set(id, Object.fromEntries([home, away].map((team) => {
      const minutes = star(team);
      const lines: StoredLine[] = [[`${team}-bench`, 24, 9], [`${team}-wing`, 30, 14]];
      if (minutes !== null) lines.unshift([`${team}-star`, minutes, 24]);
      return [team, lines];
    })));
  }
}
const SLATE = etDateOf(21);
const slateGames: SeasonGame[] = [
  { id: "slate-1", season: 2027, kind: "regular", tipUtc: `${SLATE}T23:30Z`, etDate: SLATE, homeId: A, awayId: C, neutral: false, status: "scheduled", homeScore: null, awayScore: null },
  { id: "slate-2", season: 2027, kind: "regular", tipUtc: `${SLATE}T23:59Z`, etDate: SLATE, homeId: B, awayId: D, neutral: false, status: "scheduled", homeScore: null, awayScore: null },
];
const seasonGames = [...finals, ...slateGames];
const listedOut: ReportPoint = { at: `${etDateOf(10)}T18:30`, notSubmitted: [], rows: [{ teamId: A, athleteId: `${A}-star`, status: "O", reason: "Injury/Illness - Ankle" }] };
const source = {
  boxScores: (gameId: string) => box.get(gameId),
  availability: (gameId: string) => (gameId === "iso-10-0" ? { morning: null, final: listedOut } : null),
};
const report = {
  point: { at: `${SLATE}T12:00`, notSubmitted: [], rows: [{ teamId: A, athleteId: `${A}-star`, status: "Q" as const, reason: "Injury/Illness - Ankle" }, { teamId: D, athleteId: `${D}-wing`, status: "O" as const, reason: "Rest" }] },
  stale: false,
  missing: false,
};
const decisions: InjurySealDecision[] = slateGames.map((game) => ({ game, inputsIncomplete: false, missingGameIds: [], kind: "morning" as const }));
const context = (model: InjuryModel, modelVersion: string) => ({
  history: [],
  seasonGames,
  model,
  modelVersion,
  referenceModelVersion: REFERENCE_MODEL_VERSION,
  runId: "iso",
  nowIso: `${SLATE}T15:00:00.000Z`,
  source,
  report,
  nameOf: (athleteId: string) => athleteId,
  marketFor: () => null,
});
const NOW = `${SLATE}T15:00:00.000Z`;

const strip = (row: { modelVersion: string; paramsHash: string; policyRevision?: number }) => {
  const { modelVersion, paramsHash, policyRevision, ...rest } = row;
  void modelVersion;
  void paramsHash;
  void policyRevision;
  return rest;
};

describe("v2a cannot move v2 or v2m", () => {
  it("running v2a changes none of their inputs and none of their rows", () => {
    const v2Before = sealInjuryGames(decisions, context(V2_MODEL, LIVE_MODEL_VERSION));
    const v2mBefore = sealV2mGames(decisions, context(V2M_MODEL, V2M_MODEL_VERSION));
    const ledger: LedgerRow[] = [...v2Before, ...v2mBefore];
    const snapshot = JSON.stringify({ seasonGames, ledger, report, box: [...box] });
    const out = shadowV2a({
      season: 2027,
      seasonLabel: "2026-27",
      slate: SLATE,
      nowIso: NOW,
      runId: "iso",
      history: [],
      seasonGames,
      ledger,
      report,
      source,
      nameOf: (athleteId) => athleteId,
      marketFor: () => null,
      priorHomeWinRate: 0.58,
      firstEtDate: SLATE,
      stopEtDate: null,
    });
    expect(out.seals.map((row) => row.gameId)).toEqual(["slate-1", "slate-2"]);
    expect(JSON.stringify({ seasonGames, ledger, report, box: [...box] })).toBe(snapshot);
    expect(sealInjuryGames(decisions, context(V2_MODEL, LIVE_MODEL_VERSION))).toEqual(v2Before);
    expect(sealV2mGames(decisions, context(V2M_MODEL, V2M_MODEL_VERSION))).toEqual(v2mBefore);
    expect(out.seals.every((row) => row.modelVersion === V2A_MODEL_VERSION && row.paramsHash !== v2mBefore[0].paramsHash)).toBe(true);
    // The star is listed Q: v2a charges him by his band's weight, v2m by its one Q weight; the
    // Out-listed wing is charged exactly as v2m charges him.
    const pointsOf = (row: LedgerRow, side: "home" | "away", athleteId: string) =>
      row.type === "seal" ? (row.drivers?.[side].find((driver) => driver.athleteId === athleteId)?.points ?? 0) : 0;
    expect(pointsOf(out.seals[0], "home", `${A}-star`)).not.toBe(pointsOf(v2mBefore[0], "home", `${A}-star`));
    expect(pointsOf(out.seals[1], "away", `${D}-wing`)).toBe(pointsOf(v2mBefore[1], "away", `${D}-wing`));
    // The game page's charges compare with both seals of the same run.
    expect(Object.keys(out.shadow?.inTesting ?? {})).toEqual(["slate-1"]);
  });

  it("with v2m's weights in every band, v2a's live path seals v2m's numbers exactly", () => {
    const flat: V2aStatusTable = {
      edges: V2A_STATUS_TABLE.edges,
      unbanded: { O: INJURY_STATUS_TABLE.O, D: INJURY_STATUS_TABLE.D },
      banded: {
        Q: [INJURY_STATUS_TABLE.Q, INJURY_STATUS_TABLE.Q, INJURY_STATUS_TABLE.Q],
        P: [INJURY_STATUS_TABLE.P, INJURY_STATUS_TABLE.P, INJURY_STATUS_TABLE.P],
        A: [INJURY_STATUS_TABLE.A, INJURY_STATUS_TABLE.A, INJURY_STATUS_TABLE.A],
      },
    };
    const flatModel = { ...V2A_MODEL, statusBands: flat };
    const v2m = sealV2mGames(decisions, context(V2M_MODEL, V2M_MODEL_VERSION));
    const v2a = sealV2aGames(decisions, context(flatModel, V2A_MODEL_VERSION));
    expect(v2a.map(strip)).toEqual(v2m.map(strip));
    // And with the registered table they differ, only on the Q-listed star's side.
    const registered = sealV2aGames(decisions, context(V2A_MODEL, V2A_MODEL_VERSION));
    expect(registered.map(strip)).not.toEqual(v2m.map(strip));
    expect(registered[1].homeWinProbability).toBe(v2m[1].homeWinProbability);
  });
});

describe("the job's structure", () => {
  const pipeline = fs.readFileSync(path.join(process.cwd(), "scripts/live/pipeline.ts"), "utf-8");

  it("v1 and v2 read the ledger without v2a's rows", () => {
    expect(pipeline).toContain("const ledger = ledgerAll.filter((row) => !isV4Row(row) && !isV5Row(row) && !isV2mRow(row) && !isV2aRow(row));");
  });

  it("once v2m is published, the published seals and records are built without v2a's rows", () => {
    expect(pipeline).toContain("const publishedLedger = [...ledgerAll, ...appended].filter((row) => !isV4Row(row) && !isV5Row(row) && !isV2aRow(row));");
  });

  it("v2a runs after v2m, in its own guard, before anything is written, and its rows are appended last", () => {
    const v2mGuard = pipeline.indexOf("const v2m = shadowV2m({");
    const v2aGuard = pipeline.indexOf("const v2a = shadowV2a({");
    const firstWrite = pipeline.indexOf("// Everything validated. Only now does anything get written.");
    expect(v2mGuard).toBeGreaterThan(0);
    expect(v2aGuard).toBeGreaterThan(v2mGuard);
    expect(firstWrite).toBeGreaterThan(v2aGuard);
    const guard = pipeline.slice(pipeline.lastIndexOf("try {", v2aGuard), firstWrite);
    expect(guard).toContain("} catch (error) {");
    expect(guard).toContain("v2aRows = [];");
    expect(guard).toContain("const before = [...ledgerAll, ...newRows, ...v4Rows, ...v5Rows, ...v2mRows];");
    expect(pipeline).toContain("const appended = [...newRows, ...v4Rows, ...v5Rows, ...v2mRows, ...v2aRows];");
    expect(pipeline).toContain("...(shadowV2aProblem ? { shadowV2aProblem } : {}),");
    // The file is written in its own guard, and a stale stored file is withdrawn.
    expect(pipeline).toContain("writeText(path.join(LIVE_DIRECTORY, SHADOW_V2A_FILE(LABEL)), shadowV2aContent);");
    expect(pipeline).toContain("const stale = shadowV2aFileOnDiskProblems(stored, [...ledgerAll, ...appended]);");
  });

  it("no v2a live module reaches the development or closed-season loaders, or reads a file", () => {
    const directory = path.join(process.cwd(), "scripts/live/v2a-shadow");
    const offenders: string[] = [];
    for (const file of fs.readdirSync(directory).filter((name) => name.endsWith(".ts"))) {
      const text = fs
        .readFileSync(path.join(directory, file), "utf-8")
        .split("\n")
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .join("\n");
      if (/v4\/(dev-data|season-files|references|engine-run|warm-state)|evaluate-v2a|docs\/live\/research/.test(text)) offenders.push(file);
      if (file !== "check-v2a.ts" && /readFileSync|data\/season|data\/live/.test(text)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
