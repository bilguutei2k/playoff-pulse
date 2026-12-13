# Registration: candidate `live-2026.27-v2c` (v2's forecast on a calibrated probability scale)

Registered 2026-12-01 (UTC; 2026-11-30 Pacific) on branch `feature/v2c-calibration`, on top of the commits that add
its code, tests and gate script and before the registered gate run. It precedes `docs/live/evaluation-v2c-stage-a.json`.
v2c is a candidate under a registered development check and a fixed live readout. It is not wired into the job: it
writes no seal, and its record is computed from v2's sealed rows. v2 stays the published model; v4 and v5 stay the
shadows. Publishing v2c in any form is a separate decision of the owner's. No sentence here or anywhere says v2c
beats, matches or is more accurate than v2, v1, v4, v5 or the market.

The work followed protocol A of the 2026-11-30 gap run. The run's rules, its three protocols and C's amendment, the
lead's build brief, the run log, and protocol A's research report and departures are copied unchanged into
`docs/live/research/2026-11-30-gap-run/`.

## Why a new version

`docs/live/registration.md` (2026-11-01, G3 result) recorded that v1's game forecasts are mildly overconfident
(calibration slope 0.860 on its gate seasons) and said of the deficit: "Any correction must be a new version chosen
on prospective data." v2c is a candidate for that new version, not yet the choice. Its one number was fitted on past
seasons (the development seasons, 2015-16 to 2023-24): a historical fit, not prospective evidence. Whether v2c is
chosen rests on games played after this registration (the live readout below) and on the owner's decision; registering
the candidate is not selecting it. It is never run on the closed seasons 2024-25 and 2025-26, now or later.

The frozen T3 slopes on 2024-25 and 2025-26 (`docs/live/evaluation-injury.json`: 0.875 for v2, 0.886 for v1) are
already published evidence of the same deficit. They were not used to choose k.

## Disclosure (read first)

Every look at data that bears on this candidate, before this registration:

- **The lead, 2026-11-30, live 2026-27 games.** v2's sealed expected margins at a 13-point scale would have scored
  0.2101 against v2's 0.2125 on 204 games, and v2's live calibration slope after those games was 0.74 (SE 0.14).
  On the same 204 games the lead also scored, the same day: a grid of spreads from 10.5 to 14 points on v2's sealed
  margins (Brier 0.2135 down to 0.2096); a grid of logit shrinks from 0.6 to 1.1 (0.7 scored 0.2094); and a logistic
  recalibration fitted and scored on those games (0.2089). None of these chose k.
  That look motivated the candidate. All 204 games are on ET dates before 2026-12-02, so none of them can count
  toward the live readout. The look is not repeated or extended.
- **The lead, 2026-11-30, development seasons**, from the residual study's per-game table
  (`/Users/bilguutei/dev/548-research-out/games.csv`, outside the repository):
  - a logit recalibration fitted on the other seasons gained 0.00035 Brier for v1 (10,749 games) and 0.00026 for v2
    (3,690 games);
  - fixed logit shrinks of 0.80, 0.85 and 0.90 gained 0.00054, 0.00061 and 0.00054 for v2;
  - logit slopes on the 2,460 spread games were 0.78 (v1), 0.81 (v2) and 0.99 (v4).
- **Protocol A's research, 2026-11-30**, run by the research agent on the development seasons only. These are the
  estimate, the robustness lines, the out-of-sample check, the season-level check and the Stage B design below. So
  **the gate below is a registered reproduction of numbers already seen, not an untouched test.**
- **The research agent's departures** (`departures.md` in the record folder), all written before the results they
  affected:
  - the seed form;
  - season-level v2 on 2015-16 to 2018-19 simulated as v1 (no reports and no stored box scores there);
  - the replacement of a one-step bootstrap that failed validation. Disclosed with it: a 40-season smoke run of one
    design cell with the dropped method printed R1 0.15, R2 0.375, R3 0.55;
  - the accuracy check of the inverse normal CDF.
- **The gate script was run once in smoke mode** (output to a file outside `docs/`, never the record) to check that
  it executes. It printed exactly protocol A's A2 numbers below, already seen.
- **The readout script was exercised only on synthetic ledgers.** Nothing computed for this registration uses the
  result of a 2026-27 game. The `/record` section, added in a later commit, counts nothing before 2026-12-02 by
  construction.

