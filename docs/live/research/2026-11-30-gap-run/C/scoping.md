# Protocol C, step C0: scoping a second forecast from the 548 score

Written 2026-11-30 by the research agent, before any forecast or accuracy number for C was computed.
Nothing below was computed on data: no built game was opened, no rating, margin or Brier was produced.
Sources read (excerpts): on main's head (`/Users/bilguutei/dev/548-v5-shadow`, 7b4aa3e0)
`src/lib/score/{book,box-model,on-court,params}.ts`, `docs/score/{plan,registration,registration-stage2}.md`,
`src/lib/season/{roster-state,params-v4}.ts`, `docs/live/registration-v4.md` (M1 to M3),
`docs/live/registration-v5.md` (observation 3, data table), `docs/live/research/README.md`; in the
residual study's folder `gen-games.ts`, the `log-*.txt` run times and the header of `games.csv`; in
`/Users/bilguutei/dev/548-score/scripts/score/` the loader constants and `withoutStrayTeams`.
The v4 and score engine files in `548-research`, `548-score` and main have identical SHA-256 (checked).

## Q1. Ratings as of a past date, from earlier games only

**Yes, and the engine already does it.** Two entry points, both pure and both date-bounded:

- **Stage 1 (box value).** `walkDates(games, seasons, coefficients, params, visit)` in `book.ts` (on top
  of `walkPieces`) walks each season ET date by ET date. Before a date's games are added, `visit` gets a
  lookup `valueOf(athleteId)` built from (a) full-season pieces of completed earlier seasons
  (`pastPieces`, which skips `pieceSeason >= season`) and (b) the current season's piece to date
  (`seasonPieceRatings(totals)` on totals holding only earlier dates, with team rates and the
  opponent-adjusted net to date, `adjustedNetRatings`). Values combine by `combinePieces`:
  `(Σ w_p rating_p + k r) / (Σ w_p + k)`, `w_p = possessions × φ^age`, frozen φ 0.25, k 250, r −7
  (`SCORE_BOOK`). `valueOf` returns null for a player with no piece. `playerValuesOnDate(games, season,
  before, …)` gives the same thing for one date. **Every ET date**, not checkpoints.
- **Stage 2 (box value + on-court δ).** `walkOnCourt(games, …)` in `on-court.ts`, with the frozen λ 16000,
  ρ 1 (`SCORE_ON_COURT`). Its `visitor.date` event gives, per ET date before that date's games enter,
  `boxOf(id)` (the Stage 1 value from earlier games, null without a piece) and `deltaOf(setting, id)`
  (δ from the latest checkpoint on or before the date, else ρ δ_prev). δ is re-solved **every 21 days**
  from the season's first game date (`checkpointDates`, `SCORE_CHECKPOINT_DAYS`); a checkpoint on D uses
  games before D. The rating on a date = box value (daily) + δ (held from the last checkpoint). This is
  exactly the registered "rating shown on a date" (`registration-stage2.md`, "Shown and tested ratings").

**Cost (estimated, not timed).** Stage 1: per date one `seasonPieceRatings` over about 500 pieces plus an
SRS fixed-point over 30 teams, about 165 dates a season, 14 seasons (2010-11 walked as history through
2023-24): seconds to a couple of minutes. Stage 2 adds one Cholesky factorisation of a
600-to-700-player system per checkpoint (about 9 a season): a few minutes more; `fit-stage2.ts` ran a
whole λ×ρ grid on the same walk. Memory: the 14 built-game files are 24 MB gzipped with stints.

**Constraint.** `buildRatingHistory` and `walkOnCourt` build pieces for **every season in their input**.
To respect the closed seasons the input must be loaded only for ending years 2011 to 2024
(`loadScoreGames(season)` per year; never 2025 or 2026), with the registered fits' `withoutStrayTeams`
applied per season (it drops one stray 2015-16 game).

## Q2. Which development seasons fitted the score's frozen parameters

