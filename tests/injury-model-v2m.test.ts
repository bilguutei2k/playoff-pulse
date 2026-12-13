// v2m (docs/live/registration-v2m.md): injury-model-v2m.ts is injury-model.ts plus marked
// blocks that only add lines. These tests keep the copy from drifting, show that with the
// rules off it is v2 exactly, and check every case of the estimator's table (decisions.md,
// section 1.2) on synthetic games.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createSeededRandom } from "@/lib/model/random";
import type { StoredLine } from "@/lib/season/box-scores";
import * as v2 from "@/lib/season/injury-model";
import * as v2m from "@/lib/season/injury-model-v2m";
import { INJURY_PARAMS, INJURY_STATUS_TABLE, LIVE_PARAMS } from "@/lib/season/params";
import { V2M_INJURY_PARAMS, V2M_MINUTES, V2M_RULES_OFF, V2M_RULES_OFF_PARAMS } from "@/lib/season/params-v2m";
import { createFilterState } from "@/lib/season/ratings";
import { SEASON_TEAMS } from "@/lib/season/teams";
import type { SeasonGame } from "@/lib/season/types";

const BEGIN = "// ---- v2m: begin ----";
const END = "// ---- v2m: end ----";
const [HOME, AWAY, THIRD] = SEASON_TEAMS.map((team) => team.id);
const DECAY = 0.5 ** (1 / V2M_MINUTES.halfLife);