## The candidate

For any sealed v2 home win probability `p`:

    p_c = Phi(k * Phi^-1(p)),   k = 0.85

- **What this is on the probit scale.** v2's predictive spread `sqrt(sigma^2 + Var(mu))` divided by k: about 10.9
  points becomes about 12.8.
- **What is untouched.** v2's expected margin, ratings, injury adjustment and every sealed v2 row.
- **Code.** `src/lib/season/calibration.ts` holds `inverseNormalCdf`, the exact inverse of the repository's
  `normalCdf` (round trip to 1e-12, and within 6e-14 of AS241), and `calibratedProbability`. Probabilities are
  bounded as `clampProbability` bounds them.
- **Constants.** `src/lib/season/params-v2c.ts` holds the version, k, the first counted ET date and the 500-game
  count. They are pinned by `tests/v2c-params.test.ts` to protocol A's research record.
- **Scope.** k was estimated on regular-season games, and the live readout counts regular-season games. Nothing here
  says anything about postseason games.
- **What is not in the candidate.** The simulator's game spread is unchanged (see the season-level finding), so v2c
  covers single-game probabilities only. An intercept, a k that varies by month or by the size of the favourite,
  and a logit-scale version were diagnostics only.

## The estimate (development seasons; protocol A, A1)

The probit model is `y ~ Bernoulli(Phi(k * z))`, with `z = Phi^-1(p_v2)` and no intercept, fitted by maximum
likelihood on v2's 3,690 final-point games of 2021-22 to 2023-24 (the registered fit-season harness). Intervals come
from a 10,000-draw bootstrap over whole ET dates with seed "20261130", refitting k on every draw.

| | Games | k | 95% interval |
|---|---:|---:|---|
| **v2, primary** | 3,690 | **0.8528** | 0.7792 to 0.9304 |
| v2, 2021-22 / 2022-23 / 2023-24 | 1,230 each | 0.877 / 0.787 / 0.884 | (0.752, 1.020) / (0.659, 0.927) / (0.765, 1.014) |

The rule fixed in protocol A takes the primary estimate rounded to two decimals, so **k = 0.85**. The interval's
upper end, 0.93, is below 1.

Robustness lines (reported, not used to choose k):

| Line | k (95% interval) |
|---|---|
| v1, 10,749 games of 2015-16 to 2023-24 | 0.873 (0.828, 0.920); below 1 in 8 of 9 seasons |
| v1 on v2's 3,690 games | 0.846 (0.766, 0.930) |
| v2 with an intercept | k 0.847 (0.770, 0.928); intercept +0.014 (−0.031, +0.057) |
| v2 by month: Oct-Nov, Dec, Jan, Feb, Mar, Apr | 0.84, 0.83, 0.82, 0.96, 0.90, 0.76; each interval about ±0.17 wide, all overlapping |
| v2 by thirds of \|z\|, low to high | 1.16 (0.72, 1.61), 0.78 (0.62, 0.94), 0.86 (0.78, 0.95) |
| v2 on the logit scale | 0.844 (0.767, 0.927) |
| v2's stated spread ÷ RMS of its uncapped margin residuals | 0.813 pooled (10.91 against 13.43 points); by season 0.792, 0.862, 0.791 |

## Out of sample inside the development seasons (protocol A, A2)

Differences are calibrated minus raw, so negative means lower (better) scores. Intervals are paired, game by game, over
whole ET dates with 10,000 draws and seed "20261130".

| | Games | Brier difference (95% interval) | Log-loss difference (95% interval) | Logit slope before → after |
|---|---:|---|---|---|
| v2, leave one season out | 3,690 | −0.000560 (−0.001304, +0.000170) | −0.001840 (−0.004066, +0.000380) | 0.838 → 0.996 |
| v1, forward chaining (fit on 2015-16 to S−1, S = 2017-18 to 2023-24) | 8,289 | −0.000492 (−0.000804, −0.000187) | −0.001583 (−0.002496, −0.000687) | 0.837 → 0.928 |

- **v2 by season:** the Brier difference is −0.000345, −0.000871 and −0.000464, so 3 of 3 seasons are negative. The
  per-season slopes after calibration are 1.054, 0.842 and 1.073.
- **v1:** all 7 held-out seasons are negative on both scores.

