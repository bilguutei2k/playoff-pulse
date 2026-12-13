import type { InjuryParams, V2mMinutesParams } from "@/lib/season/injury-model-v2m";
import { INJURY_PARAMS } from "@/lib/season/params";

/**
 * Candidate `live-2026.27-v2m` (docs/live/registration-v2m.md): v2 exactly, except for how a
 * player's expected minutes are computed. Nothing here was fitted; every number was fixed in
 * docs/live/research/2026-12-08-minutes/decisions.md (section 1.6) before any v2m forecast
 * was computed on any game. tests/v2m-params.test.ts pins these to the registration.
 */
export const V2M_MODEL_VERSION = "live-2026.27-v2m";

/**
 * The first ET date v2m seals: the first ET date after the shadow wiring (PR A) merges.
 * Provisional at registration; moved forward by a commit if the merge slips. Stage B
 * counts nothing before it.
 */
export const V2M_FIRST_ET_DATE = "2026-12-12";

/** The last ET date Stage B counts: the last scheduled date of the 2026-27 regular season. */
export const V2M_LAST_ET_DATE = "2027-04-11";

/** Stage B reads the first this many scored games. */
export const V2M_STAGE_B_GAMES = 500;

/** A sealed game still without a result this many days after its sealed tip is abandoned by Stage B (v2c's rule). */
export const V2M_ABANDON_DAYS = 7;

/** Seed of every v2m interval: the development check's and Stage B's. */
export const V2M_SEED = "20261208";

/** v2m's expected-minutes rule (decisions.md, section 1.6). */
export const V2M_MINUTES: V2mMinutesParams = Object.freeze({
  halfLife: 5,
  fullMargin: 15,
  floorMargin: 25,
  floorWeight: 0.2,
  shortShare: 0.7,
  shortMinExpected: 20,
  shortMinGames: 3,
  excludedReasons: Object.freeze(["g league", "coach"]),
});

/** v2m: v2's frozen injury parameters (beta, gRep, k, lG; lM unused) plus the role. */
export const V2M_INJURY_PARAMS: InjuryParams = Object.freeze({ ...INJURY_PARAMS, minutes: V2M_MINUTES });

/**
 * The rules switched off (R2 and smoke runs only): v2's half-life of 3 games, every weight 1,
 * and no game ever short. The role is then v2's expected minutes, operation for operation.
 */
export const V2M_RULES_OFF: V2mMinutesParams = Object.freeze({
  halfLife: INJURY_PARAMS.lM,
  fullMargin: Number.POSITIVE_INFINITY,
  floorMargin: Number.POSITIVE_INFINITY,
  floorWeight: 1,
  shortShare: 0,
  shortMinExpected: V2M_MINUTES.shortMinExpected,
  shortMinGames: V2M_MINUTES.shortMinGames,
  excludedReasons: V2M_MINUTES.excludedReasons,
});

export const V2M_RULES_OFF_PARAMS: InjuryParams = Object.freeze({ ...INJURY_PARAMS, minutes: V2M_RULES_OFF });
