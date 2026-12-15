// Policy revision 4 (src/lib/season/absence-adjustments.ts): the moved-player rule, the
// not-expected-back list, the labels on the published lists, and the wiring that keeps
// seals and the frozen engine out of it.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import {
  adjustAbsences,
  labelPublishedAbsences,
  labelTeamInjuries,
  latestListings,
  MAX_POSTSEASON_GAMES,
  NOT_EXPECTED_BACK,
  notExpectedBackProblems,
  seasonAvailabilityFrom,
  type NotExpectedBack,
} from "@/lib/season/absence-adjustments";
import type { CurrentAbsence, ReportPoint } from "@/lib/season/injury-model";
import { pendingRegularGames } from "@/lib/season/live-injury";
import { POLICY_REVISIONS } from "@/lib/season/policy-revisions";
import type { TeamInjuriesFile } from "@/lib/season/projections";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { PublishedAbsence, SeasonGame } from "@/lib/season/types";
import { blockFromList } from "@/lib/view/injury-report";
import { currentStatuses } from "@/lib/view/players";

const GSW = "9";
const NOP = "3";
const PHX = "21";
const PORZINGIS = "3102531";
const MURRAY = "3907497";

const absence = (teamId: string, athleteId: string, expectedGames: number, points = 1.7): CurrentAbsence => ({
  teamId,
  athleteId,
  points,
  gamesMissed: 11,
  class: "short",
  expectedGames,
});

const point = (at: string, rows: Array<[string, string | null]>): ReportPoint => ({
  at,
  notSubmitted: [],
  rows: rows.map(([teamId, athleteId]) => ({ teamId, athleteId, status: "O", reason: "" })),
});
const order = (teamId: string) => SEASON_TEAMS.findIndex((team) => team.id === teamId);

const scheduled = (index: number, homeId: string, awayId: string, kind: SeasonGame["kind"] = "regular"): SeasonGame => ({
  id: `g${index}`,
  season: 2027,
  kind,
  tipUtc: `2026-12-${String(10 + index).padStart(2, "0")}T03:00Z`,
  etDate: `2026-12-${String(9 + index).padStart(2, "0")}`,
  homeId,
  awayId,
  neutral: false,
  status: "scheduled",
  homeScore: null,
  awayScore: null,
});

describe("the not-expected-back list", () => {
  it("holds Porziņģis for the Warriors from Nov 6, frozen and well formed", () => {
    expect(NOT_EXPECTED_BACK).toEqual([
      { athleteId: PORZINGIS, teamId: GSW, since: "2026-11-06", label: "Stepped away (Nov 6) · not expected back" },
    ]);
    expect(Object.isFrozen(NOT_EXPECTED_BACK) && NOT_EXPECTED_BACK.every(Object.isFrozen)).toBe(true);
    expect(notExpectedBackProblems(NOT_EXPECTED_BACK)).toEqual([]);
  });

  it("rejects an unknown team, a bad date and a duplicate", () => {
    const bad: NotExpectedBack[] = [
      { athleteId: "1", teamId: "999", since: "2026-11-06", label: "x" },
      { athleteId: "2", teamId: GSW, since: "Nov 6", label: "x" },
      { athleteId: "2", teamId: GSW, since: "2026-11-06", label: " " },
    ];
    expect(notExpectedBackProblems(bad)).toEqual([
      "not-expected-back 1: unknown team 999",
      "not-expected-back 2: since must be an ET date",
      "not-expected-back 2: label must not be empty",
      "not-expected-back 2: listed twice",
    ]);
  });
});