**What this check is and is not.** Leaving one season out uses later seasons to calibrate earlier ones, and each
held-out season is scored with its own fold's k (0.841, 0.881 and 0.834), not with the registered 0.85. The intervals
resample game dates with those fitted values held fixed, so they leave out the uncertainty of fitting k. It is a
retrospective cross-validation inside seasons already studied. v1's forward-chaining line is the only one here in which
every k was fitted on earlier seasons alone. Neither line is a prospective test of k = 0.85; the live readout is.

## Season level: a finding, not part of the candidate (protocol A, A3)

v2 was simulated as it is and with the simulator's game spread widened to 10.5 / 0.85 = 12.35 points (the filter
keeps 10.5). The run used 4,000 iterations on v4 A5's seven development seasons (210 team-seasons).

| Checkpoint | Make-playoffs Brier, as is → wider | Win RMSE, as is → wider |
|---|---|---|
| Dec 1 | 0.130537 → 0.130758 (+0.000221) | 6.081 → 6.004 |
| Feb 1 | 0.078531 → 0.078374 (−0.000157) | 3.567 → 3.576 |
| Apr 1 | 0.029904 → 0.030645 (+0.000741) | 1.181 → 1.165 |

Every checkpoint is inside protocol A's limits, but the make-playoffs Brier pooled over the three checkpoints is higher
with the wider spread (0.079926 against 0.079657). By the inclusion rule fixed in advance, the simulator is not part of
the candidate.

**Finding:** widening the simulator's game spread does not improve season odds on the development seasons.

- The two simulator runs do not share random numbers, because the simulator seeds itself from its parameters.
- The Apr 1 difference is about three Monte Carlo standard errors.
- v1's A5 values reproduced to six decimals at every checkpoint.
- v2's registered T4 values on 2021-22 to 2023-24 reproduced except Feb 1 win RMSE: 3.7546 here against 3.76
  registered. The lead ruled this not blocking: both arms used one harness and the simulator is out of the
  candidate. No closed-season file was read to chase it.

## Gates (run once, on the lead's go, in a fresh clone of the registered head)

This is a registered reproduction on development seasons. Every gate number below was seen before registration (A2
above). C1 to C3 are reproduction checks of that retrospective cross-validation: they verify that the registered code
returns the numbers already seen. They do not validate k = 0.85 prospectively.

```
corepack pnpm install --frozen-lockfile
corepack pnpm exec vitest run tests/v2c-calibration.test.ts tests/v2c-params.test.ts tests/v2c-readout.test.ts tests/v2c-record-view.test.ts
corepack pnpm exec tsx scripts/live/evaluate-v2c.ts
```

The script writes `docs/live/evaluation-v2c-stage-a.json`, refuses to run if that file exists, and exits non-zero on
failure. The output is committed unchanged, pass or fail.

**Blocking reproductions come first:**
- v2's registered fit-season harness at the final point gives 3,690 games and Brier 0.213927;
- the primary k, rounded to two decimals, equals `V2C_K`, and its interval's upper end is below 1.

Then, as protocol A fixed them:

- **C1.** The calibrated forecast's logit calibration slope (with intercept) on the three held-out seasons of the
  leave-one-season-out check is between 0.90 and 1.10.
- **C2.** That check's pooled Brier difference is at or below zero, and its interval's upper end is at or below
  +0.0005.
- **C3.** Its pooled log-loss difference is at or below zero.
- **C4.** The property tests pass: `p_c` is in (0, 1); `p_c(1 − p) = 1 − p_c(p)`; `p_c` is monotone in `p`; `k = 1`
  returns `p`; and `|p_c − 0.5| ≤ |p − 0.5|` (`tests/v2c-calibration.test.ts`).
- **C5** does not apply: the simulator's spread is not in the candidate.

Pass is C1 to C4 together. Nothing is refitted after a gate number is seen.

## The live readout (Stage B), fixed now

Power is low on any rule (table below), so the readout is a description in fixed words. Publication stays the owner's
separate decision, as for v4.

