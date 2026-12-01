# Outside review of the v2c registration before the freeze (gpt-6-astra, 2026-12-01)

Brief: `astra-brief-A.md`. Reviewed at local head b4eb7115, nothing pushed. The reviewer's answer, verbatim:

**Blocking**

- `src/lib/season/v2c-readout.ts:55`: Eligibility checks only model version and a lower date bound; neither the
  counter nor CLI enforces the promised 2026–27 regular-season restriction. Add explicit season and competition
  eligibility, including for `--all`, and reject an incompatible ledger.
- `docs/live/registration-v2c.md:182`: An earlier sealed game that is cancelled or never receives a result blocks
  the reading indefinitely, while postponements leave the authoritative "tip order" unspecified. Freeze
  cancellation, rescheduling and terminal missing-result rules now, including a season-end outcome if 500 eligible
  games cannot be completed.
- `scripts/live/score-v2c.ts:48`: "Once" is not operationally fixed: every invocation recomputes from the supplied
  ledger, and the counter takes the last result per game, so subsequent corrections or backfills can change a
  previously issued reading. Register an immutable ledger revision, selected game/seal identifiers and archived
  output at the first complete reading, with a predetermined correction policy.

**Should change**

- `docs/live/registration-v2c.md:18`: "v2c is that new version" implies compliance with "chosen on prospective
  data," although its constant was chosen retrospectively. Explicitly describe this as a historically fitted
  candidate awaiting prospective evaluation and distinguish candidate registration from any later selection
  decision.
- `scripts/live/evaluate-v2c.ts:87`: Leave-one-season-out uses later seasons to calibrate earlier ones and
  evaluates fold-specific, unrounded constants; its bootstrap holds those fits fixed. Label C1–C3 as reproduction
  checks of retrospective cross-validation, not prospective validation of fixed `k = 0.85`, and disclose that the
  intervals omit calibration-fitting uncertainty.
- `docs/live/registration-v2c.md:206`: The operating-characteristics paragraph omits the consequential
  independence assumption: grouping independently simulated outcomes into seven-game days does not reproduce
  shared shocks or dependence across dates. State that these are conditional simulation frequencies under the
  development forecast distribution, not validated live power or error rates.

**Notes**

- `docs/live/registration-v2c.md:3`: "Before the gate has run" conflicts with the disclosed pre-registration smoke
  execution. Change it to "before the registered gate run"; the inspected history places implementation before
  registration, and the registered output file is absent.

## The lead's rulings (all seven accepted, applied before the freeze)

1. Eligibility: a fixed window, 2026-12-02 to 2027-04-11 (the last scheduled regular-season date), in the
   2026-27 ledger only; the script refuses another season's ledger or one without v2 rows; `--all` uses the
   same window.
2. Open games: order is the tip stored in the seal v2 is scored on; an eligible sealed game with no result seven
   days after its sealed tip (by the ledger's own latest timestamp) is abandoned, never counted and never
   blocking; if the window closes short of 500 with nothing open, the reading is formed on the games there are
   and says so.
3. Once: the reading is formed on the shortest prefix of the append-only ledger whose counted set is complete, so
   later rows cannot move it; `--archive` writes it once with the games, seals, row count and sha256; a later
   correction is footnoted and the archived reading stands.
4. Wording: v2c is a historically fitted candidate; the choice rests on the prospective reading and the owner.
5. C1 to C3 are labelled reproduction checks of a retrospective cross-validation; the fold-specific constants and
   the missing fitting uncertainty are disclosed.
6. The operating characteristics are labelled simulation frequencies under independence, not live power.
7. "Before the registered gate run."

One defect of the lead's own, found while testing these changes and fixed: the readout script's argument
parsing dropped the ledger path when `--archive` was absent.