All frozen score constants come from the training era **2010-11 to 2019-20** (`registration.md`, "Data and
split"; `fit-score.ts` and `fit-stage2.ts` refuse later seasons in code):

| Constant | Fitted on | Note |
|---|---|---|
| β, the eleven box coefficients (`SCORE_BETA`) | all training stints 2010-11 to 2019-20 (lineup regression; a stint's own game left out of the rates, but every stint's margin is a response) | also used by v4 (`V4_BOX_COEFFICIENTS`, same values) |
| Book φ, k, r | leave-one-season-out RMSE of **game margins predicted from pregame values**, games of 2011-12 to 2019-20 (actual minutes shares) | this is close to S's own task: in-sample tuning for those seasons |
| Stage 2 λ, ρ | forward stint loss, seasons 2011-12 to 2019-20 | |

So among the development seasons: **2015-16 to 2019-20 are inside** the fit (in-sample for the weights);
**2020-21 to 2023-24 are outside**. Of C1's held-out seasons, **2018-19 and 2019-20 are in-sample, 2020-21 to
2023-24 out**. Disclosure: 2020-21 to 2023-24 are the score's test seasons, already read for the Stage 1 and
Stage 2 tests, including a game-level check with actual minutes (MAE reported, nothing tuned); nothing in S
was chosen on them. The team and game lines in the fit files are not used by S.

## Q3. What v4 and v5 already use of the same information

- **v4 observation 2 is the score's box value in Kalman form.** Per player-game (minutes ≥ 5):
  `Σ_k β_k (x_pk − x̄_Tk) = θ_p − Σ_q (w_q/5) θ_q + noise`, with x per 100 on-court possessions computed as
  in Stage 1 and β the Stage 1 coefficients (`roster-state.ts` header; `params-v4.ts`). **v4 observation 1**,
  the game margin on Σ w θ, carries the same team-quality information the score puts in `adj_t / 5`.
- **v5 observation 3** adds each player's on/off plus-minus per game (`registration-v5.md`): a per-game,
  coarse cousin of Stage 2's δ (which is a stint-level ridge shrunk toward the box value). v4, the C1
  baseline, has no on-court input.
- **What differs in the score, therefore:** (i) Stage 2's stint-level lineup information (absent from v4);
  (ii) the estimator: season-block averages with opponent-adjusted possession net (SRS), uncapped margins,
  equal weight within a season and a 0.25 per-season decay, shrinkage to −7 by 250 possessions, against
  v4's Gaussian filter with daily drift, a team residual c_T, capped margins and ρP carry-over;
  (iii) per-possession, opponent-adjusted team credit. The box information and the team information are
  the same data as v4's. **Honest expectation, stated before any number:** a Stage 1-only S is a different
  estimator of largely v4's information, much as v1 was; S's disagreement with v4 may be small and
  mostly noise. Stage 2 is the one input v4 truly lacks.
- RAPTOR differed from v4 in data (tracking, on/off, multi-year RAPM priors) **and in playing time**
  (FiveThirtyEight's hand-maintained depth charts carried injury and rotation news). An S that takes
  v4's minutes cannot reproduce the playing-time part of RAPTOR's gain (the register's "telling v4 who
  plays" finding puts lineup knowledge at about a third of the market's lead).

## Q4. A pregame margin from the ratings

`T_side = Σ_i w_i v_i`, the minutes-weighted sum over the players expected to play, with weights summing to 5
(so a side of average players is 0 and an intact team's T is close to its opponent-adjusted net per 100 to
date, because each piece's rating contains `adj_t / 5`). `Δ = T_home − T_away`.

**Expected minutes, without the game itself.** Three sources were considered:

1. **v4's own pregame weights (recommended).** `forecastGame` returns `V4Forecast.home` / `.away`: every
   player's expected weight (key `p:<athleteId>`), at expected presence for uncertain players, rescaled to
   sum 5, from the state after the previous ET date (M2: decayed running average of minutes in games played,
   times presence; presence 1 − P(out | status) on report rows; halving per game missed while unlisted;
   team of last appearance; 12 minutes for a player with no minutes; opening rosters from the first five
   games, membership only). The residual study's `gen-games.ts` already holds `row.forecast` in its
   `onForecast` callback; a copy that also writes `f.home` and `f.away` gives the weights for every one of
   the 10,749 games, with the exact v4 inputs that reproduce 0.212104. Using them means **S differs from v4
   only in the player ratings**, which is the question.
2. The score's own: production's Game Score book minutes (`comparatorExpectedMinutes` in `book.ts`). No
   report input, and S would then differ from v4 in two ways at once. Not recommended.
3. **Actual minutes in the game** (what Stage 1's game-level check used): a leak. Excluded.

**Absences.** With source 1, absences enter exactly as v4 prices them: on the report seasons (2021-22 to
2023-24, `REPORT_SEASONS` 2022 to 2024) through the final report point's status rows (status tables as the
registered harness has them: before-origin, and leave-one-season-out for the scored report season); on
2015-16 to 2020-21 (no reports) only through presence (halving per game missed while unlisted), so a player
newly out still counts as expected in the first game he misses. S inherits this; it cannot help on
absences and is not meant to.

**IDs.** games.csv `id` is the ESPN game ID and the score's `gameId` is too; v4's player keys and the
score's athlete IDs are both ESPN athlete IDs (v5's plus-minus files join the score's raw store to v4's
lines on them with 0 mismatching games). C1 should still count v4 weight keys that have no score value
before computing anything else.

## Q5. Recommended construction (every choice)

**Construction B (recommended): Stage 2 rating on the date.**

1. Data: built games for ending years 2011 to 2024 only, `withoutStrayTeams` per season, loaded from
   `/Users/bilguutei/dev/548-score/data/historical/raw/score/games/`. Read-only.
2. Ratings: one `walkOnCourt` pass from 2010-11 through 2023-24 with the frozen β, book and (λ 16000, ρ 1).
   For a game on ET date D: `v_i = boxOf(i) + deltaOf(0, i)` from the `date` event of D (games before D only;
   δ from the last checkpoint before or on D, solved on earlier games). A player with no box value takes
   −7 (the book's r and Stage 2's on-court replacement; Stage 1's fitted unknown-share term, −26.35 ÷ 3.99 ≈
   −6.6 per unit share, agrees) plus his δ (0 or carried).
3. Weights: v4's `f.home` / `f.away` for that game, from a copy of `gen-games.ts` run as registered
   (origin parameters from `docs/live/v4-fit.json`, status maps as in the harness).
4. Margin: `Δ = Σ_home w v − Σ_away w v`. No back-to-back, rest or other offsets (S is ratings plus home
   court only).
5. Probability: `p_S = Φ(a·[not neutral] + b·Δ)`, a and b by maximum-likelihood probit on games of seasons
   before S's season, expanding from 2015-16 (2018-19 fitted on 2015-16 to 2017-18; 2023-24 on 2015-16 to
   2022-23). Equivalent to a home term a/b and a spread 1/b. Earlier seasons are not used for the fit
   (development seasons only).
6. Undefined S: a game where either side's weights are v4's pseudo-player (no members), or where a side
   has no player with a score value, gets no S. It is left out of S's fit; in a held-out season its S is
   set to v4 (so B50 = BW = v4 there), counted and reported. This rule is fixed now.
7. Arms as the protocol fixes them: S, B50 = Φ(0.5 Φ⁻¹(p_v4) + 0.5 Φ⁻¹(p_S)), BW forward-chained.
   S is a plug-in at expected presence; v4's probability stays its own mixture.

**Construction A (alternative): Stage 1 only.** Identical, with `v_i` the box value alone (`walkDates` or
`boxOf`). Simpler, fewer tuned constants (no λ, ρ), every date exact. Its information is almost all inside
v4 already (Q3), so it is the more likely null. I would pick **B**: it is the score's full registered
rating, its extra part (stint lineups) is the one input v4 lacks, and it is what RAPTOR resembles most
(box plus on-court). Its costs: δ is small (SD about 0.75 against 2.6 for the box part on the training
era), so B may be close to A anyway; λ, ρ are in-sample for 2018-19 and 2019-20; and two Stage 2
training seasons (2017-18, 2019-20) were slightly worse with δ. The lead chooses; only one is run.

**Cost for 2015-16 to 2023-24.** v4 replay with weight capture: about 50 to 141 s per season by the
residual study's logs (2016-17: 54 s; 2023-24: 141 s), about 15 minutes serial for nine seasons (the
harness replays from 2010-11 per origin; seasons can run as separate processes). Score walk: a few minutes.
Probit fits, blends and 10,000-draw date bootstraps on 7,059 games: minutes. Under an hour of wall time,
no fetching. Reproduction of 0.212104 comes from the same capture run (the probabilities it writes must
equal games.csv to six decimals before anything else is read).

## Where the future could leak in, and how the construction avoids it

| Leak | Avoided by |
|---|---|
| Ratings from a book fitted through the season's end (`endOfSeasonValues`, the end-of-season δ, team/game lines) | Only `date` events of the walk: box values and δ from games before D. No end-of-season object is read for the current season |
| Same-day results | Walk events fire before the date's games are added; v4's weights are from the state after the previous ET date. Both price a whole ET date first |
| Current-season team strength (`adj_t`) from later games | SRS is recomputed each date from totals to date |
| Minutes from the game itself | v4's pregame expected weights only; actual minutes never enter S |
| Closed seasons via piece history or the walk | Input loaded for ending years 2011 to 2024 only; the walk is never fed 2025 or 2026 |
| Frozen score constants fitted on 2010-11 to 2019-20 | Not avoidable: disclosed; 2018-19 and 2019-20 of the held-out six are in-sample for β, book and λ, ρ (β is in-sample for v4 too) |
| S's spread and home term | Forward chaining on earlier seasons only |
| Opening rosters (who is on a team, from its first five games) | Inherited from v4's registered harness, disclosed there; membership only, no results |
| Report status tables leave-one-season-out for the scored report season | Inherited from v4's registered harness unchanged; S introduces nothing new |
| `withoutStrayTeams` counts a season's built games | Data availability, not results; same as the registered fits; one game |
| Checkpoint dates use the season's last scheduled date | Schedule, not results |

## Risks, before any number

- **Chicago and New Orleans, 2012-13 to 2017-18:** no built games (ESPN box scores are zeros), so their
  players have no pieces from those seasons. In S's fit seasons 2015-16 to 2017-18 those teams' games get
  S from stale or −7 values; rule 6 removes only sides with no valued player, so those games enter S's fit
  badly rated unless excluded. **Recommended addition to rule 6, fixed now:** S's fit excludes every
  2015-16 to 2017-18 game involving Chicago or New Orleans. In held-out 2018-19 their players start near
  −7 for about the first two weeks until the current piece takes over (k = 250 possessions is about four
  games). v4 has the same blindness there (no lines, pseudo-players), so this weakens S rather than
  biasing the comparison.
- **In-sample seasons inside the decision rule:** 2 of the 6 held-out seasons fitted S's weights, and the
  book was tuned on predicting those very games' margins. If the lead wants it, a reading on 2020-21 to
  2023-24 alone could be declared now, as a reported split (it would be a new endpoint, so it is the lead's
  call, not mine).
- **Likely small signal:** S shares v4's box and team information and v4's minutes; the RAPTOR correlation
  endpoint will tell whether S carries any of what RAPTOR carried.
- **Lineup coverage:** 43% of 2015-16 games have stints, so δ is thin entering 2016-17.