- **Games.** The first 500 games, in tip order, that have a scored v2 seal (final, else reissued, else morning) and an
  ET date from **2026-12-02** (`V2C_FIRST_ET_DATE`) through **2027-04-11** (`V2C_LAST_ET_DATE`, the last scheduled
  date of the 2026-27 regular season at registration), in the 2026-27 ledger. For each, `p_c` is computed from that
  seal's home win probability.
  - Every game v2 seals in that window counts, including NBA Cup knockout games played in it. Play-in and postseason
    games fall after the window and never count. Games before the window never count, including the 204 the lead saw.
  - v2c always uses the seal v2's own record is scored on (`scoredSeal` in `live-state.ts`), among v2's rows inside
    the window. The order is the tip time stored in that seal.
  - The script refuses a ledger with no v2 rows or with seal rows dated outside 2026-10-01 to 2027-06-30 (another
    season's file).
  - If this registration commit is not on GitHub before the first tip of 2026-12-02, the first date moves forward in
    the same commit and this section says so.
- **Open, cancelled and postponed games.** An eligible sealed game with no result holds the reading back while its
  sealed tip is before the 500th counted game's, because it would change which games are first. If it still has no
  result seven days after its sealed tip (`V2C_ABANDON_DAYS`), measured by the ledger's own latest timestamp, it is
  abandoned: never counted and never blocking. That covers a cancelled game and a postponed one.
- **A season that ends short.** If the window closes with fewer than 500 counted games and nothing open (the ledger's
  clock is nine days past 2027-04-11), the reading is formed on the games there are and says how many. The table for
  500 games below then does not describe it.
- **Once.** The reading is formed on the shortest prefix of the append-only ledger file whose counted set is complete
  (`v2cStanding`). Committed ledger rows are never edited or removed, so that prefix is the same whenever the script
  is run, and rows appended later (a late result, a correcting row, a replayed game) cannot change the reading.
  - `corepack pnpm score:v2c <ledger.jsonl> --archive <file>` writes it once and refuses to overwrite: the counted
    games with their seals, the statistics, the word, the number of ledger rows used and their sha256. The archive is
    committed as `docs/live/evaluation-v2c-reading.json`.
  - **Corrections.** If a counted game's result is later corrected by an appended row, the archived reading stands.
    A footnote here records the game and the recomputed numbers, and nothing else changes.
- **Statistics:**
  - `D_B` = mean Brier(p_c) − Brier(p), and `D_L` = the same for log loss. Each has a 95% interval from whole ET
    dates, 10,000 draws, seed "20261130".
  - The no-intercept probit estimate of k on the same games, with its interval. It is reported only; no word depends
    on it, and on a set too small to estimate it, it is left out.
- **Code.** `src/lib/season/v2c-readout.ts`, printed by `corepack pnpm score:v2c <ledger.jsonl>`. The script prints no
  word before the reading; until then its numbers carry the label "not a reading". A descriptive line on all counted
  games in the window at the end of the regular season (`--all`) is reported and decides nothing.
- **Words.** They are fixed and read in this order:
  - **"confirmed":** the interval of `D_B` lies wholly below zero;
  - **"contradicted":** the interval of `D_B` lies wholly above zero;
  - **"supported, not established":** neither of those, and `D_B` < 0 and `D_L` < 0;
  - **"not supported":** otherwise (`D_B` ≥ 0 or `D_L` ≥ 0).

  The brief lists "contradicted" last. It is a special case of "not supported" and is read before it, so that the more
  specific word is used.
- **Why 500.** At 500 games the reading falls in early February, beside v4's own 500-game reading, so the owner can
  weigh both. Waiting for 900 games would be a sharper reading and would cost two months: if the development
  estimate is right, 900 games read "confirmed" or "supported, not established" 79% of the time against 69% at 500;
  if no correction is needed, 15% against 21% (tables below). The lead chose the earlier reading. The descriptive
  line at the end of the regular season gives the same two differences on every counted game and decides nothing.

**Operating characteristics.** This is the share of simulated seasons that land on each word, at k = 0.85, when the
right probability is `Phi(kappa * z)`. The simulation draws z from v2's 3,690 development forecasts, uses days of
about 7 games, and runs 4,000 seasons per cell (`docs/live/research/2026-11-30-gap-run/v2c-operating-characteristics.json`).
kappa = 1.00 is a world where v2 needs no correction.

These are simulation frequencies under stated assumptions, not validated live power or error rates. Forecasts are
drawn from the development replay's distribution. Every game's result is drawn independently given its probability;
days group games only for the bootstrap, so nothing shared across a day's games or across dates (a run of upsets, a
league-wide shift) is simulated. Real dependence would widen the spread of `D_B` and blur the words further.

