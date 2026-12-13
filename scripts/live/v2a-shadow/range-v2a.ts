// v2a's version, dates and stop switch for the job's shared wiring (registration-v2a.md, "Wiring
// as built"): the ledger rules, the site files and `verify:live` read them from here, so that only
// v2a's own files import v2a's modules (tests/v2a-isolation.test.ts, hashed at registration).
// Re-exports only; nothing is computed here.

export { V2A_FIRST_ET_DATE, V2A_MODEL_VERSION } from "../../../src/lib/season/params-v2a";
export { inV2aRange, V2A_STOP_ET_DATE } from "../../../src/lib/season/params-v2a-live";
