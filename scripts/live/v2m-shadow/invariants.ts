// v2m's invariants on a synthetic season (docs/live/registration-v2m.md, "Wiring as built"),
// run by `verify:live`: v2's three injury invariants hold for v2m's live seals (more absence lowers
// a team's chance, a replacement-level absence changes nothing, equal teams with equal absences
// stay even), its rows store no policy revision and carry v1's number, and the live replay applies
// v2m's rule: a short game followed by a listed absence never lowers v2m's expected minutes,
// while v2's minutes drop. Offline, synthetic only.

import assert from "node:assert/strict";
import type { StoredLine } from "../../../src/lib/season/box-scores";
import { expectedMinutesOf, lostValue, v2ExpectedMinutesOf, type ReportPoint } from "../../../src/lib/season/injury-model-v2m";
import { absenceDetail, replayFullStrength, sealInjuryGames } from "../../../src/lib/season/live-injury-v2m";
import { LIVE_PARAMS, REFERENCE_MODEL_VERSION } from "../../../src/lib/season/params";
import { V2M_MODEL_VERSION } from "../../../src/lib/season/params-v2m";
import { V2M_MODEL } from "../../../src/lib/season/params-v2m-live";
import { createFilterState, predictGame } from "../../../src/lib/season/ratings";
import { SEASON_TEAMS } from "../../../src/lib/season/teams";
import type { SeasonGame } from "../../../src/lib/season/types";

const etDateOf = (day: number) => new Date(Date.UTC(2026, 9, 21 + day)).toISOString().slice(0, 10);

function finalGame(id: string, day: number, homeId: string, awayId: string, homeScore: number, awayScore: number): SeasonGame {
  const etDate = etDateOf(day);
  return { id, season: 2027, kind: "regular", tipUtc: `${etDate}T23:30Z`, etDate, homeId, awayId, neutral: false, status: "final", homeScore, awayScore };
}

