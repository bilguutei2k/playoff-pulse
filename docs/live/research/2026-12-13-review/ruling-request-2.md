# Ruling request 2 for Neon: research results (D3, D4, D5)

From the lead, 2026-12-13. The research batch ran under `research-protocol.md`, frozen and hashed before any number was
computed. Both harness reproductions were exact first: v2 gave 3,690 games, Brier 0.213927; the Stage 1 β differ by 0.
The lead recomputed D3's primary numbers from the per-game rows, and they match. Full reports are under
`/Users/bilguutei/dev/548-review-research/`, but you need only this file.

## D3 results: status weights banded by expected minutes

**The gate passes on all five conditions,** on its non-inferiority branch with the correctness gain. It is not a
demonstrated improvement.

| | A1 − A0 (v2) | B1 − B0 (v2m) |
|---|---|---|
| Pooled Brier, 3,690 games | −0.000265 (−0.000618, +0.000070) | −0.000234 (−0.000582, +0.000098) |
| 2021-22 / 2022-23 / 2023-24 | +0.000121 / −0.000691 / −0.000224 | +0.000126 / −0.000645 / −0.000184 |
| Calibration slope | 0.8392 vs 0.8387 | within 0.0001 |
| Mean weight on A/P listings with 24+ expected minutes who played | 0.0183 vs 0.1861 (n 2,096) | 0.0213 vs 0.1861 (n 2,233) |

The final table, with v2m minutes, fitted on all three seasons:

| | <15 | 15-24 | ≥24 |
|---|---|---|---|
| Q | .756 | .503 | .384 |
| P | .523 | .135 | .034 |
| A | .523 | .135 | .013 |

O .999 and D .983 stay unbanded. **Side effect:** low-minute A and P listings are charged more than today (0.52 against
0.19). Their player values are small, often zero, but the registration must say so.

**Deviation (minor):** the development data gives P = A = 0.1859 rather than 0.1863, because the closed seasons'
names are left out of the index.

## D4 results: the 548 score (training era 2010-20)

- **Mover test (n 576):** bT +0.400 (SE 0.093) and bW +0.214 (SE 0.040). bT is not below bW, so there is **no
  evidence that the team frame credits teammates' quality to the player** (your review's finding 2 is not supported).
  The team part carries real information about the player. Stayers: bT +0.686, bW +0.288.
- **3PA refit:**
  - 3PA's own coefficient is positive: +0.168, and +0.199 on 2015-19. Taking threes has value beyond making them.
  - 3PM falls from 0.776 to 0.358.
  - The training fit is slightly worse with 3PA: 2.80782 vs 2.80646.
  - Missed threes become cheaper (break-even 15.4%), not dearer. **Finding 3's premise is contradicted.**

## D5 results: star under-pricing

- **The +0.58 star shortfall is v4's, not v2's.** The lead's brief misattributed it. It reproduces exactly from the
  stored v4 study. Under v2 on the same three seasons, 28+ absentees show +0.05 (SE 0.08).
- **No convexity signal under v2.** The regressors S1 to S3 correlate about 0.9. S2 (player-level convexity) is
  +0.010 (SE 0.014); S3 (compounding) is −0.009 (SE 0.004); S4 (548 score value) is −0.099 (SE 0.063).
- Any star fix belongs in v4's construction. v4's Stage B reading is in early February.

---

## Rulings needed

### R1. D3: what to do with the passing check

- **(a) Register `live-2026.27-v2a`** = v2m with the banded table above, frozen (v2m minutes, fitted on 2021-22 to
  2023-24).
  - Its registration adopts this protocol's result as its development check, stating plainly that the check ran under
    a hashed protocol outside the repository before the registration was written.
  - It is worded "not worse on development seasons; stops charging players who play". No accuracy claim.
  - Ship by v2m's path:
    - PR A: shadow seals and an "in testing" line;
    - then PR B: publication no sooner than two full shadow slates after A;
    - each merges only with the owner's word, outside seal windows.
  - A Stage B reading at 500 games, as v2m's.
- **(b)** The same, but shadow only. Decide publication at v2m's 500-game reading.
- **(c)** No candidate. Keep it as a documented known issue until v4 replaces v2.

**Lead: (a).** It charges about 0.8 points against a playing star on almost every slate today. The fix is a pure
data-handling table with a passing pre-registered check, and v2m set the precedent for this path. **Note:** v4 and v5
use the same unbanded status rule, so they have the same defect. A fix there would be a new v4 version, which is out
of scope now. Record it as known.

### R2. D4: anything to act on?

**Lead: no change** to the 548 score. Record both results in the research register as nulls against the review.

### R3. Does D4 change your Top 20 ruling D8.2 (team-centred credit share)?

**Lead: no.** D4 says the team part is real information about each player. But it is the same constant for every
teammate, so it carries nothing about how to divide credit within a team. Centring still removes the double count of
team quality in team success.

### R4. D5

**Lead: no action on v2.** Note in the register that the star question belongs to v4. Recheck it at v4's Stage B.

## Your output

Write `/Users/bilguutei/Desktop/projects/playoff-pulse/reports/gemini-review-2026-12-12/neon-decisions-2.md`.

- One line per ruling (R1 to R4). Add a reason of at most one sentence, but only where you overrule the lead or change
  a parameter.
- Then up to 3 builder notes for R1.
- Hard cap 350 words.