describe("adjustAbsences", () => {
  const games = [scheduled(1, GSW, NOP), scheduled(2, PHX, GSW), scheduled(3, NOP, PHX)];
  const pending = pendingRegularGames(games);

  it("charges a not-expected-back player for every remaining game and the postseason", () => {
    const before = [absence(GSW, PORZINGIS, 9.49, 1.774)];
    const { current, applied, lapsed, idle } = adjustAbsences(before, { listings: new Map(), pending, lastAppearance: new Map() });
    expect(applied.map((entry) => entry.athleteId)).toEqual([PORZINGIS]);
    expect(lapsed).toEqual([]);
    expect(idle).toEqual([]);
    expect(current[0].expectedGames).toBe(pending[GSW] + MAX_POSTSEASON_GAMES);
    expect(before[0].expectedGames).toBe(9.49);
    const spread = seasonAvailabilityFrom(current, games);
    expect(spread.simulation.regular[GSW]).toEqual([1.774, 1.774]);
    expect(spread.simulation.postseason[GSW]).toBe(1.774);
    expect(spread.absencePoints[GSW]).toBe(1.774);
  });

  it("lapses once he appears in a box score after the date, and is idle when not an absence", () => {
    const played = adjustAbsences([absence(GSW, PORZINGIS, 9.49)], {
      listings: new Map(),
      pending,
      lastAppearance: new Map([[PORZINGIS, "2026-12-01"]]),
    });
    expect(played.current[0].expectedGames).toBe(9.49);
    expect(played.lapsed).toEqual([{ ...NOT_EXPECTED_BACK[0], appearedEtDate: "2026-12-01" }]);
    const sameDay = adjustAbsences([absence(GSW, PORZINGIS, 9.49)], {
      listings: new Map(),
      pending,
      lastAppearance: new Map([[PORZINGIS, "2026-11-06"]]),
    });
    expect(sameDay.applied).toHaveLength(1);
    const notOut = adjustAbsences([], { listings: new Map(), pending, lastAppearance: new Map() });
    expect(notOut.idle.map((entry) => entry.athleteId)).toEqual([PORZINGIS]);
  });

  it("drops a player from his old team once another team's report lists him", () => {
    const current = [absence(NOP, MURRAY, 9.49, 1.718), absence(PHX, MURRAY, 4.73, 1.718), absence(NOP, "other", 5.82, 0.6)];
    const listings = latestListings(
      [
        point("2026-11-20T17:30", [[NOP, MURRAY], [NOP, "other"]]),
        point("2026-12-03T17:30", [[PHX, MURRAY], [PHX, null], [NOP, "other"]]),
      ],
      new Map(),
    );
    const result = adjustAbsences(current, { listings, pending, lastAppearance: new Map() });
    expect(result.current.map((row) => `${row.teamId}:${row.athleteId}`)).toEqual([`${PHX}:${MURRAY}`, `${NOP}:other`]);
    expect(result.moved).toEqual([{ teamId: NOP, athleteId: MURRAY, listedBy: [PHX] }]);
    const spread = seasonAvailabilityFrom(result.current, games);
    expect(spread.absencePoints[NOP]).toBeCloseTo(0.6, 12);
    expect(spread.absencePoints[PHX]).toBeCloseTo(1.718, 12);
  });

  it("keeps both charges while both teams' reports list him", () => {
    const current = [absence(NOP, MURRAY, 9.49), absence(PHX, MURRAY, 4.73)];
    const listings = latestListings([point("2026-12-03T17:30", [[PHX, MURRAY], [NOP, MURRAY]])], new Map());
    expect(listings.get(MURRAY)?.teamIds).toEqual([NOP, PHX].sort((a, b) => order(a) - order(b)));
    const result = adjustAbsences(current, { listings, pending, lastAppearance: new Map() });
    expect(result.current).toEqual(current);
    expect(result.moved).toEqual([]);
  });

  it("keeps the move after his new team's next report leaves him off", () => {
    // The 2026-12-09 defect: Phoenix's newest report (an empty one) replaced the rows that named him.
    const listings = latestListings(
      [
        point("2026-11-20T17:30", [[NOP, MURRAY]]),
        point("2026-12-03T17:30", [[PHX, MURRAY]]),
        { at: "2026-12-09T17:30", notSubmitted: [], rows: [] },
        point("2026-12-09T17:30", [[NOP, "other"]]),
        null,
      ],
      new Map(),
    );
    expect(listings.get(MURRAY)).toEqual({ at: "2026-12-03T17:30", teamIds: [PHX] });
    const result = adjustAbsences([absence(NOP, MURRAY, 9.49, 1.718)], { listings, pending, lastAppearance: new Map() });
    expect(result.current).toEqual([]);
    expect(result.moved).toEqual([{ teamId: NOP, athleteId: MURRAY, listedBy: [PHX] }]);
  });

  it("keeps the charge when his old team lists him again later, and ignores listings before his last game", () => {
    const back = latestListings([point("2026-12-03T17:30", [[PHX, MURRAY]]), point("2026-12-05T17:30", [[NOP, MURRAY]])], new Map());
    expect(adjustAbsences([absence(NOP, MURRAY, 9.49)], { listings: back, pending, lastAppearance: new Map() }).moved).toEqual([]);
    const played = latestListings(
      [point("2026-12-03T17:30", [[PHX, MURRAY]]), point("2026-12-05T17:30", [[NOP, MURRAY]])],
      new Map([[MURRAY, "2026-12-05"]]),
    );
    expect(played.has(MURRAY)).toBe(false);
  });

  it("drops a moved not-expected-back player from his old team instead of charging him there", () => {
    const result = adjustAbsences([absence(GSW, PORZINGIS, 9.49)], {
      listings: latestListings([point("2026-12-03T17:30", [[PHX, PORZINGIS]])], new Map()),
      pending,
      lastAppearance: new Map(),
    });
    expect(result.current).toEqual([]);
    expect(result.applied).toEqual([]);
    expect(result.idle.map((entry) => entry.athleteId)).toEqual([PORZINGIS]);
  });
});