| N = 500 | confirmed | supported, not established | not supported | contradicted |
|---|---:|---:|---:|---:|
| kappa 1.00 | 0.004 | 0.209 | 0.670 | 0.117 |
| kappa 0.95 | 0.013 | 0.354 | 0.583 | 0.050 |
| kappa 0.90 | 0.040 | 0.521 | 0.421 | 0.019 |
| kappa 0.85 | 0.100 | 0.591 | 0.304 | 0.006 |
| kappa 0.80 | 0.210 | 0.640 | 0.148 | 0.001 |
| kappa 0.75 | 0.366 | 0.574 | 0.059 | 0.000 |

| N = 900 (context) | confirmed | supported, not established | not supported | contradicted |
|---|---:|---:|---:|---:|
| kappa 1.00 | 0.002 | 0.145 | 0.689 | 0.164 |
| kappa 0.95 | 0.008 | 0.308 | 0.625 | 0.059 |
| kappa 0.90 | 0.051 | 0.521 | 0.412 | 0.017 |
| kappa 0.85 | 0.148 | 0.638 | 0.209 | 0.004 |
| kappa 0.80 | 0.328 | 0.595 | 0.076 | 0.000 |
| kappa 0.75 | 0.578 | 0.400 | 0.022 | 0.000 |

**How to read it:**
- If no correction is needed (kappa 1.00), 500 games read "supported, not established" about one time in five and
  "confirmed" about one time in 250.
- If the development estimate is right (kappa 0.85), they read "confirmed" one time in ten and "supported, not
  established" six times in ten.
- "supported, not established" therefore says little on its own.
- In no simulated season was the result "confirmed" while `D_L` was at or above zero.

## Wiring: none in the job

The job, the workflows, the ledger rules, the state schema, `state.json` and every published number are unchanged.
`p_c` is a function of a sealed v2 probability and a constant frozen in this commit, and that is the commitment. The
prospective record is computed from v2's sealed ledger rows by `src/lib/view/v2c-record.ts`, on the same frozen
prefix as the reading once the counted set is complete. It is shown, if the
section is kept, on `/record` as an "In testing" section in the pattern of v4's and v5's: running numbers labelled as
not a reading, no comparison drawn, and no word. Wiring v2c as the published forecast would be a new decision of the
owner's, after the reading.

## File hashes at registration (sha256)

v2c's files:

- `src/lib/season/calibration.ts`: `210321866fd663c0045907f887660cc3304d4f9408be8e1a1c0169234431413d`
- `src/lib/season/params-v2c.ts`: `426f793c2989db424298fea210e1052d27a92cd79bf3a3aa1e7da8a59e34dd65`
- `src/lib/season/v2c-readout.ts`: `627c58799583a4e8fb731d779ab4eabe0f9bdc82db621d3e6171d1f7f5a84290`
- `src/lib/view/v2c-record.ts`: `be19d991cca60ebef09097ab4a039a9ad6159f199ce626ffc0384241161441dc`
- `scripts/live/evaluate-v2c.ts`: `88207dedd6b4e7eb7a2c3a8d8582f8cf745031055c6b338a61d3036250b3498a`
- `scripts/live/score-v2c.ts`: `3b6c211a5c241c9bdf27b9e79a187bfda968c07a81a54d08d4ba4d3a79eed322`
- `tests/v2c-calibration.test.ts`: `13ce72cb67596f2680ab5a9f0aa699ae09f0b7d588b2d1dd1e5608a126ce7d10`
- `tests/v2c-params.test.ts`: `e6d73ce63155e7040a7b002ac696bb332b033697c7b5437a36014c462d4b10a8`
- `tests/v2c-readout.test.ts`: `22442ee13f85de835e2dd8f6ee652a6da61baae3bc5e50bd77c0927aab6ac796`
- `tests/v2c-record-view.test.ts`: `b7b6621f8e7f0f13e7d6ecf65249f7784eb36e6a473a94aedbe4e52ebae234ac`

Files they read, as they are at this registration. The first five match the hashes in `docs/live/registration-v4.md`,
and `evaluation-v4-stage-a.json` matches `docs/live/registration-v5.md`:

