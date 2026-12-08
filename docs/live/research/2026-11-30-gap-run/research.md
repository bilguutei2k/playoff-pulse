# Protocol A, research phase (A0 to A4): Stop 1 report

Run 2026-11-30 on origin/main 7b4aa3e0 (branch `feature/v2c-calibration`; the branch is unchanged, and the
scripts are outside the repository). Development seasons only. Brier differences are calibrated minus raw, so
negative is better. Intervals use 10,000 draws over whole ET dates with seed "20261130", and every paired
difference is taken game by game on identical game sets. Departures are listed in `departures.md`. They were
written before the results they affect, and the disclosures are there too.

## A0. Reproduction: passed

- **v2 at the final point:** 3,690 games, Brier 0.213927 (the registered value is 0.213927).
- **v1 rolling replay:** 10,749 games. All nine per-season Brier values equal gate a1's to six decimals.
- **Against games.csv:** both replays equal the file game for game (maximum |Δp| = 0, with no mismatch in
  result or date).
- **Exported rows:** the stated spread is consistent with the probabilities (p = Φ(μ/sd) exactly, and no
  probability was clamped).
- **Inverse normal CDF:** it is the exact inverse of the repository's normalCdf (round-trip error 3e-15) and
  agrees with Python's AS241 to 6e-14.

## A1. k

| | Games | k | 95% interval |
|---|---:|---:|---|
| **v2, primary** | 3,690 | **0.8528** | 0.7792 to 0.9304 |
| v2 2021-22 / 2022-23 / 2023-24 | 1,230 each | 0.877 / 0.787 / 0.884 | (0.752, 1.020) / (0.659, 0.927) / (0.765, 1.014) |

**Rule:** k_reg = **0.85**. The upper end of the interval is 0.93, below 1.00, so a candidate exists.

Robustness lines (reported only, not used to choose k):

| Line | k (95% interval) |
|---|---|
| v1, 10,749 games | 0.873 (0.828, 0.920) |
| v1 by season, 2015-16 to 2023-24 | 1.071, 0.821, 0.930, 0.894, 0.851, 0.738, 0.814, 0.797, 0.913; 8 of 9 below 1 |
| v1 on v2's 3,690 games | 0.846 (0.766, 0.930) |
| v2 with an added intercept | k 0.847 (0.770, 0.928); a = +0.014 (−0.031, +0.057) |
| v2 by month: Oct-Nov, Dec, Jan, Feb, Mar, Apr | 0.84, 0.83, 0.82, 0.96, 0.90, 0.76; every interval is wide (about ±0.17) and they all overlap |
| v2 by thirds of \|z\|: low, middle, high | 1.16 (0.72, 1.61), 0.78 (0.62, 0.94), 0.86 (0.78, 0.95) |
| v2 on the logit scale | 0.844 (0.767, 0.927) |
| Stated spread ÷ RMS of the margin residual, v2 | 0.813 pooled (10.91 against 13.43 points); by season 0.792, 0.862, 0.791 |

## A2. Out of sample

| | Games | Brier, calibrated − raw (95% interval) | Log loss, calibrated − raw (95% interval) | Logit slope before → after |
|---|---:|---|---|---|
| **v2, leave one season out** | 3,690 | **−0.000560** (−0.001304, +0.000170) | −0.001840 (−0.004066, +0.000380) | 0.838 → 0.996 |
| ↳ 2021-22, k 0.841 | 1,230 | −0.000345 | −0.001285 | 0.877 → 1.054 |
| ↳ 2022-23, k 0.881 | 1,230 | −0.000871 | −0.003107 | 0.735 → 0.842 |
| ↳ 2023-24, k 0.834 | 1,230 | −0.000464 | −0.001128 | 0.883 → 1.073 |
| **v1, forward chaining** | 8,289 | **−0.000492** (−0.000804, −0.000187) | −0.001583 (−0.002496, −0.000687) | 0.837 → 0.928 |

For v1, all 7 held-out seasons are negative on both scores. Its per-season Brier differences are −0.000107,
−0.000280, −0.000559, −0.001011, −0.000610, −0.000730 and −0.000221, using k from 0.94 down to 0.87. For v2,
all 3 seasons are negative on both scores.

Measured against the registration gates, A2 meets C1 (slope 0.996), C2 (the estimate is ≤ 0 and the upper end
+0.000170 ≤ +0.0005) and C3.

## A3. Season odds (simulator σ = 10.5 / 0.85 = 12.35)

The run uses 4,000 iterations on v4 A5's seven seasons (210 team-seasons). In each column below, "Wide" is the
wider simulator spread and "Δ" is the wide value minus the as-is value.

