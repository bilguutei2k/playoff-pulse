# D4: the 548 score's team frame, and the missing 3PA

Research protocol D4 (`research-protocol.md`, SHA-256 `4ca6d5a0…caf461`), run 2026-12-13.

- **Data:** training era only, 2010-11 to 2019-20 (`loadTrainingGames` refuses anything later). 10,909 built games
  from `/Users/bilguutei/dev/548-score/data/historical/raw/score/games/`, read only.
- **Scripts:** `../scripts/d4a.ts` and `../scripts/d4b.ts`. The research copy of the model code is in `lib/`.
- **Results:** `a-results.json` with `a-rows.csv`, and `b-frozen11.json` with `b-with3PA.json`.
- **Scope:** nothing changes `score-2026.27-s1`, Stage 2, or the β copied into v4/v5.

## Harness (before any measurement)

- **Frozen β reproduce to 1e-6.** Original `box-model.ts` at fit.json's α = 0.001 gives 265,457 rows and a max
  |β − fit.json| of 0 (`../harness-check.json`).
- **The research copy matches the original.** With D4_3PA unset it is bit-identical to the original. Through the
  full primary procedure it reproduces fit.json:
  - CV cells (max diff 0), α 0.001, β, home and MSE (diff 0);
  - the training endpoint RMSE, 2.8064620363484396 (diff 0);
  - the book's retuning, which picks φ 0.25, k 250, r −7 again.
- **Rating identity.** T + W equals the Stage 1 piece rating, and per team the possession-weighted ratings × 5 equal
  the adjusted net (max error 3e-14).

## D4a: mover test

**Setup**

- T = the old team's adjusted net / 5 in N.
- W = Σ β (rate − team rate) in N, with the frozen β.
- Outcome: the player's single-season RAPM total in N+1 (`rapm.ts`, the training era's frozen penalties λO 2000,
  λD 4000).
- Weight: the player's N+1 on-court possessions on the new (or same) team.
- Errors: CR1, clustered by player.
- N = 2010-11 to 2018-19.

**Results**

| Group | n (players) | bT | bW | bT − bW | intercept | R² |
|---|---|---|---|---|---|---|
| Movers | 576 (344) | **+0.400 (0.093)** | **+0.214 (0.040)** | **+0.186 (0.089), z 2.1** | +0.110 (0.081) | 0.124 |
| Stayers | 1,469 (522) | +0.686 (0.050) | +0.288 (0.019) | +0.398 (0.054), z 7.4 | +0.653 (0.053) | 0.292 |

- **Possession-weighted SD:** movers T 0.86, W 2.65; stayers T 0.95, W 2.81.
- **Unweighted:**
  - movers bT +0.362 (0.083), bW +0.194 (0.038), difference +0.168 (0.080);
  - stayers bT +0.635 (0.047), bW +0.285 (0.019).
- **Stage 1 value alone (T + W):** movers +0.227 (0.040); stayers +0.332 (0.019).
- **Exclusions:**
  - 118 player-seasons with two 500+ minute pieces in N;
  - 89 with two in N+1;
  - 655 with no 500+ piece in N+1.
- **Partial pieces:** 68 movers and 50 stayers also had a smaller N+1 piece on another team. Their RAPM covers
  all their N+1 stints.

**Read.** The protocol's test is whether bT is well below bW, which would mean the frame credits teammates' quality
to the player. It is not: for movers, bT is *above* bW by 0.19 (SE 0.09). Per point, the old team's adjusted net
predicts a mover's teammate-controlled impact on his new team at least as well as the within-team box part does. So
the movers give no evidence that `team net / 5` passes team quality off as player value.

Caveats:

- RAPM is ridge-shrunk, so both slopes sit well below 1. Only their ratio is informative.
- W varies about three times as much as T and carries more season-specific noise. Its lower slope fits W being
  over-dispersed (attenuation), not T being over-credited.
- Stayers' larger bT is expected: the same teammates stay around them, and RAPM on the same team does not fully
  separate them.

## D4b: 3PA refit

Same rows, the same leave-own-game-out rates and weighting, and the same α grid, folds and seed. α is chosen by CV in
each fit, as the primary was.

- **Periods:** "2010-14" = 2010-11 to 2014-15 and "2015-19" = 2015-16 to 2019-20 (five seasons each; ending years
  2011-15 and 2016-20). "All" is 2010-11 to 2019-20.
- **Rows:** 133,411, 132,046 and 265,457.
- **α (both models):** 0.01, 0.001 and 0.001.

### β per 100 on-court possessions (frozen 11 → with 3PA)

