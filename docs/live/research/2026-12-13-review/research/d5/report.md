# D5: star under-pricing

Research protocol D5 (`research-protocol.md`, SHA-256 `4ca6d5a0…caf461`), run 2026-12-13. There is no gate; this
informs a future registration. Scripts: `../scripts/d5.ts` and `../scripts/d5_v4_sanity.py`. Results:
`results.json` and `v4-known-split.json`. Per-game rows: `rows.csv` (residual, S1–S4, charged by tier).
Per-absentee rows: `absentees.csv`.

## Setup

- **Games:** the 3,690 development games (2021-22 to 2023-24; 2020-21 warm-up), all with a box score. v2 is
  replayed exactly as `v2FinalRows` and evaluate-v2m replay it, through `dev-data.ts`.
- **Absentees:** v2's rotation rule. A team's absentees are the players in its last ten rosters (still on the team)
  plus anyone on its final report, who did not play. These are `teamAbsences`'s list: 46,970 absentee-games.
- **Residual:** final margin (uncapped) − [v2 plain expected margin − β (actual home − actual away)], in points, with
  β = 0.4. Mean +0.24, SD 13.43.
- **Regressors (home minus away):**
  - S1 = Σ lostValue (Game Score);
  - S2 = Σ lostValue²;
  - S3 = (Σ lostValue)²;
  - S4 = Σ as-of 548 Stage 1 value × v2 expected minutes / 48.
- **S4's value:** taken from the frozen book (`SCORE_COEFFICIENTS`, `SCORE_BOOK` φ 0.25, k 250, r −7) over score
  games of 2018-19 to 2023-24. 1,311 absentee-games (2.8%) had no 548 piece yet and take the book's replacement
  value, −7.
- **Estimation:** OLS with an intercept; standard errors clustered by ET date (CR1, 489 dates).
- **Sign:** under-charging shows as a **negative** S1 coefficient. Per point charged = −b(S1)/0.4.

**No future leakage in S4 (confirmed).** Each value uses full-season pieces of earlier seasons and same-season games
with an ET date strictly before the game's date (`walkDates`, which adds a date's games only after visiting it).
Checked against `playerValuesOnDate`, which filters explicitly on `etDate < date`: on 12 sampled dates, 1,211
values, max difference 0. No season after 2023-24 was read.

**Harness check.** This told construction reproduces evaluate-v2m's archived `starShortfall` for v2 (tiers by v2
minutes, no intercept, HC1) to every printed digit: 28+ +0.0434 (0.0778), 20-28 +0.2940 (0.2103),
under 20 −0.3585 (0.3496).

## The four fits (pooled, 3,690 games)

| Fit | S1 | S2 | S3 | S4 | R² |
|---|---|---|---|---|---|
| (i) S1 | −0.0257 (0.0299) | | | | 0.0002 |
| (ii) S1+S2+S3 | +0.1771 (0.0932) | −0.0013 (0.0118) | −0.00889 (0.00369) | | 0.0024 |
| (iii) S1+S4 | −0.0096 (0.0332) | | | −0.0768 (0.0548) | 0.0008 |
| (iv) all four | +0.1334 (0.0944) | +0.0101 (0.0136) | −0.00909 (0.00370) | −0.0987 (0.0633) | 0.0030 |

The intercept is +0.23 (0.22) in every fit.

### Per season

| Fit | Season | S1 | S2 | S3 | S4 |
|---|---|---|---|---|---|
| (i) | 2021-22 | −0.108 (0.062) | | | |
| (i) | 2022-23 | +0.047 (0.049) | | | |
| (i) | 2023-24 | −0.016 (0.045) | | | |
| (ii) | 2021-22 | +0.132 (0.157) | +0.0195 (0.0198) | −0.0167 (0.0067) | |
| (ii) | 2022-23 | +0.324 (0.180) | +0.0054 (0.0185) | −0.0152 (0.0073) | |
| (ii) | 2023-24 | +0.117 (0.152) | −0.0148 (0.0196) | −0.0020 (0.0048) | |
| (iii) | 2021-22 | −0.104 (0.069) | | | −0.016 (0.094) |
| (iii) | 2022-23 | +0.063 (0.061) | | | −0.056 (0.113) |
| (iii) | 2023-24 | +0.001 (0.048) | | | −0.157 (0.083) |
| (iv) | 2021-22 | +0.118 (0.159) | +0.0228 (0.0229) | −0.0166 (0.0067) | −0.028 (0.106) |
| (iv) | 2022-23 | +0.299 (0.183) | +0.0136 (0.0223) | −0.0155 (0.0073) | −0.076 (0.136) |
| (iv) | 2023-24 | +0.029 (0.153) | +0.0054 (0.0230) | −0.0025 (0.0050) | −0.176 (0.094) |

