# Package A, build brief: register `live-2026.27-v2c` (the lead's rulings after Stop 1)

Written by the lead on 2026-12-01 after reading `/Users/bilguutei/dev/548-gap-out/A/research.md`.
The run rules and protocol A still bind. This brief adds the rulings and the build.

## Rulings

1. **k_reg = 0.85**, by the rule fixed in protocol A (primary estimate 0.8528, interval 0.7792 to 0.9304).
2. **The simulator's spread is not included**, by the inclusion rule (pooled make-playoffs Brier +0.000268
   with the wider spread; Apr 1 +0.000741, about three Monte Carlo standard errors). The candidate covers
   single-game probabilities only. Record A3 in the registration as a finding: widening the simulator's
   game spread does not improve season odds on the development seasons.
3. **The Feb 1 win-RMSE difference** (3.7546 here, 3.76 registered) is recorded as you described it and is
   not blocking: both arms of A3 used one harness, and the simulator is out of the candidate. Do not read
   closed-season files to chase it.
4. **R3's wording** is moot: the live readout below replaces R1 to R3 as rules.
5. **No run on the closed seasons, now or later, for this candidate.** `docs/live/registration.md`
   (2026-11-01, G3 result) says of this very deficit: "Any correction must be a new version chosen on
   prospective data." The registration quotes that sentence as the reason. It may cite, as already
   published evidence, the frozen T3 slopes on 2024-26 (0.875 for v2, 0.886 for v1); it must say they were
   not used to choose k.

## The live readout (Stage B), fixed now

Power is low on any rule (your A4 table), so the readout is a three-way description fixed in advance, and
publication stays the owner's separate decision, as for v4.

- **Games:** the first 500 games, in tip order, that have a scored v2 seal (the seal v2 is scored on: final,
  else reissued, else morning) and an ET date on or after **2026-12-02**. `p_c = Phi(0.85 * Phi^-1(p))` of
  that seal's home win probability. Games before that date never count; the 204 the lead saw are named in
  the disclosure. If the registration commit is not on GitHub before the first tip of 2026-12-02, the date
  moves forward in the same commit and the registration says so.
- **Statistics:** `D_B` = mean Brier(p_c) − Brier(p) and `D_L` = the same for log loss, each with a 95%
  interval (whole ET dates, 10,000 draws, seed "20261130"); the no-intercept probit estimate of k on the
  same games, with its interval. One reading, when the 500th game is final. No earlier reading decides
  anything; the page may show the running numbers, labelled as not yet a reading.
- **Words (fixed):**
  - "confirmed": the interval of `D_B` lies wholly below zero;
  - "supported, not established": not confirmed, and `D_B` < 0 and `D_L` < 0;
  - "not supported": `D_B` ≥ 0 or `D_L` ≥ 0;
  - "contradicted": the interval of `D_B` lies wholly above zero.
- **Operating characteristics:** extend your A4 simulation, with no data added, to give for N = 500 and each
  kappa in {1.00, 0.95, 0.90, 0.85, 0.80, 0.75} the share of simulated seasons that land in each of the four
  words. Put the table in the registration, so that a reader knows how often a true effect reads as
  "supported" and how often no effect does. Also report the same for N = 900 as context for the choice of
  500. State the choice's reason: 500 games falls in early February, beside v4's own 500-game reading, so
  the owner can weigh both; waiting for 900 buys little (your table) and costs two months.
- A descriptive line at the end of the regular season (all counted games) is reported and decides nothing.

## What to build (branch `feature/v2c-calibration`, your worktree; commit locally, do not push yet)

No change to the job, the workflow, the ledger, the state schema or any registered file. p_c is a function of
a sealed v2 probability and a constant frozen in the registration commit; that is the commitment.

1. `src/lib/season/calibration.ts`: `inverseNormalCdf` (accurate to 1e-12 against the repository's
   `normalCdf`; do not edit `math.ts` if any registration pins its hash) and `calibratedProbability(p, k)`.
   Pure; no clock, files or network. Bounds as the repository's `clampProbability` gives them.
2. `src/lib/season/params-v2c.ts`: the version label `live-2026.27-v2c`, `k = 0.85`, the first ET date and
   the 500-game count, pinned by a test in the way v4's and v5's constants are.
3. `scripts/live/evaluate-v2c.ts`: the registered reproduction (gates C1 to C4 of protocol A) from the
   repository's own harness, writing `docs/live/evaluation-v2c-stage-a.json` once. Write it; **do not run it
   for the record.** The registered run happens once, in a fresh clone, on the lead's go, after the
   registration commit.
4. `scripts/live/score-v2c.ts` (and a `pnpm` script): reads a ledger file and prints the Stage B statistics
   and the word. It must refuse to print a word before the 500th counted game is final, and must print
   running numbers only with the label "not a reading".
5. A view function beside the existing record views (`src/lib/view/record.ts`) that computes v2c's
   prospective record from ledger rows (counted games, v2c and v2 Brier and log loss on the same games,
   progress toward 500), with tests. Then, **as a separate last commit**, a short section on `/record`
   in the pattern of the v4 and v5 "in testing" sections: what it is in one plain sentence, the label that
   it is not the published forecast, the numbers, the progress, and nothing that says or implies it is
   better than v2 or than anything else (`docs/claims-ledger.md` governs). An empty state before the first
   counted game. Times Pacific as the site's rules require. No forecasting math in the component.
6. `docs/live/registration-v2c.md`, in the shape of `registration-v5.md`: disclosure first (every look in
   protocol A's disclosure section, your own disclosures from `departures.md`, and the lead's 2026-11-30
   looks), the candidate, the estimate and every robustness line, A2, A3 as a finding, the gates C1 to C4
   exactly as protocol A fixed them (C5 does not apply), the live readout above with its table, "Wiring:
   none in the job", and file hashes. Plain sentences. No claim that v2c beats anything.
7. Copy the three protocol files, the amendment, this brief and `run-log.md` from
   `/Users/bilguutei/Desktop/548-reviews/2026-11-30-gap-run/` into `docs/live/research/2026-11-30-gap-run/`
   unchanged, and your `research.md` and `research.json` beside them. Do **not** append to
   `docs/live/research/README.md` yet: the lead writes the register entries for A, B and C together.
8. One line in `AGENTS.md` beside the shadow-model lines saying what v2c is and that it is computed from
   sealed v2 rows with no job change.

## Checks before you stop

`corepack pnpm verify`, `corepack pnpm test`, `corepack pnpm lint`, `corepack pnpm build`, all with their
real output in your report. For the page: a production build served locally, the `/record` page loaded in
Chromium, WebKit and Firefox with no console error, at desktop and phone width (the audit scripts in
`/Users/bilguutei/dev/548-audit-out/` show how earlier runs did it; copy, do not edit). Screenshots into
`/Users/bilguutei/dev/548-gap-out/A/shots/`. The local build reads live data through the bundled fallback or
the `live-data` branch as the site does; say which it used and what the section showed.

## Stop 2

Stop with everything committed locally and nothing pushed. Report (at most 500 words plus tables): the
commits, the operating-characteristics table, check outputs, the screenshots' paths, anything you could not
do, and any place where the repository's patterns forced a choice this brief did not make. The lead and one
outside reviewer read the registration and the gate script before the registration is frozen and pushed.