| Checkpoint | Make-playoffs Brier, as is | Wide | Δ (Monte Carlo SE) | Win RMSE, as is | Wide | Δ | 2021-22 to 2023-24 only: Δ Brier / Δ RMSE |
|---|---:|---:|---|---:|---:|---:|---|
| Dec 1 | 0.130537 | 0.130758 | +0.000221 (0.000491) | 6.081 | 6.004 | −0.077 | −0.000011 / −0.144 |
| Feb 1 | 0.078531 | 0.078374 | −0.000157 (0.000386) | 3.567 | 3.576 | +0.008 | +0.000140 / −0.035 |
| Apr 1 | 0.029904 | 0.030645 | +0.000741 (0.000251) | 1.181 | 1.165 | −0.016 | +0.001937 / −0.025 |

**Rule outcome:** every checkpoint is within the limits (+0.002 and +0.10). However, the pooled make-playoffs
Brier is higher with the wider spread: 0.079926 against 0.079657, a difference of +0.000268. **The simulator's
spread is therefore not included, and the candidate covers single-game probabilities only.**

Reproduction:
- v1's A5 values reproduce to six decimals at all three checkpoints.
- v2's registered T4 values on 2021-22 to 2023-24 reproduce in five of six figures. **Feb 1 win RMSE is
  3.7546, where 3.76 is registered** (see the ruling item at the end).

## A4. Stage B design (k_reg 0.85; 4,000 seasons per cell; bootstrap 10,000 draws; about 7 games a day)

Each cell gives the mean Brier difference (with its SD across seasons), followed by the pass rates for R1, R2
and R3. R1 is the same as "interval wholly below zero".

| κ (true) | N = 300 | N = 500 | N = 700 | N = 900 |
|---|---|---|---|---|
| 1.00 | +0.00067 (0.00122); 0.004 / 0.014 / 0.060 | +0.00064 (0.00095); 0.004 / 0.016 / 0.057 | +0.00066 (0.00081); 0.003 / 0.018 / 0.059 | +0.00065 (0.00071); 0.002 / 0.011 / 0.056 |
| 0.95 | +0.00025 (0.00126); 0.015 / 0.045 / 0.078 | +0.00020 (0.00096); 0.013 / 0.048 / 0.077 | +0.00021 (0.00082); 0.013 / 0.055 / 0.086 | +0.00025 (0.00070); 0.008 / 0.048 / 0.085 |
| 0.90 | −0.00022 (0.00130); 0.043 / 0.089 / 0.114 | −0.00025 (0.00097); 0.040 / 0.113 / 0.155 | −0.00019 (0.00082); 0.037 / 0.124 / 0.184 | −0.00022 (0.00075); 0.051 / 0.171 / 0.253 |
| 0.85 | −0.00070 (0.00129); 0.078 / 0.158 / 0.196 | −0.00063 (0.00101); 0.100 / 0.207 / 0.276 | −0.00068 (0.00083); 0.112 / 0.285 / 0.384 | −0.00068 (0.00076); 0.148 / 0.358 / 0.479 |
| 0.80 | −0.00113 (0.00130); 0.136 / 0.250 / 0.301 | −0.00114 (0.00102); 0.210 / 0.380 / 0.468 | −0.00112 (0.00084); 0.261 / 0.486 / 0.597 | −0.00114 (0.00075); 0.328 / 0.602 / 0.718 |
| 0.75 | −0.00163 (0.00131); 0.243 / 0.369 / 0.445 | −0.00165 (0.00103); 0.366 / 0.569 / 0.669 | −0.00162 (0.00088); 0.473 / 0.701 / 0.794 | −0.00161 (0.00076); 0.578 / 0.803 / 0.883 |

R3 as written passes on either side of 1. Under κ = 1, 2.0 to 2.7% of its passes have the interval below 1 and
3.2 to 4.0% have it above 1. The per-side split for every cell is in `research.json`.

**The test has little power.** If κ really is 0.85, the best option in the table (R3 at N = 900) passes 48% of
the time. R1 never passes more than 15% of the time.

## For the lead to rule on

1. **v2 season-level reproduction, Feb 1.** Win RMSE is 3.7546 here against the registered 3.76; the Brier
   values match.
   - Likely cause: this run reads data through `dev-data.ts`, whose player-name index leaves out 2024-25 and
     2025-26. The v3 gate's path builds its index from those seasons' box scores.
   - I did not run that path, because it reads closed-season files.
   - It does not affect the A3 comparison, since both arms used the same harness.
2. **R3's wording.** As written it also passes when the interval lies wholly above 1. A one-sided form
   ("upper end below 1") is probably what was meant.
3. **A3 and Monte Carlo noise.** The simulator's seed includes the parameters, so the two arms do not share
   random numbers. Only Apr 1's +0.00074 is more than one Monte Carlo SE (about 3 SE). On 2021-22 to 2023-24 at
   Apr 1, the Brier rises by +0.0019.