| Stat | 2010-14 | 2015-19 | All 2010-20 |
|---|---|---|---|
| Points | 0.4699 → 0.4757 | 0.4150 → 0.4742 | 0.4803 → 0.5257 |
| FGA | −0.3822 → −0.3888 | −0.3783 → −0.4450 | −0.4154 → −0.4661 |
| FTA | 0.0939 → 0.0901 | 0.1105 → 0.0642 | 0.0697 → 0.0357 |
| 3PM | 0.7804 → 0.7091 | 0.8456 → 0.3578 | 0.7755 → 0.3583 |
| **3PA** | — → **+0.0292** | — → **+0.1988** | — → **+0.1678** |
| Assists | 0.7593 → 0.7594 | 0.7184 → 0.7187 | 0.7386 → 0.7379 |
| Turnovers | −0.9311 → −0.9305 | −0.7840 → −0.7775 | −0.8712 → −0.8648 |
| Off. rebounds | 0.1178 → 0.1207 | 0.4117 → 0.4325 | 0.2530 → 0.2685 |
| Def. rebounds | 0.2229 → 0.2231 | 0.2100 → 0.2072 | 0.2172 → 0.2157 |
| Steals | 1.2696 → 1.2681 | 1.0317 → 1.0274 | 1.1669 → 1.1610 |
| Blocks | 0.4312 → 0.4321 | 0.4452 → 0.4349 | 0.4049 → 0.4030 |
| Fouls | −0.2907 → −0.2914 | −0.4486 → −0.4539 | −0.3538 → −0.3581 |
| Home term | 2.8435 → 2.8439 | 2.4454 → 2.4479 | 2.6383 → 2.6407 |

The all-era frozen column is fit.json's primary, exactly.

### Fit metrics

| | Frozen 11 | With 3PA |
|---|---|---|
| **Training endpoint RMSE** (the registration's metric: next-season team net from end-of-N values; 256 training pairs, frozen book φ 0.25, k 250, r −7) | **2.80646** | **2.80782** (+0.00136) |
| Same, with the book retuned for the 3PA β | — | 2.80782 (the retune picks φ 0.25, k 250, r −7 again) |
| Lineup CV loss, all era (5-fold by game, possession-weighted MSE per 100) | 10105.1865 | 10105.1701 (−0.016) |
| Lineup CV loss, 2010-14 | 9741.8342 | 9741.8620 (+0.028) |
| Lineup CV loss, 2015-19 | 10470.6405 | 10470.7467 (+0.106) |
| In-sample MSE, all era | 10104.0201 | 10103.9409 |

On the registration's endpoint, the 3PA model is not better. Lineup CV gives it a negligible edge on the full era and
is worse in each half.

### Implied break-even FG%

This counts shot value only, with zero value at break-even: a two is p·2·pts + FGA; a three is
p·(3·pts + 3PM) + FGA + 3PA. Rebounds, fouls and free throws are ignored.

| | Twos, frozen | Twos, with 3PA | Threes, frozen | Threes, with 3PA |
|---|---|---|---|---|
| 2010-14 | 40.7% | 40.9% | 17.4% | 16.8% |
| 2015-19 | 45.6% | 46.9% | 18.1% | 13.8% |
| All 2010-20 | 43.3% | 44.3% | 18.7% | 15.4% |

**Read.** Adding 3PA does not penalise three-point volume. Its coefficient is *positive* (+0.17 all era, +0.20 in
2015-19), and it takes most of 3PM's weight (0.78 → 0.36). On these β, a missed three costs −0.30 instead of −0.42,
and the break-even on threes falls further, from 18.7% to 15.4%.

The finding's premise was that a missed three should cost more. The data says the opposite: a three-point attempt
carries positive lineup value beyond its points. That fits spacing. It is also strongly era-dependent: 3PA is +0.03
in 2010-14 and +0.20 in 2015-19, and 3PM moves 0.71 → 0.36 between the halves with 3PA in, against 0.78 → 0.85
without it.

The training endpoint does not improve, so on this evidence a twelfth stat is not worth a new registration. Its
β instability across eras is a reason for caution about the 3PM term the frozen β carry into v4/v5.

## Choices made where the protocol was silent

- **Mover and stayer definitions.** One piece with 500+ minutes in N (the old team) and one with 500+ in N+1. A
  player with two 500+ pieces in a season is excluded, as ambiguous.
- **RAPM penalties.** "The training-era penalties used for Stage 1's target" is read as fit.json's
  `rapm.frozenPenalties` (λO 2000, λD 4000), the latest training window's choice, carried to every later window.
- **Weight.** "N+1 possessions" is read as the player's box-estimated on-court possessions on the N+1 team.
- **α in D4b.** Chosen by the primary's own CV in each fit and period, not fixed at 0.001. The choice matched the
  frozen model's in every period.
- **Coverage gap.** ESPN's built games have no Chicago or New Orleans box scores from 2012-13 to 2017-18
  (fit.json coverage). Movers to or from those team-seasons are absent from D4a, and those games are absent from
  D4b, exactly as in the frozen fit.
