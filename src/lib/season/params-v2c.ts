// Candidate `live-2026.27-v2c` (docs/live/registration-v2c.md): v2's sealed home win probability on a
// calibrated scale, p_c = Phi(V2C_K * Phi^-1(p)) (calibration.ts). Not wired into the job: v2c writes
// no seal, and its prospective record is computed from v2's sealed rows. Frozen at registration;
// tests/v2c-params.test.ts pins every constant here.

export const V2C_MODEL_VERSION = "live-2026.27-v2c";

/**
 * The sealed rows v2c is computed from: v2's, by name. A literal on purpose, so that publishing another
 * version later can never move v2c onto that version's rows.
 */
export const V2C_BASE_MODEL_VERSION = "live-2026.27-v2";

/** Protocol A's rule: the primary estimate 0.8528 rounded to two decimals. */
export const V2C_K = 0.85;

/** The first ET date whose games count toward the live reading. Earlier games never count. */
export const V2C_FIRST_ET_DATE = "2026-12-02";

/** The live reading is taken once, when this many counted games are final. */
export const V2C_READING_GAMES = 500;