describe("injury-model-v2m is injury-model plus added blocks", () => {
  const read = (file: string) => fs.readFileSync(path.join(process.cwd(), "src/lib/season", file), "utf-8").split("\n");

  it("equals injury-model.ts once every marked block is removed", () => {
    const copy = read("injury-model-v2m.ts");
    const kept: string[] = [];
    let open = false;
    let blocks = 0;
    for (const line of copy) {
      if (line.trim() === BEGIN) {
        expect(open).toBe(false);
        open = true;
        blocks += 1;
        continue;
      }
      if (line.trim() === END) {
        expect(open).toBe(true);
        open = false;
        continue;
      }
      if (!open) kept.push(line);
    }
    expect(open).toBe(false);
    expect(blocks).toBe(8);
    expect(kept).toEqual(read("injury-model.ts"));
  });

  it("no marker text appears outside a marker line", () => {
    const copy = read("injury-model-v2m.ts");
    const stray = copy.filter((line) => /v2m: (begin|end)/.test(line) && line.trim() !== BEGIN && line.trim() !== END);
    expect(stray).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Synthetic games: one player ("p") on HOME, filler on both sides.
// ---------------------------------------------------------------------------

type Step = {
  /** His minutes, or null if he does not appear. */
  minutes: number | null;
  margin?: number;
  /** Final-point report rows for HOME. */
  listed?: Array<{ status: "O" | "D" | "Q" | "P" | "A"; reason: string; athleteId?: string | null }>;
  /** No report at all, or HOME marked not submitted. */
  report?: "none" | "unfiled";
  /** No box score for this game. */
  noBox?: boolean;
};

function day(index: number): string {
  const date = new Date(Date.UTC(2026, 0, 1 + index));
  return date.toISOString().slice(0, 10);
}

function schedule(steps: readonly Step[]) {
  const games: SeasonGame[] = [];
  const box = new Map<string, Record<string, StoredLine[]>>();
  const reports = new Map<string, v2m.GameAvailability>();
  steps.forEach((step, index) => {
    const id = `g${index}`;
    const margin = step.margin ?? 5;
    games.push({
      id,
      season: 2026,
      kind: "regular",
      tipUtc: `${day(index)}T23:00:00Z`,
      etDate: day(index),
      homeId: HOME,
      awayId: AWAY,
      neutral: false,
      status: "final",
      homeScore: 100 + margin,
      awayScore: 100,
    });
    if (!step.noBox) {
      const home: StoredLine[] = [["mate", 30, 10]];
      if (step.minutes !== null) home.push(["p", step.minutes, step.minutes * 0.5]);
      box.set(id, { [HOME]: home, [AWAY]: [["opp", 30, 10]] });
    }
    if (step.report !== "none") {
      const point: v2m.ReportPoint = {
        at: `${day(index)}T17:30`,
        notSubmitted: step.report === "unfiled" ? [HOME] : [],
        rows: (step.listed ?? []).map((row) => ({ teamId: HOME, athleteId: row.athleteId === undefined ? "p" : row.athleteId, status: row.status, reason: row.reason })),
      };
      reports.set(id, { morning: point, final: point });
    }
  });
  return { games, box: (id: string) => box.get(id), availability: (id: string) => reports.get(id) ?? null };
}

type Run = { book: v2m.PlayerBook; events: v2m.RoleEvent[] };
function run(steps: readonly Step[], injury: v2m.InjuryParams = V2M_INJURY_PARAMS): Run {
  const world = schedule(steps);
  const events: v2m.RoleEvent[] = [];
  const { tracker } = v2m.replayInjuryModel({
    games: world.games,
    state: createFilterState(LIVE_PARAMS),
    stateSeason: 2026,
    params: LIVE_PARAMS,
    injury,
    statusTable: INJURY_STATUS_TABLE,
    boxScores: world.box,
    availability: world.availability,
    onRoleEvent: (event) => events.push(event),
  });
  return { book: tracker.book, events };
}

const minutesOf = (result: Run) => v2m.expectedMinutesOf(result.book, "p", V2M_INJURY_PARAMS);
const trackOf = (result: Run) => result.book.get("p") as NonNullable<ReturnType<v2m.PlayerBook["get"]>>;
const steady = (minutes: number, games = 10): Step[] => Array.from({ length: games }, () => ({ minutes }));
const pEvents = (result: Run) => result.events.filter((event) => event.athleteId === "p");

/** The role by hand: counted (minutes, weight) pairs in order, one full decay step each. */
function reference(counted: ReadonlyArray<readonly [number, number]>): number {
  let minutes = 0;
  let weight = 0;
  for (const [x, w] of counted) {
    minutes = minutes * DECAY + w * x;
    weight = weight * DECAY + w;
  }
  return weight === 0 ? 0 : minutes / weight;
}
const steadyPairs = (minutes: number, games = 10) => Array.from({ length: games }, () => [minutes, 1] as const);

describe("blowout weight", () => {
  it("is 1 to 15, falls by 0.08 a point to 0.2 at 25, and stays there", () => {
    expect(v2m.blowoutWeight(0, V2M_MINUTES)).toBe(1);
    expect(v2m.blowoutWeight(15, V2M_MINUTES)).toBe(1);
    expect(v2m.blowoutWeight(-15, V2M_MINUTES)).toBe(1);
    expect(v2m.blowoutWeight(16, V2M_MINUTES)).toBeCloseTo(0.92, 12);
    expect(v2m.blowoutWeight(20, V2M_MINUTES)).toBeCloseTo(0.6, 12);
    expect(v2m.blowoutWeight(24, V2M_MINUTES)).toBeCloseTo(0.28, 12);
    expect(v2m.blowoutWeight(25, V2M_MINUTES)).toBe(0.2);
    expect(v2m.blowoutWeight(-51, V2M_MINUTES)).toBe(0.2);
  });

  it("is in [0.2, 1] and never rises with the margin", () => {
    let previous = Number.POSITIVE_INFINITY;
    for (let margin = 0; margin <= 80; margin += 0.5) {
      const weight = v2m.blowoutWeight(margin, V2M_MINUTES);
      expect(weight).toBeGreaterThanOrEqual(0.2);
      expect(weight).toBeLessThanOrEqual(1);
      expect(weight).toBeLessThanOrEqual(previous);
      previous = weight;
    }
  });

  it("is 1 everywhere with the rules off", () => {
    for (const margin of [0, 15, 16, 25, 51, 80]) expect(v2m.blowoutWeight(margin, V2M_RULES_OFF)).toBe(1);
  });
});

describe("the estimator's cases (decisions.md, section 1.2)", () => {
  it("leaves hurt after 6 minutes, listed Out next game: held, then discarded, never counted", () => {
    const before = run(steady(32));
    const held = run([...steady(32), { minutes: 6 }]);
    const after = run([...steady(32), { minutes: 6 }, { minutes: null, listed: [{ status: "O", reason: "Injury/Illness - Left Oblique; Strain" }] }]);
    expect(minutesOf(before)).toBeCloseTo(32, 10);
    expect(minutesOf(held)).toBe(minutesOf(before));
    expect(minutesOf(after)).toBe(minutesOf(before));
    expect(trackOf(after).roleGames).toBe(10);
    expect(trackOf(after).held).toBeNull();
    expect(pEvents(after).map((event) => event.kind).slice(-2)).toEqual(["held", "discarded"]);
    // v2's own expected minutes, in the same book, took the 6 minutes in full.
    expect(v2m.v2ExpectedMinutesOf(after.book, "p")).toBeLessThan(30);
  });

  it("plays 21 minutes in a 51-point win: held (short), counted at weight 0.2 when he plays next", () => {
    const steps: Step[] = [...steady(32), { minutes: 21, margin: 51 }, { minutes: 31 }];
    const held = run(steps.slice(0, 11));
    expect(trackOf(held).held).toEqual({ teamId: HOME, minutes: 21, weight: 0.2 });
    expect(minutesOf(held)).toBe(minutesOf(run(steady(32))));
    const after = run(steps);
    expect(minutesOf(after)).toBeCloseTo(reference([...steadyPairs(32), [21, 0.2], [31, 1]]), 12);
    expect(pEvents(after).slice(-2).map((event) => (event.kind === "held-counted" ? event.why : event.kind))).toEqual(["reappeared", "counted"]);
  });

  it("eased back at 16 minutes, then sits listed for injury management: held, then discarded", () => {
    const after = run([...steady(32), { minutes: 16, margin: 18 }, { minutes: null, listed: [{ status: "O", reason: "Injury/Illness - Left Calf; Injury Management" }] }]);
    expect(minutesOf(after)).toBe(minutesOf(run(steady(32))));
    expect(pEvents(after).at(-1)?.kind).toBe("discarded");
  });

  it("eased back at 24 minutes and plays the next game: counted like any game", () => {
    const after = run([...steady(32), { minutes: 24 }, { minutes: 30 }]);
    expect(pEvents(after).slice(-2).map((event) => event.kind)).toEqual(["counted", "counted"]);
    expect(minutesOf(after)).toBeCloseTo(reference([...steadyPairs(32), [24, 1], [30, 1]]), 12);
  });

  it("ejection, foul trouble or a tweak, then plays the next game: counted in full one game late", () => {
    const after = run([...steady(32), { minutes: 12 }, { minutes: 33 }]);
    expect(minutesOf(after)).toBeCloseTo(reference([...steadyPairs(32), [12, 1], [33, 1]]), 12);
    expect(trackOf(after).roleGames).toBe(12);
  });

  it("benched from 30 to 12: each game held one game, then counted; after 8 such games the estimate is under 20", () => {
    const after = run([...steady(30), ...steady(12, 8)]);
    expect(minutesOf(after)).toBeLessThan(20);
    const kinds = pEvents(after).slice(10).map((event) => event.kind);
    expect(kinds.slice(0, 3)).toEqual(["held", "held-counted", "held"]);
    expect(kinds.filter((kind) => kind === "discarded")).toEqual([]);
  });

  it("out of the rotation: garbage minutes and unlisted DNPs are counted", () => {
    const after = run([...steady(25), { minutes: 4, margin: 30 }, { minutes: null }, { minutes: 3 }, { minutes: null }]);
    const counted = pEvents(after).filter((event) => event.kind === "held-counted");
    expect(counted.map((event) => (event.kind === "held-counted" ? event.why : null))).toEqual(["not-listed", "not-listed"]);
    expect(minutesOf(after)).toBeCloseTo(reference([...steadyPairs(25), [4, 0.2], [3, 1]]), 12);
  });

  it("a G League assignment (or a coach's decision) after a short game: counted", () => {
    for (const reason of ["G League - On Assignment", "Coach's Decision"]) {
      const after = run([...steady(28), { minutes: 9 }, { minutes: null, listed: [{ status: "O", reason }] }]);
      const last = pEvents(after).at(-1);
      expect(last?.kind).toBe("held-counted");
      expect(last?.kind === "held-counted" && last.why).toBe("excluded-reason");
      expect(minutesOf(after)).toBeCloseTo(reference([...steadyPairs(28), [9, 1]]), 12);
    }
  });

  it("a missing report, an unfiled team, or an unresolved name: counted", () => {
    const cases: Array<[Step, v2m.RoleCountReason]> = [
      [{ minutes: null, report: "none" }, "no-report"],
      [{ minutes: null, report: "unfiled", listed: [{ status: "O", reason: "Injury/Illness - Knee" }] }, "unfiled"],
      [{ minutes: null, listed: [{ status: "O", reason: "Injury/Illness - Knee", athleteId: null }] }, "not-listed"],
    ];
    for (const [step, why] of cases) {
      const after = run([...steady(30), { minutes: 10 }, step]);
      const last = pEvents(after).at(-1);
      expect(last?.kind === "held-counted" && last.why).toBe(why);
      expect(minutesOf(after)).toBeCloseTo(reference([...steadyPairs(30), [10, 1]]), 12);
    }
  });

  it("any status counts for an exit, Probable included", () => {
    const after = run([...steady(30), { minutes: 10 }, { minutes: null, listed: [{ status: "P", reason: "Injury/Illness - Ankle" }] }]);
    expect(pEvents(after).at(-1)?.kind).toBe("discarded");
  });

  it("a game without a box score judges nothing; the next recorded game does", () => {
    const after = run([...steady(30), { minutes: 10 }, { minutes: null, noBox: true, listed: [{ status: "O", reason: "Injury/Illness - Knee" }] }, { minutes: null }]);
    expect(pEvents(after).at(-1)?.kind === "held-counted").toBe(true);
  });

  it("a short game is judged only from 3 counted games and 20 expected minutes", () => {
    expect(pEvents(run([{ minutes: 30 }, { minutes: 30 }, { minutes: 5 }])).at(-1)?.kind).toBe("counted");
    expect(pEvents(run([...steady(19), { minutes: 5 }])).at(-1)?.kind).toBe("counted");
    expect(pEvents(run([...steady(21), { minutes: 5 }])).at(-1)?.kind).toBe("held");
  });

  it("a held game survives a trade and is counted when he appears for his new team", () => {
    const world = schedule([...steady(30), { minutes: 10 }]);
    const { tracker } = v2m.replayInjuryModel({
      games: world.games,
      state: createFilterState(LIVE_PARAMS),
      stateSeason: 2026,
      params: LIVE_PARAMS,
      injury: V2M_INJURY_PARAMS,
      statusTable: INJURY_STATUS_TABLE,
      boxScores: world.box,
      availability: world.availability,
    });
    const track = tracker.book.get("p");
    expect(track?.held?.teamId).toBe(HOME);
    v2m.recordPlayerGame(tracker.book, THIRD, [["p", 31, 15]], V2M_INJURY_PARAMS);
    v2m.recordRoleGame(tracker.book, "trade", THIRD, [["p", 31, 15]], null, 1, V2M_MINUTES);
    expect(v2m.expectedMinutesOf(tracker.book, "p", V2M_INJURY_PARAMS)).toBeCloseTo(reference([...steadyPairs(30), [10, 1], [31, 1]]), 12);
  });
});

describe("lostValue under v2m", () => {
  it("is never negative, and zero for an unknown player", () => {
    const after = run([...steady(30), { minutes: 10, margin: 40 }]);
    for (const id of ["p", "mate", "opp"]) expect(v2m.lostValue(after.book, id, V2M_INJURY_PARAMS)).toBeGreaterThanOrEqual(0);
    expect(v2m.lostValue(after.book, "nobody", V2M_INJURY_PARAMS)).toBe(0);
    expect(v2m.expectedMinutesOf(after.book, "nobody", V2M_INJURY_PARAMS)).toBe(0);
  });

  it("is v2's production per minute above replacement times the role's minutes", () => {
    const after = run([...steady(30), { minutes: 10 }, { minutes: null, listed: [{ status: "O", reason: "Injury/Illness - Knee" }] }]);
    const v2Value = v2m.lostValue(after.book, "p", INJURY_PARAMS);
    const v2mValue = v2m.lostValue(after.book, "p", V2M_INJURY_PARAMS);
    const ratio = v2m.expectedMinutesOf(after.book, "p", V2M_INJURY_PARAMS) / v2m.v2ExpectedMinutesOf(after.book, "p");
    expect(v2mValue).toBeCloseTo(v2Value * ratio, 12);
  });
});

// ---------------------------------------------------------------------------
// Rules off: v2 exactly, on a synthetic season with trades, DNPs, blowouts and reports
// ---------------------------------------------------------------------------

function syntheticSeason(seed: string) {
  const random = createSeededRandom(seed);
  const teams = SEASON_TEAMS.slice(0, 6).map((team) => team.id);
  const roster = new Map(teams.map((teamId) => [teamId, Array.from({ length: 10 }, (_, index) => `${teamId}-${index}`)]));
  const games: SeasonGame[] = [];
  const box = new Map<string, Record<string, StoredLine[]>>();
  const reports = new Map<string, v2.GameAvailability>();
  const reasons = ["Injury/Illness - Knee", "Rest", "G League - Two-Way", "Coach's Decision", "Injury/Illness - Ankle; Injury Management"];
  for (let index = 0; index < 160; index += 1) {
    const etDate = day(Math.floor(index / 3));
    const season = index < 80 ? 2025 : 2026;
    const shuffled = [...teams].sort(() => random() - 0.5);
    const [homeId, awayId] = shuffled;
    if (index === 90) {
      // A trade between two teams.
      const a = roster.get(teams[0]) as string[];
      const b = roster.get(teams[1]) as string[];
      [a[0], b[0]] = [b[0], a[0]];
    }
    const homeScore = 90 + Math.floor(random() * 50);
    const awayScore = 90 + Math.floor(random() * 50);
    const id = `s${index}`;
    games.push({ id, season, kind: "regular", tipUtc: `${etDate}T${String(17 + (index % 3) * 2).padStart(2, "0")}:00:00Z`, etDate, homeId, awayId, neutral: false, status: "final", homeScore, awayScore });
    const rows: v2.ListedPlayer[] = [];
    const lines: Record<string, StoredLine[]> = {};
    for (const teamId of [homeId, awayId]) {
      lines[teamId] = [];
      (roster.get(teamId) as string[]).forEach((athleteId, slot) => {
        const roll = random();
        if (roll < 0.12) {
          if (random() < 0.7) rows.push({ teamId, athleteId: random() < 0.9 ? athleteId : null, status: (["O", "D", "Q"] as const)[Math.floor(random() * 3)], reason: reasons[Math.floor(random() * reasons.length)] });
          return;
        }
        const base = Math.max(2, 38 - slot * 3.5);
        const minutes = Math.round(roll < 0.2 ? base * 0.3 : base * (0.8 + random() * 0.4));
        lines[teamId].push([athleteId, minutes, Number((minutes * (0.2 + random() * 0.5)).toFixed(1))]);
      });
    }
    if (random() > 0.05) box.set(id, lines);
    if (random() > 0.1) {
      const point: v2.ReportPoint = { at: `${etDate}T16:00`, notSubmitted: random() < 0.05 ? [homeId] : [], rows };
      reports.set(id, { morning: point, final: point });
    }
  }
  return { games, box: (id: string) => box.get(id), availability: (id: string) => reports.get(id) ?? null };
}

function replayBoth(seed: string, injury: v2m.InjuryParams) {
  const world = syntheticSeason(seed);
  const common = { games: world.games, stateSeason: 2024, params: LIVE_PARAMS, statusTable: INJURY_STATUS_TABLE, boxScores: world.box, availability: world.availability };
  const reference: v2.ForecastRow[] = [];
  const candidate: v2.ForecastRow[] = [];
  const a = v2.replayInjuryModel({ ...common, state: createFilterState(LIVE_PARAMS), injury: INJURY_PARAMS, onForecast: (row) => reference.push(row) });
  const b = v2m.replayInjuryModel({ ...common, state: createFilterState(LIVE_PARAMS), injury, onForecast: (row) => candidate.push(row) });
  return { a, b, reference, candidate };
}

describe("with the rules off, v2m is v2 exactly", () => {
  for (const [label, injury] of [["rules off", V2M_RULES_OFF_PARAMS], ["no minutes rule", INJURY_PARAMS]] as const) {
    it(`${label}: every forecast, rating and lostValue identical on a synthetic season`, () => {
      for (const seed of ["v2m-a", "v2m-b", "v2m-c"]) {
        const { a, b, reference, candidate } = replayBoth(seed, injury);
        expect(candidate.length).toBe(reference.length);
        expect(candidate.length).toBeGreaterThan(100);
        candidate.forEach((row, index) => {
          expect(row.final).toEqual(reference[index].final);
          expect(row.morning).toEqual(reference[index].morning);
          expect(row.plain).toEqual(reference[index].plain);
          expect(row.finalAbsence).toEqual(reference[index].finalAbsence);
        });
        expect(Array.from(b.state.mean)).toEqual(Array.from(a.state.mean));
        expect(Array.from(b.state.cov)).toEqual(Array.from(a.state.cov));
        for (const athleteId of a.tracker.book.keys()) {
          expect(v2m.lostValue(b.tracker.book, athleteId, injury)).toBe(v2.lostValue(a.tracker.book, athleteId, INJURY_PARAMS));
        }
        const survival = { long: [10, 9, 8, 7, 6, 5, 4], short: [3, 3, 3, 3, 3, 3, 3], classUsed: true };
        expect(v2m.currentAbsences(b.tracker, injury, survival)).toEqual(v2.currentAbsences(a.tracker, INJURY_PARAMS, survival));
      }
    });
  }

  it("with the rules on, the same season differs (the rules do something)", () => {
    const { a, b } = replayBoth("v2m-a", V2M_INJURY_PARAMS);
    let differing = 0;
    for (const athleteId of a.tracker.book.keys()) {
      if (v2m.lostValue(b.tracker.book, athleteId, V2M_INJURY_PARAMS) !== v2.lostValue(a.tracker.book, athleteId, INJURY_PARAMS)) differing += 1;
    }
    expect(differing).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// v2's three injury invariants, under v2m's rules
// ---------------------------------------------------------------------------

describe("v2's injury invariants hold for v2m", () => {
  const dates = Array.from({ length: 12 }, (_, index) => day(index));
  const forecasts = (games: SeasonGame[], listed: v2m.ReportPoint | null, box: (id: string) => Record<string, StoredLine[]> | undefined) => {
    const rows: v2m.ForecastRow[] = [];
    v2m.replayInjuryModel({
      games,
      state: createFilterState(LIVE_PARAMS),
      stateSeason: 2026,
      params: LIVE_PARAMS,
      injury: V2M_INJURY_PARAMS,
      statusTable: INJURY_STATUS_TABLE,
      boxScores: box,
      availability: () => ({ morning: listed, final: listed }),
      onForecast: (row) => rows.push(row),
    });
    return rows;
  };
  const game = (index: number, homeScore: number, awayScore: number, neutral = false): SeasonGame => ({
    id: `i${index}`,
    season: 2026,
    kind: "regular",
    tipUtc: `${dates[index]}T23:00:00Z`,
    etDate: dates[index],
    homeId: HOME,
    awayId: AWAY,
    neutral,
    status: "final",
    homeScore,
    awayScore,
  });
  const point = (rows: v2m.ReportPoint["rows"]): v2m.ReportPoint => ({ at: "2026-01-15T18:00", notSubmitted: [], rows });
  const box = (): Record<string, StoredLine[]> => ({
    [HOME]: [["star", 35, 25], ["second", 32, 16], ["scrub", 20, 2]],
    [AWAY]: [["other", 35, 15], ["other2", 30, 9]],
  });

  it("more absence lowers the chance", () => {
    const games = dates.map((_, index) => game(index, 100 + (index % 3) * 12, 100));
    const one = forecasts(games, point([{ teamId: HOME, athleteId: "star", status: "O", reason: "Knee" }]), box).at(-1) as v2m.ForecastRow;
    const two = forecasts(
      games,
      point([
        { teamId: HOME, athleteId: "star", status: "O", reason: "Knee" },
        { teamId: HOME, athleteId: "second", status: "O", reason: "Ankle" },
      ]),
      box,
    ).at(-1) as v2m.ForecastRow;
    expect(one.final.homeWinProbability).toBeLessThan(one.plain.homeWinProbability);
    expect(two.final.homeWinProbability).toBeLessThan(one.final.homeWinProbability);
  });

  it("a replacement-level absence changes nothing", () => {
    const games = dates.map((_, index) => game(index, 100 + (index % 4) * 10, 100));
    const last = forecasts(games, point([{ teamId: HOME, athleteId: "scrub", status: "O", reason: "Rest" }]), box).at(-1) as v2m.ForecastRow;
    expect(last.finalAbsence.home).toBe(0);
    expect(last.final.expectedMargin).toBe(last.plain.expectedMargin);
  });

  it("equal teams with equal absences stay even", () => {
    const games = dates.map((_, index) => game(index, 100 + (index % 2) * 30, 100 + ((index + 1) % 2) * 30, true));
    const mirror = (): Record<string, StoredLine[]> => ({ [HOME]: [["star", 35, 25]], [AWAY]: [["star2", 35, 25]] });
    const last = forecasts(
      games,
      point([
        { teamId: HOME, athleteId: "star", status: "O", reason: "Knee" },
        { teamId: AWAY, athleteId: "star2", status: "O", reason: "Knee" },
      ]),
      mirror,
    ).at(-1) as v2m.ForecastRow;
    expect(last.finalAbsence.home).toBeCloseTo(last.finalAbsence.away, 12);
    expect(last.final.homeWinProbability).toBeCloseTo(last.plain.homeWinProbability, 10);
  });
});
