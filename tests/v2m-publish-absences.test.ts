// Policy revision 4 (src/lib/season/absence-adjustments.ts) on the published model: from
// V2M_PUBLISH_ET_DATE v2m's season odds, absences, projections and team injury lists take the
// adjustment of v2m's own current absences, exactly as v2's do before it. Before the date the
// job's absences path is main's, call for call. Seals never read it.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import {
  adjustAbsences,
  labelPublishedAbsences,
  labelTeamInjuries,
  lastAppearances,
  latestListings,
  MAX_POSTSEASON_GAMES,
  NOT_EXPECTED_BACK,
  seasonAvailabilityFrom,
  type AbsenceAdjustmentInput,
} from "@/lib/season/absence-adjustments";
import type { StoredLine } from "@/lib/season/box-scores";
import { currentAbsences, type ReportPoint } from "@/lib/season/injury-model";
import { pendingRegularGames, publishAbsences, type InjuryModel } from "@/lib/season/live-injury";
import { INJURY_PARAMS, INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_PARAMS } from "@/lib/season/params";
import { V2M_MODEL } from "@/lib/season/params-v2m-live";
import { V2M_ENGINE, V2M_PUBLISHED, V2_ENGINE, V2_PUBLISHED, publishedModelAt, type PublishedModel } from "@/lib/season/published-model";
import type { TeamInjuriesFile } from "@/lib/season/projections";
import type { SeasonGame } from "@/lib/season/types";
import { checkEngineAbsenceAdjustment } from "../scripts/verify/absence-adjustment-checks";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf-8");

const GSW = "9";
const NOP = "3";
const PHX = "21";
const PORZINGIS = "3102531";
const MURRAY = "3907497";
const PORZINGIS_ENTRY = NOT_EXPECTED_BACK.find((entry) => entry.athleteId === PORZINGIS);

// A season shaped like production's: Porziņģis plays for Golden State until his entry's date and
// not since; Murray plays for New Orleans, stops, and is later listed by Phoenix. Then a week of
// games from the publish date.
const day = (n: number) => new Date(Date.UTC(2026, 9, 25 + n)).toISOString().slice(0, 10);
const games: SeasonGame[] = [];
const box = new Map<string, Record<string, StoredLine[]>>();
for (let n = 0; n < 16; n += 1) {
  const gsw = `gsw-${n}`;
  games.push({ id: gsw, season: 2027, kind: "regular", tipUtc: `${day(n)}T23:30Z`, etDate: day(n), homeId: GSW, awayId: PHX, neutral: false, status: "final", homeScore: 110, awayScore: 104 });
  box.set(gsw, {
    [GSW]: [...(day(n) <= "2026-11-06" ? [[PORZINGIS, 30, 20] as StoredLine] : []), [`${GSW}-guard`, 34, 24]],
    [PHX]: [[`${PHX}-wing`, 33, 19]],
  });
  const nop = `nop-${n}`;
  games.push({ id: nop, season: 2027, kind: "regular", tipUtc: `${day(n)}T23:30Z`, etDate: day(n), homeId: NOP, awayId: "1", neutral: false, status: "final", homeScore: 99, awayScore: 103 });
  box.set(nop, {
    [NOP]: [...(n < 12 ? [[MURRAY, 32, 18] as StoredLine] : []), [`${NOP}-forward`, 31, 16]],
    "1": [[`1-center`, 30, 14]],
  });
}
const firstUpcoming = 50; // 2026-12-14
for (let n = firstUpcoming; n < firstUpcoming + 8; n += 1) {
  games.push({ id: `next-gsw-${n}`, season: 2027, kind: "regular", tipUtc: `${day(n)}T23:30Z`, etDate: day(n), homeId: n % 2 ? GSW : PHX, awayId: n % 2 ? PHX : GSW, neutral: false, status: "scheduled", homeScore: null, awayScore: null });
  games.push({ id: `next-nop-${n}`, season: 2027, kind: "regular", tipUtc: `${day(n)}T23:30Z`, etDate: day(n), homeId: NOP, awayId: "1", neutral: false, status: "scheduled", homeScore: null, awayScore: null });
}
const source = { boxScores: (gameId: string) => box.get(gameId), availability: () => null };
// Phoenix's report lists Murray after his last New Orleans game; a later Phoenix report omits him.
const phoenixListsMurray: ReportPoint = { at: "2026-12-10T17:30", notSubmitted: [], rows: [{ teamId: PHX, athleteId: MURRAY, status: "O", reason: "Injury/Illness - Achilles" }] };
const phoenixOmitsHim: ReportPoint = { at: "2026-12-14T17:30", notSubmitted: [], rows: [{ teamId: PHX, athleteId: `${PHX}-wing`, status: "Q", reason: "Injury/Illness - Ankle" }] };
const lastAppearance = lastAppearances(games, source.boxScores);
const pending = pendingRegularGames(games);
const input: AbsenceAdjustmentInput = { listings: latestListings([phoenixListsMurray, null, phoenixOmitsHim], lastAppearance), pending, lastAppearance };