- `scripts/live/eval-metrics.ts`: `94cbce742de885e9157bba6d8a546cee596d3927f7eecb30f2ac3fec5602900e`
- `scripts/live/v4/dev-data.ts`: `70006194c95ccba2bc9aa9710fb4ef12ee8e55267f42bd5bb7d448559b3467f3`
- `scripts/live/v4/season-files.ts`: `e7d3a625054e84c29bbf7474e104abaea3610b081140f7d68886c597ab9f2e81`
- `scripts/live/v4/engine-run.ts`: `7299ac34e135d1dd7a5a7d3f093667bc0054772431f7ebf703f4e36f703ef718`
- `scripts/live/v4/references.ts`: `1d97d5e26536c93ae5cafe21dffc0e236f558683a47453adf1d84b6105bdf006`
- `docs/live/evaluation-v4-stage-a.json`: `21f1a383c079ad6104909e8565dafea2a1b5db685778280959f2c2b5328507a6`
- `src/lib/season/math.ts`: `cd4bb6c91f5e86fab7f1bbf5a11ecff5e6d1b7614d22cf24c2900e47fedfd3d0`
- `src/lib/season/params.ts`: `9b10955bfa0bccd856880ceff1a87c5cbad0e018c85da3ab47f28bd77f0c3a39`
- `src/lib/season/live-state.ts`: `ae7aba4d3fdefd2f79d6ced595d516913ef6bdfbdc1da795cc5ee81595c7d053`
- `src/lib/model/random.ts`: `2c2c4f5fb1d60f6b47b388c8af1e96b804bd485f1c87c91390cf8a729a3ce207`

The record (`docs/live/research/2026-11-30-gap-run/`). The six frozen run files match `run-log.md`, which is the
run log as it stood at the freeze:

- `run-rules.md`: `8f0e4e4877de45a411ba196778ecd42d24b00787b4935e7933e04c59bd007b2f`
- `protocol-A-calibration.md`: `9fd56c89bc31f0ab9bb8254e9cf83f5b56bca59a983600ac519f2ff6e70c2fcf`
- `protocol-B-late-report.md`: `89832b8b6bf675ad62fbc81f62eb538d321a7bcbc6ddf73fcf670df2fc0e9344`
- `protocol-C-second-model.md`: `d9f01b907104d6f46349161363578ed8f836eb092befcdb543b697e84be94e11`
- `protocol-C-amendment-1.md`: `08433cba290d007ab1dd3041e0b1c2be33fb1a3bf5d4dcb035f0e69bdc3cd9b2`
- `build-brief-A.md`: `021fba7fe30acc0b9f01c44d3df3118acd046df6556275b3c1a5166101757a14`
- `run-log.md`: `885ce366048f02f525ec123251f50c33a1e6367d61b2ce955eb05b25e0e61665`
- `research.md`: `bf3e2cd7ea2fc8b9c818bb7b76cf8f13fc73b52674c368f74e3273df52f6bcea`
- `research.json`: `2ec383a1d5a409fd677cfb753476851b1b534aba00b2e7c88b83eb0becb66d99`
- `departures.md`: `abe535db4e635e797d2782177546af72204f818eb7ad8c24cfffce88e44d1ce3`
- `v2c-operating-characteristics.json`: `1d11cb78000de739a691569829cc8b580bbb075f965af78db8428928df6bc13a`
- `astra-brief-A.md`: `a88b60b9a0617bf759802ed0af2db392e79605543c74bd0c3b8909f3c5cce0ae`
- `astra-review-A.md`: `f9348cd10cacb21ec1e04f027174b4d61704bb2096081042a1b898a9dc3f9fbf`

