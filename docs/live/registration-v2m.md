# Registration: candidate `live-2026.27-v2m` (v2 with a new rule for expected minutes)

Registered 2026-12-08 (UTC) on branch `feature/v2m-minutes`, on top of the commit that adds its engine, constants,
tests and gate script, and before the registered development check. It precedes
`docs/live/evaluation-v2m-stage-a.json`. The registration is frozen by its push to GitHub, not by the local commit
that first writes it.

v2m is v2 exactly, except for how a player's expected minutes are computed. It is a candidate under a registered
development check and a fixed live reading. Nothing about it is wired into the job yet: it writes no seal and moves no
published number. v2 stays the published model and keeps sealing all season, whatever happens to v2m. v4 and v5 stay
the shadows. Whether v2m is wired as a shadow (after a pass) and whether it is published are later steps, and
publication is the owner's decision. No sentence here or anywhere says v2m is more accurate than v2, v1, v4, v5 or the
market.

The decision record is copied unchanged into `docs/live/research/2026-12-08-minutes/`: the owner's request and the
lead's decision brief (`brief.md`), Fable's binding decisions (`decisions.md`), and Fable's live-season scripts and
outputs (`fable-reference/`). Where this file and `decisions.md` differ, `decisions.md` wins, and the difference is a
defect of this file.

## Disclosure (read first)

Every look at data that bears on this candidate, before this registration.

### Fable's (decisions.md, section 7, in full)

Verbatim. "I" and "my" are Fable's, "this file" is `decisions.md`, and `fable-reference/` is beside it in
`docs/live/research/2026-12-08-minutes/`.

