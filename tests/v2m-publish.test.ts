// Publishing v2m (docs/live/registration-v2m.md, "Publication as built"): one date decides the
// published model; before it everything is v2's exactly; from it the published numbers come from
// v2m's own engine (never v2's `lostValue` on a v2m book); v2 and v1 seal on as references; the
// site shows v2's seal for games v2m never sealed; the site files carry v2m's rows only once the
// state names v2m; and every "v2" that must stay v2 is still v2.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import type { StoredLine } from "@/lib/season/box-scores";
import type { ReportPoint } from "@/lib/season/injury-model";
import { LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION } from "@/lib/season/params";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { V2M_MODEL } from "@/lib/season/params-v2m-live";
import { V2M_PUBLISH_ET_DATE, isV2mPublished, referenceVersionsOf } from "@/lib/season/params-v2m-publish";
import { POLICY_MODEL_VERSION } from "@/lib/season/policy-revisions";
import { reportSideTerm } from "@/lib/season/projections";
import {
  V2M_ENGINE,
  V2M_PUBLISHED,
  V2_ENGINE,
  V2_PUBLISHED,
  publishedModelAt,
  publishedModelOf,
} from "@/lib/season/published-model";
import { displayedSeal } from "@/lib/season/slate";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { LedgerRow, LiveState, SealRow, SeasonGame } from "@/lib/season/types";
import { V2M_STAGE_B_COMPARATOR } from "@/lib/season/v2m-readout";
import { expectedMinutesFrom, impactFrom } from "../scripts/live/model-views";
import { expectedSiteFiles } from "../scripts/live/site-files";
import { inTestingNumbers } from "../scripts/live/v2m-shadow/in-testing";
import { PUBLISHED_V2M_LABEL, SHADOW_V2M_LABEL, shadowV2m, type ShadowV2mInput } from "../scripts/live/v2m-shadow/live-v2m";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf-8");

describe("the publish date", () => {
  it("is provisionally 2026-12-15, inclusive", () => {
    expect(V2M_PUBLISH_ET_DATE).toBe("2026-12-15");
    expect(isV2mPublished("2026-12-14")).toBe(false);
    expect(isV2mPublished("2026-12-15")).toBe(true);
    expect(isV2mPublished("2027-01-10")).toBe(true);
    expect(isV2mPublished("2027-01-10", null)).toBe(false);
  });

  it("names v2 (unchanged) before it and v2m, with v2 then v1 beside it, from it", () => {
    expect(publishedModelAt("2026-12-14")).toBe(V2_PUBLISHED);
    expect(V2_PUBLISHED.modelVersion).toBe(LIVE_MODEL_VERSION);
    expect(V2_PUBLISHED.referenceModelVersions).toBeNull();
    expect(V2_PUBLISHED.engine).toBe(V2_ENGINE);
    expect(publishedModelAt("2026-12-15")).toBe(V2M_PUBLISHED);
    expect(V2M_PUBLISHED.modelVersion).toBe(V2M_MODEL_VERSION);
    expect(V2M_PUBLISHED.model).toBe(V2M_MODEL);
    expect(V2M_PUBLISHED.referenceModelVersions).toEqual([LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION]);
    expect(publishedModelOf(V2M_MODEL_VERSION)).toBe(V2M_PUBLISHED);
    expect(publishedModelOf(LIVE_MODEL_VERSION)).toBe(V2_PUBLISHED);
  });

  it("reads the references of a state with and without the additive field", () => {
    expect(referenceVersionsOf({ modelVersion: LIVE_MODEL_VERSION, referenceModelVersion: REFERENCE_MODEL_VERSION })).toEqual([REFERENCE_MODEL_VERSION]);
    expect(referenceVersionsOf({ modelVersion: REFERENCE_MODEL_VERSION, referenceModelVersion: REFERENCE_MODEL_VERSION })).toEqual([]);
    expect(
      referenceVersionsOf({ modelVersion: V2M_MODEL_VERSION, referenceModelVersion: REFERENCE_MODEL_VERSION, referenceModelVersions: [LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION] }),
    ).toEqual([LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION]);
  });
});

