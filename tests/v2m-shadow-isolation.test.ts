// v2m's shadow wiring cannot move v2 (registration-v2m.md, "Wiring as built"): running v2m changes
// none of the inputs v2's seals are made from and none of v2's rows; with its rules switched off,
// v2m's live path seals exactly v2's numbers; and the job keeps v2m's rows out of v1's and v2's
// path, runs it last in its own guard, and writes its rows after every other version's.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import type { StoredLine } from "@/lib/season/box-scores";
import type { ReportPoint } from "@/lib/season/injury-model";
import { sealInjuryGames, type InjuryModel, type InjurySealDecision } from "@/lib/season/live-injury";
import { sealInjuryGames as sealV2mGames } from "@/lib/season/live-injury-v2m";
import { INJURY_PARAMS, INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_MODEL_VERSION, LIVE_PARAMS, REFERENCE_MODEL_VERSION } from "@/lib/season/params";
import { V2M_MODEL_VERSION, V2M_RULES_OFF_PARAMS } from "@/lib/season/params-v2m";
import { V2M_MODEL } from "@/lib/season/params-v2m-live";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { LedgerRow, SeasonGame } from "@/lib/season/types";
import { shadowV2m } from "../scripts/live/v2m-shadow/live-v2m";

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

describe("v2m cannot move v2", () => {
  it("running v2m changes none of v2's inputs and none of v2's rows", () => {
    const v2Before = sealInjuryGames(decisions, context(V2_MODEL, LIVE_MODEL_VERSION));
    const ledger: LedgerRow[] = v2Before;
    const snapshot = JSON.stringify({ seasonGames, ledger, report, box: [...box] });
    const out = shadowV2m({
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
    // v2m's seal differs from v2's here (the injury exit is discarded) and carries its own version.
    const v2Star = v2Before[0].drivers?.home.find((driver) => driver.athleteId === `${A}-star`)?.points ?? 0;
    const v2mStar = out.seals[0].drivers?.home.find((driver) => driver.athleteId === `${A}-star`)?.points ?? 0;
    expect(v2mStar).toBeGreaterThan(v2Star);
    expect(out.seals.every((row) => row.modelVersion === V2M_MODEL_VERSION && row.paramsHash !== v2Before[0].paramsHash)).toBe(true);
  });

  it("with its rules off, v2m's live path seals v2's numbers exactly", () => {
    const off: InjuryModel = { ...V2M_MODEL, injury: V2M_RULES_OFF_PARAMS };
    const v2 = sealInjuryGames(decisions, context(V2_MODEL, LIVE_MODEL_VERSION));
    const v2m = sealV2mGames(decisions, context(off, V2M_MODEL_VERSION));
    const strip = (row: (typeof v2)[number]) => {
      const { modelVersion, paramsHash, policyRevision, ...rest } = row;
      void modelVersion;
      void paramsHash;
      void policyRevision;
      return rest;
    };
    expect(v2m.map(strip)).toEqual(v2.map(strip));
    expect(v2.every((row) => row.policyRevision !== undefined)).toBe(true);
    expect(v2m.every((row) => row.policyRevision === undefined)).toBe(true);
  });
});

describe("the job's structure", () => {
  const pipeline = fs.readFileSync(path.join(process.cwd(), "scripts/live/pipeline.ts"), "utf-8");

  it("v1 and v2 read the ledger without v2m's rows", () => {
    expect(pipeline).toContain("const ledger = ledgerAll.filter((row) => !isV4Row(row) && !isV5Row(row) && !isV2mRow(row) && !isV2aRow(row));");
  });

  it("v2m runs after v5, in its own guard, before anything is written, and its rows are appended last", () => {
    const v5Guard = pipeline.indexOf("const v5 = shadowV5({");
    const v2mGuard = pipeline.indexOf("const v2m = shadowV2m({");
    const firstWrite = pipeline.indexOf("// Everything validated. Only now does anything get written.");
    expect(v5Guard).toBeGreaterThan(0);
    expect(v2mGuard).toBeGreaterThan(v5Guard);
    expect(firstWrite).toBeGreaterThan(v2mGuard);
    const guard = pipeline.slice(pipeline.lastIndexOf("try {", v2mGuard), firstWrite);
    expect(guard).toContain("} catch (error) {");
    expect(guard).toContain("v2mRows = [];");
    // v2a's rows (registration-v2a.md) follow v2m's.
    expect(pipeline).toContain("const appended = [...newRows, ...v4Rows, ...v5Rows, ...v2mRows, ...v2aRows];");
    expect(pipeline).toContain("...(shadowV2mProblem ? { shadowV2mProblem } : {}),");
  });

  it("the in-testing numbers touch only the player index, inside a guard, after the files they read are written", () => {
    const start = pipeline.indexOf("if (views && inV2mRange(slate) && !v2mPublished) {");
    const end = pipeline.indexOf("publishModelViews(views);");
    expect(start).toBeGreaterThan(pipeline.indexOf("writeText(liveBoxScorePath(SEASON)"));
    expect(start).toBeGreaterThan(pipeline.indexOf("writeText(reportDayPath(LABEL, slate)"));
    expect(start).toBeGreaterThan(pipeline.indexOf("writeText(gamesPath(SEASON)"));
    expect(end).toBeGreaterThan(start);
    const block = pipeline.slice(start, end);
    expect(block.match(/views\.files\.set\(/g)).toHaveLength(1);
    expect(block).toContain("views.files.set(sitePlayerIndexPath(LABEL), content);");
    expect(block).toContain("} catch (error) {");
  });

  it("no v2m live module reaches the development or closed-season loaders", () => {
    const directory = path.join(process.cwd(), "scripts/live/v2m-shadow");
    const offenders: string[] = [];
    for (const file of fs.readdirSync(directory).filter((name) => name.endsWith(".ts"))) {
      // Code only: comments may name the files.
      const text = fs
        .readFileSync(path.join(directory, file), "utf-8")
        .split("\n")
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .join("\n");
      if (/v4\/(dev-data|season-files|references|engine-run|warm-state)|evaluate-v2m|v2m-live-minutes/.test(text)) offenders.push(file);
      // Only in-testing.ts reads stored files, and only the ones the job's published replay reads.
      if (file !== "in-testing.ts" && file !== "check.ts" && /readFileSync|data\/season|data\/live/.test(text)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