- **`docs/live/injury-fit.json`**: the half-life sensitivity (3: 0.616843; 5: 0.616925; 10: 0.617084; 20: 0.617202; 40: 0.617253). The gate margins were set knowing it.
- **The lead's addendum in `brief.md`**: expected minutes for eight players under six rules, live season only.
- **My own runs, 2026-12-08, live 2026-27 season only** (340 final games through Dec 7, `live-data` at 677a1cbd). Minutes only: no forecast, rating or result was computed or scored. Box-score minutes and final margins of 2020-21 to 2025-26 were read as warm-up inputs, as the live job reads them. Scripts and outputs: `fable-reference/` beside this file (`forms.py`, `forms2.py`, `rank2.py` and their outputs; `forms2.py` also needs the day files of `data/live/reports/2026-27/` from `live-data` in a `reports/` folder).
  - `forms.py`, 17 forms: decayed means at half-lives 3, 5 and 10, with and without blowout weights and a box-only exit rule (dropped if he missed the next game), and three kinds of median.
  - `forms2.py`, 14 forms: the mechanics of section 1, with half-lives 3, 4, 5, 7 and 10 and variants of the blowout scale and the short share.
  - What these runs changed in the design:
    1. Ten-game half-life dropped for five (1.5).
    2. Decay per game instead of per weight (bench players stuck at stale minutes).
    3. An exit must be confirmed by a report row, not by a missed game alone. The box-only rule left players who alternate garbage minutes and DNPs at their old role: Anthony Gill read 28 minutes against 9 under v2.
    4. Medians rejected (worse error, jumpy).
  - What they did not change: the 15/25/0.2 scale and the 0.70 share were set before the runs, and their variants showed no difference worth acting on (the 0.50 share missed Haliburton's 16-minute return).
  - Disclosed against my own choice: with the same filters, half-life 3 was marginally better than 5 on four of the five columns and 0.01 worse on the fifth (regulars, competitive games: 3.96 against 3.98; all players, competitive games: 4.60 against 4.69; regulars, every game: 4.50 against 4.49).
- **Reference numbers for the builder's engine** (through Dec 7; my reference matches names more loosely than the production resolver, so allow ±0.5 minutes, and stop for the lead if Curry is under 30):

  | Player | v2 minutes | v2m minutes | v2 impact (rank) | v2m impact (rank) |
  |---|---:|---:|---:|---:|
  | Stephen Curry | 25.7 | 30.9 | 2.74 (22) | 3.29 (9) |
  | Tyrese Haliburton | 26.4 | 31.6 | 2.36 (32) | 2.82 (19) |
  | Victor Wembanyama | 33.4 | 33.9 | 4.58 (1) | 4.64 (1) |
  | Anthony Davis | 36.6 | 36.0 | 3.64 (6) | 3.58 (6) |
  | Isaiah Joe | 28.2 | 25.2 | | |
  | Anthony Gill | 9.1 | 14.4 | | |

  Across 244 players at 20 or more minutes the mean absolute change is 1.0 minute, and the sum of all impacts rises 2% (395.6 to 404.5). Minutes error in the next competitive game, regulars: v2 4.06 with bias −0.76; v2m 3.98 with bias −0.17. On every next game, blowouts and exits included, v2 is slightly better (4.42 against 4.49), as it should be: that is the target v2 was built for.
  - My v2 figure for Haliburton is 26.4 and the brief says 26.0. The builder's v2 numbers must match the site's exactly before any v2m number is trusted.
- **Not looked at, by anyone:** any v2m forecast on any game of any season; anything on the closed seasons beyond their minutes and margins as warm-up inputs.

### The lead's addendum (brief.md, 2026-12-08 09:30 UTC, in full)

These are not an evaluation look: they use only 2026-27 games, with 2025-26 minutes as warm-up, exactly as the live model does.

- 20.6% of 2026-27 games ended with a final margin of 20 or more, so excluding every such game drops a fifth of the data.
- "Injury exit" heuristic used below: minutes under 50% of his running expectation, and absent from his team's next completed game. It also caught Haliburton's 16-minute return game on Dec 1, which he followed by sitting Dec 2 for "injury management". That is a ramp-up game, not an exit.

Expected minutes under candidate rules (top 25 by current impact, plus Haliburton):

| Player | Now (3-game half-life) | 10 | 10, no 20+ blowouts | 10, no blowouts or injury exits | 5, no blowouts or injury exits | 3, no blowouts or injury exits |
|---|---|---|---|---|---|---|
| Stephen Curry | 25.7 | 28.3 | 30.0 | 31.6 | 31.7 | 32.1 |
| Tyrese Haliburton | 26.0 | 27.5 | 28.8 | 33.7 | 33.7 | 33.8 |
| Victor Wembanyama | 33.4 | 32.4 | 34.1 | 34.3 | 34.5 | 34.6 |
| Nikola Jokic | 37.0 | 36.8 | 37.0 | 37.0 | 37.1 | 37.0 |
| Shai Gilgeous-Alexander | 36.1 | 35.0 | 36.6 | 36.6 | 36.7 | 36.7 |
| Anthony Davis | 36.6 | 34.7 | 34.9 | 35.5 | 36.2 | 36.9 |
| Franz Wagner | 36.0 | 34.3 | 34.7 | 34.9 | 36.4 | 37.0 |
| Tyrese Maxey | 34.9 | 35.7 | 37.5 | 37.5 | 36.8 | 36.6 |

Most regular starters move by 1 to 2 minutes under any rule. Curry and Haliburton move by 6 to 8.

At 31.6 expected minutes, Curry's impact would be about 3.37 (about 8th). At Haliburton's current per-minute rate, 33.7 minutes would give about 3.0.

### The builder's, before this registration

- **No rules-on v2m number on any development or closed-season game.** No v2m forecast with its rules on was computed
  on any game of 2021-22 to 2023-24, and nothing was scored on 2024-25 or 2025-26.
- **The live-season check, 2026-12-08, 2026-27 games only** (`scripts/live/v2m-live-minutes.ts`, run from a scratch
  copy of `live-data` at 677a1cbd, through the 2026-12-07 slate, 340 stored games). Expected minutes and impact only;
  no forecast was formed or scored. Box-score minutes of 2020-21 to 2025-26 and the stored reports of 2021-22 to
  2025-26 were read as warm-up inputs, exactly as the live job's published replay reads them.
  - v2's impact equals the published `impact` in `data/live/site/2026-27/players/index.json` for all 531 players
    (Curry 2.737, Haliburton 2.361), and v2's numbers kept in v2m's book equal v2's own.
  - v2m's numbers for the reference players:

    | Player | v2 minutes | v2m minutes | v2 impact (rank) | v2m impact (rank) |
    |---|---:|---:|---:|---:|
    | Stephen Curry | 25.7 | 30.9 | 2.737 (22) | 3.292 (9) |
    | Tyrese Haliburton | 26.4 | 33.9 | 2.361 (33) | 3.033 (14) |
    | Victor Wembanyama | 33.4 | 33.9 | 4.576 (1) | 4.641 (1) |
    | Anthony Davis | 36.6 | 36.2 | 3.636 (6) | 3.594 (6) |
    | Isaiah Joe | 28.2 | 25.2 | 1.351 (107) | 1.206 (125) |
    | Anthony Gill | 9.1 | 14.4 | 0.225 (352) | 0.357 (305) |

    Ranks are among the 531 players in the published index; v2's ranks there can differ by one from the site's
    because of ties. Across 246 players at 20 or more v2 minutes the mean absolute change is 1.04 minutes, and the
    sum of impacts rises from 412.9 to 424.2.
  - **Haliburton differs from Fable's reference (33.9 against 31.6).** The cause is a warm-up input, not the engine.
    His 7-minute Game 7 of the 2025 Finals (2025-06-22) is held as short and then discarded, because the final-point
    report of Indiana's next recorded game (2025-10-23) lists him Out. Fable's `forms2.py` reads report days of
    2026-27 only, so it counted that game for lack of a report. With reports before 2026-27 hidden from the replay,
    this engine gives 31.6 for Haliburton and 30.9 for Curry, Fable's numbers exactly. The registered rule is
    `decisions.md`'s: `P` is the final-point report the replay already passes to `rememberGame`, in every season.
- **The gate script was run twice in smoke mode** (`--smoke`, output in a scratch folder outside the repository, never
  the record) to check that it executes; the second run followed a fix that makes M6 fail when a listed test file is
  missing. Both printed the same numbers. Smoke mode switches v2m's rules off everywhere, so its v2m arm is v2. It printed
  R1 (3,690 games, Brier 0.213927, log loss 0.616843) and R2 (maximum absolute difference 0). Every M1 to M5
  difference was 0, as it must be. It also printed v2's own reported diagnostics on the development seasons, seen
  by the builder before registration:
  - v2's season level at Dec 1, Feb 1 and Apr 1: make-playoffs Brier 0.142877, 0.095840 and 0.041010; win RMSE
    6.4973, 3.7546 and 1.0723. These match v2's registered T4 values except Feb 1 win RMSE (3.76 registered), the
    same gap v2c's registration recorded.
  - v2's star shortfall, tiers by v2's minutes, pooled: 28+ 0.043 (SE 0.078), 20 to 28 0.294 (SE 0.210), under 20
    −0.359 (SE 0.350).
  - v2's minutes error in games decided by under 15 after which he played his team's next game, by v2-expected
    ≥ 12 / 24 / 30: mean absolute error 4.82 / 4.34 / 3.73, bias −0.74 / −0.93 / −1.00.
  - v2's Brier on the reported subsets: morning point 0.218776 (3,690 games); absence gap of 2+ points 0.207890
    (1,761 games); a player of 28+ v2 minutes listed 0.214699 (3,397 games). v2's calibration slope 0.8384.
  - The smoke file also holds v2's other reported diagnostics (per-season star shortfall, own-tier table, every-game
    minutes error). The builder printed and read only the numbers listed here.
  - Nothing in the design changed after the smoke run.

### The lead's review before the freeze (2026-12-08)

- The planned outside review (one capped Codex review) did not run: the model was not available. The lead
  reviewed the registration instead, read-only, and ran no rules-on v2m number.
- **Point in time:** the review found no leak.
  - Each day is forecast from one state before any of that day's games is learned.
  - A held game is judged only after his team's next recorded game, using that game's final-point report (pre-tip).
  - Until it is judged, a held game is left out of the role, which only withholds information.
  - M5's replays stop before each checkpoint date (`game.etDate < throughEtDate`).
- **Closed seasons:** every input comes through `scripts/live/v4/dev-data.ts` (`assertOpen`, last open season
  2023-24) or `references.ts`.
  - Report seasons are 2021-22 to 2023-24.
  - Box scores are 2020-21 to 2023-24.
- **Computability:** every number agrees between this file, `params-v2m.ts` and `evaluate-v2m.ts`:
  - the R1 and R2 values and the M1 to M6 limits;
  - the seed, 10,000 draws, 4,000 iterations and the uncertainty scale of 1.5;
  - the checkpoints and the test list.
  - All 31 file hashes below matched the files at review.
  - The engine is byte-identical to `injury-model.ts` outside its marked blocks.