describe("every v2 that must stay v2", () => {
  it("keeps LIVE_MODEL_VERSION, the policy table, Stage B's comparator and the shadows' comparisons on v2", () => {
    expect(LIVE_MODEL_VERSION).toBe("live-2026.27-v2");
    expect(POLICY_MODEL_VERSION).toBe("live-2026.27-v2");
    expect(V2M_STAGE_B_COMPARATOR).toBe("live-2026.27-v2");
    // v4's and v5's shadow files compare against LIVE_MODEL_VERSION, which still names v2.
    expect(read("scripts/live/v4/live-v4.ts")).toContain("v2: score(LIVE_MODEL_VERSION)");
    expect(read("scripts/live/v5-shadow/live-v5.ts")).toContain("v2: score(LIVE_MODEL_VERSION)");
  });

  it("the job seals v2 and v1 exactly as before and asks the published model only for what it publishes", () => {
    const pipeline = read("scripts/live/pipeline.ts");
    for (const line of [
      'decideSeals(seasonGames, sealedGameIds(ledger, LIVE_MODEL_VERSION, "morning"), nowIso, "morning")',
      "decideReissues(seasonGames, ledger, nowIso, LIVE_MODEL_VERSION, slate)",
      'decideSeals(seasonGames, sealedGameIds(ledger, LIVE_MODEL_VERSION, "final"), nowIso, "final")',
      "modelVersion: LIVE_MODEL_VERSION,\n    referenceModelVersion: REFERENCE_MODEL_VERSION,\n    runId,",
      "decideMissed(seasonGames, afterSeals, nowIso, LIVE_MODEL_VERSION)",
      "model: MODEL,",
    ]) {
      expect(pipeline).toContain(line);
    }
    expect(pipeline).toContain("modelVersion: published.modelVersion,\n    referenceModelVersion: REFERENCE_MODEL_VERSION,");
    expect(pipeline).toContain("paramsHash: injuryModelHash(published.model),");
    // Once published, a v2m failure fails the run; before, it is caught as a shadow's.
    expect(pipeline).toContain("if (v2mPublished) throw error;");
    // The in-testing line ends with publication.
    expect(pipeline).toContain("if (views && inV2mRange(slate) && !v2mPublished) {");
    // The views get v2m's engine only once it is published.
    expect(pipeline).toContain("...(v2mPublished ? { engine } : {}),");
  });
});

// A short season with a star who leaves hurt (listed out next game) and a blowout, so v2m's
// minutes differ from v2's.
const [A, B] = SEASON_TEAMS.map((team) => team.id);
const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10);
const games: SeasonGame[] = [];
const box = new Map<string, Record<string, StoredLine[]>>();
for (let n = 0; n < 12; n += 1) {
  const id = `p-${n}`;
  const margin = n === 4 ? 40 : 5;
  games.push({ id, season: 2027, kind: "regular", tipUtc: `${day(n)}T23:30Z`, etDate: day(n), homeId: A, awayId: B, neutral: false, status: "final", homeScore: 100 + margin, awayScore: 100 });
  const star: StoredLine[] = n === 6 ? [[`${A}-star`, 6, 3]] : n === 7 ? [] : [[`${A}-star`, n === 4 ? 21 : 34, 22]];
  box.set(id, { [A]: [...star, [`${A}-wing`, 30, 12]], [B]: [[`${B}-star`, 33, 20]] });
}
const exit: ReportPoint = { at: `${day(7)}T17:30`, notSubmitted: [], rows: [{ teamId: A, athleteId: `${A}-star`, status: "O", reason: "Injury/Illness - Ankle" }] };
const source = { boxScores: (gameId: string) => box.get(gameId), availability: (gameId: string) => (gameId === "p-7" ? { morning: null, final: exit } : null) };

