# Expected minutes: Fable's decisions (2026-12-08)

Binding for the builder. Where this file and `brief.md` differ, this file wins. Nothing here has been run on the development seasons (2021-22 to 2023-24) or scored on the closed seasons (2024-25, 2025-26). What I did look at is listed in section 7, and the registration must carry it.

## 0. The decision in one paragraph

A new registered candidate, **`live-2026.27-v2m`**: v2 exactly, except for how a player's expected minutes are computed. Three changes, all fixed in advance and none fitted:

- the half-life goes from 3 games to 5;
- blowouts count less, on a sliding scale by final margin;
- a short game followed by a listed absence (an injury exit) is not counted at all.

Production per minute, beta, the status table, the survival table and every v1 parameter stay frozen. v2 itself does not change and keeps sealing all season. v2m must pass a registered "not worse than v2" check on the development seasons before anything is wired. If it passes it seals beside v2 from the day it merges, and whether it becomes the published model (which is what moves the "548 impact" the site shows) is the owner's one decision at the end. I recommend publishing.

I did not choose the 10-game half-life the owner's wording points toward. Section 1.5 says why.

## 1. The estimator

### 1.1 Definition

Each player keeps, beside v2's production track (unchanged), three numbers and one slot: `roleMinutes`, `roleWeight`, `roleGames`, and `held` (at most one game waiting to be judged).

Expected minutes = `roleMinutes / roleWeight` (0 if `roleWeight` is 0). A held game is not in it.

`lostValue_m = max(0, (perMinute − gRep) × expectedMinutes)`, with `perMinute` exactly v2's `(score + k·gRep) / (minutes + k)`.

**Counting a game** with minutes `x` and weight `w`:

```
d = 0.5^(1/5)
roleMinutes = roleMinutes·d + w·x
roleWeight  = roleWeight·d  + w
roleGames  += 1
```

The decay is one full step per game counted, whatever the weight. (Decaying by `d^w` was tried on the live season and rejected: a bench player who now appears only in blowouts never updates. See section 7.)

**Blowout weight** of a game, from its final margin `D = |homeScore − awayScore|` (actual score, overtime included), the same for every player on both teams:

| D | weight |
|---|---|
| 15 or less | 1 |
| 16 to 24 | 1 − 0.08 × (D − 15) |
| 25 or more | 0.2 |

So a 20-point game counts 0.6 and a 51-point game 0.2.

**Order of work when a team's game with a stored box score is recorded** (inside the replay's existing end-of-day update, home side then away side, as v2 does). `P` is that game's final-point report, the one v2's replay already passes to `rememberGame`.

1. **Judge held games of players who did not appear.** For every player whose `held.teamId` is this team and who has no line in this box score:
   - it is an **injury exit**, and the held game is discarded for good, if `P` exists, the team is not in `P.notSubmitted`, and `P.rows` has a row for this athlete and this team whose reason, lower-cased, contains neither `g league` nor `coach`. Any status counts.
   - otherwise (no report, team unfiled, not listed, name unresolved, or an excluded reason) the held game is counted at its stored weight.
   - Either way `held` is cleared.
2. **For each line** `(athlete, minutes, gameScore)`:
   1. update the production track exactly as v2 does (every game, always, including one that ends up discarded);
   2. if he has a held game (from any team), count it at its stored weight and clear it;
   3. `m0` = his expected minutes now. The game is **short** if `roleGames ≥ 3` and `m0 ≥ 20` and `minutes < 0.70 × m0`;
   4. if short, put it in `held` as `{teamId, minutes, weight}`; otherwise count it at the game's blowout weight.