- **Rulings:**
  - Haliburton's 33.9 minutes stand: the spec's rule applies in every season, and the difference is disclosed above.
  - `V2M_FIRST_ET_DATE` stays provisional as worded below.
  - The builder's disclosure of v2's smoke-run diagnostics is sufficient.

## Why a new version (decisions.md, section 2)

`docs/live/registration.md` says any parameter change needs a new version with its own record, and `lM` is a
registered fitted parameter of v2. A second reason decides it: v2c's reading (PR #48) and v4's and v5's Stage B are
all defined on v2's sealed rows, so changing v2 mid-season would change a registered comparator under three open
readings. v2's engine, parameters, rows, record and revision table are untouched, and no policy revision is appended.

## The estimator (decisions.md, section 1)

Each player keeps, beside v2's production track (unchanged), three numbers and one slot: `roleMinutes`, `roleWeight`,
`roleGames`, and `held` (at most one game waiting to be judged).

- **Expected minutes** = `roleMinutes / roleWeight` (0 if `roleWeight` is 0). A held game is not in it.
- **Lost value** = `max(0, (perMinute − gRep) × expectedMinutes)`, with `perMinute` exactly v2's
  `(score + k·gRep) / (minutes + k)`. Impact is `beta × lost value`, as for v2.
- **Counting a game** with minutes `x` and weight `w`, with `d = 0.5^(1/5)`: `roleMinutes = roleMinutes·d + w·x`,
  `roleWeight = roleWeight·d + w`, `roleGames += 1`. One full step of decay per game counted, whatever the weight.
- **Blowout weight** of a game, from its final margin `D = |homeScore − awayScore|` (actual score, overtime
  included), the same for every player on both teams: 1 for D of 15 or less; `1 − 0.08 × (D − 15)` from 16 to 24;
  0.2 for 25 or more.
- **Order of work** when a team's game with a stored box score is recorded, inside the replay's end-of-day update,
  home side then away side. `P` is that game's final-point report, the one v2's replay passes to `rememberGame`.
  1. **Judge held games of players who did not appear.** For every player whose `held.teamId` is this team and who has
     no line in this box score: it is an **injury exit**, and the held game is discarded for good, if `P` exists, the
     team is not in `P.notSubmitted`, and `P.rows` has a row for this athlete and this team whose reason, lower-cased,
     contains neither `g league` nor `coach` (any status). Otherwise (no report, team unfiled, not listed, name
     unresolved, or an excluded reason) the held game is counted at its stored weight. Either way `held` is cleared.
  2. **For each line** `(athlete, minutes, gameScore)`: update the production track exactly as v2 does (every game,
     always, including one that ends up discarded); if he has a held game (from any team), count it at its stored
     weight and clear it; `m0` = his expected minutes now; the game is **short** if `roleGames ≥ 3` and `m0 ≥ 20` and
     `minutes < 0.70 × m0`; if short, put it in `held` as `{teamId, minutes, weight}`, otherwise count it at the game's
     blowout weight.
- Held games survive a season roll and a trade and are judged by the same two steps. A game without a box score for
  either side judges nothing, as in v2.
- **Point in time.** Only box scores of finished games, their final margins, and the final-point report of a finished
  game are read. The report for the missed game was public before that game tipped, and it is consumed only when
  that game's box score is recorded.
- **Unchanged:** production per minute (`lG` 1000, `k` 1000, `gRep` 0.2, no garbage-time rule), beta 0.4, the status
  table, the survival table, class stems, name resolution, every v1 parameter, sigma and the simulator's uncertainty
  scale. Nothing is refitted. No floor, no cap, no overtime adjustment, no reset on a trade.

### Constants (frozen in `src/lib/season/params-v2m.ts`; `tests/v2m-params.test.ts` pins them to this block)

```v2m-constants
version live-2026.27-v2m
halfLife 5
fullMargin 15
floorMargin 25
floorWeight 0.2
shortShare 0.7
shortMinExpected 20
shortMinGames 3
excludedReasons g league|coach
firstEtDate 2026-12-12
lastEtDate 2027-04-11
stageBGames 500
abandonDays 7
seed 20261208
```

`V2M_FIRST_ET_DATE` (`firstEtDate`) is the first ET date after the shadow wiring (PR A) merges. 2026-12-12 is
provisional; if the merge slips, a commit moves it forward and this block with it, before any v2m seal.

### Code

- `src/lib/season/injury-model-v2m.ts` is `src/lib/season/injury-model.ts` byte for byte outside eight blocks marked
  `// ---- v2m: begin ----` and `// ---- v2m: end ----`, and every block only adds lines: removing them returns v2's
  file exactly (`tests/injury-model-v2m.test.ts`). The blocks add: the header note; an optional `minutes` rule on
  the injury parameters; the role fields on the player track and their zero start; one line in `lostValue` that uses
  the role's minutes when the rule is set; the role's functions (`blowoutWeight`, `recordRoleGame`,
  `expectedMinutesOf`, `v2ExpectedMinutesOf`); an optional `onRoleEvent` observer on the replay input; and the
  replay's call of `recordRoleGame` for the home side then the away side, right after v2's two `rememberGame` calls,
  with the game's actual margin and the same final-point report. Without the `minutes` rule every number is v2's.
  v2's `gameMinutes` and `gameWeight` stay in the book, so both estimates can be read from one book.
- `src/lib/season/injury-model.ts` is not edited (`src/lib/score/book.ts` imports from it), nor is any v2, v4 or v5
  registered file.
- `src/lib/season/params-v2m.ts` holds the constants above and the rules-off set used by R2 and smoke runs: half-life
  3, every weight 1 (the full-weight margin is infinite), short share 0. With it the role is v2's expected minutes
  operation for operation.

## The development check (decisions.md, section 3)

Run once, on the lead's go, in a fresh clone of the registered head:

```
corepack pnpm install --frozen-lockfile
corepack pnpm exec tsx scripts/live/evaluate-v2m.ts --gate
```

The script writes `docs/live/evaluation-v2m-stage-a.json`, refuses to run if that file exists, and exits non-zero on
failure. The output is committed unchanged, pass or fail. Its data come only through `scripts/live/v4/dev-data.ts`
(directly, and through `references.ts` and `engine-run.ts`), which refuses 2024-25 and 2025-26
(`tests/v2m-isolation.test.ts`). It also writes every game's two probabilities, so M1's point value can be recomputed.