describe("the published engine", () => {
  const v2m = V2M_ENGINE.replayFullStrength(games, V2M_MODEL, source);
  const v2 = V2_ENGINE.replayFullStrength(games, V2_PUBLISHED.model, source);
  const star = `${A}-star`;

  it("prices a v2m book with v2m's rule, which v2's lostValue would not", () => {
    const v2mValue = V2M_ENGINE.lostValue(v2m.tracker.book, star, V2M_MODEL.injury);
    const v2Reading = V2_ENGINE.lostValue(v2m.tracker.book, star, V2M_MODEL.injury);
    expect(v2mValue).toBeGreaterThan(v2Reading);
    expect(V2M_ENGINE.expectedMinutes(v2m.tracker.book, star, V2M_MODEL.injury)).toBeGreaterThan(V2_ENGINE.expectedMinutes(v2.tracker.book, star, V2_PUBLISHED.model.injury));
  });

  it("gives the views v2m's impact and expected minutes, the numbers the in-testing line showed", () => {
    const numbers = inTestingNumbers(games, source);
    const impact = impactFrom(v2m.tracker, V2M_MODEL, V2M_ENGINE);
    const minutes = expectedMinutesFrom(v2m.tracker, { model: V2M_MODEL, engine: V2M_ENGINE });
    for (const athleteId of [star, `${A}-wing`, `${B}-star`]) {
      expect(impact(athleteId)).toBe(numbers.get(athleteId)?.impact);
      expect(minutes(athleteId)).toBe(numbers.get(athleteId)?.expectedMinutes);
    }
    expect(impact("nobody")).toBeNull();
    expect(minutes("nobody")).toBeNull();
  });

  it("without an engine, the views read v2's book exactly as before", () => {
    const impact = impactFrom(v2.tracker, V2_PUBLISHED.model);
    const withEngine = impactFrom(v2.tracker, V2_PUBLISHED.model, V2_ENGINE);
    const minutes = expectedMinutesFrom(v2.tracker);
    const minutesWithEngine = expectedMinutesFrom(v2.tracker, { model: V2_PUBLISHED.model, engine: V2_ENGINE });
    expect(impact(star)).toBe(withEngine(star));
    expect(minutes(star)).toBe(minutesWithEngine(star));
  });

  it("prices a report's listed player on v2m's book with v2m's value in projections and injury lists", () => {
    const point: ReportPoint = { at: `${day(12)}T12:00`, notSubmitted: [], rows: [{ teamId: A, athleteId: star, status: "O", reason: "Injury/Illness - Ankle" }] };
    const withV2m = reportSideTerm(point, A, v2m.tracker, V2M_MODEL, (id) => id, V2M_ENGINE);
    const expected = V2M_MODEL.injury.beta * V2M_ENGINE.absenceDetail(point, A, v2m.tracker, V2M_MODEL, (id) => id).absence;
    expect(expected).toBeGreaterThan(0);
    expect(withV2m.absencePoints).toBeCloseTo(expected, 12);
    // An Out listing charges nearly all of v2m's lost value (the status table's miss chance).
    expect(withV2m.absencePoints / (V2M_MODEL.injury.beta * V2M_ENGINE.lostValue(v2m.tracker.book, star, V2M_MODEL.injury))).toBeGreaterThan(0.99);
    expect(withV2m.drivers.reduce((sum, driver) => sum + driver.points, 0)).toBeCloseTo(withV2m.absencePoints, 3);
    // v2's functions on the same book read v2's minutes: a different, wrong number for v2m.
    const misread = reportSideTerm(point, A, v2m.tracker, V2M_MODEL, (id) => id);
    expect(misread.absencePoints).not.toBeCloseTo(withV2m.absencePoints, 6);
  });
});

function seal(modelVersion: string, sealKind: SealRow["sealKind"], p: number): SealRow {
  return {
    type: "seal",
    gameId: "g",
    etDate: "2026-12-10",
    tipUtc: "2026-12-11T00:30:00Z",
    issuedAt: "2026-12-10T15:00:00Z",
    modelVersion,
    paramsHash: "x",
    ratingsHash: "x",
    homeId: A,
    awayId: B,
    homeWinProbability: p,
    expectedMargin: 0,
    inputsIncomplete: false,
    missingGameIds: [],
    runId: "r",
    market: null,
    ...(sealKind ? { sealKind } : {}),
  };
}

