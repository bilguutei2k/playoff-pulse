// The "If you weigh it differently" variants of the 548 Top 20: the same engine, the same
// inputs, the frozen c and the frozen playoff-lift fit, with one rule or one set of weights
// changed per variant. Shared by build-variants.ts (which writes variants.json) and the
// page-data test (which checks that the published variant reproduces ranking.json).
//
// Weights are set component by component and always add up to 100, so scores stay on the
// published scale. Every variant keeps the rest of criteria v2: team-centred credit share,
// the scaled age curve, the load factor, no trait panel and (except "withAvailability") no
// availability charges.

import type { Criteria } from "../../src/lib/rankings/criteria";
import { rankPlayers } from "../../src/lib/rankings/engine";
import type { ExternalInputs, InhouseDataset } from "../../src/lib/rankings/types";

export type VariantId = "published" | "withAvailability" | "astra" | "winningHeavier" | "statsOnly" | "recentForm" | "creditAsBefore";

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

/** Every weighted part of criteria v2 (the trait panel stays at 0). */
export type ComponentWeights = {
  impact: number;
  scoring: number;
  playmaking: number;
  teamSuccess: number;
  playoffResume: number;
  playoffLift: number;
  awards: number;
  media: number;
};

const round4 = (value: number) => Number(value.toFixed(4));

export function componentWeights(criteria: Criteria): ComponentWeights {
  return {
    impact: criteria.impact.weight,
    ...criteria.production.components,
    ...criteria.winning.components,
    ...criteria.eyeTest.components,
  };
}

/** The criteria with these component weights; pillar weights follow. Throws unless they add up to 100. */
export function withWeights(criteria: Criteria, weights: ComponentWeights): Criteria {
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0) + criteria.eyeTest.panel.weight;
  if (Math.abs(total - 100) > 1e-9) throw new Error(`variant weights add up to ${total}, not 100`);
  return {
    ...criteria,
    impact: { ...criteria.impact, weight: weights.impact },
    production: { ...criteria.production, weight: weights.scoring + weights.playmaking, components: { scoring: weights.scoring, playmaking: weights.playmaking } },
    winning: {
      ...criteria.winning,
      weight: weights.teamSuccess + weights.playoffResume + weights.playoffLift,
      components: { teamSuccess: weights.teamSuccess, playoffResume: weights.playoffResume, playoffLift: weights.playoffLift },
    },
    eyeTest: { ...criteria.eyeTest, weight: weights.awards + weights.media + criteria.eyeTest.panel.weight, components: { awards: weights.awards, media: weights.media } },
  };
}

/** The given parts fixed; every other part scaled in proportion to fill the rest of 100. */
export function fixedAndScaled(criteria: Criteria, fixed: Partial<ComponentWeights>): ComponentWeights {
  const current = componentWeights(criteria);
  const keys = Object.keys(current) as Array<keyof ComponentWeights>;
  const fixedTotal = keys.filter((key) => fixed[key] !== undefined).reduce((sum, key) => sum + (fixed[key] as number), 0);
  const restTotal = keys.filter((key) => fixed[key] === undefined).reduce((sum, key) => sum + current[key], 0);
  const free = 100 - criteria.eyeTest.panel.weight - fixedTotal;
  return Object.fromEntries(keys.map((key) => [key, fixed[key] ?? (current[key] * free) / restTotal])) as ComponentWeights;
}

const fmt = (weights: ComponentWeights) => {
  const one = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));
  return `Impact ${one(weights.impact)}; Production ${one(weights.scoring + weights.playmaking)} (scoring ${one(weights.scoring)}, playmaking ${one(weights.playmaking)}); Winning ${one(weights.teamSuccess + weights.playoffResume + weights.playoffLift)} (team success ${one(weights.teamSuccess)}, playoff resume ${one(weights.playoffResume)}, playoff lift ${one(weights.playoffLift)}); awards ${one(weights.awards)}; media ${one(weights.media)}`;
};

type VariantSpec = { id: VariantId; label: string; changes: string; criteria: Criteria; external: ExternalInputs };

export function variantSpecs(criteria: Criteria, external: ExternalInputs): VariantSpec[] {
  const published = componentWeights(criteria);
  const astra: ComponentWeights = { impact: 50, scoring: 14, playmaking: 6, teamSuccess: 8, playoffResume: 4, playoffLift: 2, awards: 7, media: 9 };
  const winningHeavier = fixedAndScaled(criteria, { teamSuccess: 14, playoffResume: 6, playoffLift: 8 });
  const statsOnly = fixedAndScaled(criteria, { teamSuccess: 0, playoffResume: 0, playoffLift: 0, awards: 0, media: 0 });
  return [
    { id: "published", label: "As published", changes: `${fmt(published)}.`, criteria, external },
    {
      id: "withAvailability",
      label: "With availability charges",
      changes:
        "The December 1 edition's charges put back: the part of the score above 50 multiplied by 0.75 + 0.25 × the share of team games played since 2024-25 (recent seasons weighted more, any one absence counted as at most 30 games), and by a further 0.95 for a player out for more than six weeks.",
      criteria: { ...criteria, availability: { ...criteria.availability, apply: true } },
      external,
    },
    { id: "astra", label: "Astra's weights", changes: `${fmt(astra)}. More on per-possession impact and production, less on team results.`, criteria: withWeights(criteria, astra), external },
    { id: "winningHeavier", label: "Winning heavier", changes: `Winning back to 28 as in the December 1 edition (team success 14, playoff resume 6, playoff lift 8), the rest scaled to fill 72: ${fmt(winningHeavier)}.`, criteria: withWeights(criteria, winningHeavier), external },
    { id: "statsOnly", label: "Stats only", changes: `Impact and Production only, scaled to fill 100: ${fmt(statsOnly)}. No team results, awards or media rankings.`, criteria: withWeights(criteria, statsOnly), external },
    {
      id: "recentForm",
      label: "Recent form",
      changes: "Evidence recency factors 3.0 / 1.0 / 0.4 / 0.15 for 2026-27 / 2025-26 / 2024-25 / 2023-24 (published: 2.0 / 1.0 / 0.55 / 0.3). Playoff resume keeps its own season weights.",
      criteria: { ...criteria, recency: { "2027": 3.0, "2026": 1.0, "2025": 0.4, "2024": 0.15 } },
      external,
    },
    {
      id: "creditAsBefore",
      label: "Credit share as before",
      changes:
        "Team success and playoff resume credited from plain ratings, as in the December 1 edition, instead of ratings measured against the player's own team (published). A player on a deep, strong team then also gets credit for his teammates' quality.",
      criteria: { ...criteria, winning: { ...criteria.winning, teamSuccess: { ...criteria.winning.teamSuccess, creditCentring: "none" } } },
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
    note: "Each variant reruns src/lib/rankings/engine.ts on the published inputs with one rule or one set of weights changed. c and the playoff-lift fit stay as published; weights always add up to 100. Written by scripts/rankings/build-variants.ts.",
    variants,
  };
}
