// The "If you weigh it differently" variants of the 548 Top 20: the same engine, the same
// inputs, the frozen c, the frozen playoff-lift fit and the published panel, with one rule
// changed per variant. Shared by build-variants.ts (which writes variants.json) and the
// page-data test (which checks that the published variant reproduces ranking.json).
//
// Inside a pillar, components keep their proportions: a pillar's new weight scales each of
// its components (and, for the eye test, the panel's points per grade and its bound) by the
// same factor.

import { withVariant, type Criteria } from "../../src/lib/rankings/criteria";
import { rankPlayers } from "../../src/lib/rankings/engine";
import type { ExternalInputs, InhouseDataset } from "../../src/lib/rankings/types";

export type VariantId = "published" | "opus" | "statsHeavy" | "winningHeavy" | "eyeHeavy" | "noPanel" | "everyoneHealthy" | "recentForm";

export type VariantsFile = {
  edition: string;
  throughEtDate: string;
  note: string;
  variants: Array<{
    id: VariantId;
    label: string;
    changes: string;
    weights: { impact: number; production: number; winning: number; eyeTest: number };
    top30: Array<{ athleteId: string; rank: number; score: number }>;
  }>;
};

type PillarWeights = { impact: number; production: number; winning: number; eyeTest: number };

const round4 = (value: number) => Number(value.toFixed(4));

/** The criteria with new pillar weights; each pillar's components scale with it. */
export function withPillarWeights(criteria: Criteria, weights: PillarWeights): Criteria {
  const p = criteria.production.weight;
  const w = criteria.winning.weight;
  const e = criteria.eyeTest.weight;
  const fp = weights.production / p;
  const fw = weights.winning / w;
  const fe = weights.eyeTest / e;
  return {
    ...criteria,
    impact: { ...criteria.impact, weight: weights.impact },
    production: {
      ...criteria.production,
      weight: weights.production,
      components: { scoring: criteria.production.components.scoring * fp, playmaking: criteria.production.components.playmaking * fp },
    },
    winning: {
      ...criteria.winning,
      weight: weights.winning,
      components: {
        teamSuccess: criteria.winning.components.teamSuccess * fw,
        playoffResume: criteria.winning.components.playoffResume * fw,
        playoffLift: criteria.winning.components.playoffLift * fw,
      },
    },
    eyeTest: {
      ...criteria.eyeTest,
      weight: weights.eyeTest,
      components: { awards: criteria.eyeTest.components.awards * fe, media: criteria.eyeTest.components.media * fe },
      panel: {
        ...criteria.eyeTest.panel,
        weight: criteria.eyeTest.panel.weight * fe,
        pointsPerGrade: criteria.eyeTest.panel.pointsPerGrade * fe,
        bound: criteria.eyeTest.panel.bound * fe,
      },
    },
  };
}

/** One pillar set to `weight`, the other three scaled in proportion to fill the rest of 100. */
export function oneHeavy(criteria: Criteria, pillar: keyof PillarWeights, weight: number): PillarWeights {
  const current: PillarWeights = { impact: criteria.impact.weight, production: criteria.production.weight, winning: criteria.winning.weight, eyeTest: criteria.eyeTest.weight };
  const others = (Object.keys(current) as Array<keyof PillarWeights>).filter((key) => key !== pillar);
  const rest = others.reduce((sum, key) => sum + current[key], 0);
  const out = { ...current, [pillar]: weight };
  for (const key of others) out[key] = (current[key] * (100 - weight)) / rest;
  return out;
}

type VariantSpec = { id: VariantId; label: string; changes: string; criteria: Criteria; external: ExternalInputs };

export function variantSpecs(criteria: Criteria, external: ExternalInputs): VariantSpec[] {
  const winningHeavy = oneHeavy(criteria, "winning", 40);
  const eyeHeavy = oneHeavy(criteria, "eyeTest", 40);
  const fmt = (weights: PillarWeights) =>
    `Impact ${weights.impact.toFixed(1)}, Production ${weights.production.toFixed(1)}, Winning ${weights.winning.toFixed(1)}, Eye test ${weights.eyeTest.toFixed(1)}`;
  const withoutPanel: ExternalInputs = { ...external };
  delete withoutPanel.panel;
  return [
    { id: "published", label: "As published", changes: "Impact 37, Production 10, Winning 28, Eye test 25.", criteria, external },
    {
      id: "opus",
      label: "Playoff resume at 4 (Opus's weighting)",
      changes: "Playoff resume 4 instead of 6, the 2 points to Impact (39); Winning 26. The one point Claude Fable and Claude Opus did not agree on when they set the criteria.",
      criteria: withVariant(criteria, "opus"),
      external,
    },
    {
      id: "statsHeavy",
      label: "Stats heavy",
      changes: "Impact 45, Production 15, Winning 25, Eye test 15.",
      criteria: withPillarWeights(criteria, { impact: 45, production: 15, winning: 25, eyeTest: 15 }),
      external,
    },
    { id: "winningHeavy", label: "Winning heavy", changes: `Winning 40, the other three scaled to fill 60: ${fmt(winningHeavy)}.`, criteria: withPillarWeights(criteria, winningHeavy), external },
    { id: "eyeHeavy", label: "Eye-test heavy", changes: `Eye test 40, the other three scaled to fill 60: ${fmt(eyeHeavy)}.`, criteria: withPillarWeights(criteria, eyeHeavy), external },
    { id: "noPanel", label: "No trait panel", changes: "The two graders' trait points removed; everything else as published (the order before the panel).", criteria, external: withoutPanel },
    {
      id: "everyoneHealthy",
      label: "Everyone healthy",
      changes: "Availability factor 1 for everyone and no out-long cost: the score as if no game had been missed.",
      criteria: { ...criteria, availability: { ...criteria.availability, base: 1, slope: 0 } },
      external: { ...external, outLong: [] },
    },
    {
      id: "recentForm",
      label: "Recent form",
      changes: "Evidence recency factors 3.0 / 1.0 / 0.4 / 0.15 for 2026-27 / 2025-26 / 2024-25 / 2023-24 (published: 2.0 / 1.0 / 0.55 / 0.3). Playoff resume and availability keep their own season weights.",
      criteria: { ...criteria, recency: { "2027": 3.0, "2026": 1.0, "2025": 0.4, "2024": 0.15 } },
      external,
    },
  ];
}

export function buildVariants(input: { dataset: InhouseDataset; criteria: Criteria; external: ExternalInputs; edition: string }): VariantsFile {
  const variants = variantSpecs(input.criteria, input.external).map((spec) => {
    const result = rankPlayers({ dataset: input.dataset, criteria: spec.criteria, external: spec.external });
    return {
      id: spec.id,
      label: spec.label,
      changes: spec.changes,
      weights: {
        impact: round4(spec.criteria.impact.weight),
        production: round4(spec.criteria.production.weight),
        winning: round4(spec.criteria.winning.weight),
        eyeTest: round4(spec.criteria.eyeTest.weight),
      },
      top30: result.cards.slice(0, 30).map((card) => ({ athleteId: card.athleteId, rank: card.rank, score: card.score })),
    };
  });
  return {
    edition: input.edition,
    throughEtDate: input.dataset.throughEtDate,
    note: "Each variant reruns src/lib/rankings/engine.ts on the published inputs with one rule changed. c, the playoff-lift fit and the panel's grades stay as published. Inside a pillar, components keep their proportions (for the eye test, the panel's points per grade and its bound scale too). Written by scripts/rankings/build-variants.ts.",
    variants,
  };
}