**Collinearity.** Correlations: S1–S2 0.92, S1–S3 0.93, S2–S3 0.87, S1–S4 0.37, S2–S4 0.55, S3–S4 0.36. In
(ii) and (iv), S1's sign flips once S3 enters, so the individual coefficients there are not separately interpretable.

## Reading (no claim attaches)

- **Linear charge.** Told who played, v2's linear charge is not detectably too small on these three seasons:
  −0.026 (0.030) per Game Score point, which is +0.064 (0.075) per point charged.
- **Convexity.**
  - Player-level convexity (S2) is null.
  - Multi-injury compounding (S3) is negative and about 2.4 SE from zero pooled, in two of three seasons. Its sign
    says a side missing a lot of total value does worse than the linear charge says. With S1's opposite-signed
    partner, the pair says small totals are slightly over-charged and large totals under-charged.
- **The 548 value (S4).** S4 is negative in all three seasons but within about 1.4–1.6 SE pooled. Its sign says
  absentees the 548 score rates highly cost more than v2 charges. This is the direction finding 4 proposed, but it
  is not established on 3,690 games.

## Sanity check: the known +0.58 / +0.21 split does not reproduce under v2

| Construction | Seasons | Games | 28+ | Rest (<28) | All absentees |
|---|---|---|---|---|---|
| v4 told participation (stored 2026-11-23 outputs), study's HC1 | 2015-16 to 2023-24 | 9,845 | +0.578 (0.190) | +0.221 (0.123) | +0.214 (0.089) |
| same, three tiers as published | 2015-16 to 2023-24 | 9,845 | +0.580 (0.190) | 20-28 +0.289 (0.180); <20 +0.149 (0.170) | |
| v4, date-clustered | 2021-22 to 2023-24 | 3,547 | +0.424 (0.302) | +0.210 (0.151) | +0.268 (0.121) |
| **v2 (this D5), date-clustered** | 2021-22 to 2023-24 | 3,690 | **+0.051 (0.081)** | **+0.144 (0.186)** | **+0.064 (0.075)** |

All rows are per point charged (regressor β × (away − home) lost value of the tier's absentees), with an intercept.
v2 by season (28+ / rest): 2021-22 +0.282 (0.160) / +0.164 (0.333); 2022-23 −0.128 (0.130) / −0.055 (0.314);
2023-24 −0.046 (0.130) / +0.440 (0.338).

The known split is v4's. The 2026-11-23 study measured it with v4's told participation (v4's expected-minutes rule
over the players who played, against v4's own margin), not with v2. From the study's stored per-game outputs it
reproduces exactly: +0.580 (0.190) and +0.214 (0.089).

On the same three seasons, v4 still shows about +0.42 for 28+ absentees, and v2 shows +0.05 (0.08). So the star
shortfall is mostly a property of v4's ratings and minutes. v2's Game Score book is not affected in the same way.
The 3-season samples are wide, so v4 at +0.42 (0.30) and v2 at +0.05 (0.08) are not formally distinguished.

**Implication for a future registration.** D5's regressors were specified on v2's machinery. A Stage 3 or v4 fix
for star under-pricing should be tested on v4's told construction, where the anomaly lives.

## Deviations and choices

- **Sanity check not reproduced (reported, not forced).** The protocol says the 28+ split "reproduces the known
  +0.58/+0.21 split". It does under v4's construction from the stored outputs; under v2 it does not, for the reason
  above. Both are reported.
- **Told construction.** The protocol says "told participation, as in the 2026-11-23 study … reuse its construction
  if it matches". That study's construction is v4's, so it does not match a v2 regression. I used v2's own
  told-who-played instead: the registered `starShortfall` construction, which reproduces exactly.
- **Intercept.** OLS here includes an intercept, as the 2026-11-23 study's regressions did. evaluate-v2m's
  `starShortfall` has none; its numbers appear only as the harness reproduction.
- **Score seasons read for S4.** 2018-19 to 2023-24, so every development season has three earlier seasons in the
  book, as the live book has. With φ = 0.25, a fourth earlier season would carry weight 0.016.
- **Expected minutes in S4.** v2's expected minutes (`gameMinutes / gameWeight`) as of the game, the same quantity
  `lostValue` uses.