The research scripts (A0 to A4 and the operating characteristics) are outside the repository, in
`/Users/bilguutei/dev/548-gap-out/A/`. From the repository alone, the gate (A0's reproduction, the rule and A2) and
gate C4 can be reproduced. The robustness lines, A3 and the simulations cannot.

## 2026-12-01, addition to the disclosure: the gate's smoke run

Appended before the gate's registered run. The disclosure above is unchanged.

- **When and where.** The research agent ran `scripts/live/evaluate-v2c.ts` once in smoke mode on 2026-11-30 at 20:55
  Pacific (2026-12-01 04:55 UTC), in its worktree at commit c806c43b, before this registration's commit. It wrote
  `/Users/bilguutei/dev/548-gap-out/A/gate-smoke.json` (sha256
  `2e52996a436cf9950e43b384d8e67cb933960e5e987962d4cf184a1235fb4c94`), outside the repository. Nothing was written
  under `docs/`, and the run is not the record.
- **What it printed.** Every number equals the research phase's (`research.md`, A0, A1 and A2):
  - reproduction: 3,690 games, v2 Brier 0.213927;
  - k 0.8528 (0.7792, 0.9304), which rounds to 0.85;
  - C1 slope 0.9956;
  - C2 −0.000560 (−0.001304, +0.000170);
  - C3 −0.001840;
  - all three gates passed.
- **What it changed.** Nothing was changed after it.

## 2026-12-01, reviews before the freeze

The registration is frozen by its push to GitHub, not by the local commit that first wrote it. Between the two it was
reviewed twice, and this section records what changed. Nothing in it used a game result.

**The lead's review** (local head be2eb26e):

- `params-v2c.ts` now names v2's rows by a literal, so publishing another version later cannot move v2c onto that
  version's rows.
- The disclosure gained the lead's other 2026-11-30 looks at the 204 live games, the scope sentence, and the numbers
  for 500 against 900 games.
- The `/record` heading says what v2c does ("moved toward 50%") instead of calling the scale calibrated.

**The outside review** (gpt-6-astra, local head b4eb7115; brief, answer and rulings in
`docs/live/research/2026-11-30-gap-run/astra-brief-A.md` and `astra-review-A.md`). Three blocking findings, three
changes asked for and one note. All seven were accepted:

- **Eligibility.** The counted games now have a fixed window (2026-12-02 to 2027-04-11) in the 2026-27 ledger only,
  and the script refuses another ledger.
- **Open games.** A sealed game with no result is abandoned after seven days; a season that ends short still gives a
  reading, on the games there are.
- **Once.** The reading is formed on the shortest complete prefix of the append-only ledger and archived once, with a
  fixed rule for later corrections.
- **Wording.** v2c is described as a historically fitted candidate; C1 to C3 as reproduction checks of a retrospective
  cross-validation; the operating characteristics as simulation frequencies under independence.

**Checks of the readout script after these changes.** It was exercised on synthetic ledgers (the reading, the archive,
the refusal to overwrite, running numbers, `--all`, another season's file). It was run once on the live 2026-27
ledger as fetched on 2026-12-01 01:20 UTC, to check that it accepts the real file: it counted no game, because no game
on or after 2026-12-02 had been played. One defect of the lead's own was found and fixed there (the ledger path was
dropped when `--archive` was absent).

The hashes above are those of the frozen head.

## 2026-12-01, registered development check: passed

The registration was frozen by its push to GitHub at 2026-12-01 06:43 UTC (head 75a114c0), before any game of
2026-12-02 was played, so the first counted ET date stands. The gate was then run once, at 06:43 UTC, in a fresh
clone of that head, with the commands above. Output: `docs/live/evaluation-v2c-stage-a.json` (sha256
`2e52996a436cf9950e43b384d8e67cb933960e5e987962d4cf184a1235fb4c94`), committed unchanged. Every number equals protocol
A's research and the disclosed smoke run, as a reproduction should.

| Gate | Result | Limit | |
|---|---|---|---|
| Reproduction | 3,690 games, v2 Brier 0.213927; k 0.8528 (0.7792, 0.9304), rounds to 0.85 | registered values; upper end below 1 | holds |
| C1 | logit slope 0.9956 on the three held-out seasons (0.8384 before) | 0.90 to 1.10 | passed |
| C2 | Brier difference −0.000560, interval −0.001304 to +0.000170, 489 dates | at or below 0; upper end at or below +0.0005 | passed |
| C3 | log-loss difference −0.001840 (−0.004066, +0.000380) | at or below 0 | passed |
| C4 | 28 tests in the four v2c test files | all pass | passed |

By season the Brier difference is −0.000345, −0.000871 and −0.000464 (3 of 3 negative). Differences are calibrated
minus raw, so negative means a lower score.

**What this result is.** A reproduction, at the registered head, of a retrospective cross-validation that had already
been seen. It shows the registered code returns those numbers. It is not a prospective test of k = 0.85 and supports
no claim that v2c is more accurate than v2. The live readout is the test; publication is the owner's decision.

