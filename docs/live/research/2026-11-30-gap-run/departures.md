# Protocol A: departures and interpretations, written before the results they affect

Written 2026-11-30 after A0 (reproduction) and before any A1 to A4 number was computed.

1. **Seed form.** Every bootstrap uses the repository's generator (`createSeededRandom`) with the seed string
   "20261130", a fresh generator per interval, and the repository's algorithm (per-date sums, ratio of resampled
   sums, percentile interval at floor(0.025·10000) and floor(0.975·10000)). Interval for k: k refitted by
   Newton's method on every draw.
2. **A1 "k per season" and robustness groups** get the same date-bootstrap interval as the primary estimate
   (reported, not used).
3. **A2, v1 forward chaining:** "all seasons before S" is read as development seasons only, 2015-16 to S−1
   (run rule 1), for S = 2017-18 to 2023-24 (seven held-out seasons; 2016-17 is never held out).
4. **A3, "v2 as it is" on 2015-16 to 2018-19.** v4's A5 seasons are 2015-16 to 2018-19 and 2021-22 to 2023-24.
   v2's season simulation exists in the repository only for report seasons (the T4 form in
   `scripts/live/evaluate-injury-v3.ts`: ratings replayed to 2019-20, injury model from 2020-21, absences passed
   to the simulator). On 2015-16 to 2018-19 there are no reports and no stored box scores, so v2 has no absence
   input and is v1's ratings; there I simulate it as v4's harness simulates v1 (`v1SeasonAt`: replay from
   2004-05, LIVE_PARAMS, uncertainty scale 1.5). The inclusion rule is applied to the seven-season pool, as
   protocol A names; the 2021-22 to 2023-24 part (where v2 differs from v1) is shown beside it, not as a second
   rule. Reproduction targets: v1's A5 values (docs/live/evaluation-v4-stage-a.json) and v2's registered
   0.1429/0.0958/0.0410 and 6.50/3.76/1.07 on 2021-22 to 2023-24.
5. **A3 random numbers.** The simulator seeds itself from a fingerprint that includes `params`, so the wider-σ
   run draws a different random stream from v2's (no common random numbers; changing that needs engine code,
   which the protocol forbids). Monte Carlo noise at 4,000 iterations is reported beside the differences.
6. **A4 day grouping.** Games are drawn independently from the empirical distribution of v2's z on the 3,690
   development games; day sizes are drawn from a Poisson(7) distribution conditioned on at least one game (mean
   7.006), the last day truncated so the season has exactly N games.
7. **A4 R3 interval.** Refitting k by Newton for 10,000 draws in each of 96,000 simulated seasons is about 10^12
   normal-CDF evaluations. R3's interval therefore uses the one-step (linearised) date bootstrap: per-date score
   and information of the probit likelihood at the season's k̂, and on each draw k* = k̂ + ΣS*/ΣI*, with the
   same 10,000 resampled date sets as the Brier interval. It is validated against the full refit on the real
   v2 data and on a sample of simulated seasons, and the agreement is reported.
8. **A4 simulation count:** 4,000 seasons per (kappa, N) cell, 24 cells, bootstrap 10,000 draws each, as named.
   Simulation seed: derived from 20261130 per cell.

## Added during the run (before the A4 table was read)

9. **Departure 7 replaced.** The one-step bootstrap for R3 was validated before use, as departure 7 said, and
   failed: against the full Newton refit on the same resampled days, its interval ends were low by about 0.02
   at N = 300 and 0.006 at N = 900 (`a4-validation.json`), which would have made R3 pass too often. It was
   replaced by an exact refit on every draw, made cheap by tabulating each day's probit score and information
   on a k grid (step 0.004, k̂ ± 0.8) and solving the resampled score equation by Newton's method on the cubic
   Hermite interpolant (`lib.ts`, `makeKGrid`); a draw that leaves the grid falls back to the full refit. It
   matches the full refit to 1e-12 on every draw of the 90 validation seasons and on the real v2 data.
   Disclosure: a 40-season smoke run of one cell (kappa 0.85, N 900) with the one-step method printed
   R1 0.15, R2 0.375, R3 0.55 before the method was replaced; the partial batch run with the one-step method
   was stopped and its files deleted unread.
10. **Inverse normal CDF accuracy.** The inverse is the exact inverse of the repository's normalCdf (round-trip
    relative error 3e-15). Against Python's AS241 (`statistics.NormalDist`) it agrees to 6e-14 on p = i/20000;
    the repository's CDF itself agrees with erfc to 2e-12 relative on [−4, 4]. The 3.9e-12 gap at p = 1e-6 in
    the self-test is the repository CDF's tail error, not the inverse's.
