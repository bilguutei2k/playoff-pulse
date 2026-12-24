// The game page's facts, assembled from a day view's game, its seal rows, the ledger
// and the published state. No new numbers: seals, results and the published forecast
// are read; the margin parts come from `marginBreakdown`; the Brier score is the
// record's own formula for one game.

import { backToBackFromDates, scoredSeal, sealKindOf } from "@/lib/season/live-state";
import { LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION } from "@/lib/season/params";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { isV2mPublished } from "@/lib/season/params-v2m-publish";
import { POLICY_REVISIONS } from "@/lib/season/policy-revisions";
import type { LiveState, SealRow, SeasonGame } from "@/lib/season/types";
import type { DayGame } from "@/lib/view/day";
import { marginBreakdown, type MarginBreakdown } from "@/lib/view/margin";
import { scheduleDates } from "@/lib/view/projection";
import { gameBrier } from "@/lib/view/record";

/** v2's first slate: its registered policy took effect in the night before it. */
const V2_FIRST_ET_DATE = POLICY_REVISIONS[0].effectiveAt.slice(0, 10);

/** The model whose number the site published on a slate: v1 for one day, v2, then v2m. */
export function publishedVersionOn(etDate: string): string {
  if (isV2mPublished(etDate)) return V2M_MODEL_VERSION;
  return etDate >= V2_FIRST_ET_DATE ? LIVE_MODEL_VERSION : REFERENCE_MODEL_VERSION;
}

/**
 * What a version was on a slate: the published model, one sealing beside it, or v2m on the
 * slates it sealed in testing before it was published.
 */
export type VersionRole = "published" | "testing" | "reference";

export function versionRoleOn(modelVersion: string, etDate: string): VersionRole {
  if (modelVersion === publishedVersionOn(etDate)) return "published";
  return modelVersion === V2M_MODEL_VERSION ? "testing" : "reference";
}

export type VersionSeals = {
  modelVersion: string;
  /** What the version was on the day of the game, not what it is today. */
  role: VersionRole;
  morning: SealRow | null;
  /** The same morning seal issued again once a usable report arrived, if it had none. */
  reissued: SealRow | null;
  final: SealRow | null;
  /** The seal this version is scored on, once the game tips. */
  scored: SealRow | null;
  /** The version seals twice (morning and final), as v2 does; v1 rows carry no kind. */
  twoSeals: boolean;
};

export type VersionResult = {
  modelVersion: string;
  role: VersionRole;
  seal: SealRow;
  /** Probability this version gave the team that won. */
  winnerProbability: number;
  brier: number;
};

export type GameDetail = {
  breakdown: MarginBreakdown | null;
  /** Back-to-back flags behind the shown number. */
  homeOnBackToBack: boolean;
  awayOnBackToBack: boolean;
  versions: VersionSeals[];
  results: VersionResult[];
  homeWon: boolean | null;
};

export function buildGameDetail(input: {
  state: LiveState;
  game: DayGame;
  storeGames: readonly SeasonGame[];
}): GameDetail {
  const { state, game, storeGames } = input;
  const dates = scheduleDates(state, storeGames);
  // A projection carries the rest flags it was priced with.
  const homeOnBackToBack = game.projection?.homeOnBackToBack ?? backToBackFromDates(dates[game.homeId] ?? [], game.etDate);
  const awayOnBackToBack = game.projection?.awayOnBackToBack ?? backToBackFromDates(dates[game.awayId] ?? [], game.etDate);
  const context = {
    homeId: game.homeId,
    awayId: game.awayId,
    neutral: game.neutral,
    playoff: game.kind === "playoff",
    homeOnBackToBack,
    awayOnBackToBack,
  };

  let breakdown: MarginBreakdown | null = null;
  if (game.forecast) {
    const shownSeal =
      game.forecast.source === "sealed"
        ? game.sealRows.find((row) => row.issuedAt === game.forecast?.issuedAt && row.modelVersion === game.forecast?.modelVersion)
        : undefined;
    breakdown = marginBreakdown({
      state,
      context,
      expectedMargin: game.forecast.expectedMargin,
      absencePoints: game.forecast.absencePoints,
      ratingsHash: shownSeal?.ratingsHash ?? null,
    });
  } else if (game.projection) {
    breakdown = marginBreakdown({
      state,
      context,
      expectedMargin: game.projection.expectedMargin,
      absencePoints: game.projection.absencePoints,
      ratingsHash: null,
    });
  }

  const byVersion = new Map<string, SealRow[]>();
  for (const row of game.sealRows) {
    byVersion.set(row.modelVersion, [...(byVersion.get(row.modelVersion) ?? []), row]);
  }
  // The version behind the number the page shows comes first, then the one published that day.
  const order = (version: VersionSeals) =>
    version.modelVersion === game.forecast?.modelVersion ? 0 : version.role === "published" ? 1 : version.modelVersion === REFERENCE_MODEL_VERSION ? 3 : 2;
  const tipped = game.status === "in-progress" || game.status === "final";
  const versions: VersionSeals[] = [...byVersion.entries()]
    .map(([modelVersion, rows]) => ({
      modelVersion,
      role: versionRoleOn(modelVersion, game.etDate),
      morning: rows.find((row) => sealKindOf(row) === "morning") ?? null,
      reissued: rows.find((row) => sealKindOf(row) === "reissued") ?? null,
      final: rows.find((row) => sealKindOf(row) === "final") ?? null,
      scored: tipped ? scoredSeal(rows) : null,
      twoSeals: rows.some((row) => row.sealKind !== undefined),
    }))
    .sort((a, b) => order(a) - order(b));

  let homeWon: boolean | null = null;
  const results: VersionResult[] = [];
  if (game.status === "final" && game.homeScore !== null && game.awayScore !== null) {
    homeWon = game.homeScore > game.awayScore;
    for (const version of versions) {
      if (!version.scored) continue;
      const p = version.scored.homeWinProbability;
      results.push({
        modelVersion: version.modelVersion,
        role: version.role,
        seal: version.scored,
        winnerProbability: homeWon ? p : 1 - p,
        brier: gameBrier(p, homeWon),
      });
    }
  }
  return { breakdown, homeOnBackToBack, awayOnBackToBack, versions, results, homeWon };
}

/**
 * A team's next game from the store: the first that tips after both the given game and
 * now, so a past game's page never offers a game already played. Postponed and canceled
 * games are skipped.
 */
export function nextGameFor(
  games: readonly SeasonGame[],
  teamId: string,
  afterTipUtc: string,
  nowIso: string = new Date().toISOString(),
): SeasonGame | null {
  const after = Math.max(Date.parse(afterTipUtc), Date.parse(nowIso));
  return (
    games.find(
      (game) =>
        (game.homeId === teamId || game.awayId === teamId) &&
        Date.parse(game.tipUtc) > after &&
        game.status !== "canceled" &&
        game.status !== "postponed",
    ) ?? null
  );
}