**Arms.** v2 is `v2FinalRows()` as it stands. v2m is the same harness with the engine swapped and nothing else: same
games, base state (v1's replay of 2004-05 to 2019-20), status table, availability and qualifying rule. Endpoint:
home-win probability at the final point on v2's 3,690 qualifying regular-season games of 2021-22 to 2023-24, with
2020-21 as warm-up. Differences are v2m minus v2, so negative is better.

**Blocking reproductions, before any v2m number is formed:**

- **R1.** v2: 3,690 games, Brier 0.213927, log loss 0.616843 (rounded to six decimals).
- **R2.** The v2m engine with its rules switched off returns v2's 3,690 probabilities, maximum absolute difference at
  most 1e-12.

**Gates (all hard):**

| Gate | Rule |
|---|---|
| M1 | Pooled paired Brier difference ≤ +0.00025, and the upper end of its 95% interval ≤ +0.00050. Interval: `pairedDateBootstrap`, 10,000 draws over whole ET dates, seed `"20261208"` |
| M2 | Pooled log-loss difference ≤ +0.00060 |
| M3 | Brier difference ≤ +0.00075 in each of the three seasons |
| M4 | v2m's calibration slope (`calibrationFit`) not lower than v2's by more than 0.02 |
| M5 | Season level, bug check. 2021-22 to 2023-24 pooled (90 team-seasons per checkpoint), at Dec 1, Feb 1 and Apr 1, 4,000 iterations, both arms through one harness: each arm's own replay through the day before, `currentAbsences`, `simulationAbsences`, the frozen survival table (`INJURY_SURVIVAL`), uncertainty scale 1.5. At every checkpoint: make-playoffs Brier ≤ v2 + 0.003 and win RMSE ≤ v2 + 0.15 |
| M6 | The v2m tests and the existing injury tests pass at the gate's commit: `tests/injury-model-v2m.test.ts`, `tests/v2m-params.test.ts`, `tests/v2m-isolation.test.ts`, `tests/season-injury-model.test.ts`, `tests/season-live-injury.test.ts`, every file present and run |

**Where the margins come from.** The injury term is worth 0.0053 Brier and 0.0123 log loss on these games, so M1 and
M2 allow about 5% of it at the point and 10% at the interval's end. They were set knowing `injury-fit.json`'s
sensitivity (half-life 5 alone costs 0.00008 log loss).

**Words.** Pass is R1, R2 and M1 to M6 together, worded "not worse than v2 on the development seasons within the
registered margins; v2's half-life was fitted on these games and v2m has no fitted parameter". Anything else is
"failed". No sentence anywhere says v2m is more accurate than v2, v1, v4, v5 or the market.

**Reported only (same run, no rule attached; decisions.md 3.2):**

- **Star shortfall, both arms.** For each of the 3,690 games, `mu_told` = the arm's plain expected margin − beta ×
  (actual_home − actual_away), with `actual` the absent value the replay credits back (`TeamAbsences.actual`, values
  as they stood before the game). Residual = final margin (uncapped) − `mu_told`. Joint least squares of the residual
  on three terms, beta × (away − home) lost value of absentees with expected minutes ≥ 28, 20 to 28, and under 20,
  without an intercept, with HC1 standard errors, pooled and per season. Tiers by v2's expected minutes in both arms;
  a second table uses each arm's own tiers. A positive coefficient means the arm charges too little.
- **Minutes accuracy, both arms.** Every player-game of 2021-22 to 2023-24 with at least 3 prior recorded games:
  expected minutes before the game minus minutes played, for (a) every game and (b) games decided by under 15 after
  which he played his team's next recorded game. Mean absolute error and bias for v2-expected ≥ 12, ≥ 24 and ≥ 30.
- Counts by season of games counted, held, discarded and counted after holding (by reason: he reappeared, no report,
  team unfiled, not listed, excluded reason); the distribution of blowout weights.
- Mean |Δp|, the share of games with |Δp| > 0.01, per-season tables (M3's), the morning point, games with an absence
  gap of at least 2 points (under v2, and under v2m), and games with a player of 28+ v2 expected minutes listed at
  the final point.

**After the check (decisions.md 3.3).** Failed: committed as a failure, entered in the research register, nothing
wired; no second variant is run on the development seasons in this run; the owner is offered one thing only, a
display-only "healthy-role minutes" on player pages labelled as not used by the forecast. Passed: v2m is wired as a
shadow (PR A), and publication is the owner's decision (PR B).

## Stage B, the live reading (decisions.md 3.4; fixed now, read once)

- **Games.** The first 500 games, in tip order, with a scored v2m seal and a scored v2 seal, ET dates from
  `V2M_FIRST_ET_DATE` through 2027-04-11, each seal on its own scoring order (final, else reissued, else morning).
- **Open, cancelled and postponed games** (v2c's rule). An eligible sealed game with no result holds the reading back
  while its sealed tip is before the 500th counted game's, because it would change which games are first. If it
  still has no result seven days after its sealed tip (`V2M_ABANDON_DAYS`), measured by the ledger's own latest
  timestamp, it is abandoned: never counted and never blocking. That covers a cancelled game and a postponed one.
- **A season that ends short** (v2c's rule). If the window closes with fewer than 500 counted games and nothing open
  (the ledger's clock is nine days past 2027-04-11), the reading is formed on the games there are and says how many.
- **Once** (v2c's rule). The reading is formed on the shortest prefix of the append-only ledger file whose counted set
  is complete. Committed ledger rows are never edited or removed, so that prefix is the same whenever the script is
  run, and rows appended later (a late result, a correcting row, a replayed game) cannot change the reading. It is
  written once to an archive that is never overwritten: the counted games with their seals, the statistics, the
  word, the number of ledger rows used and their sha256, committed as `docs/live/evaluation-v2m-reading.json`.
- **Corrections** (v2c's rule). If a counted game's result is later corrected by an appended row, the archived reading
  stands. A footnote here records the game and the recomputed numbers, and nothing else changes.
- **Statistic.** D = mean (v2m Brier − v2 Brier) over the counted games, with a 95% interval over whole ET dates,
  10,000 draws, seed `"20261208"`.
- **Words, read in this order:**
  - **"worse than v2":** the interval lies wholly above zero. The lead then recommends to the owner that v2 be the
    published model (if v2m is published) or that v2m stop (if a shadow).
  - **"not worse than v2 over 500 games":** otherwise, and D ≤ +0.0010.
  - **"not settled":** otherwise.
- The two models differ by too little for 500 games to separate them. The reading is a guard against a mistake, not a
  test of an improvement. It is the same whether v2m is a shadow or published.
- The reading's code is built with the wiring (PR A), before the first counted date, to this section.

## Wiring: none yet

Nothing in the job, the workflows, the ledger rules, the state schema or any published number changes with this
registration. After a pass, PR A wires v2m as a shadow that seals beside v2, v1, v4 and v5 from `V2M_FIRST_ET_DATE`,
by v2's seal rules as they stand (v2's revisions 1 to 3 are v2m's base policy), with rows that store no
`policyRevision`, and adds a labelled "In testing (v2m)" line on player pages. "548 impact" stays the published
model's number at all times. Publishing v2m (PR B) is the owner's decision, asked once at the end.

## File hashes at registration (sha256)

v2m's files:

- `src/lib/season/injury-model-v2m.ts`: `7e396932a0b6a6bc530c0eb1e0bf5dddb8727d8b0f828b466a3ed2f9c131af5c`
- `src/lib/season/params-v2m.ts`: `959b4fe40f416ec8540578f052bef3bf97145754d6ad0c3bac03425c6bb45b14`
- `scripts/live/evaluate-v2m.ts`: `4068b919cf6c795a6af72116e5e0bdaa1b5fd871db95fec6d326f31b8d1b1e55`
- `scripts/live/v2m-live-minutes.ts`: `206baced309dce87ebb6af43fc74def36ad5552e5c3ec3078bf75bce854a4db8`
- `tests/injury-model-v2m.test.ts`: `6add784b859487f7fe1e8f588fc89f2868e79fab588d85d9a0f48a6e750064a5`
- `tests/v2m-params.test.ts`: `a29c16966601dd434f1ff0c6cc40abbd6136cc282aa4c0e545fb82105cda319a`
- `tests/v2m-isolation.test.ts`: `3446fd2790704adef5f369ad1ed434e2b31f8d1b778c13cef0b8f64129a9ac9c`

Files they read or rely on, as they are at this registration. The v4 loaders, `eval-metrics.ts`, `math.ts`,
`params.ts` and `random.ts` match the hashes in `docs/live/registration-v2c.md`:

- `src/lib/season/injury-model.ts`: `cd666605d19bebacce77baf8490bbf30fddedf7260dc25f91e634627533e248e`
- `src/lib/season/params.ts`: `9b10955bfa0bccd856880ceff1a87c5cbad0e018c85da3ab47f28bd77f0c3a39`
- `src/lib/season/ratings.ts`: `089432b72fbfb88b349351134f942038eec869e1543bad6bd2a04aa080ac211d`
- `src/lib/season/simulate.ts`: `bbd8c1dd5cf383863932cc75febb748873fa52fe9b530164f6c2e60e864916a7`
- `src/lib/season/math.ts`: `cd4bb6c91f5e86fab7f1bbf5a11ecff5e6d1b7614d22cf24c2900e47fedfd3d0`
- `src/lib/model/random.ts`: `2c2c4f5fb1d60f6b47b388c8af1e96b804bd485f1c87c91390cf8a729a3ce207`
- `scripts/live/eval-metrics.ts`: `94cbce742de885e9157bba6d8a546cee596d3927f7eecb30f2ac3fec5602900e`
- `scripts/live/v4/dev-data.ts`: `70006194c95ccba2bc9aa9710fb4ef12ee8e55267f42bd5bb7d448559b3467f3`
- `scripts/live/v4/season-files.ts`: `e7d3a625054e84c29bbf7474e104abaea3610b081140f7d68886c597ab9f2e81`
- `scripts/live/v4/engine-run.ts`: `7299ac34e135d1dd7a5a7d3f093667bc0054772431f7ebf703f4e36f703ef718`
- `scripts/live/v4/references.ts`: `1d97d5e26536c93ae5cafe21dffc0e236f558683a47453adf1d84b6105bdf006`
- `tests/season-injury-model.test.ts`: `ccb68cd6455923da657f2c8d192b18d59bb471d684c19b0e9132a3a3347def24`
- `tests/season-live-injury.test.ts`: `ac35805d6d0a0dfbeacc70a131211b30c0fc6fb0bd0df9704f633e4f5963edca`
- `docs/live/injury-fit.json`: `5b6d393b2f93b2385c1499d83193c3c0a9ff5196dac0eed2ec667f5de0b0c486`

The decision record (`docs/live/research/2026-12-08-minutes/`), copied unchanged from the lead's review folder:

- `brief.md`: `a773692e8f940ea571c21b989f8943050813b19ad578d5041c97a76fe4aa8189`
- `decisions.md`: `ec05d76b4a9e46d0426ba9e339ccc9eca0fff59bc2bcb3608091211952e36735`
- `fable-reference/forms-output.txt`: `cd2ba0dbbab07a821d8ba829d9ca2703458863be314820312d03d79fbb63ff10`
- `fable-reference/forms.py`: `24b43c268bfe4776d18f94d989d8693d24de91c188775f5de939d963a39c9a58`
- `fable-reference/forms2-output.txt`: `200bfdbd9d8048920cdfbcec1fc0a399cfbf435a4cb8822af9823d0b04b985c9`
- `fable-reference/forms2.py`: `7d2b7891c1a17a6ea5caedd80bc487e084d5fe3093aef05779ae195b7d764a20`
- `fable-reference/live-box.json`: `134d4a141c62c4fa121045cf302300d22cdf23da724359abf34d43ca02288f35`
- `fable-reference/live-games.json`: `e207d5ace8d2ee9cd932be7632ee5bf5c462461d91bb5ddf70effcdef693bb97`
- `fable-reference/rank2-output.txt`: `fa1ddf38921e9f33a8c7a3dc69386925e26bdb947c1cdb501f50034d714b9540`
- `fable-reference/rank2.py`: `17bb11f8dd7980ad98b55be9692ef13d61dd69a3c47f3f0dd1871a057135c3bb`

## Wiring as built (2026-12-08, before v2m's first seal)

The development check passed (above), so v2m is wired as a shadow (PR A, decisions.md section 4, Phase 3) the way v5
was (`docs/live/registration-v5.md`, "Wiring as built"). No file whose hash is listed above changed (checked at the
end of this section). Nothing published changes: every v1, v2, v4 and v5 row, `state.json` and the projections are
byte-identical to `main`'s (proofs below).

- **Rows.** From `V2M_FIRST_ET_DATE` = 2026-12-12 each game gains v2m morning, reissued and final rows in v2's exact
  shape, decided by v2's sealing rules as they stand (revisions 1 to 3 are v2m's base policy): `modelVersion`
  `live-2026.27-v2m`, v1's reference probability, complete drivers, and no `policyRevision`. Records, misses and the
  small-sample label under 500 scored games are v2m's own and start at its first seal. Nothing is backfilled, and no
  number on a game already played was computed for it.
- **Where it lives.** The registered files stay as registered. v2m's live constant is in a new file,
  `src/lib/season/params-v2m-live.ts`: the stop switch `V2M_STOP_ET_DATE` (null) and `V2M_MODEL` (v2's parameters,
  status and survival tables with `V2M_INJURY_PARAMS`). `V2M_LAST_ET_DATE` in `params-v2m.ts` is Stage B's window
  and stops nothing. The live sealing path is `src/lib/season/live-injury-v2m.ts`: `live-injury.ts` byte for byte
  outside one marked header block, with its engine import pointed at `injury-model-v2m.ts`, so v2's own file is
  untouched (`tests/v2m-shadow-wiring.test.ts` checks the identity). The job's modules are in
  `scripts/live/v2m-shadow/` (`live-v2m.ts`, `check.ts`, `in-testing.ts`, `invariants.ts`), held by
  `tests/v2m-shadow-isolation.test.ts` away from the development and closed-season loaders.
- **Guard.** The job runs v2m last, after v5, in its own guard, before anything is written, and appends its rows
  after every other version's. v1 and v2 read the ledger without v2m's rows. Inside the guard it runs
  `ledgerProblems` and `shadowV2mFileProblems` (the checks `verify:ledger` and `verify:live` run) on exactly the
  ledger and the bytes it is about to write; on any problem, or any failure, v2m writes no row and no file that run,
  keeps the previous `shadow-v2m.json`, and sets `shadowV2mProblem` in `health.json` (present only then). A stored
  file that would fail the check is removed, so it can never block a push. A dry run writes no v2m row.
- **Checks.** `verify-ledger` rejects a v2m seal or missed row dated before the first date or after the stop, and a
  v2m seal with a `policyRevision`, without a seal kind or without v1's reference. `verify:live` runs v2m's
  invariants on a synthetic season (`invariants.ts`: more absence lowers the chance, an absent opponent raises it, a
  replacement-level absence changes nothing, equal teams with equal absences stay even, an unknown player is worth
  0, no `policyRevision`, drivers adding up, and an injury exit leaving v2m's minutes where v2's fall), checks the
  shadow file, that no v2m key is in `state.json` or the projections and that no v2m seal precedes the first date,
  and recomputes every published in-testing number and the published expected minutes from the stored season. The
  site's day and month files and `verify:live`'s published rows exclude v2m rows. The watchdog reports a missing
  v2m seal from the first date under `shadow-v2m-unsealed-{gameId}` (`V2M` in `watchdog-decision.mjs`, kept equal
  to the params by a test).
- **Stop switch.** As v5's. Before the first seal a plain revert is enough. After it, set `V2M_STOP_ET_DATE` and the
  watchdog's `V2M.stopEtDate`; never revert or move the first date, which would make the checks reject rows already
  in the append-only ledger.
- **Shadow file.** `data/live/site/{season}/shadow-v2m.json`: version, model, label "In testing: model v2m (v2 with a
  new rule for expected minutes). Not the published forecast.", first and stop dates, slate, and v2m's own record
  (`summarizeRecord`). It holds no other version's numbers.
- **Player files.** The player index gains additive optional fields: `expectedMinutes` on every entry (the published
  model's, from v2's book, from this PR's merge), and, inside v2m's dates only, `inTestingModel` and per player
  `inTesting` = {expected minutes, impact} from v2m's replay of the season (`inTesting` null for a player not in
  its book). The job adds the in-testing fields in a guard of its own after the files they are read from are
  written, through `inTestingFromDisk` and `inTestingProblems`, the same functions `verify:live` uses; a failure
  publishes the index without them and sets `shadowV2mProblem`. The site reads indexes with and without them.
- **Site.** `/players/{athleteId}` shows the published expected minutes under 548 impact ("from 25.7 expected
  minutes") and, when the index carries them, one line: "In testing (v2m): expected minutes 30.9, impact 3.29. Not
  what the forecast uses." with a link to `/how-it-works#minutes-in-testing`. `/record` gains an "In testing"
  section after v5's: the dates, v2m's scored games, Brier and log loss, the small-sample label, and "Running
  numbers, not a reading", with no other version beside them and no verdict word. `/how-it-works` gains a short
  "In testing: expected minutes" section. Tables, rankings, the injury list, game pages and every forecast keep
  v2's numbers.
- **Proofs** (throwaway clones with no remote; live-data at 6ac3efd2, the last commit before the real job's Dec 8
  morning seals; `main` at 7b4aa3e0 against the branch at 5eda2b73, which differs from this section's head only in
  a log line's wording; every fetch replayed from one recording per run; logs outside the repository). The
  recording machine is refused by `site.api.espn.com`, so the recordings fetched the same paths from its mirror
  `site.web.api.espn.com`; both sides replayed the same bytes. (a) **Morning run**, `LIVE_NOW`
  2026-12-08T11:01:56Z, recorded in real time; v1, v2, v4 and v5 each sealed both Dec 8 games. (b) **Final-seal
  run** on top of (a), `LIVE_NOW` 2026-12-08T23:15Z (BOS@ATL in its final window), recorded at 11:05Z with the
  clock set ahead, so the reports after 06:00 ET read as not yet published and the seal is marked stale; v2, v4 and
  v5 each wrote a final seal. In both runs, `main` twice gave byte-identical output, and against `main`: as
  committed (first date 2026-12-12), every v1, v2, v4 and v5 row and result, `state.json` and the projections were
  byte-identical, and only the player index (identical once `expectedMinutes` is removed) and the manifest
  differed; with the first date moved in the clone to 2026-12-08, the same held, and v2m wrote 2 morning rows in
  (a) and 1 final row in (b), all dated 2026-12-08, plus `shadow-v2m.json` and the in-testing fields; with v2m and
  its in-testing numbers made to throw, the same held, with no v2m row or file and `shadowV2mProblem` set. Every
  run's job, `verify:ledger` and `verify:live` exited 0. v2m's part of a run: 0.5 to 0.6 s sealing and 0.8 to
  0.9 s for the in-testing numbers; `verify:live` about 1 s longer (it recomputes them). With the first date moved,
  the published index showed Curry 25.7 → 30.9 minutes and 2.737 → 3.292 impact, the numbers this registration
  lists. **Dry run** (one `dry_run=true` dispatch from the branch at 2cd357b4, 2026-12-08 11:10Z, run 48047187802):
  passed; the pipeline step took 19 s and the checks 5 s, against 15 to 39 s (median 23.5 s) and 4 to 6 s on
  `main`'s eight runs before it. v2m was outside its dates, so this measures the branch with v2m idle; its cost
  when sealing is the clone figure above.
- **Not built here.** The Stage B reading code (section above: "built with the wiring (PR A), before the first
  counted date") is not in this PR; the Phase 3 brief did not list it. It is a question for the lead.
- **Hash check of the files listed above**, at this section's commit: all 31 match their listed hashes.

### Stage B code and the in-testing line's decimals (2026-12-08, appended before v2m's first seal; the lead's Stop 3 rulings)

The reading's code is now built, in PR A as the section "Stage B, the live reading" promises, before the first
counted date. It is ported from v2c's readout (`src/lib/season/v2c-readout.ts`, `scripts/live/score-v2c.ts` and their
tests on `feature/v2c-calibration`, PR #48, read with `git show`, not merged). Nothing above this subsection is
changed, and no hashed file is touched.

- **Files.** `src/lib/season/v2m-readout.ts` (pure: no clock, files or network): `v2mCountedGames`, `v2mStanding`
  (the shortest complete prefix), `v2mRunning`, `dateBootstrapMean`, `v2mWord`, `v2mReading` (throws before the
  counted set is complete), and `stageBSummary` (what the site shows). `scripts/live/score-v2m.ts`
  (`corepack pnpm score:v2m <ledger.jsonl> [--archive <file>]`) prints running numbers labelled "not a reading" until
  the set is complete, then the reading; `--archive` writes `docs/live/evaluation-v2m-reading.json` once and refuses
  to overwrite it (the counted games with both seals, the abandoned games, D and its interval, the word, the number of
  ledger rows used and their sha256). Tests: `tests/v2m-readout.test.ts` (synthetic ledgers: eligibility, each
  version's own scoring order, tip order and blocking, the window's last date, abandonment at seven days, the short
  season, the frozen prefix under a late result and a corrected result, the ledger check, each of the three words
  from a 500-game ledger and from intervals at their edges, `dateBootstrapMean` against `pairedDateBootstrap`, and
  determinism).
- **What had to be translated from v2c**, which reads one version's rows:
  1. *Eligibility.* A game counts only with a scored v2m seal **and** a scored v2 seal, each chosen by `scoredSeal`
     among that version's own rows dated inside the window. A game only one of them sealed (for example, a day v2m's
     guard failed) never counts, never blocks and is never abandoned.
  2. *Order and date.* The tip order, a game's ET date for the bootstrap, and the sealed tip used for blocking and
     abandonment are taken from v2m's scored seal (v2c took v2's). The two versions seal a game in the same run, so
     these agree unless a game is rescheduled between seals.
  3. *The prefix search's start.* v2c starts at the first row by which `reading` eligible games have a result; here
     "eligible" is the set of games sealed in the window by both versions anywhere in the ledger, a superset of the
     set in any prefix, so the search never starts too late.
  4. *Comparator by literal.* v2 is named as `V2M_STAGE_B_COMPARATOR = "live-2026.27-v2"`, as v2c names its base
     version, so publishing v2m (which changes `LIVE_MODEL_VERSION`) cannot move the reading onto other rows.
  5. *Ledger check.* The script refuses a ledger with no v2 seal or with seal rows dated outside 2026-10-01 to
     2027-06-30 (v2c's rule). It does not require v2m rows, so it runs before the first seal and says "0 counted".
  6. *Statistic and words.* Only D = mean (v2m Brier − v2 Brier) carries a rule, with v2c's date bootstrap (10,000
     draws, seed `V2M_SEED` "20261208"). The log-loss difference is printed by the script and archived, marked
     reported only. v2c's probit k and its `--all` descriptive line are v2c-specific and are not ported. The words
     are this registration's, read in its order: "worse than v2" (interval lower end above zero), else "not worse
     than v2 over 500 games" (D ≤ +0.0010, inclusive), else "not settled". In the short-season case the word keeps
     its registered text, and the archive, the script and the site say how many games it was formed on.
  7. *Where the site gets it.* v2c's `/record` lines read v2's rows from the site's month files. Those files carry
     no v2m row, so the job computes `stageBSummary` on the whole ledger inside v2m's guard and writes it as `stageB`
     in `shadow-v2m.json`; `shadowV2mFileProblems` (run by the job and `verify:live`) requires the registered window
     and count, a counted number no larger than the ledger now gives (a stored file may be older), a reading exactly
     when the set is complete, and a reading equal to the one recomputed from the ledger (it is frozen at its
     prefix, so appended rows cannot change it). The site drops a malformed `stageB` and keeps the rest of the file.
  8. *What `/record` shows.* Before the reading: one line, "Stage B: N of 500 games counted toward v2m's one
     registered reading.", beside v2m's own running record, which keeps its "Running numbers, not a reading" label.
     v2c's section also showed v2's Brier and log loss on the counted games; v2m's claims-ledger entry allows no
     other version's numbers beside v2m's before the reading, so those are not shown. Once formed: the word, D with
     its interval, the short-season note when it applies, and this registration's sentence that 500 games cannot
     separate the two models.
- **The in-testing line's impact is shown to one decimal**, as the published 548 impact (`formatImpact`): "In
  testing (v2m): expected minutes 30.9, impact 3.3". The line quoted under "Site" above showed two decimals; the
  registered numbers in the disclosure (3.29, 3.292) are unchanged.
- `V2M_FIRST_ET_DATE` stays 2026-12-12. If PR A's merge slips, the lead moves it by one commit to `params-v2m.ts`
  and the constants block, with a dated note giving the new hash.

## Publication as built (2026-12-08, appended before v2m's first seal; PR B, stacked on PR A)

decisions.md section 6, as built on `feature/v2m-publish`. Nothing above this heading is changed, and none of
the 31 hashed files is touched (they still match the hashes above).

- **One date.** `V2M_PUBLISH_ET_DATE` in `src/lib/season/params-v2m-publish.ts`, provisionally 2026-12-15,
  read against the run's slate (ET), inclusive. Before it the job's output is byte for byte what PR A's job
  writes (proved on pinned inputs, PR B's body). From it, v2m is the published model. Moving the date is one
  commit to that file; setting it to `null` never publishes.
- **Why not `LIVE_MODEL_VERSION`.** `src/lib/season/params.ts` is among the hashed files, so
  `LIVE_MODEL_VERSION` stays `"live-2026.27-v2"` and keeps meaning v2 wherever it is used: v2's seals, misses
  and reissues; v2's record and its policy revisions (`policy-revisions.ts`); v4's and v5's shadow comparisons
  ("the published model" there means v2, as their registrations name it); v2c's code; Stage B's comparator
  (`V2M_STAGE_B_COMPARATOR`, item 4 above, whose reason now reads "publishing v2m does not move
  `LIVE_MODEL_VERSION`, and the literal makes sure of it"). Everything that means "the published model" asks
  `publishedModelAt(slate)` (`src/lib/season/published-model.ts`) or reads `state.json`'s `modelVersion`.
  `REFERENCE_MODEL_VERSION` stays v1 everywhere, including v2m's seals' `referenceModelVersion`.
- **Engines.** The published model carries its engine: the book-reading functions from its own modules (v2's
  from `live-injury.ts` and `injury-model.ts`, v2m's from `live-injury-v2m.ts` and `injury-model-v2m.ts`).
  The display replay, season availability, absences, projections' side terms and drivers, team injury lists,
  548 impact and the index's expected minutes all go through it, so a v2m book is never read with v2's
  `lostValue`. Before the date the views get no engine and call v2's functions as before. From the date the
  published impact and expected minutes equal the numbers the in-testing line showed (`inTestingNumbers`,
  tested).
- **state.json from the date.** `modelVersion` v2m; `referenceModelVersion` v1 (unchanged, for readers that
  know only it); the additive `referenceModelVersions: ["live-2026.27-v2", "live-2026.27-v1"]`; `paramsHash`
  and `injury` from `V2M_MODEL`; `records` keyed by v2m, v2 and v1 (v2m's and v2's from their final seals,
  v1's as ever); `record` is v2m's; `seals` include v2m's rows. v2's and v1's records are exactly what they
  would be without v2m's rows (each is per version), and v2's rows, revision table and record are never
  restated.
- **v2m's sealing.** Unchanged: its own guard, its own rows, from `V2M_FIRST_ET_DATE` (2026-12-12). Its record
  therefore includes the seals it wrote as a shadow from Dec 12 to the publish date. From the date a failure
  inside the guard fails the run before anything is written, as a v2 failure always has; before, it stays a
  shadow's failure (`shadowV2mProblem`). The shadow file `shadow-v2m.json` is kept, with Stage B's progress
  and reading, and its label becomes `PUBLISHED_V2M_LABEL`; the watchdog key stays `shadow-v2m-unsealed-*`.
- **The in-testing line ends** on the date: the index carries no `inTestingModel` or `inTesting`, and the
  published impact and expected minutes are v2m's.
- **Site files.** The day and month files carry v2m's rows once `state.json` names v2m (all of them, from its
  first seal); v4's and v5's stay out. A game shows v2m's seal, else v2's own choice (final, else morning),
  else v1's (`displayedSeal`, through `referenceModelVersions` in order).
- **Site.** `/record` leads with v2m's record (labelled small-sample below 500 games), then v2's with its
  revision breakdown, then v1's; Stage B's progress (and later its reading) moves to a section of its own;
  the in-testing section for v2m goes. `/how-it-works` gains "Expected minutes: what changed" (`#minutes`),
  dated, and drops the in-testing section; `IMPACT_LABEL` is unchanged. The footer and team pages name v2m as
  published and v2 and v1 as references. `record.csv` lists v2m, v2 and v1.
- **Checks.** `verify:live` takes the published model from the state's slate: the state's version, hash,
  injury tables, records and references; the index's expected minutes and impact recomputed with v2m's
  engine; no in-testing fields once published; v2m's rows in the published rows. `verify:ledger` is
  unchanged.

### Policy revision 4 on the published model (2026-12-14, appended before the publish date)

PR B brought up to date with main (v2 policy revision 4, PRs #52 to #54: `src/lib/season/absence-adjustments.ts`).
Nothing above is changed, and none of the 31 hashed files is touched.

- **From the publish date, v2m's published season odds, the state's absences, projections and team injury lists
  take revision 4's adjustment**, exactly as v2's do before it: v2m's own current absences (`currentAbsences`
  from `injury-model-v2m.ts`, valued with v2m's `lostValue` and v2m's injury and survival parameters, carried by
  the published engine in `src/lib/season/published-model.ts`) pass through `adjustAbsences`, with `listings`
  built by `latestListings` over every stored morning and final report point of the season plus the report in
  use, exactly as for v2. A player whose latest report listing since his last box score is another team's is no
  longer charged to his old team (moved players), and a player on `NOT_EXPECTED_BACK` whom his team has as an
  absence is charged for every remaining game (pending regular-season games plus `MAX_POSTSEASON_GAMES`) and
  labelled in the state's absences and his team's injury list. One adjusted list feeds the season simulation,
  the state, the projections and the team injury lists.
- **Seals are unchanged**, v2's and v2m's: a seal never reads the adjusted list. v2m's rows carry no
  `policyRevision` ("revision 4" is v2's revision number).
- **The spread.** v2m's `simulationAbsences` and `pendingRegularGames` are v2's code (no v2m block inside them)
  and read only the absence rows, so `seasonAvailabilityFrom` spreads either model's list. With nothing to apply,
  the adjusted path equals each engine's own `seasonAvailability` (tested for both).
- **Before the date** the job's absences path is main's call for call (`V2_ENGINE.currentAbsences` is
  `injury-model.ts`'s `currentAbsences`, with the same frozen `INJURY_PARAMS` and `INJURY_SURVIVAL` objects), and
  the job's output on pinned inputs is byte for byte main's (PR B's body, "Update 2026-12-14").
- **Checks.** `verify:live` runs revision 4 on the engine of the model the state's slate publishes
  (`checkEngineAbsenceAdjustment`), beside the existing checks of the published state and team lists against the
  list. Tests: `tests/v2m-publish-absences.test.ts`.
