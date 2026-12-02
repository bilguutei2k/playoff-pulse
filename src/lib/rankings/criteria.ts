// The criteria file's shape (data/rankings/{month}/criteria.json) and a strict reader. Every
// weight and parameter of criteria v1, as the Stage 2 brief pins them down, is named here;
// the engine hard-codes none of them.

import type { Phase } from "@/lib/rankings/types";

/**
 * Seasonal metrics describe one season: weighted across seasons by recency × minutes
 * (playoff minutes × playoffMinuteFactor), moved to today's age, then shrunk. Running
 * metrics are a system's own current estimate: today's value as it is.
 */
export type MetricSpec =
  | { kind: "seasonal"; phases: Phase[]; shrinkK: number; label: string }
  | { kind: "running"; label: string };

export type AgeBand = { maxAge: number | null; adjustment: number };

export type Criteria = {
  version: 2;
  name: string;
  /** The live season by ending year. */
  currentSeason: number;
  /** Season (ending year) → recency factor. A season absent here carries no evidence. */
  recency: Record<string, number>;
  playoffMinuteFactor: number;
  ageCurve: {
    strength: number;
    /** Bands in ascending order of maxAge; the last has maxAge null (and over). */
    bands: AgeBand[];
    /** Age in a season is his age on this month-day of the season's ending year. */
    ageDate: string;
  };
  shrinkK: number;
  pool: { perTeam: number };
  /** Load factor L = min(1, recency-weighted minutes per game played / loadMinutes), applied to positive Impact and Production points. */
  loadMinutes: number;
  /** score = base + c × Σ weight × z (+ panel points); c is frozen so the top pre-panel score is targetTopPrePanel. */
  scale: { base: number; c: number; targetTopPrePanel: number };
  /** The anchored scale's top: value = top × raw / pool max − pool mean of that. */
  anchoredTop: number;
  impact: {
    weight: number;
    /** Family → its weight and its metrics' weights inside it. */
    families: Record<string, { weight: number; metrics: Record<string, number> }>;
  };
  metrics: Record<string, MetricSpec>;
  production: {
    weight: number;
    components: { scoring: number; playmaking: number };
    phases: Phase[];
    /** Playmaking = assists per 75 − this × turnovers per 75. */
    turnoverWeight: number;
    shrinkK: number;
  };
  winning: {
    weight: number;
    components: { teamSuccess: number; playoffResume: number; playoffLift: number };
    teamSuccess: { netOffset: number; creditOffset: number; creditTopN: number; shrinkGames: number };
    playoffResume: { roundValues: Record<string, number>; recency: Record<string, number> };
    /** Lift for a run = playoff BPM − (a + b × regular-season BPM); a and b fitted once (scripts/rankings/fit-playoff-expectation.ts) and frozen. */
    playoffLift: { shrinkMinutes: number; expectation: { a: number; b: number; n: number; comment: string } };
  };
  eyeTest: {
    weight: number;
    /** Weights of the z-scored parts; the panel is added in points. */
    components: { awards: number; media: number };
    awards: { seasons: Record<string, number>; allNbaWeight: number; mvpWeight: number; minGames: number; cap: number };
    media: { lists: string[]; unrankedRank: number };
    panel: { weight: number; center: number; pointsPerGrade: number; bound: number };
  };
  availability: {
    base: number;
    slope: number;
    absenceCap: number;
    seasons: Record<string, number>;
    outLongFactor: number;
  };
  variants: Record<string, { impactWeight: number; playoffResumeWeight: number }>;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Checks the parsed file's shape and numbers; throws with the first problem. */
export function readCriteria(raw: unknown): Criteria {
  if (!isRecord(raw) || raw.version !== 2) throw new Error("criteria file is malformed or not version 2");
  const criteria = raw as unknown as Criteria;
  const numbers: Array<[string, unknown]> = [
    ["currentSeason", criteria.currentSeason],
    ["playoffMinuteFactor", criteria.playoffMinuteFactor],
    ["shrinkK", criteria.shrinkK],
    ["scale.c", criteria.scale?.c],
    ["scale.base", criteria.scale?.base],
    ["anchoredTop", criteria.anchoredTop],
    ["loadMinutes", criteria.loadMinutes],
    ["winning.playoffLift.expectation.a", criteria.winning?.playoffLift?.expectation?.a],
    ["winning.playoffLift.expectation.b", criteria.winning?.playoffLift?.expectation?.b],
    ["impact.weight", criteria.impact?.weight],
    ["production.weight", criteria.production?.weight],
    ["winning.weight", criteria.winning?.weight],
    ["eyeTest.weight", criteria.eyeTest?.weight],
    ["availability.absenceCap", criteria.availability?.absenceCap],
  ];
  for (const [name, value] of numbers) {
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`criteria ${name} is not a number`);
  }
  for (const family of Object.values(criteria.impact.families)) {
    for (const metric of Object.keys(family.metrics)) if (!criteria.metrics[metric]) throw new Error(`criteria metric ${metric} is not defined`);
  }
  const winning = criteria.winning.components;
  if (Math.abs(winning.teamSuccess + winning.playoffResume + winning.playoffLift - criteria.winning.weight) > 1e-9) throw new Error("winning components do not add up to its weight");
  const production = criteria.production.components;
  if (Math.abs(production.scoring + production.playmaking - criteria.production.weight) > 1e-9) throw new Error("production components do not add up to its weight");
  const eye = criteria.eyeTest;
  if (Math.abs(eye.components.awards + eye.components.media + eye.panel.weight - eye.weight) > 1e-9) throw new Error("eye-test parts do not add up to its weight");
  return criteria;
}

/** The criteria with a named variant's Impact and playoff-resume weights (Winning's weight follows). */
export function withVariant(criteria: Criteria, name: string): Criteria {
  const variant = criteria.variants[name];
  if (!variant) throw new Error(`criteria has no variant ${name}`);
  const resumeChange = variant.playoffResumeWeight - criteria.winning.components.playoffResume;
  return {
    ...criteria,
    impact: { ...criteria.impact, weight: variant.impactWeight },
    winning: {
      ...criteria.winning,
      weight: criteria.winning.weight + resumeChange,
      components: { ...criteria.winning.components, playoffResume: variant.playoffResumeWeight },
    },
  };
}
