// The criteria file's shape (data/rankings/{month}/criteria.json) and a strict reader. Every
// weight and parameter of criteria v1 is named here; the engine hard-codes none of them.

import type { Phase } from "@/lib/rankings/types";

export type MetricSpec = {
  /** "inhouse" metrics come from the dataset; "external" ones from `ExternalInputs.metrics[id]`. */
  source: "inhouse" | "external";
  /** Move older seasons to today's age with the age curve (Impact metrics in points per 100). */
  ageAdjust: boolean;
  /** Count a playoff minute as `playoffMinuteFactor` regular-season minutes of its season. */
  playoffFactor: boolean;
  /** Shrinkage k in weighted minutes. */
  shrinkK: number;
  label: string;
};

export type AgeBand = { maxAge: number | null; adjustment: number };

export type Criteria = {
  version: 1;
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
  scale: { base: number; c: number };
  /**
   * A pillar with no available component for anyone: "rescale" spreads its weight over the
   * other pillars in proportion; "neutral" leaves it at 0 points.
   */
  missingPillar: "rescale" | "neutral";
  impact: {
    weight: number;
    families: Record<string, { weight: number; metrics: string[] }>;
  };
  metrics: Record<string, MetricSpec>;
  production: {
    weight: number;
    components: { scoring: number; playmaking: number };
    /** Phases counted, each at its plain minutes. */
    phases: Phase[];
    /** Playmaking = assists per 75 − this × turnovers per 75. */
    turnoverWeight: number;
  };
  winning: {
    weight: number;
    components: { teamSuccess: number; playoffResume: number; playoffLift: number };
    teamSuccess: { netOffset: number; creditOffset: number; creditTopN: number };
    playoffResume: { roundValues: Record<string, number>; recency: Record<string, number>; scale: number; cap: number };
    playoffLift: { shrinkK: number; metric: string };
  };
  eyeTest: {
    weight: number;
    components: { awards: number; media: number; panel: number };
    awards: { seasons: Record<string, number>; allNbaWeight: number; mvpWeight: number; scale: number; cap: number };
    media: { minLists: number; unrankedRank: number; fallbackSplit: { awards: number; panel: number }; scale: number; cap: number };
    panel: { center: number; pointsPerGrade: number; bound: number; scale: number };
  };
  availability: {
    base: number;
    slope: number;
    absenceCap: number;
    seasons: Record<string, number>;
    outLongFactor: number;
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Checks the parsed file's top-level shape and numbers; throws with the first problem. */
export function readCriteria(raw: unknown): Criteria {
  if (!isRecord(raw) || raw.version !== 1) throw new Error("criteria file is malformed");
  const criteria = raw as unknown as Criteria;
  const numbers: Array<[string, unknown]> = [
    ["currentSeason", criteria.currentSeason],
    ["playoffMinuteFactor", criteria.playoffMinuteFactor],
    ["shrinkK", criteria.shrinkK],
    ["scale.c", criteria.scale?.c],
    ["scale.base", criteria.scale?.base],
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
    for (const metric of family.metrics) if (!criteria.metrics[metric]) throw new Error(`criteria metric ${metric} is not defined`);
  }
  if (!criteria.metrics[criteria.winning.playoffLift.metric]) throw new Error("criteria playoff lift metric is not defined");
  return criteria;
}
