# Research protocol: D3, D4, D5 (548 review follow-up, 2026-12-13)

Fixed by the lead before any number below is computed. Its SHA-256 is recorded in `run-log.md` beside it before the
research agent starts. Decisions are Neon's (`neon-decisions.md`): D3 (b), D4 (a), D5 (a), with its builder notes 1-3,
which are folded in below. **Any deviation is reported as a deviation, never silently.**

## Common rules

- **Development data only.** For D3 and D5 that means 2021-22 to 2023-24, with 2020-21 as warm-up only. For D4 it means
  2010-11 to 2019-20. Nothing may load, compute or print any number for 2024-25 or 2025-26 (use
  `scripts/live/v4/dev-data.ts`, which refuses them). Nothing from the live 2026-27 season is used.
- Nothing under `docs/`, `src/lib/season/params*.ts`, `src/lib/score/params.ts` or any frozen file changes. No commit
  to main and no PR. The work is research scripts plus outputs.
- Intervals follow the project's convention: `pairedDateBootstrap` from `scripts/live/eval-metrics.ts`, 10,000 draws
  over whole ET dates, seed `"20261213"`.
- Every primary number has per-game (or per-row) output files, so the lead can recompute it independently.

## D3: status weights banded by expected minutes

**Question:** does charging Available, Probable and Questionable players by how much they play improve v2 (and v2m)?

**Estimation, leave one season out (LOSO).** For each test season s in {2021-22, 2022-23, 2023-24}, fit on the other
two seasons:

- **Banded table (candidate):** P(did not play | status, band) for A, P and Q in three bands of that player's expected
  minutes at that game: `< 15`, `[15, 24)`, `>= 24`.
  - O and D are not banded: one rate each, as v2.
  - The same population and point as v2's table: the final report point before tip, qualifying regular-season games.
  - Pooling: within each band, adjacent statuses are pooled (Q, P, A in that order) until absence never rises as status
    improves.
  - A cell with fewer than 30 listings in the fitting seasons is pooled with its neighbouring band toward 15-24.
- **Unbanded table (comparator):** v2's rule, refitted the same LOSO way.
- Expected minutes are v2's (`lostValue`'s `gameMinutes / gameWeight`) for the v2 arm, and v2m's role for the v2m arm,
  in both cases as of that game, from games before it.

**Arms, each on season s with the table fitted without s:**

| Arm | Model | Table |
|---|---|---|
| A0 | v2 | unbanded |
| A1 | v2 | banded |
| B0 | v2m | unbanded |
| B1 | v2m | banded |

Everything else is frozen v2 or v2m. Also report v2 as published (its in-sample table) for reference only.

**Primary endpoint:** pooled Brier difference A1 − A0 over the 3,690 development games, with its interval.

**Gate (all required) for a "pass":**

1. A1 − A0: either the interval is wholly below zero, or the upper end is at most +0.0002 and the correctness gain (4)
   holds.
2. Calibration slope of A1 within 0.02 of A0's.
3. No season with A1 − A0 above +0.0005.
4. **Correctness gain:** on players listed A or P at the final point who had 24+ expected minutes and then played,
   the mean status weight under A1 is at most half of A0's.
5. Neon's note: B1 − B0 meets conditions 1 to 3 as well, with v2m's expected minutes used at run time.

**Report:**

- Per-cell n, raw and pooled rates, by fold and on all three seasons.
- A1 − A0 and B1 − B0: pooled, per season, with intervals.
- Log loss and calibration slope for every arm.
- The correctness-gain numbers.
- The final banded table fitted on all three seasons: the table a candidate would freeze.

## D4: the 548 score's team frame and the missing 3PA

Training era 2010-11 to 2019-20 only, using the built games under
`/Users/bilguutei/dev/548-score/data/historical/raw/score/` (read only) and the code in `src/lib/score/`.

**D4a, mover test.**

- Population: players with 500+ minutes in season N on one team (old team) and 500+ minutes in N+1 on one different
  team (new team), N = 2010-11 to 2018-19.
- Regressors, from season N:
  - `T` = the old team's adjusted net rating / 5;
  - `W` = the player's within-team box part, Σ β (rate − team rate), with the frozen Stage 1 β, so that
    Stage 1 value = T + W.
- Outcome (Neon's note 2: teammate-controlled, not raw team net): the player's single-season RAPM in N+1, on the new
  team, from the project's RAPM code (`src/lib/score/rapm.ts`), possession-weighted, with the training-era penalties
  used for Stage 1's target.
- Model: outcome ~ a + bT·T + bW·W, weighted by N+1 possessions, with standard errors clustered by player.
- **Read:** under the score's own assumption, bT ≈ bW. bT well below bW means the team frame credits teammates' quality
  to the player.
- Also report: a stayers group (same team in N and N+1) with the same regression, for contrast; n per group.

**D4b, 3PA refit.**

- Refit the Stage 1 primary lineup regression exactly as `docs/score/fit.json`'s primary was fitted (same rows, same
  leave-own-game-out rates, same weighting), twice: as frozen, and with three-point attempts added as a twelfth stat.
- Report:
  - β with and without 3PA, on 2010-14, on 2015-19, and on all of 2010-20;
  - the training-era fit metric the registration used, for both models;
  - the implied break-even FG% on twos and threes for each.
- Confirm that the reproduction of the frozen β matches `fit.json` to 1e-6 before adding 3PA. If it doesn't, stop and
  report.

Neither part changes `score-2026.27-s1`, Stage 2, or the β copied into v4/v5.

## D5: star under-pricing

**Data:** the 3,690 development games, 2021-22 to 2023-24, with who actually played: told participation, as in the
2026-11-23 study (`/Users/bilguutei/dev/548-research-out/`; reuse its construction if it matches).

**Absentees:** rotation players (v2's rule) who did not play.

**Residual:** actual margin minus v2's expected margin computed with absences = the actual absentees.

**Regression of the residual (home minus away for each sum):**

- `S1` = Σ lostValue_i over absentees;
- `S2` = Σ lostValue_i² (player-level convexity);
- `S3` = (Σ lostValue_i)² (multi-injury compounding);
- `S4` = Σ (as-of 548 Stage 1 value_i × expected minutes_i / 48), with the value from the frozen book on games
  strictly before that game's date (Neon's note 3: its own regressor, beside S1, not a difference). Confirm and state
  that no game on or after the date enters.

**Fits:** (i) S1 alone; (ii) S1 + S2 + S3; (iii) S1 + S4; (iv) all four. Ordinary least squares, standard errors
clustered by ET date. Report per season too.

**Also:** the S1 coefficient for absentees with 28+ expected minutes against the rest, to reproduce the known
+0.58 / +0.21 split as a sanity check.

There is no gate; this informs a future registration.

## Outputs

Everything goes to `/Users/bilguutei/dev/548-review-research/`: scripts, `d3/`, `d4/`, `d5/`, each with a `report.md`
and machine-readable results, plus per-game rows for D3's four arms.
