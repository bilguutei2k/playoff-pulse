import type { V2aStatusTable } from "@/lib/season/injury-model-v2a";

/**
 * Candidate `live-2026.27-v2a` (docs/live/registration-v2a.md): v2m exactly, except that the status
 * weight P(did not play | status) for Q, P and A depends on the player's v2m expected minutes at
 * that point, in three half-open bands: under 15, [15, 24), 24 and over. O and D stay unbanded.
 *
 * The Q, P and A cells were fitted on the development seasons (2021-22 to 2023-24, final report
 * point) by the research run of 2026-12-13 under a protocol hashed before any number was computed
 * (docs/live/research/2026-12-13-review/), and copied here at full precision from its
 * `d3/results.json` (`finalBandedTableAllThreeSeasons.byV2mMinutes`). O and D are v2m's weights
 * (v2's `INJURY_STATUS_TABLE`), so v2a differs from v2m only in the Q, P and A cells; the research's
 * refit of them (0.998950 and 0.983412) is not used. tests/v2a-params.test.ts pins every value to
 * the registration's table.
 */
export const V2A_MODEL_VERSION = "live-2026.27-v2a";

/**
 * The first ET date v2a seals: the first ET date after the shadow wiring (PR A) merges.
 * Provisional at registration; only the lead moves it forward, by a commit. Stage B counts
 * nothing before it.
 */
export const V2A_FIRST_ET_DATE = "2026-12-16";

/** The last ET date Stage B counts: the last scheduled date of the 2026-27 regular season. */
export const V2A_LAST_ET_DATE = "2027-04-11";

/** Stage B reads the first this many scored games. */
export const V2A_STAGE_B_GAMES = 500;

/** A sealed game still without a result this many days after its sealed tip is abandoned by Stage B (v2c's rule). */
export const V2A_ABANDON_DAYS = 7;

/** Seed of every v2a interval: the development check's (the research protocol's) and Stage B's. */
export const V2A_SEED = "20261213";

/**
 * The frozen banded table. Bands: index 0 is under 15 expected minutes, 1 is [15, 24), 2 is 24 and
 * over. Within the under-15 and 15-24 bands P and A were pooled by the fitting rule (raw A above raw
 * P), so they carry one rate.
 */
export const V2A_STATUS_TABLE: V2aStatusTable = Object.freeze({
  edges: Object.freeze([15, 24] as const),
  unbanded: Object.freeze({
    O: 0.999,
    D: 0.9834,
  }),
  banded: Object.freeze({
    Q: Object.freeze([0.7555555555555555, 0.5027027027027027, 0.38369517058041647] as const),
    P: Object.freeze([0.5233118971061094, 0.13523131672597866, 0.034394904458598725] as const),
    A: Object.freeze([0.5233118971061094, 0.13523131672597866, 0.013377926421404682] as const),
  }),
});