/** The job's season-odds path (scripts/live/pipeline.ts) for a published model. */
function jobPath(published: PublishedModel) {
  const { engine, model } = published;
  const display = engine.replayFullStrength(games, model, source);
  const absenceAdjustment = adjustAbsences(engine.currentAbsences(display.tracker, model.injury, model.survival), input);
  const availability = seasonAvailabilityFrom(absenceAdjustment.current, games);
  const absences = labelPublishedAbsences(engine.publishAbsences(availability.current, display.tracker, (id) => id), absenceAdjustment.applied);
  return { display, absenceAdjustment, availability, absences };
}

describe("from the publish date, v2m's season odds take policy revision 4", () => {
  const published = publishedModelAt("2026-12-15");
  const run = jobPath(published);

  it("is v2m's engine and model", () => {
    expect(published).toBe(V2M_PUBLISHED);
    expect(published.engine.currentAbsences).toBe(V2M_ENGINE.currentAbsences);
    expect(published.model).toBe(V2M_MODEL);
  });

  it("charges a not-expected-back player for every remaining game and labels him", () => {
    expect(PORZINGIS_ENTRY).toBeDefined();
    expect(run.absenceAdjustment.applied).toEqual([PORZINGIS_ENTRY]);
    const row = run.absences.find((absence) => absence.teamId === GSW && absence.athleteId === PORZINGIS);
    expect(row?.expectedGames).toBe(pending[GSW] + MAX_POSTSEASON_GAMES);
    expect(row?.notExpectedBack).toEqual({ since: PORZINGIS_ENTRY?.since, label: PORZINGIS_ENTRY?.label });
    // Valued with v2m's own lostValue, and charged in full in every simulated game.
    const charged = run.availability.current.find((absence) => absence.athleteId === PORZINGIS);
    expect(charged?.points).toBeCloseTo(V2M_MODEL.injury.beta * V2M_ENGINE.lostValue(run.display.tracker.book, PORZINGIS, V2M_MODEL.injury), 12);
    const points = charged?.points ?? 0;
    expect(points).toBeGreaterThan(0);
    const guardPoints = run.availability.current.filter((absence) => absence.teamId === GSW && absence.athleteId !== PORZINGIS);
    expect(guardPoints).toEqual([]);
    expect(run.availability.simulation.regular[GSW]).toHaveLength(pending[GSW]);
    for (const value of run.availability.simulation.regular[GSW]) expect(value).toBeCloseTo(points, 12);
    expect(run.availability.simulation.postseason[GSW]).toBeCloseTo(points, 12);
    // Without the entry the return table's estimate would leave him back before the postseason.
    const unadjusted = V2M_ENGINE.seasonAvailability(run.display.tracker, V2M_MODEL, games);
    expect(unadjusted.simulation.postseason[GSW]).toBeLessThan(points);
  });

  it("labels him on the team injury list", () => {
    const file = { teams: [{ teamId: GSW, rows: [{ athleteId: PORZINGIS, source: "box-score", points: 1.2 }] }] } as unknown as TeamInjuriesFile;
    const labeled = labelTeamInjuries(file, run.absenceAdjustment);
    expect(labeled.teams[0].rows[0].notExpectedBack).toEqual({ since: PORZINGIS_ENTRY?.since, label: PORZINGIS_ENTRY?.label });
  });

  it("drops a moved player from his old team, even when his new team's latest report omits him", () => {
    expect(run.absenceAdjustment.moved).toEqual([{ teamId: NOP, athleteId: MURRAY, listedBy: [PHX] }]);
    expect(run.availability.current.some((absence) => absence.athleteId === MURRAY)).toBe(false);
    expect(run.absences.some((absence) => absence.athleteId === MURRAY)).toBe(false);
    expect(run.availability.absencePoints[NOP]).toBe(0);
    // The engine alone still charges him to New Orleans (the box-score rule).
    const unadjusted = V2M_ENGINE.seasonAvailability(run.display.tracker, V2M_MODEL, games);
    expect(unadjusted.current.some((absence) => absence.teamId === NOP && absence.athleteId === MURRAY)).toBe(true);
    expect(unadjusted.absencePoints[NOP]).toBeGreaterThan(0);
    const file = { teams: [{ teamId: NOP, rows: [{ athleteId: MURRAY, source: "box-score", points: 0 }] }] } as unknown as TeamInjuriesFile;
    expect(labelTeamInjuries(file, run.absenceAdjustment).teams[0].rows).toEqual([]);
  });
});

