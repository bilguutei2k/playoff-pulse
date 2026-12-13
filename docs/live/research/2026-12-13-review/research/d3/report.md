# D3: status weights banded by expected minutes

Research protocol D3 (`research-protocol.md`, SHA-256 `4ca6d5a0…caf461`), run 2026-12-13 on branch
`research/review-2026-12-13` (origin/main `594049073`). Development data only: 2021-22 to 2023-24 scored, 2020-21 as
warm-up, all through `scripts/live/v4/dev-data.ts`. Script: `../scripts/d3.ts`. Machine-readable results:
`results.json`. Per-game rows: `rows.csv`. Per-listing rows: `listings.csv`.

## Result: the gate passes, all five conditions

| # | Condition | Value | Pass |
|---|---|---|---|
| 1 | A1 − A0 interval wholly below zero, or upper ≤ +0.0002 with the correctness gain | −0.000265 (−0.000618, +0.000070); upper ≤ +0.0002 and (4) holds | yes (second branch) |
| 2 | Slope of A1 within 0.02 of A0's | 0.8392 vs 0.8387 (+0.0005) | yes |
| 3 | No season with A1 − A0 above +0.0005 | worst +0.000121 (2021-22) | yes |
| 4 | Correctness gain: mean A/P weight on 24+ minute players who played, A1 ≤ ½ A0 | 0.0183 vs 0.1861 (ratio 0.098) | yes |
| 5 | B1 − B0 meets 1 to 3 (v2m minutes at run time) | −0.000234 (−0.000582, +0.000098); slope +0.0001; worst season +0.000126; gain 0.0213 vs 0.1861 | yes |

The interval is not wholly below zero, so the pass is a non-inferiority pass with a correctness gain, not a
demonstrated improvement.

## Brier differences (candidate − reference; negative = better)

