# Protocol C, C1 (amendment 1): a second forecast from the 548 score, blended with v4

Run 2026-11-30 by the research agent, once, in the amendment's order. Brier and log loss differences are
arm minus v4: **negative is better**. Intervals: 95%, whole ET dates resampled, 10,000 draws, seed 20261130,
paired game by game. Development seasons only; 2024-25 and 2025-26 never loaded (asserted in both scripts).

## Verdict on the decision rule

**B50 against v4 on 2020-21 to 2023-24 (4,770 games): −0.000918 Brier, interval −0.001883 to +0.000051,
better in 4 of 4 seasons.** The interval is not wholly below zero, so **B50 falls on the null side of the
rule** and is recorded as a null. It misses by 0.000051 at the upper end.

## Step 1, reproduction

The copy of `gen-games.ts` (`gen-games-w.ts`, changes: output folder, two weight fields, assembly removed)
gave all 10,749 games with v4 probabilities identical to `games.csv` (largest difference 0, no result
mismatch), Brier **0.212104**; weights sum to 5 on every side. `repro.json`.

## Step 2, coverage (before any probability)

| Season | Games | Player-weights | Without box value | Share of weight | Pseudo sides | Games without S | Chicago/New Orleans games left out of fits |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2015-16 | 1,230 | 34,267 | 261 | 0.47% | 127 | 126 | 162 |
| 2016-17 | 1,230 | 34,346 | 98 | 0.13% | 164 | 162 | 162 |
| 2017-18 | 1,230 | 36,509 | 104 | 0.13% | 164 | 162 | 162 |
| 2018-19 | 1,230 | 39,029 | 121 | 0.15% | 0 | 0 | 0 |
| 2019-20 | 1,059 | 33,470 | 98 | 0.14% | 0 | 0 | 0 |
| 2020-21 | 1,080 | 35,364 | 109 | 0.14% | 0 | 0 | 0 |
| 2021-22 | 1,230 | 43,972 | 99 | 0.13% | 0 | 0 | 0 |
| 2022-23 | 1,230 | 40,016 | 111 | 0.13% | 0 | 0 | 0 |
| 2023-24 | 1,230 | 42,462 | 150 | 0.12% | 0 | 0 | 0 |

Every game without S is a Chicago or New Orleans game of 2015-16 to 2017-18 (asserted); no held-out game
lacks S, so rule 6's "S = v4" never applied in scoring. `coverage.json`.

## Step 3, every arm

Primary window, 2020-21 to 2023-24 (4,770 games, 629 dates). Brier: v4 0.215170, S 0.215659, B50 0.214252,
BW 0.214425, S_A 0.216730, B50_A 0.214781.

| Arm − v4 | Brier (interval) | Seasons sharing sign | Log loss (interval) |
|---|---|---:|---|
| **B50 (primary)** | **−0.000918 (−0.001883, +0.000051)** | 4/4 | −0.002154 (−0.004340, +0.000061) |
| S alone | +0.000489 (−0.001411, +0.002415) | 3/4 | +0.001045 (−0.003315, +0.005497) |
| BW | −0.000745 (−0.001263, −0.000225) | 4/4 | −0.001724 (−0.002909, −0.000519) |
| S_A (diagnostic) | +0.001560 (−0.000466, +0.003586) | 4/4 | +0.003876 (−0.000744, +0.008567) |
| B50_A (diagnostic) | −0.000389 (−0.001404, +0.000640) | 3/4 | −0.000849 (−0.003147, +0.001491) |
| B50 − B50_A | −0.000529 (−0.001013, −0.000055) | 3/4 | |

Per season, Brier difference against v4:

| Season | Games | B50 | S | BW | S_A | B50_A |
|---|---:|---:|---:|---:|---:|---:|
| 2018-19 † | 1,230 | −0.001043 | −0.000279 | −0.000536 | +0.001304 | −0.000245 |
| 2019-20 † | 1,059 | +0.001260 | +0.004946 | +0.000406 | +0.004007 | +0.000702 |
| 2020-21 | 1,080 | −0.000750 | +0.001818 | −0.000771 | +0.000302 | −0.001587 |
| 2021-22 | 1,230 | −0.001408 | +0.000141 | −0.000973 | +0.003349 | +0.000266 |
| 2022-23 | 1,230 | −0.000610 | +0.000361 | −0.000586 | +0.001484 | −0.000189 |
| 2023-24 | 1,230 | −0.000885 | −0.000202 | −0.000654 | +0.000949 | −0.000194 |