describe("before the publish date, the job's absences path is main's", () => {
  // Main (603c11fa): adjustAbsences(currentAbsences(display.tracker, MODEL.injury, MODEL.survival), ...)
  // with v2's MODEL, then publishAbsences from live-injury.ts.
  const MAIN_MODEL: InjuryModel = { params: LIVE_PARAMS, injury: INJURY_PARAMS, statusTable: INJURY_STATUS_TABLE, survival: INJURY_SURVIVAL };
  const published = publishedModelAt("2026-12-14");

  it("is v2's engine with main's functions and main's frozen inputs", () => {
    expect(published).toBe(V2_PUBLISHED);
    expect(published.engine.currentAbsences).toBe(currentAbsences);
    expect(published.engine.publishAbsences).toBe(publishAbsences);
    expect(published.model.injury).toBe(INJURY_PARAMS);
    expect(published.model.survival).toBe(INJURY_SURVIVAL);
    expect(published.model).toEqual(MAIN_MODEL);
  });

  it("gives main's adjusted list, spread and labelled absences", () => {
    const run = jobPath(published);
    const mainDisplay = V2_ENGINE.replayFullStrength(games, MAIN_MODEL, source);
    const mainAdjustment = adjustAbsences(currentAbsences(mainDisplay.tracker, MAIN_MODEL.injury, MAIN_MODEL.survival), input);
    const mainAvailability = seasonAvailabilityFrom(mainAdjustment.current, games);
    const mainAbsences = labelPublishedAbsences(publishAbsences(mainAvailability.current, mainDisplay.tracker, (id) => id), mainAdjustment.applied);
    expect(run.absenceAdjustment).toEqual(mainAdjustment);
    expect(run.availability).toEqual(mainAvailability);
    expect(run.absences).toEqual(mainAbsences);
    expect(run.absenceAdjustment.applied).toEqual([PORZINGIS_ENTRY]);
    expect(run.absenceAdjustment.moved).toEqual([{ teamId: NOP, athleteId: MURRAY, listedBy: [PHX] }]);
  });
});

describe("with nothing to apply, the adjusted path is the engine's own seasonAvailability", () => {
  for (const published of [V2_PUBLISHED, V2M_PUBLISHED]) {
    it(`for ${published.modelVersion}`, () => {
      const { engine, model } = published;
      const display = engine.replayFullStrength(games, model, source);
      const nothing = adjustAbsences(engine.currentAbsences(display.tracker, model.injury, model.survival), {
        listings: latestListings([], lastAppearance),
        pending,
        lastAppearance,
        notExpectedBack: [],
      });
      expect(nothing.applied).toEqual([]);
      expect(nothing.moved).toEqual([]);
      expect(seasonAvailabilityFrom(nothing.current, games)).toEqual(engine.seasonAvailability(display.tracker, model, games));
      // verify:live's synthetic check on the same engine.
      expect(() => checkEngineAbsenceAdjustment(published)).not.toThrow();
    });
  }
});

describe("wiring", () => {
  const pipeline = read("scripts/live/pipeline.ts");

  it("passes the published engine's current absences through adjustAbsences with every stored listing", () => {
    const adjust = pipeline.indexOf("const absenceAdjustment = adjustAbsences(engine.currentAbsences(display.tracker, published.model.injury, published.model.survival), {");
    expect(adjust).toBeGreaterThan(0);
    expect(pipeline.indexOf("const engine = published.engine;")).toBeLessThan(adjust);
    expect(pipeline.indexOf("listings: latestListings(", adjust)).toBeGreaterThan(adjust);
    expect(pipeline.indexOf("listings: latestListings(", adjust)).toBeLessThan(pipeline.indexOf("pending: pendingRegularGames(seasonGames),", adjust));
    expect(pipeline).toContain("const availability = seasonAvailabilityFrom(absenceAdjustment.current, seasonGames);");
    expect(pipeline).toContain("labelPublishedAbsences(\n    engine.publishAbsences(availability.current, display.tracker, live.nameOf),\n    absenceAdjustment.applied,\n  );");
    // No unadjusted or v2-only path is left.
    expect(pipeline).not.toMatch(/\bseasonAvailability\(/);
    expect(pipeline).not.toContain("currentAbsences(display.tracker, MODEL.");
    // Seals are decided before the adjustment exists.
    expect(adjust).toBeGreaterThan(pipeline.indexOf("const injurySeals = sealInjuryGames("));
    // The views take the same adjustment.
    expect(pipeline).toContain("current: availability.current,\n      absenceAdjustment,");
  });

  it("verify:live checks revision 4 on the engine the state's slate publishes", () => {
    expect(read("scripts/verify/live-checks.ts")).toContain("checkEngineAbsenceAdjustment(publishedModelAt(raw.slateEtDate));");
  });
});