Paired date bootstrap, 10,000 draws over ET dates, seed `20261213` (per-season intervals use the same seed on that
season's dates).

| | Games | A1 − A0 | 95% interval | B1 − B0 | 95% interval |
|---|---|---|---|---|---|
| Pooled | 3,690 (489 dates) | −0.0002646 | (−0.0006177, +0.0000702) | −0.0002342 | (−0.0005819, +0.0000982) |
| 2021-22 | 1,230 | +0.0001210 | (−0.0003509, +0.0006050) | +0.0001264 | (−0.0003409, +0.0006001) |
| 2022-23 | 1,230 | −0.0006910 | (−0.0013055, −0.0000806) | −0.0006447 | (−0.0012401, −0.0000558) |
| 2023-24 | 1,230 | −0.0002239 | (−0.0008949, +0.0004452) | −0.0001843 | (−0.0008550, +0.0004857) |

Log loss: A1 − A0 −0.000534; B1 − B0 −0.000463.

## Every arm

| Arm | Brier | Log loss | Slope | Intercept |
|---|---|---|---|---|
| A0 v2, unbanded LOSO | 0.2139039 | 0.6167864 | 0.8387 | 0.0221 |
| A1 v2, banded LOSO | 0.2136392 | 0.6162524 | 0.8392 | 0.0205 |
| B0 v2m, unbanded LOSO | 0.2139175 | 0.6169482 | 0.8326 | 0.0238 |
| B1 v2m, banded LOSO | 0.2136833 | 0.6164853 | 0.8327 | 0.0223 |
| v2 as published (in-sample table; reference only) | 0.2139269 | 0.6168429 | 0.8384 | 0.0222 |
| v2m as published (in-sample table; reference only) | 0.2139418 | 0.6170075 | 0.8323 | 0.0239 |

Per season (Brier / log loss / slope) is in `results.json → arms`.

## Correctness gain (condition 4)

Listings at the final point, status A or P, 24+ expected minutes (the arm's own measure), who then played.

| | Listings | Unbanded mean weight | Banded mean weight | Ratio |
|---|---|---|---|---|
| A (v2 minutes) | 2,096 | 0.1861 | 0.0183 | 0.098 |
| B (v2m minutes) | 2,233 | 0.1861 | 0.0213 | 0.114 |

By season (A): 2021-22 0.1867 → 0.0147 (528); 2022-23 0.1830 → 0.0221 (709); 2023-24 0.1883 → 0.0174 (859).

## The tables

Population and point as v2's table: final report point before tip, qualifying regular-season games, listing resolved
to an athlete and the team's box score present. Bands by the arm's expected minutes at that game, from games before
it. O and D are unbanded (v2's rule on the fitting seasons). No cell had fewer than 30 listings in any fold, so the
band-pooling rule never fired. Within every band in every fold, the status pooling was the same: `<15` and `15-24`
pool P+A (raw A above raw P), and `>=24` keeps Q, P and A separate.

### Final banded table, all three seasons (the table a candidate would freeze)

By v2m's expected minutes (the arm a candidate on v2m would use):

| Status | Band | n | Did not play | Raw | Pooled |
|---|---|---|---|---|---|
| Q | <15 | 765 | 578 | 0.7556 | 0.7556 |
| Q | 15-24 | 740 | 372 | 0.5027 | 0.5027 |
| Q | >=24 | 2,257 | 866 | 0.3837 | 0.3837 |
| P | <15 | 133 | 41 | 0.3083 | 0.5233 (P+A) |
| P | 15-24 | 230 | 18 | 0.0783 | 0.1352 (P+A) |
| P | >=24 | 785 | 27 | 0.0344 | 0.0344 |
| A | <15 | 1,111 | 610 | 0.5491 | 0.5233 (P+A) |
| A | 15-24 | 613 | 96 | 0.1566 | 0.1352 (P+A) |
| A | >=24 | 1,495 | 20 | 0.0134 | 0.0134 |
| O | — | 27,620 | | | 0.9990 |
| D | — | 422 | | | 0.9834 |

By v2's expected minutes:

| Status | Band | n | Did not play | Raw | Pooled |
|---|---|---|---|---|---|
| Q | <15 | 802 | 594 | 0.7406 | 0.7406 |
| Q | 15-24 | 833 | 425 | 0.5102 | 0.5102 |
| Q | >=24 | 2,127 | 797 | 0.3747 | 0.3747 |
| P | <15 | 132 | 40 | 0.3030 | 0.5245 (P+A) |
| P | 15-24 | 261 | 23 | 0.0881 | 0.1146 (P+A) |
| P | >=24 | 755 | 23 | 0.0305 | 0.0305 |
| A | <15 | 1,132 | 623 | 0.5504 | 0.5245 (P+A) |
| A | 15-24 | 708 | 88 | 0.1243 | 0.1146 (P+A) |
| A | >=24 | 1,379 | 15 | 0.0109 | 0.0109 |

### By fold (fitted without the test season)

Unbanded (the same for both arms; P and A pooled in every fold):

| Test season | O | D | Q | P = A |
|---|---|---|---|---|
| 2021-22 | 0.9989 | 0.9900 | 0.4979 | 0.1867 |
| 2022-23 | 0.9992 | 0.9816 | 0.4722 | 0.1830 |
| 2023-24 | 0.9987 | 0.9779 | 0.4772 | 0.1883 |

Banded, pooled rate (raw rate, n), by v2 minutes:

| Test season | Q <15 | Q 15-24 | Q ≥24 | P <15 | P 15-24 | P ≥24 | A <15 | A 15-24 | A ≥24 |
|---|---|---|---|---|---|---|---|---|---|
| 2021-22 | .757 (.757, 666) | .506 (.506, 500) | .377 (.377, 1453) | .543 (.347, 98) | .109 (.107, 178) | .025 (.025, 554) | .543 (.567, 819) | .109 (.110, 501) | .009 (.009, 1037) |
| 2022-23 | .757 (.757, 531) | .504 (.504, 575) | .352 (.352, 1410) | .507 (.235, 85) | .114 (.054, 166) | .036 (.036, 467) | .507 (.537, 763) | .114 (.134, 477) | .013 (.013, 949) |
| 2023-24 | .693 (.693, 407) | .520 (.520, 591) | .396 (.396, 1391) | .522 (.321, 81) | .122 (.101, 178) | .031 (.031, 489) | .522 (.546, 682) | .122 (.130, 438) | .012 (.012, 772) |

By v2m minutes:

| Test season | Q <15 | Q 15-24 | Q ≥24 | P <15 | P 15-24 | P ≥24 | A <15 | A 15-24 | A ≥24 |
|---|---|---|---|---|---|---|---|---|---|
| 2021-22 | .776 (.776, 625) | .506 (.506, 453) | .383 (.383, 1541) | .546 (.376, 93) | .126 (.096, 166) | .028 (.028, 571) | .546 (.565, 809) | .126 (.138, 428) | .011 (.011, 1120) |
| 2022-23 | .768 (.768, 518) | .491 (.491, 507) | .363 (.363, 1491) | .505 (.236, 89) | .133 (.035, 144) | .041 (.041, 485) | .505 (.538, 744) | .133 (.166, 429) | .015 (.015, 1016) |
| 2023-24 | .705 (.705, 387) | .512 (.512, 520) | .406 (.406, 1482) | .517 (.310, 84) | .148 (.100, 150) | .035 (.035, 514) | .517 (.543, 669) | .148 (.168, 369) | .015 (.015, 854) |

Absent counts per cell are in `results.json → folds`.

## Harness checks (all passed before any number above was read)

- v2's reference reproduces: 3,690 games, Brier 0.213927, log loss 0.616843 (`../harness-check.json`).
- Method: each engine (v2; v2m with its rules on) is replayed once with v2's published table. The table enters only
  the forecast's absence offset, never the rating update, so each arm's probability is recomputed from the stored
  plain margin, rating variance and final-point listings (lost value and expected minutes as of that game). Under the
  published table the recomputation equals the engine's own final probability exactly (max abs difference 0 for both
  engines), and v2's engine equals `v2FinalRows` exactly.
- The unbanded refit equals `engine-run.ts`'s `fitStatusTable` (v4's registered refit of v2's rule) exactly, in
  sample and in every fold.

## Disclosures

- **The in-sample refit through dev-data is not byte-equal to v2's published table.** `dev-data.ts`'s name index
  leaves out the closed seasons' identities, so a few listings v2's original fit resolved stay unresolved: O 27,620
  rows vs 27,765, A 3,219 vs 3,221, and P = A 0.18594 vs the published 0.1863 (D and Q identical). This is the
  dev-data constraint, not a fault in the harness. A0/B0 are refits by the same rule, so the comparison is like for
  like. The published-table rows ("v2 as published") use the published constants.
- **Condition 2 read two-sided.** "Within 0.02" is read as |slope(A1) − slope(A0)| ≤ 0.02. evaluate-v2m's M4 was
  one-sided. Both readings pass by a wide margin.
- **Condition 5 and the correctness gain.** For B, condition 1's second branch uses B's own correctness gain, with
  v2m's expected minutes. It holds (ratio 0.114).
- **The low-minute band charges more than v2.** P+A at <15 minutes is 0.52, against v2's 0.19, and Q at <15 is
  0.74–0.76. Those listings carry little lost value, so their effect on the margin is small. A candidate registration
  should say so, because it changes per-player charges on `/injuries`.
- The +0.000121 and +0.000126 in 2021-22 (A and B) are the only seasons that point the wrong way. Both are inside
  the +0.0005 limit.