† Inside the seasons that fitted the score's constants.

**Secondary, six seasons 2018-19 to 2023-24 (7,059 games; includes two seasons that fitted the score's
constants):** B50 −0.000613 (−0.001380, +0.000150), 5/6; S +0.001024 (−0.000497, +0.002532), 4/6 share
its sign; BW −0.000536 (−0.000945, −0.000130), 5/6; S_A +0.001882 (+0.000327, +0.003451), 6/6;
B50_A −0.000201 (−0.000986, +0.000595), 4/6.

**Calibration of B50** (logit slope): 1.031 on the primary games, 1.017 on the six seasons.

**Market, 2,460 spread games (2021-22, 2022-23):** market 0.212258, v4 0.217260, B50 0.216252. The market's
lead is +0.005002 (+0.002253, +0.007825) over v4 and +0.003993 (+0.001536, +0.006491) over B50. B50 cuts
it by 0.0010 (about a fifth), where RAPTOR's blend cut it to 0.0033.

**RAPTOR, 2019-20 to 2022-23 (4,599 games):** correlation of z_S − z_v4 with z_RAPTOR − z_v4 is **0.25**.
S moves away from v4 less than RAPTOR did (SD 0.19 against 0.26 on the probit scale) and mostly in other
directions.

**Fits (forward-chained).** S's home term 3.1 to 3.8 per 100 and spread 15.5 to 16.4; BW's weight on z_S
rises from 0.19 (2018-19) to 0.31 (2023-24), on v4 from 0.78 to 0.69.

## Reading

- S alone is not better than v4, so the gain is from averaging two different estimates. B50 helps in all
  four out-of-sample seasons, but by about 0.0009, and the interval just reaches zero.
- The lineup part matters: B50 beats B50_A by 0.000529 (interval wholly below zero, 3 of 4 seasons), and
  the box-only S_A is clearly the worse forecast. A box-only second model would have been the null v1 was.
- BW's interval is wholly below zero, but BW is secondary and not eligible for the rule.
- S does not carry what RAPTOR carried (correlation 0.25), and it closes about a fifth of the market's lead
  on spread games, against roughly a third for RAPTOR.

## Limits (from the amendment)

The comparator is v4's replay, not v5's; a candidate would have to show its gain against v5 as well. The
weights are v4's, so S carries none of RAPTOR's playing-time knowledge. Four seasons are a small number
of clusters. v4's own parameters were chosen on these seasons.

## Departures

None from the construction or the endpoints. Choices the amendment did not cover, written in
`departures.md` before any probability was formed:
1. A v4 date with no score game uses the walk's next date (no extra information).
2. BW's z_S on its fit seasons comes from the S fit for the scored season (seasons before it only).
3. The calibration-slope definition.
4. RAPTOR games only, for the correlation.
5. Numerics. No probability reached the clip.

The B50 − B50_A paired difference is how I read the diagnostic's stated purpose. It is not a new arm.

## Not done

- No v5 comparison.
- No tuning or rerun. The analysis ran once, and nothing was revisited after the result.
- Nothing on 2024-25, 2025-26 or the live season.
- No calibration slope for any arm other than B50.
- No BW for construction A.
- Nothing committed to any repository.

## Files

| File | Contents |
|---|---|
| `gen-games-w.ts` | v4 replay with weight capture |
| `v4w/` | Per-season output of the replay, with logs |
| `check_repro.py`, `repro.json` | Reproduction check |
| `walk-ratings.ts` | Score walk |
| `ratings/sums.json` | Team rating sums per game |
| `ratings/walk-meta.json` | Seasons loaded by the walk |
| `coverage.py`, `coverage.json` | Coverage counts |
| `departures.md` | Choices the amendment did not cover |
| `analyze.py` | Analysis script |
| `results.json` | Every number, six decimals |
