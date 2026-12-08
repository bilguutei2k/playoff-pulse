# Protocol A: a calibrated probability scale for v2 (candidate `live-2026.27-v2c`)

Written by the lead on 2026-11-30, before any number below was computed. Read `run-rules.md` first.

## Why

v1 and v2 turn an expected margin into a win probability with `Phi(mu / sqrt(sigma^2 + Var(mu)))`,
`sigma = 10.5` (`src/lib/season/ratings.ts`, `predictGame`). That spread is about 11 points; final margins
vary about 13 points around a good estimate. The forecasts are therefore too far from 50%: v1's registered
calibration slope was 0.86 (gate G3, shipped as a known deficit), v2's is lower on the development seasons,
and the live slope after 204 games is 0.74 (SE 0.14). v4 does not have the problem (slope 0.99).

## Disclosure (looks already taken; nothing here may be presented as untouched)

- 2026-11-30, the lead, live games: v2's sealed margins at a 13-point scale would have scored 0.2101 against
  0.2125 on 204 games. This motivated the candidate. Those games can never count toward its test.
- 2026-11-30, the lead, development seasons, from the residual study's per-game table: a logit recalibration
  fitted on the other seasons gained 0.00035 for v1 (10,749 games) and 0.00026 for v2 (3,690 games); fixed
  logit shrinks of 0.80, 0.85 and 0.90 gained 0.00054, 0.00061 and 0.00054 for v2; logit slopes on the 2,460
  spread games were 0.78 (v1), 0.81 (v2), 0.99 (v4).

## The candidate family (fixed)

One number `k`, `0 < k <= 1`. For any sealed v2 home win probability `p`:

    p_c = Phi(k * Phi^-1(p))

On the probit scale this is exactly a wider predictive spread: `sqrt(sigma^2 + Var(mu)) / k`. The expected
margin, the ratings, the injury adjustment and every sealed v2 row are untouched. `k = 1` is v2.

Not candidates in this run (diagnostics only, see A1): an intercept, a `k` that varies with the month or
with the size of the favourite, a logit-scale version.

## A0. Reproduce

In a checkout of origin/main, reproduce from the repository's own harness: v2's development replay at the
final point (3,690 games, 2021-22 to 2023-24, Brier 0.213927) and v1's rolling replay (10,749 games,
2015-16 to 2023-24, per-season values in `docs/live/evaluation-v4-stage-a.json`, gate a1). Confirm both
match `/Users/bilguutei/dev/548-research-out/games.csv` (`pV2`, `pV1`) game for game.

## A1. Estimate k (development seasons)

- **Primary estimate:** maximum likelihood of `y ~ Bernoulli(Phi(k * z))`, `z = Phi^-1(p_v2)`, no intercept,
  on all 3,690 v2 development games. Report `k`, its bootstrap interval, and `k` per season.
- **Robustness (reported, not used to pick k):** the same estimate for v1 on its 10,749 games, on v1
  restricted to the same 3,690 games, and for v2 under each of: an added intercept; six month groups
  (Oct-Nov, Dec, Jan, Feb, Mar, Apr); thirds of `|z|`; the logit scale. Also the ratio of v2's stated
  predictive spread to the root mean square of its uncapped margin residuals, per season.
- **Rule for the registered value (fixed now):** `k_reg` = the primary estimate rounded to two decimals.
  If the primary interval's upper end is 1.00 or more, there is no candidate: stop and report.

## A2. Out-of-sample check inside the development seasons

- v2, leave one season out: fit `k` on two seasons, apply to the third. Pool the three held-out seasons.
- v1, forward chaining: fit `k` on all seasons before S, apply to S, for S = 2017-18 to 2023-24.
- For each: Brier and log loss of the calibrated forecast minus the raw one (negative is better), with the
  interval; the logit calibration slope (with intercept) before and after; per season.

## A3. Season odds (the simulator)

`src/lib/season/simulate.ts` draws each simulated game with `Phi((...) / params.sigma)`. If single games
are too confident, simulated seasons are too. Without editing engine code, pass the simulator a copy of
the parameters whose `sigma` is `sigma / k_reg` (the filter keeps the registered `sigma`), and run the
season-level check the registered harnesses use (make-playoffs Brier and win RMSE at Dec 1, Feb 1 and
Apr 1; the same seasons and iteration count as v4's gate A5 on development seasons) for v2 as it is and
with the wider simulator spread. Report every checkpoint.

**Inclusion rule (fixed now):** the candidate includes the simulator's spread only if, against v2 as it is,
make-playoffs Brier is not worse by more than 0.002 and win RMSE not worse by more than 0.10 at every
checkpoint, and the make-playoffs Brier pooled over the three checkpoints is lower. Otherwise the candidate
covers single-game probabilities only and the report says so.

## A4. Design of the live test (Stage B), by simulation, using no live result

Take the distribution of v2 probabilities from the development replay. For a true world in which the
right probability is `Phi(kappa * z)`, `kappa` in {1.00, 0.95, 0.90, 0.85, 0.80, 0.75}, and for
N in {300, 500, 700, 900} games (7 games a day on average, grouped into days), simulate 4,000 seasons each
and report, for `k_reg`: the mean and spread of the paired Brier difference (calibrated minus raw); how
often each rule below passes; and how often the bootstrap interval is wholly below zero.

- Rule R1: interval wholly below zero.
- Rule R2: point estimate below zero and the interval's upper end below +0.0005.
- Rule R3: the no-intercept probit estimate of `k` on the live games has an interval excluding 1.

The lead picks N and the rule from this table before any Stage B game is played. No rule is chosen by you.

## Stop 1

Stop and report after A0 to A4. Report file: `/Users/bilguutei/dev/548-gap-out/A/research.md` and
`research.json`. The lead then fixes `k_reg`, the simulator question and Stage B, and sends the build brief
(a pure function, a frozen constant, tests, a gate script, the registration document, and a row on
`/record` computed from sealed v2 rows; no change to the job).

## Gates the registration will carry (fixed now, run once after registration, in a fresh clone)

A registered reproduction on development seasons, labelled as seen before registration:

- C1: the calibrated forecast's logit slope on the three held-out seasons (A2, v2) is between 0.90 and 1.10.
- C2: A2's pooled Brier difference for v2 is at or below zero and its interval's upper end is at or below
  +0.0005.
- C3: A2's pooled log loss difference for v2 is at or below zero.
- C4: property tests: `p_c` in (0, 1); `p_c(1 - p) = 1 - p_c(p)`; monotone in `p`; `k = 1` returns `p`;
  `|p_c - 0.5| <= |p - 0.5|`.
- C5 (only if A3's rule includes the simulator): the season-level limits in A3, reproduced.