describe("which seal a game shows", () => {
  const v2State = { modelVersion: LIVE_MODEL_VERSION, referenceModelVersion: REFERENCE_MODEL_VERSION } as LiveState;
  const v2mState = { modelVersion: V2M_MODEL_VERSION, referenceModelVersion: REFERENCE_MODEL_VERSION, referenceModelVersions: [LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION] } as LiveState;
  const v1 = seal(REFERENCE_MODEL_VERSION, undefined, 0.5);
  const v2Morning = seal(LIVE_MODEL_VERSION, "morning", 0.55);
  const v2Final = seal(LIVE_MODEL_VERSION, "final", 0.6);
  const v2mFinal = seal(V2M_MODEL_VERSION, "final", 0.62);

  it("before publication: v2's, else v1's, as ever", () => {
    expect(displayedSeal([v1, v2Morning, v2Final], v2State)).toBe(v2Final);
    expect(displayedSeal([v1], v2State)).toBe(v1);
  });

  it("once v2m is published: v2m's; for a game before v2m's first seal, v2's own choice; then v1's", () => {
    expect(displayedSeal([v1, v2Morning, v2Final, v2mFinal], v2mState)).toBe(v2mFinal);
    expect(displayedSeal([v1, v2Morning, v2Final], v2mState)).toBe(v2Final);
    expect(displayedSeal([v1, v2Morning], v2mState)).toBe(v2Morning);
    expect(displayedSeal([v1], v2mState)).toBe(v1);
  });
});

describe("the site files", () => {
  const rows: LedgerRow[] = [
    seal(REFERENCE_MODEL_VERSION, undefined, 0.5),
    seal(LIVE_MODEL_VERSION, "final", 0.6),
    seal(V2M_MODEL_VERSION, "final", 0.62),
    seal("live-2026.27-v4", "final", 0.7),
  ];
  function filesWith(modelVersion: string): string {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "v2m-publish-site-"));
    try {
      fs.mkdirSync(path.join(directory, "ledger"));
      fs.writeFileSync(path.join(directory, "ledger", "2026-27.jsonl"), `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
      fs.writeFileSync(path.join(directory, "state.json"), `${JSON.stringify({ modelVersion })}\n`);
      const files = expectedSiteFiles(directory, 2027, "2026-27");
      return [...files.entries()].filter(([relative]) => relative.includes("/days/")).map(([, content]) => content).join("\n");
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  }

  it("carry v2m's rows only once the state names v2m; v4's never", () => {
    const before = filesWith(LIVE_MODEL_VERSION);
    expect(before).toContain(LIVE_MODEL_VERSION);
    expect(before).not.toContain(V2M_MODEL_VERSION);
    expect(before).not.toContain("live-2026.27-v4");
    const after = filesWith(V2M_MODEL_VERSION);
    expect(after).toContain(V2M_MODEL_VERSION);
    expect(after).toContain(`"${LIVE_MODEL_VERSION}"`);
    expect(after).not.toContain("live-2026.27-v4");
  });
});

describe("v2m's file once published", () => {
  const input: ShadowV2mInput = {
    season: 2027,
    seasonLabel: "2026-27",
    slate: "2026-12-15",
    nowIso: "2026-12-15T15:00:00.000Z",
    runId: "t",
    history: [],
    seasonGames: [],
    ledger: [],
    report: { point: null, stale: false, missing: true },
    source: { boxScores: () => undefined, availability: () => null },
    nameOf: (athleteId) => athleteId,
    marketFor: () => null,
    priorHomeWinRate: 0.58,
    firstEtDate: "2026-12-12",
    stopEtDate: null,
  };

  it("changes only its label: it is no longer 'not the published forecast'", () => {
    const shadow = shadowV2m(input).shadow!;
    const published = shadowV2m({ ...input, published: true }).shadow!;
    expect(shadow.label).toBe(SHADOW_V2M_LABEL);
    expect(published.label).toBe(PUBLISHED_V2M_LABEL);
    expect(published.label).not.toMatch(/not the published/i);
    expect({ ...published, label: shadow.label }).toEqual(shadow);
  });
});
