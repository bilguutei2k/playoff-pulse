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

/**
 * The last ET date whose games can count: the last scheduled date of the 2026-27 regular season when v2c
 * was registered. Play-in and postseason games fall after it and never count.
 */
export const V2C_LAST_ET_DATE = "2027-04-11";

/** The live reading is taken once, when this many counted games are final. */
export const V2C_READING_GAMES = 500;

/**
 * A sealed game still without a result this many days after its sealed tip, by the ledger's own latest
 * timestamp, is treated as not played: it never counts and never holds the reading back.
 */
export const V2C_ABANDON_DAYS = 7;

/** The only ledger v2c reads: 2026-27. Seal rows dated outside these ET dates mark another season's file. */
export const V2C_LEDGER_ET_DATES = { first: "2026-10-01", last: "2027-06-30" } as const;