Held games survive a season roll and a trade and are judged by the same two steps (his next appearance anywhere, or his held team's next recorded game without him, whichever the replay reaches first). A game without a box score for either side judges nothing, as in v2.

### 1.2 What each rule does

| Case | What happens |
|---|---|
| Leaves hurt after 6 minutes, listed Out for the next game (Curry, Nov 11) | Held, then discarded. Never counted. |
| Plays 21 minutes in a 51-point win (Curry, Nov 9) | Held (short), counted when he plays next, at weight 0.2 |
| Eased back at 16 minutes, then sits the next night listed for injury management (Haliburton, Dec 1) | Held, then discarded |
| Eased back at 24 minutes and plays the next game | Counted like any game. There is no return-game rule: at a 5-game half-life one game moves the estimate by about 13% of the gap, and a real restriction that lasts is real information |
| Ejection, foul trouble, a tweak, then plays the next game | Counted in full one game late |
| Benched: 30 minutes becomes 12 and stays there | Each game is held one game, then counted. After 8 such games the estimate is under 20 |
| Out of the rotation: garbage minutes and unlisted DNPs | Counted (a DNP with no report row is not an exit) |
| G League assignment after a short game | Counted (excluded reason) |

### 1.3 Point in time

The estimator reads only box scores of finished games, their final margins, and the final-point report of a finished game. The report for the missed game was public before that game tipped, and it is consumed only when that game's box score is recorded. Between a short game and its judgment the game is simply left out. That is the right default: a player's value is only ever used when he is listed or absent, and that is when the exit reading is most likely true.

### 1.4 What does not change

- **Production per minute**: `lG` 1000, `k` 1000, `gRep` 0.2. Not changed, and no garbage-time rule. Reasons: it is already a per-minute rate, so sitting in a blowout does not lower it; the compact box scores cannot separate garbage time; a star's blowout minutes are mostly played before garbage time; and changing two things at once would make the check unreadable.
- **beta 0.4, the status table, the survival table, class stems, name resolution, every v1 parameter, sigma, the simulator's uncertainty scale.** Nothing is refitted. No grid, no data.
- **No floor and no cap.** "At least his season median" was considered and rejected: it breaks for real role cuts, and the three rules already remove what it was meant to guard against.
- No overtime adjustment, no reset on a trade.

### 1.5 Why 5 and not 10

The owner's complaint was that three games (6, 21, 31) decided the number. The two filters remove the first two of those directly. After that, a longer window buys nothing I can measure and costs responsiveness:

- On the live season, with the filters on, the average error in predicting a regular's minutes in his next competitive game is 3.96 (half-life 3), 3.98 (5), 4.02 (7), 4.07 (10). v2 today is 4.06. On no column was a longer window better by more than 0.01.
- At a half-life of 10 a player whose role changed lags badly. Isaiah Joe has played about 31 minutes for seven games; a 10-game half-life says 21.8, a 5-game one 25.2, v2 28.2.
- v2's own fit says the same: log loss 0.616843 at 3, 0.616925 at 5, 0.617084 at 10.

Five is the smallest move that answers the sample-size complaint (the last three games carry about a third of the weight instead of half) at a cost that is inside the noise. Curry's number does not depend on it: 31.1 at 3, 30.9 at 5, 30.9 at 10.

### 1.6 Constants (frozen in `src/lib/season/params-v2m.ts`, pinned by a test to the registration)

| Name | Value |
|---|---|
| `V2M_MODEL_VERSION` | `live-2026.27-v2m` |
| half-life, games counted | 5 |
| full-weight margin / floor margin / floor weight | 15 / 25 / 0.2 |
| short share / minimum expected minutes / minimum games counted | 0.70 / 20 / 3 |
| excluded reason stems | `g league`, `coach` |
| `V2M_FIRST_ET_DATE` | first ET date after PR A merges; moved by a commit if the merge slips |

## 2. Scope and naming

- **A new version, not a policy revision and not a replacement of v2.** `docs/live/registration.md` says any parameter change needs a new version with its own record, and `lM` is a registered fitted parameter. There is a second, decisive reason: v2c's reading (PR #48) and v4's and v5's Stage B are all defined on v2's sealed rows. Changing v2 mid-season would change a registered comparator under three open readings. So **v2's engine, parameters, rows, record and revision table are untouched, and v2 seals through the end of the season whatever happens to v2m.** No revision 4 is appended.
- **v4 and v5 do not change.** Their minutes model is part of registered fits with Stage B pending. A blowout or exit rule for `minutes-v4.ts` would be a new registration and is not in this run.
- **v1, the 548 score and the Top 20 page do not change.** `src/lib/score/book.ts` imports `recordPlayerGame` from `injury-model.ts`, so that file must not be edited at all.
- **"548 impact" stays the published model's number, always.** It does not change ahead of the model. A page that shows one impact for Curry and charges another on the injury list would be wrong on its face, and `AGENTS.md` forbids it.
  - While v2m is a shadow (PR A): the player page gains one labelled line under 548 impact, "In testing (v2m): expected minutes 30.9, impact 3.29", and shows the published model's expected minutes beside the published impact. Tables, rankings, the injury list and game pages keep v2's numbers.
  - When v2m is published (PR B): impact, expected minutes, driver points, projections and season odds are all v2m's, and the in-testing line goes away.
- **Publication is the owner's decision**, asked once at the end. It is not automatic on a pass.

## 3. Evaluation

Nothing below is run until the registration that states it is pushed to GitHub.

### 3.1 The development check (run once, fresh clone of the registered head)

Script `scripts/live/evaluate-v2m.ts`, writing `docs/live/evaluation-v2m-stage-a.json`; refuses to run if the file exists; exits non-zero on failure; output committed unchanged, pass or fail. Data only through `scripts/live/v4/dev-data.ts` and `references.ts`, which refuse the closed seasons.

**Arms.** v2 is `v2FinalRows()` as it stands. v2m is the same function with the engine swapped and nothing else: same games, base state, status table, availability and qualifying rule. Endpoint: home-win probability at the final point on v2's 3,690 qualifying regular-season games of 2021-22 to 2023-24, with 2020-21 as warm-up. Differences are v2m minus v2, so negative is better.

**Blocking reproductions, before any v2m number is formed:**

- R1. v2: 3,690 games, Brier 0.213927, log loss 0.616843.
- R2. The v2m engine with its rules switched off (half-life 3, every weight 1, short share 0) returns v2's 3,690 probabilities, maximum absolute difference at most 1e-12.

**Gates (all hard):**

| Gate | Rule |
|---|---|
| M1 | Pooled paired Brier difference ≤ +0.00025, and the upper end of its 95% interval ≤ +0.00050. Interval: `pairedDateBootstrap`, 10,000 draws over whole ET dates, seed `"20261208"` |
| M2 | Pooled log-loss difference ≤ +0.00060 |
| M3 | Brier difference ≤ +0.00075 in each of the three seasons |
| M4 | v2m's calibration slope (`calibrationFit`) not lower than v2's by more than 0.02 |
| M5 | Season level, bug check. 2021-22 to 2023-24 pooled, at Dec 1, Feb 1 and Apr 1, 4,000 iterations, both arms through one new harness (each arm's own replay, `currentAbsences`, `simulationAbsences`, the frozen survival table). At every checkpoint: make-playoffs Brier ≤ v2 + 0.003 and win RMSE ≤ v2 + 0.15 |
| M6 | The v2m tests and the existing injury tests green at the gate's commit |

Where the margins come from, to be printed in the registration: the injury term is worth 0.0053 Brier and 0.0123 log loss on these games, so M1 and M2 allow about 5% of it at the point and 10% at the interval's end. They were set knowing `injury-fit.json`'s sensitivity (half-life 5 alone costs 0.00008 log loss).

**Words.** Pass is R1, R2 and M1 to M6 together, worded "not worse than v2 on the development seasons within the registered margins; v2's half-life was fitted on these games and v2m has no fitted parameter". Anything else is "failed". No sentence anywhere says v2m is more accurate than v2, v1, v4, v5 or the market.

### 3.2 Reported only (same run, no rule attached)

- **Star shortfall, both arms.** For each game, `mu_told` = the arm's plain expected margin − beta × (actual_home − actual_away), where `actual` is the sum the replay credits back (`TeamAbsences.actual`, values as they stood before the game). Residual = final margin (uncapped) − `mu_told`. Joint OLS of the residual on three terms, beta × (away − home) lost value of absentees with expected minutes ≥ 28, 20 to 28, and under 20, with HC1 standard errors, pooled and per season. Tiers are set by **v2's** expected minutes in both arms, so both regress on the same absences; a second table uses each arm's own tiers. A positive coefficient means the arm charges too little. Reported as two numbers with their errors; no claim.
- **Minutes accuracy, both arms.** For every player-game of 2021-22 to 2023-24 with at least 3 prior games: error of expected minutes against minutes played, for (a) every game and (b) games decided by under 15 after which he played his team's next game. Mean absolute error and bias, for v2-expected ≥ 12, ≥ 24 and ≥ 30.
- Counts: games held, discarded, counted after an unlisted absence, counted for lack of a report; the distribution of blowout weights.
- Mean |Δp|, the share of games with |Δp| > 0.01, per-season tables, the morning point, games with an absence gap of at least 2 points, games with a 28+ minute player listed.

### 3.3 After the check

- **Failed:** committed as a failure, entered in the research register, nothing wired, stop for the lead. No second variant is run on the development seasons in this run. The owner is told, and offered one thing only: a display-only "healthy-role minutes" on player pages, labelled as not used by the forecast.
- **Passed:** v2m is wired as a shadow (PR A). Publication is the owner's decision (PR B).

### 3.4 Stage B, the live reading (registered now, read once)

- **Games:** the first 500, in tip order, with a scored v2m seal and a scored v2 seal, ET dates from `V2M_FIRST_ET_DATE` through 2027-04-11, each on its own scoring order (final, else reissued, else morning). Open, abandoned and short-season cases, the frozen-prefix rule, the one-time archive and the correction rule are v2c's, word for word (`registration-v2c.md`, "The live readout").
- **Statistic:** D = mean (v2m Brier − v2 Brier), 95% interval over whole ET dates, 10,000 draws, seed `"20261208"`.
- **Words, read in this order:**
  - "worse than v2": the interval lies wholly above zero. The lead then recommends to the owner that v2 be the published model (if v2m is published) or that v2m stop (if a shadow).
  - "not worse than v2 over 500 games": otherwise, and D ≤ +0.0010.
  - "not settled": otherwise.
- The registration says plainly that the two models differ by too little for 500 games to separate. The reading is a guard against a mistake, not a test of an improvement.
- The reading is the same whether v2m is a shadow or published.

## 4. Ship path and stops

Worktree from `origin/main` by SHA (7b4aa3e0 or later; local `main` is stale). Never the Desktop checkout. Job scripts only in a throwaway clone.

### Phase 1: engine, check script, registration (no gate)

Files:

- `src/lib/season/injury-model-v2m.ts`: `injury-model.ts` byte for byte except marked blocks (the track type, recording a game, `lostValue`, `rememberGame` receiving the margin and the report point). A test asserts the identity outside the marks, as `roster-state-v5.test.ts` does. It keeps v2's `gameMinutes` and `gameWeight` too, so both estimates can be read from one book.
- `src/lib/season/params-v2m.ts`, and a rules-off parameter set for R2 and smoke runs.
- `scripts/live/evaluate-v2m.ts`. Smoke mode substitutes the rules-off parameters, writes outside `docs/`, and is the only way the script may run before the freeze. **No v2m forecast with the rules on may be computed on any development game before the registered run, by any script, for any reason.**
- Tests (`tests/injury-model-v2m.test.ts`, `tests/v2m-params.test.ts`, an isolation test):
  - every row of the table in 1.2;
  - blowout weight in [0.2, 1], non-increasing, 1 at 15 and 0.2 at 25;
  - a held game changes nothing until judged;
  - rules off reproduces v2's `lostValue` and replay on a synthetic season;
  - `lostValue_m` ≥ 0 and 0 for an unknown player;
  - v2's three injury invariants hold for v2m (more absence lowers the chance, a replacement-level absence changes nothing, equal teams with equal absences stay even);
  - the v2m gate code cannot reach a closed season.
- `docs/live/registration-v2m.md` in the pattern of `registration-v2c.md`: disclosure first (section 7 below, in full), the estimator (section 1), scope (2), the check (3), Stage B (3.4), file hashes.
- `docs/live/research/2026-12-08-minutes/`: `brief.md`, this file, and `fable-reference/` copied unchanged, hashed in the registration.

Allowed before the freeze: unit tests on synthetic data; R1 and R2 in smoke mode (they reproduce v2); and a live-season check of the new engine against the reference numbers in section 7 (live season only, expected minutes and impact, no forecast scored).

**Stop 1.** Everything committed locally, nothing pushed, gate not run. The lead reviews the registration, the marked blocks and the gate script, and recomputes Curry and Haliburton from the builder's engine. One capped Astra review is worth spending here and nowhere else: the registration, the gate script and the marked blocks, with the question "can any of this read the future or a closed season, and is every gate computable as written". Then the push is the freeze.

### Phase 2: the gate

Once, in a fresh clone of the frozen head, on the lead's go. Result committed unchanged.

**Stop 2.** The lead reads the result and recomputes M1's point value from the per-game output. Failed: section 3.3. Passed: go for Phase 3.

### Phase 3: PR A, shadow wiring and the in-testing line

- v2m seals morning, reissued and final rows beside v2, v1, v4 and v5 from `V2M_FIRST_ET_DATE`, by v2's rules as they stand today (v2's revisions 1 to 3 are v2m's base policy, as v3's D8 put it). Its rows store no `policyRevision`. Records, misses and the 500-game small-sample label are per version and start at zero.
- `verify-ledger` rejects a v2m seal before `V2M_FIRST_ET_DATE` and a v2m row with a `policyRevision`. The watchdog's missing-seal check covers v2m.
- Player files gain additive optional fields for v2m's expected minutes and impact and for the published model's expected minutes; the site reads files with and without them. `verify:live` recomputes them and runs the v2m invariants on a synthetic season (`scripts/verify/live-checks.ts`).
- `/record` gets an "In testing" section for v2m in the pattern of v4's: running numbers labelled as not a reading, no comparison drawn, no word.
- `/how-it-works`: a short "In testing: expected minutes" entry in plain words (the three rules, why, that it changes no published number). `docs/claims-ledger.md`: what may be said of v2m (a registered candidate that passed a not-worse check; nothing about accuracy). `AGENTS.md`: v2m in the live rules and the frozen-files list. Research register: one appended entry (protocol, every form looked at in section 7, the gate result).
- **Proof that nothing published moved:** on a copy of `live-data` with every network input pinned, `main` and the branch write byte-identical v1, v2, v4 and v5 ledger rows, `state.json` and `projections.json` at a morning run and a final-seal run. One `dry_run=true` dispatch from the branch passes, and its run time is recorded against `main`'s.

**Stop 3.** PR A open, CI green, the proof attached. The lead reviews.

### Phase 4: PR B, publication (stacked on A; built unless the owner has said "shadow first")

- One constant, `V2M_PUBLISH_ET_DATE`. Before it the job's output is byte-identical to PR A's; from it v2m is the published model: `state.json`, projections, team injury lists, impact and expected minutes, season odds.
- v2 keeps sealing every row it seals today and becomes a reference beside v1: `referenceModelVersion` stays v1, with an additive `referenceModelVersions: [v2, v1]`. `/record` leads with v2m's record (small-sample label) and keeps v2's, with its revision breakdown, and v1's.
- The builder lists every use of `LIVE_MODEL_VERSION` and `REFERENCE_MODEL_VERSION` in the PR body and says what each does after the switch. v2c's record, v4's and v5's sections and `policy-revisions.ts` must keep naming v2 by literal.
- `/how-it-works` describes the new rule as the model's, with a dated "what changed" note. `IMPACT_LABEL` is unchanged.
- Same pinned-input proof for the day before the publish date, and a rendered check of `/`, `/record`, `/injuries`, a player page and `/odds` on the publish date in WebKit and Firefox as well as Chromium.
- B merges no sooner than two full slates after A, with v2m's shadow seals present on both and every other version's rows as expected.

**Stop 4.** PR B open, CI green.

### The owner is asked once, at the end

With both PRs green: "The check passed [numbers]. Merge A only (v2m runs in testing; the site's numbers stay v2's until you decide, with a reading at 500 games, about late February), or A and then B (the site's forecast and 548 impact use the new minutes from [date]; the headline record restarts at zero under the name v2m and v2's record stays on the page beside it)?" Merges outside the seal windows.

## 5. Interactions

- **v2c (PR #48).** Unaffected in substance: it is a function of v2's sealed rows, and v2 keeps sealing unchanged. It should merge first if the owner agrees, because both branches append to `docs/live/research/README.md` and edit `/record`; otherwise the lead resolves that conflict at merge. If v2m is published, a calibrated v2m would be a new candidate with its own registration. Not in this run.
- **Porziņģis "not expected back".** Independent. v2m uses v2's survival table and `currentAbsences` unchanged, and the proposal is not folded in. One thing to know: under v2m a long-absent player's value is fixed at his healthy-role minutes with his exit game left out, so his charge in the season odds is a little larger than under v2. That makes the open question slightly more consequential, not less.
- **Dec 7 stuck dispatch.** Not the builder's. But PR A adds a replay to every run, so the lead should have the outage answered (or at least the stuck run cancelled with the owner's word) before A merges.
- **Ledger and record.** v2m rows are new rows under their own version; append-only; never backfilled; nothing sealed before `V2M_FIRST_ET_DATE`. v2's record is never restated. No result under 500 scored games is shown without the small-sample label.
- **v4 publication decision (about February).** PR B's switch is written for v2m only. If v4 is later chosen, that is its own cutover.

## 6. For the owner, in plain words

You were right about Curry, and the cause was what you said. The model looked at too few games and treated the night he got hurt and a 51-point blowout as if they showed his normal role. The new rule does three things. A game he leaves early and then misses the next one for, on the injury report, is thrown out. A blowout counts less the bigger the margin, down to a fifth of a normal game. And the window is a little longer, five games' half-life instead of three. On today's data that puts Curry at about 31 expected minutes and about 9th in 548 impact (he is 22nd now), and Haliburton at about 32 minutes and 19th (from 32nd); most other starters move by a minute or less. I did not go to a ten-game window: once the two bad kinds of game are filtered, a longer window only makes the number slow to notice a real change in a player's role. Per-minute production was already unaffected by sitting, so it stays as it is. Because this changes a frozen part of the published model, it is a new version, v2m, and it first has to show on three past seasons that it does not forecast worse than v2. If it passes, you choose: let it run in testing beside v2, or make it the site's model, in which case the site's 548 impact moves and the headline record restarts under the new name with v2's record still shown. I recommend the second. The two models are too close for a few months of testing to tell apart, and the new minutes are plainly the more sensible ones.

## 7. What was looked at before this decision (the registration's disclosure)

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