export function checkV2mInvariants(): void {
  const [A, B, C] = SEASON_TEAMS.map((team) => team.id);
  // Two evenly matched teams, each with a star, a bench player and a player below replacement.
  const finals: SeasonGame[] = [];
  const box = new Map<string, Record<string, StoredLine[]>>();
  for (let day = 0; day < 24; day += 1) {
    const homeFirst = day % 2 === 0;
    const id = `v2m-check-${day}`;
    finals.push(finalGame(id, day, homeFirst ? A : B, homeFirst ? B : A, homeFirst ? 110 : 104, homeFirst ? 104 : 110));
    box.set(id, {
      [A]: [["a-star", 36, 28], ["a-bench", 24, 9], ["a-scrub", 12, 1]],
      [B]: [["b-star", 36, 28], ["b-bench", 24, 9], ["b-scrub", 12, 1]],
    });
  }
  const target: SeasonGame = { ...finalGame("v2m-check-target", 29, A, B, 0, 0), tipUtc: "2026-11-20T00:30Z", status: "scheduled", homeScore: null, awayScore: null };
  const point = (rows: Array<[string, string, "O" | "D" | "Q" | "P" | "A"]>): ReportPoint => ({
    at: "2026-11-19T18:30",
    notSubmitted: [],
    rows: rows.map(([teamId, athleteId, status]) => ({ teamId, athleteId, status, reason: "Injury/Illness - Knee" })),
  });
  const seal = (report: ReportPoint | null) =>
    sealInjuryGames([{ game: target, inputsIncomplete: false, missingGameIds: [], kind: "final" }], {
      history: [],
      seasonGames: [...finals, target],
      model: V2M_MODEL,
      modelVersion: V2M_MODEL_VERSION,
      referenceModelVersion: REFERENCE_MODEL_VERSION,
      runId: "check",
      nowIso: "2026-11-19T23:45:00Z",
      source: { boxScores: (gameId) => box.get(gameId), availability: () => null },
      report: { point: report, stale: false, missing: false },
      nameOf: (athleteId) => athleteId,
      marketFor: () => null,
    })[0];
  const none = seal(null);
  const homeOut = seal(point([[A, "a-star", "O"]]));
  const homeQuestionable = seal(point([[A, "a-star", "Q"]]));
  const awayOut = seal(point([[B, "b-star", "O"]]));
  const homeTwoOut = seal(point([[A, "a-star", "O"], [A, "a-bench", "O"]]));
  const scrubOut = seal(point([[A, "a-scrub", "O"], [B, "b-scrub", "O"]]));
  assert.ok(
    homeTwoOut.homeWinProbability < homeOut.homeWinProbability &&
      homeOut.homeWinProbability < homeQuestionable.homeWinProbability &&
      homeQuestionable.homeWinProbability < none.homeWinProbability,
    "v2m: more expected absence must lower a team's chance.",
  );
  assert.ok(awayOut.homeWinProbability > none.homeWinProbability, "v2m: an absent opponent must raise a team's chance.");
  assert.equal(scrubOut.homeWinProbability, none.homeWinProbability, "v2m: a replacement-level absence must change nothing.");
  assert.deepEqual(scrubOut.absence, { home: 0, away: 0 }, "v2m: a replacement-level absence must be zero.");
  assert.equal(none.referenceHomeWinProbability, homeOut.referenceHomeWinProbability, "v2m: the v1 reference must ignore absences.");
  for (const row of [none, homeOut, homeQuestionable, awayOut, homeTwoOut, scrubOut]) {
    assert.equal(row.modelVersion, V2M_MODEL_VERSION, "A v2m seal must carry v2m's version.");
    assert.equal(row.policyRevision, undefined, "A v2m seal must store no policy revision.");
    assert.equal(row.referenceModelVersion, REFERENCE_MODEL_VERSION, "A v2m seal must carry v1's reference.");
    assert.ok(row.homeWinProbability > 0 && row.homeWinProbability < 1, "v2m seals must be probabilities.");
    for (const side of ["home", "away"] as const) {
      const total = (row.drivers?.[side] ?? []).reduce((sum, driver) => sum + driver.points, 0);
      assert.ok(Math.abs(total - (row.absencePoints?.[side] ?? 0)) <= 0.01, "v2m drivers must add up to the side's points.");
    }
  }

  // Equal teams with equal absences stay even, on a neutral floor.
  const tracker = replayFullStrength(
    Array.from({ length: 30 }, (_, day) => finalGame(`v2m-even-${day}`, day, day % 2 === 0 ? A : C, day % 2 === 0 ? C : A, 101, 100)),
    V2M_MODEL,
    { boxScores: () => ({ [A]: [["a-star", 34, 24]], [C]: [["c-star", 34, 24]] }), availability: () => null },
  ).tracker;
  const both = point([[A, "a-star", "O"], [C, "c-star", "O"]]);
  const home = absenceDetail(both, A, tracker, V2M_MODEL, (id) => id).absence;
  const away = absenceDetail(both, C, tracker, V2M_MODEL, (id) => id).absence;
  assert.ok(home > 0 && Math.abs(home - away) < 1e-12, "v2m: identical absences must be equal.");
  const even = predictGame(
    createFilterState(LIVE_PARAMS),
    { homeId: A, awayId: C, neutral: true, playoff: false, homeOnBackToBack: false, awayOnBackToBack: false },
    LIVE_PARAMS,
    -V2M_MODEL.injury.beta * (home - away),
  );
  assert.ok(Math.abs(even.homeWinProbability - 0.5) < 1e-9, "v2m: equal teams with equal absences must stay even.");
  assert.equal(lostValue(tracker.book, "nobody", V2M_MODEL.injury), 0, "v2m: an unknown player is worth nothing.");

  // The rule through the live replay: ten full games, then 6 minutes, then a game he misses while
  // listed Out on its final-point report. v2m discards the short game; v2's minutes drop.
  const exitGames: SeasonGame[] = [];
  const exitBox = new Map<string, Record<string, StoredLine[]>>();
  for (let day = 0; day < 12; day += 1) {
    const id = `v2m-exit-${day}`;
    exitGames.push(finalGame(id, day, A, B, 105, 100));
    const minutes = day < 10 ? 36 : day === 10 ? 6 : null;
    exitBox.set(id, { [A]: [...(minutes === null ? [] : ([["s", minutes, 20]] as StoredLine[])), ["f", 30, 10]], [B]: [["g", 30, 10]] });
  }
  const listedOut: ReportPoint = { at: "2026-11-01T18:30", notSubmitted: [], rows: [{ teamId: A, athleteId: "s", status: "O", reason: "Injury/Illness - Ankle" }] };
  const exit = replayFullStrength(exitGames, V2M_MODEL, {
    boxScores: (gameId) => exitBox.get(gameId),
    availability: (gameId) => (gameId === "v2m-exit-11" ? { morning: null, final: listedOut } : null),
  }).tracker.book;
  assert.ok(Math.abs(expectedMinutesOf(exit, "s", V2M_MODEL.injury) - 36) < 1e-9, "v2m: an injury exit must not lower v2m's expected minutes.");
  assert.ok(v2ExpectedMinutesOf(exit, "s") < 30, "The same exit lowers v2's expected minutes (the case v2m was registered for).");
}
