// live-2026.27-v2a (docs/live/registration-v2a.md): status weights banded by v2m's expected
// minutes. A thin layer over v2m's engine (injury-model-v2m.ts), which it reads and never changes:
// v2a's ratings, player values, expected minutes, survival table and replay are v2m's. The only
// thing it replaces is the status weight a listed player's lost value is multiplied by, in the
// expected absence a seal is priced from. Pure and deterministic.

import type { StatusCode } from "@/lib/season/availability";
import {
  expectedMinutesOf,
  lostValue,
  type InjuryParams,
  type PlayerBook,
  type ReportPoint,
  type StatusTable,
} from "@/lib/season/injury-model-v2m";

/** The statuses whose weight depends on expected minutes. */
export const V2A_BANDED_STATUSES = Object.freeze(["Q", "P", "A"] as const);
export type BandedStatus = (typeof V2A_BANDED_STATUSES)[number];
/** The statuses with one weight whatever the minutes. */
export const V2A_UNBANDED_STATUSES = Object.freeze(["O", "D"] as const);
export type UnbandedStatus = (typeof V2A_UNBANDED_STATUSES)[number];

/** v2a's frozen status table (values in params-v2a.ts). */
export type V2aStatusTable = {
  /** Band edges in expected minutes, half-open: band 0 is `< edges[0]`, 1 is `[edges[0], edges[1])`, 2 is `>= edges[1]`. */
  edges: readonly [number, number];
  unbanded: Readonly<Record<UnbandedStatus, number>>;
  banded: Readonly<Record<BandedStatus, readonly [number, number, number]>>;
};

/** The band of an expected-minutes value: 0, 1 or 2. Half-open edges. */
export function bandOf(minutes: number, edges: readonly [number, number]): 0 | 1 | 2 {
  return minutes < edges[0] ? 0 : minutes < edges[1] ? 1 : 2;
}

/** A listing v2a's table does not cover. */
export type UnexpectedListing = {
  kind: "unknown-status" | "bad-minutes";
  status: unknown;
  minutes: number;
  /** The weight used instead: v2m's unbanded weight for this status. */
  fallback: number;
};

/**
 * What to do with an unexpected listing: "throw" (the default; tests and the development check)
 * or a handler that is told and lets the weight fall back to v2m's unbanded weight (the live job).
 */
export type OnUnexpected = "throw" | ((listing: UnexpectedListing) => void);

function isBanded(status: unknown): status is BandedStatus {
  return (V2A_BANDED_STATUSES as readonly unknown[]).includes(status);
}
function isUnbanded(status: unknown): status is UnbandedStatus {
  return (V2A_UNBANDED_STATUSES as readonly unknown[]).includes(status);
}

/**
 * v2a's P(did not play | status) for a player with `minutes` expected minutes (v2m's).
 * - Q, P, A: the banded rate for his band.
 * - O, D: the unbanded rate, whatever the minutes.
 * - Anything else (a status code outside O, D, Q, P, A, or Q/P/A with minutes that are not a finite
 *   number at least 0): unexpected. With "throw" it throws; with a handler the handler is told and
 *   the weight is `fallback[status]`, exactly the weight v2m would use.
 */
export function statusWeightV2a(
  status: StatusCode,
  minutes: number,
  table: V2aStatusTable,
  fallback: StatusTable,
  onUnexpected: OnUnexpected = "throw",
): number {
  if (isUnbanded(status)) return table.unbanded[status];
  const kind: UnexpectedListing["kind"] | null = !isBanded(status)
    ? "unknown-status"
    : !Number.isFinite(minutes) || minutes < 0
      ? "bad-minutes"
      : null;
  if (kind === null) return table.banded[status as BandedStatus][bandOf(minutes, table.edges)];
  const weight = fallback[status];
  const listing: UnexpectedListing = { kind, status, minutes, fallback: weight };
  if (onUnexpected === "throw") {
    throw new Error(`v2a: unexpected listing (${kind}): status ${JSON.stringify(status)}, expected minutes ${minutes}.`);
  }
  onUnexpected(listing);
  return weight;
}

/** One listed player's expected loss under v2a: weight x lost value, in Game Score. */
export function listedLossV2a(
  status: StatusCode,
  athleteId: string,
  book: PlayerBook,
  table: V2aStatusTable,
  fallback: StatusTable,
  params: InjuryParams,
  onUnexpected: OnUnexpected = "throw",
): number {
  const minutes = expectedMinutesOf(book, athleteId, params);
  return statusWeightV2a(status, minutes, table, fallback, onUnexpected) * lostValue(book, athleteId, params);
}

/**
 * Expected Game Score lost by a team under v2a: v2m's `expectedAbsence` with each listed player's
 * weight taken from the banded table at his v2m expected minutes. Same rows, same order.
 */
export function expectedAbsenceV2a(
  point: ReportPoint | null,
  teamId: string,
  book: PlayerBook,
  table: V2aStatusTable,
  fallback: StatusTable,
  params: InjuryParams,
  onUnexpected: OnUnexpected = "throw",
): number {
  if (!point) return 0;
  let total = 0;
  for (const row of point.rows) {
    if (row.teamId !== teamId || row.athleteId === null) continue;
    total += listedLossV2a(row.status, row.athleteId, book, table, fallback, params, onUnexpected);
  }
  return total;
}