describe("labels on the published lists", () => {
  const applied = [...NOT_EXPECTED_BACK];
  const label = { since: "2026-11-06", label: "Stepped away (Nov 6) · not expected back" };

  it("labels the state's absence row and nobody else", () => {
    const rows: PublishedAbsence[] = [
      { teamId: GSW, athleteId: PORZINGIS, name: "Kristaps Porzingis", status: "O", reason: "Not With Team", class: "short", gamesMissed: 15, expectedGames: 90, points: 1.774 },
      { teamId: GSW, athleteId: "6430", name: "Jimmy Butler III", status: "O", reason: "Injury/Illness", class: "long", gamesMissed: 15, expectedGames: 20.81, points: 2.641 },
    ];
    const labeled = labelPublishedAbsences(rows, applied);
    expect(labeled[0].notExpectedBack).toEqual(label);
    expect(labeled[1]).toEqual(rows[1]);
    expect("notExpectedBack" in labeled[1]).toBe(false);
  });

  it("labels the team list row and removes a moved player's zero-point row only", () => {
    const team = (teamId: string, rows: TeamInjuriesFile["teams"][number]["rows"]): TeamInjuriesFile["teams"][number] => ({
      teamId,
      nextGame: { gameId: `next-${teamId}`, etDate: "2026-12-10", tipUtc: "2026-12-11T03:00Z", opponentId: "7", home: true },
      basis: { kind: "current-absences" },
      report: null,
      filing: null,
      absencePoints: rows.reduce((sum, row) => sum + row.points, 0),
      rows,
    });
    const file: TeamInjuriesFile = {
      version: 1,
      season: 2027,
      seasonLabel: "2026-27",
      modelVersion: "live-2026.27-v2",
      teams: [
        team(GSW, [{ athleteId: PORZINGIS, name: "Kristaps Porzingis", source: "box-score", status: "O", reason: "Not With Team", gamesMissed: 15, points: 1.774 }]),
        team(NOP, [
          { athleteId: MURRAY, name: "Dejounte Murray", source: "box-score", status: null, reason: null, gamesMissed: 11, points: 0 },
          { athleteId: "kept", name: "Kept Player", source: "box-score", status: null, reason: null, gamesMissed: 2, points: 0 },
        ]),
      ],
    };
    const labeled = labelTeamInjuries(file, { applied, moved: [{ teamId: NOP, athleteId: MURRAY, listedBy: [PHX] }] });
    expect(labeled.teams[0].rows[0].notExpectedBack).toEqual(label);
    expect(labeled.teams[1].rows.map((row) => row.athleteId)).toEqual(["kept"]);
    // A moved player the seal rules charge (an unfiled side on a report slate) stays.
    const charged = labelTeamInjuries(
      { ...file, teams: [team(NOP, [{ ...file.teams[1].rows[0], points: 1.718 }])] },
      { applied, moved: [{ teamId: NOP, athleteId: MURRAY, listedBy: [PHX] }] },
    );
    expect(charged.teams[0].rows).toHaveLength(1);

    // The views carry the label to the injury list and the player page.
    const block = blockFromList(labeled.teams[0]);
    expect(block?.rows[0].notExpectedBack).toBe(label.label);
    expect(currentStatuses(labeled).get(PORZINGIS)?.notExpectedBack).toBe(label.label);
    expect(blockFromList(file.teams[1])?.rows.every((row) => !("notExpectedBack" in row))).toBe(true);
  });
});

describe("wiring", () => {
  const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf-8");

  it("is policy revision 4", () => {
    expect(POLICY_REVISIONS.at(-1)).toMatchObject({
      revision: 4,
      description:
        "Season odds: players not expected back charged for the rest of the season; a player on another team's report no longer charged to his old team.",
    });
  });

  it("feeds the season odds, the state and the views from one adjusted list, and never the seals", () => {
    const pipeline = read("scripts/live/pipeline.ts");
    // The published engine's current absences: v2's before V2M_PUBLISH_ET_DATE, v2m's from it
    // (tests/v2m-publish-absences.test.ts).
    expect(pipeline).toContain("adjustAbsences(engine.currentAbsences(display.tracker, published.model.injury, published.model.survival)");
    expect(pipeline).toContain("const availability = seasonAvailabilityFrom(absenceAdjustment.current, seasonGames);");
    expect(pipeline).not.toMatch(/\bseasonAvailability\(/);
    expect(pipeline.indexOf("const absenceAdjustment")).toBeGreaterThan(pipeline.indexOf("const injurySeals = sealInjuryGames("));
    expect(read("scripts/live/model-views.ts")).toContain("labelTeamInjuries(");
    expect(read("scripts/verify/live-checks.ts")).toContain("adjustAbsences(currentAbsences(replay.tracker");
  });

  it("leaves the frozen engine alone", () => {
    for (const file of ["src/lib/season/injury-model.ts", "src/lib/season/live-injury.ts", "src/lib/season/injury-model-v2m.ts", "src/lib/season/live-injury-v2m.ts"]) {
      expect(read(file)).not.toContain("absence-adjustments");
    }
  });

  it("covers every team ID the list uses", () => {
    for (const entry of NOT_EXPECTED_BACK) expect(SEASON_TEAMS.some((team) => team.id === entry.teamId)).toBe(true);
  });
});
