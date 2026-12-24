# Claims Ledger

Generated: 2026-08-01. This ledger gates all public copy, `README.md` included
(`tests/readme.test.ts`). A claim may appear on the site only in the category
listed here, with the required qualification attached at the point of use.
Sources: `docs/backtest/summary.json`,
`docs/backtest/significance.json`, `docs/backtest/research.json`,
`docs/backtest/availability.json`, `docs/backtest/input-audit.json`,
`docs/parameter-provenance.md`, and
`docs/point-in-time-implementation.md`.

## Data regimes (must be labeled at point of use)

| Regime | What it is | What it is not |
|---|---|---|
| 2026 final production state | Completed factual bracket (Knicks beat Spurs 4–1); terminal probabilities are accounting, not skill | Not a forecast track record |
| 2026 preserved scenario | Counterfactual reset using July roster assumptions | Not an issued Finals forecast |
| Frozen 2003–2025 reconstruction | The immutable pre-2026 record under `docs/backtest/frozen-2003-2025/` | Must never be regenerated |
| 2026 isolated holdout | Models fit only on 2003–2025; 85 games and 15 series scored separately | Not prospective candidate evidence: both challengers were registered after the postseason began |
| 1984–2026 reconstruction | Point-in-time forecasts built after the fact under leakage controls | Not contemporaneously issued predictions |
| 1987–2026 rolling origin | Models fitted only on prior seasons after a three-season initialization window | Temporally held out, but not a preregistered prospective track record |
| 2027+ prospective issuance | Immutable forecasts issued before a declared game start | No observations exist yet |
| Live model validation (2016-2022, 2023-2026) | Walk-forward reconstruction of regular-season games with frozen parameters; 2023-2026 informed the choice of model form | Not a prospective record |
| Live injury test (2024-25, 2025-26) | The registered, run-once test of the v2 injury adjustment against v1 on identical games; fitted on 2021-22 to 2023-24 | Not prospective: 2025-26 was seen when v1's form was chosen, and two seasons is thin |
| Live sealed ledger (2026-27 on) | Forecasts sealed before tip and scored afterward, per model version | The only prospective record; small-sample below 500 scored games |

## Supported (may be stated plainly)

1. The rating-only baseline displayed by the product scored **Brier 0.1855**
   on 645 reconstructed 1984–2026 playoff series. The baseline/overlay boundary
   was defined after historical results existed, so this is descriptive, not
   prospective evidence.
2. That baseline conclusively outperforms the naive baselines—coin flip
   (difference −0.064520), directional home-team (−0.018589), and directional
   higher-seed (−0.017950)—with paired 95% bootstrap intervals excluding zero
   under both series and season resampling.
3. The rating-only baseline conclusively trails the simple rating baselines:
   SRS-only by +0.011750 Brier and net-rating-only by +0.010242. Both paired
   season-clustered intervals are entirely above zero; the retirement gate fires.
4. The published Brier validates only the rating-only baseline. Player impact,
   projected minutes, injury status, and manual adjustment form a separate
   scenario overlay that defaults to zero, is always shown beside the baseline,
   and has no point-in-time historical validation.
   The live baseline executes the same probability path as the backtest, but
   current rating values remain manual inputs and are not individually certified
   by the aggregate historical score.
5. In rolling-origin evaluation (1987–2026, 3,160 games, 600 series), no
   richer feature set conclusively improved the game-level primary comparison
   against SRS + home court. The exploratory SRS-plus-player series interval is
   barely below zero, but its game interval crosses zero and its BPM proxy is
   not production-equivalent.
6. Rolling-origin forecasts remain overconfident: calibration slopes are
   approximately 0.94 (series) and 0.97 (games).
7. Nested game calibration changes Brier from 0.2161 to 0.2159 across 3,009
   predictions, but direct series-output calibration worsens Brier from 0.1769
   to 0.1785 across 570 series. The direct line is **CLOSED**.
8. A rolling prior-only climatology scores series Brier 0.2006 versus 0.1766
   for SRS + home. The difference is conclusive under season resampling.
9. Grouped Murphy decomposition attributes the reference model's advantage
   over climatology mainly to greater resolution. Components are equal-count
   grouped diagnostics with season-clustered intervals, not an exact
   observation-level identity.
10. The dynamic margin-update candidate and smooth rating-gap player-shrinkage
   candidate both have historical comparison intervals that include zero.
   Neither is promoted; both are frozen for first eligible evaluation in 2027.
11. All reconstructed inputs pass leakage assertions
    (`snapshot_as_of < forecastAsOf` and only prior games in each pregame
    state); raw predictions are committed as JSON.
12. Propagating nested game calibration through the exact series solver
    worsens the eligible point estimate from Brier 0.1769 to 0.1773. The
    candidate-minus-raw difference is +0.000392 with season-clustered interval
    [−0.000269, +0.001047]. The nested line is **CLOSED**.
13. The registered `exact_srs_logit_plus_seed_v1` primary challenger improves
    the matched historical point estimate from 0.1769 to 0.1735 (difference
    −0.0034), but its 95% interval [−0.0085, +0.0022] includes zero. It is not
    promoted.
14. The frozen ten-season training-window candidate improves historical game
    Brier by −0.000759 with a season-clustered 95% interval
    [−0.001425, −0.000128]. This is retrospective research, not prospective
    validation, and it is first promotion-eligible in 2027.
15. The frozen FiveThirtyEight mapping covers all 105 eligible series from
    2016–2022. Playoff Pulse scores Brier 0.1843 versus 0.1719 for
    FiveThirtyEight; the paired Playoff-Pulse-minus-538 difference is +0.0124
    with season-clustered 95% interval [−0.0010, +0.0253]. This is a model
    benchmark spanning CARM-Elo/CARMELO and RAPTOR eras, not a market benchmark.
16. Grouped Murphy reliability is 0.001454 Brier for games and 0.002696 for
    series. The predeclared 0.002 series threshold therefore triggered a
    rating-uncertainty candidate. It slightly improves series Brier by 0.000120
    with an interval crossing zero, but worsens grouped series reliability by
    +0.000831 to 0.003527; it remains research-only and is not promoted.

## Supported with qualification

| Claim | Required qualification |
|---|---|
| "Baseline Brier 0.1855 vs 0.1737 SRS-only" | The visible rating-only baseline is conclusively worse by +0.011750; the retirement gate fires and the score does not validate the overlay |
| "Traceable" | Define on first use: every probability links to the code, data snapshot, and evaluation artifact that produced it |
| Series accuracy 74.0% | Higher-seed baseline is 73.0%; Brier/log loss remain the primary proper scoring rules |
| Game calibration point estimate | A negligible game-only change (0.2161 → 0.2159); both direct and propagated series calibration lines are CLOSED |
| 2026 scenario lab results | Counterfactual under preserved July roster assumptions; not an issued forecast |
| Sensitivity reliability | Zero of ten grouped observed rates lie inside mean bands after baseline isolation; this is not individual probability-interval coverage |
| Historical injury effects | Not estimable: zero eligible point-in-time availability observations across 12,900 player-series opportunities |
| FiveThirtyEight comparison | Model benchmark on 105 matched 2016–2022 series; 538 has the better point estimate, while the paired season-clustered interval crosses zero |
| "Coherent game-to-series calibration helps" | Not permitted: the expanded point estimate worsens, its interval includes zero, and the line is CLOSED |
| Exact-SRS-plus-seed challenger helps | The pooled historical improvement is below the 0.005 threshold, its interval includes zero, its 2026 registration is contaminated, and the isolated 2026 result is low-powered |
| Ten-season training window helps | Historical game interval excludes zero; the candidate is frozen for a future 2027 check and is not promoted on retrospective evidence |
| 2026 isolated holdout | Baseline series Brier is 0.2195; both challengers are worse on point estimate, all paired intervals cross zero, and both registrations are `CONTAMINATED_2026`; the overlay is not scored |

## Research-only (never in production claims)

- Rolling-origin fitted models and calibration diagnostics.
- Rolling climatology and fitted seed baselines.
- Murphy Brier decomposition.
- Grouped sensitivity reliability diagnostic.
- Dynamic margin-update candidate.
- Rating-gap player-shrinkage candidate.
- Exact-SRS-logit-plus-seed primary challenger.
- Ten-season training-window challenger.
- Player/minutes/injury/manual scenario overlay.
- SRS rating-uncertainty candidate.

## Rejected or not promoted

- Automatic transfer of historical calibration to manual production inputs.
- Best-of-several candidate selection on a single evaluation period.
- Dynamic or shrinkage candidate promotion on pooled history through 2026.
- Primary or temporal-window challenger promotion on pooled history through
  2026 or on the contaminated single-season holdout.
- Inferring pregame availability from participation observed after the deadline.
- Direct series-output calibration and nested game calibration propagated
  through the exact solver. Both research lines are CLOSED, not deferred.

## Must not be claimed

- "Outperforms strong baselines."
- Any implication of a live or contemporaneous 2026 forecast track record.
- Any claim that historical BPM/SRS calibration validates subjective production
  ratings.
- Any claim that the published baseline Brier validates the scenario overlay.
- Official-NBA-data sourcing or betting utility.
- Validated individual coverage for sensitivity intervals.
- Measured historical injury benefit for the 2026 archive or its overlay. (The live v2
  injury test is governed by the live section below.)
- Prospective performance before 2027 observations exist.

## Not measured (open gaps)

- Performance on immutable, contemporaneously issued 2027+ forecasts.
- Historical injury/absence effects in the 2026 archive until sourced
  point-in-time coverage is material. (The live model's injury test is in the live
  section below.)
- Production-equivalent lagged-rotation effects: zero candidate or eligible
  timestamped player-game-log observations and zero completely covered series.
  Clause-level instrumentation records zero rejections for every clause; the
  240-minute, timestamp, and six-player rules did not eliminate anything
  because the required source rows do not exist.
- Individual latent-probability interval coverage, which is not identifiable
  from one binary series result.
- Timestamped no-vig market comparisons: the market contract remains at zero
  eligible observations. The separate FiveThirtyEight model benchmark has 105
  matched observations and does not satisfy the market contract.

## Mechanical content-selection rules

1. **Featured replay**: most recent completed NBA Finals in the reconstruction
   archive → 2026 San Antonio–New York.
2. **Featured failed series**: incorrect rolling-origin series forecast with
   the highest pregame favorite confidence.
3. **Worst-game examples**: descending Brier loss from
   `evidence.json → worstForecasts.game`, top N as computed.
4. **Failure narratives**: only inputs recorded in the pregame snapshot may be
   cited; no retrospective storylines.

## Live forecast (model `live-2026.27-v2`; `live-2026.27-v1` continues)

Sources: `docs/live/registration.md`, `docs/live/evaluation-games.json`,
`docs/live/evaluation-season.json`, `docs/live/injury-fit.json`,
`docs/live/evaluation-injury.json`, and `data/live/ledger/` (on the `live-data` branch since the cutover; `main` keeps the rows up to then). These claims appear on `/games` and the
day and game pages (games), `/record` (track record), `/odds` (season forecast), `/how-it-works/method`
(methodology, in full) and `/how-it-works` (in short), and in short on `/` (section "The front page").
What each chart and figure of the pages may say is in "The v13 pages". v2 is v1 with the
injury adjustment; every rating parameter is shared, so the v1 claims below still describe the
rating model. Each version's sealed record is reported separately. From `V2M_PUBLISH_ET_DATE`
the published model is v2m (section "Expected-minutes model v2m" below); v2's claims here
still hold for v2, which keeps sealing as a reference beside v1.

**May be stated plainly, with the numbers:**

- Walk-forward on 2016-2022 regular seasons, Brier is 0.2153 against 0.2458 for a prior
  home-win rate (paired interval -0.0353 to -0.0266, season-clustered), and it was better than
  Elo with margin (0.2165, interval -0.0023 to -0.0003) and season-to-date SRS (0.2207, interval
  -0.0070 to -0.0042).
- Regular-season 2023-2026 results must carry the label "model form chosen with sight of these
  seasons": Brier 0.2125.
- The tiebreak code reproduced all 100 actual seeds, 2021-22 to 2025-26.
- In-game estimates passed reliability and slope checks at Q1, Q2 and Q3 ends on 2025-26 games not
  used to fit them.
- v2 injury test, gated by `docs/live/evaluation-injury.json` (registered before it was run on the
  test seasons, and run once; the base model's own numbers on those seasons already existed): on
  2,460 regular-season games in 2024-25 and 2025-26, Brier 0.2009 against
  0.2061 for v1 on the same games, a paired difference of -0.0051 with a 95% interval of -0.0081 to
  -0.0022 (bootstrap over 327 game dates), negative in each season (-0.0057 and -0.0046). Log loss
  0.5856 against 0.5991; calibration slope 0.875 against 0.886, within the registered 0.02. The
  season simulator stayed within its registered tolerances at Dec 1, Feb 1 and Apr 1. Every use
  must carry the disclosures below about the test seasons, the policy revisions and the market.

**Required disclosures:**

- What v2 models and what it does not: listed players on the NBA injury report, by their
  expected absence weighted by status (how often players with that status did not play, for any
  reason: nonparticipation, not injury); since policy revision 2, a team that has not filed yet
  counts its current absences, chiefly players who missed its last game, inferred from box
  scores, and the season odds count those inferred absences too. Ratings are adjusted for who
  missed past games, intended to approximate full strength, not guaranteed to; a game whose box
  score is not stored yet updates them on its plain margin. A final seal in the hour before tip,
  and return estimates in the season simulation from the return table only, with one exception
  since policy revision 4: a player on the hand-kept not-expected-back list
  (`src/lib/season/absence-adjustments.ts`, changed only by a reviewed pull request; today Kristaps
  Porziņģis) is charged in the season odds for every remaining game. That list is the owner's
  judgement from public news, not a model output, and must be described that way. Since revision 4
  the season odds, projections and team injury lists also stop charging a player to his old team
  once the latest report to list him is another team's; seals are unchanged, so an old team that has not filed its
  report is still charged for him at a seal (and in that slate's projection), and the ratings
  credit his absence to the old team until he plays for the new one. It does not simulate
  unknown future injuries (no claim that they cancel out), redistribute minutes, or model
  matchups. ESPN's return dates are stored and never used. v1 does not account for injuries, and
  any number from v1 must say so.
- The v2 test is thin and not an untouched holdout: both test seasons, 2024-25 and 2025-26, were
  among the 2023-2026 seasons seen when v1's form was chosen, and v2 keeps that form. That can move
  the comparison either way, so the test is not conservative. Only two test seasons exist. The
  sealed ledger is the real test.
- v2 keeps one version and one record, with policy revisions 0 to 4 for the behaviour changes made
  after its test (`src/lib/season/policy-revisions.ts`; times and changes in
  `docs/live/registration.md`, 2026-11-06 and 2026-12-08). Revision 4 changes only the season odds,
  projections and team injury lists, never a seal. The registered test covers revision 0's final-point
  endpoint only: its T1-T4 numbers are unaffected by the later changes, but no test covers the
  later morning, reissue, unfiled-team or evening-report policy. The unfiled-team comparison on the
  test seasons reused their outcomes and is exploratory. The per-revision numbers on `/record` are
  descriptive, never a comparison of policies.
- Known defects until the next model version, shown as "Known issues" on `/how-it-works` and `/how-it-works/method`: an
  absence still running when the regular season ends costs its team in every simulated playoff
  game; a box-score-inferred absence can outlive the player's time on the team or in the rotation
  (since revision 4, not in the season odds once the latest report to list him is another team's);
  the return table conditions on another missed game, so an inferred absence always costs the next
  game in full. The return table is a heuristic, not a validated medical estimate.
- In the test, the market remained ahead on the 978 games with a stored ESPN spread (its timing
  unknown): market 0.1965, v2 0.2008, v1 0.2070.
- The test approximated live statuses from stored reports; the live season odds read the latest
  report every run.
- Game forecasts are mildly overconfident: v1's calibration slope was 0.860 on its gate seasons,
  outside the registered 0.90 to 1.10 range, and v2's was 0.875 on the test seasons. The permitted
  fix changed nothing. No further correction was tuned on test seasons.
- Midseason playoff odds failed the registered reliability check at opening night, Dec 1 and Feb 1,
  in small bins, and are not claimed to be well calibrated. On 2023-2026 they did not beat a
  win-percentage baseline on Dec 1 and Feb 1.
- In-game values between quarter ends, including the final minutes, are unvalidated interpolation.
- The chance line on a game's chart is that same in-game estimate at each change of score, and every
  half minute between, on scores read from ESPN's play-by-play. It starts at the forecast shown
  before tip and a final's ends on the winner's side. It must be called an estimate from the score
  and the time left: it was not issued during the game, is never scored, and carries the line above.
  The in-game estimate allows more spread than the forecast does, so right after tip the line can
  step toward even with nobody ahead (14.6% to 26.1% for a side expected to lose by 11.5). A line
  marked `lineups` has one point per lineup change and must not be described as every basket.
- A player's "548 impact" (beta times `lostValue` in the published replay's player book: the points
  of margin the model takes off his team per game while he is out) is the model's estimate from box
  scores through Game Score. It must be labelled as the model's estimate and is not validated per
  player: the v2 test gated team-level absence terms on game outcomes, never any single player's
  value, and minutes redistribution is not modeled. It is the number the forecast uses, shown on the
  injury pages and below the 548 score on player pages; it is not the 548 score (next section).
- Projections (games not yet sealed, through six days ahead) are not forecasts on the record. They
  must be labelled as projections with their basis (a stored report by the seal rules, or current
  absences), are never scored, and carry no performance claim of their own.
- The ledger must always show missed seals, games with no final seal (scored on their reissued
  seal if there is one, else their original morning seal) and seals with incomplete inputs, and
  seals made with a stale or missing injury report say so. A reissued morning seal shows its true
  time and keeps the original. The pre-final scores are three labeled metrics, each with its
  count: original morning seals, reissued seals, and the latest pre-final seal (reissued, else
  morning); a score that substitutes reissues is never labeled "morning". Every v2 seal stores all
  its drivers only since policy revision 2; older rows keep at most three a side. Results below
  500 scored games carry a small-sample label.
- How sealing is described in public. The approved sentence, used word for word as
  `SEALS_SENTENCE` (`src/lib/view/how-to-read.ts`): "Games are sealed in the morning and again in
  the hour before tip, and the final seal is the one scored. A game without one is scored on its
  last earlier seal, and a game that tips unsealed is counted as missed." Short forms say that
  forecasts sealed before tip are scored in public, with missed seals counted; `recordLine`
  (`src/lib/view/front-copy.ts`), beside the games on `/` and under a day's finals, is that form
  with the published model's count of scored games and no score. Never state or
  imply that every game or forecast is sealed ("Every 548 forecast is sealed", "Each game is
  sealed in the morning", "Every game's win probability, sealed", "every NBA game, sealed"):
  a game can tip unsealed, and the record counts it as missed. "Every game sealed before tip"
  may be shown only where a version's missed count is zero. `tests/copy-claims.test.ts` enforces
  this in `src/`.

**Never claim:**

- Title-odds skill. Too few champions exist to measure it.
- A playoff edge over the SRS + home reference. Series Brier on 2016-2022 was 0.1837 against 0.1712,
  with the interval crossing zero.
- Any claim about either model against the market, including that v2 narrows a gap to it, until at
  least 500 scored games. By the owner's decision of 2026-11-01, the market's vig-free win
  probability is displayed per game as a reference only, labeled "Market" with its provider named;
  it is never a model input. Once a version has 500 scored games, `/record` shows the market's
  Brier beside the model's on the scored games with a stored line, with that count; the display
  alone is not a claim about either. Each published or reference version opens on its own count
  (v2 and v1 did not start again when v2m was published), and until then only that count is
  shown. The versions sealed at different times against different lines, so no copy may set one
  version's gap to the market against another's.
- That v2 beats v1 prospectively, before the sealed ledger shows it on at least 500 scored games
  with the paired reference stored on each v2 seal.
- That the injury test is a prospective result, that it validates the policy revisions after
  revision 0, or that return estimates use reported return dates or are validated medical
  predictions; or that the not-expected-back list (revision 4) is the model's own finding or is
  validated: it is a hand-kept judgement from public news.
- That unknown future injuries cancel out, or that injury-adjusted ratings remove double counting.
- That the ledger alone proves every seal existed before tip: its times are the job's own clock
  and the git history. GitHub's saved run logs add a record that is not ours; what may be said
  from them is in "Saved run logs" below.
- That a player's 548 impact is validated, measures his true value, or ranks players reliably.
- Betting value of any kind, official NBA data, or any affiliation with the NBA. The injury report
  PDFs are the NBA's public documents, read unofficially.

## Saved run logs (release `run-logs-2026-27`)

Sources: `docs/live/run-logs.md`, the release's files, and what `scripts/live/check-run-logs.mjs`
prints for them. These claims appear on `/record` (the ledger section, with no count) and in
`README.md`.

**May be stated:**

- That GitHub's own logs and run records of the runs that sealed forecasts are saved daily, signed
  by GitHub, and can be checked by anyone, with a link to how.
- How many sealed forecasts are in their run's log with the same number, before tip, and for how
  many GitHub's record also has the whole run finished before tip: only as the checker printed
  them, with the date and the number checked. The first run on 2026-11-01 printed a count and not
  its four forecasts; say so wherever a count is given.

**Never claim:**

- That the logs are independent of GitHub, or that anyone audited or certified the forecasts.
- That they were signed when the forecasts were made: a day is signed when it is saved, and the
  days before 2026-12-22 were saved together.
- That every game or forecast has a log: a missed game has no seal, and a forecast is covered only
  when the checker finds it.
- That they say anything about how good the forecasts are.

## Injury model v3 (`live-2026.27-v3`; did not pass, never published)

Sources: `docs/live/registration-v3.md` ("2026-11-21, gate result: did not pass") and
`docs/live/evaluation-injury-v3.json`. These claims appear in `README.md`.

**May be stated:**

- That v3 was registered to fix v2's three known defects, that it failed one condition of its
  registered gate (playoff odds at Dec 1: Brier 0.1188 against a limit of 0.1175, over by 0.0013),
  and that it therefore never sealed a forecast. The defects stay listed under "Known issues".

**Never claim:**

- That v3 was better or worse than v2 as a forecaster. The gate was abort-only: on the season
  odds it failed at Dec 1 and passed at Feb 1 and Apr 1, and single games did not change.
- That the test seasons were untouched: this was the second v3-family look at them.

## Roster-state model v4 (`live-2026.27-v4`; in testing, not published)

Sources: `docs/live/registration-v4.md` (Stage A result and the lead's follow-ups, 2026-11-21),
`docs/live/evaluation-v4-stage-a.json`, and v4's shadow file `site/{season}/shadow-v4.json` on
`live-data`. These claims appear on `/record` (under "In testing", folded into a row, below the published
records) and `/how-it-works/method#roster-state`. v4 seals beside v2 in the ledger; it is not the
published forecast and changes no published number.

**May be stated:**

- What it is: one filter over player strengths from box scores and margins, the NBA injury report
  for who plays, and return times estimated by diagnosis.
- That it is unproven and is not the published forecast.
- Stage A, always labelled a development check on seasons an earlier exploratory run had already
  seen (not an untouched test): it passed; on those development seasons it was not worse than v2
  (non-inferiority only); the market stayed ahead of both v4 and v2 on the games with a stored
  spread. Say the market part wherever the Stage A result is shown.
- That integration over Questionable and Doubtful players and the background-absence term did not
  earn their place in that check, are kept as registered, and are candidates to simplify later.
- Its own record from its first seal, with scored games, Brier score and log loss, labelled
  small-sample below 500 scored games; and the same-games Brier and log loss of v4, v2 and v1 as
  plain numbers, with no difference column, colour or market line.

**Never claim:**

- That v4 is better or more accurate than v2, v1 or the market, or that it beats, matches or
  narrows a gap to any of them, from Stage A or from its live record. A later claim needs its own
  ledger entry, made on at least 500 scored games.
- That Stage A is an untouched or out-of-sample test.
- That v4 is the published forecast, or feeds any published forecast, seal or injury number.
- That any single player's v4 strength or points are validated.

## On-court model v5 (`live-2026.27-v5`; the second model in testing, not published)

Sources: `docs/live/registration-v5.md` (Stage A′ result, Amendment 1 and "Wiring as built"),
`docs/live/evaluation-v5-stage-a.json`, and v5's shadow file `site/{season}/shadow-v5.json` on
`live-data`. These claims appear on `/record` (the second row under "In testing", after v4's) and in
one paragraph of `/how-it-works/method#roster-state`. v5 seals beside v2, v1 and v4 in the ledger from
`V5_FIRST_ET_DATE` (`src/lib/season/params-v5-live.ts`); it is not the published forecast and
changes no published number. No other page mentions it.

**May be stated:**

- What it is: v4 with one more reading of each player in each game, how his team did with him on
  the floor against how it did with him off (on-court plus/minus), taken as one more noisy reading
  of his strength.
- That it is unproven and is not the published forecast.
- Stage A′, always labelled a development check on seasons already studied, which reproduced a
  result seen before the model was registered (not an untouched test): it passed. Wherever its
  numbers are shown, say that the market stayed ahead of v5 and v4 on the games with a stored
  spread.
- Its own record from its first seal, with scored games, Brier score and log loss, labelled
  small-sample below 500 scored games; and the same-games Brier and log loss of v5, v4, v2 and v1
  as plain numbers in that fixed order, with no difference column, colour, ordering by score or
  market line.
- After the stop switch is set (`V5_LAST_ET_DATE`), that it sealed from its first to its last ET
  date and then stopped.
- A Stage B result only in Amendment 1's wording: a B1 pass is "passed its registered screen
  against v2 over 500 games: not clearly worse", always printed with D and its interval; "not
  worse than v2" or "non-inferior" only if the interval's upper end is at or below +0.004.

**Never claim:**

- That v5 is better or more accurate than v4, v2, v1 or the market, or that it beats, matches or
  narrows a gap to any of them, from Stage A′ or from its live record. In particular, never that
  v5 beats or is more accurate than v4. A later claim needs its own ledger entry, made on at least
  500 scored games.
- That Stage A′ is an untouched or out-of-sample test, or that its game-level result was unseen.
- That v5 explains or fixes the under-priced star absences (registration-v5.md: the anomaly did
  not move).
- That v5 is the published forecast, or feeds any published forecast, seal, injury number or
  "548 impact".
- That any single player's v5 strength, plus/minus reading or points are validated.

## Calibrated v2, v2c (`live-2026.27-v2c`; in testing, not published)

Sources: `docs/live/registration-v2c.md` (and, once run, `docs/live/evaluation-v2c-stage-a.json`). These claims
appear on `/record` (the "In testing" section after v5's) and nowhere else. v2c writes no seal: it is v2's sealed
home win probability moved toward 50% by a fixed rule, computed from v2's ledger rows from `V2C_FIRST_ET_DATE`
(`src/lib/season/params-v2c.ts`). It is not the published forecast and changes no published number.

**May be stated:**

- What it is: v2's own forecast for each game, moved part of the way toward 50% by one fixed number, because v2's
  game forecasts have been mildly overconfident (the limitation already stated in the live section).
- That it writes no seal of its own and is computed from v2's sealed forecasts.
- That it is unproven and is not the published forecast.
- Its running record from its first counted date: counted games, progress toward 500, and the Brier score and log
  loss of v2c and v2 on the same counted games as plain numbers in that fixed order, with no difference column,
  colour or market line; always labelled "Running numbers, not a reading" and small-sample below 500 games.
- The registered development check, if one is ever shown, only as a development check on seasons already studied
  that reproduced numbers seen before registration (not an untouched test).

**Never claim:**

- That v2c is better or more accurate than v2, v1, v4, v5 or the market, or that it beats, matches or narrows a gap
  to any of them, from the development check or from its running record.
- The live reading's word ("confirmed", "supported, not established", "not supported", "contradicted") on any page.
  Whether and how the reading is published is the owner's decision and needs its own ledger entry.
- That the development check is an untouched or out-of-sample test.
- That v2c is the published forecast, or feeds any published forecast, seal, season odds or injury number.
- That v2c's season odds exist: the candidate covers single-game probabilities only.

## Expected-minutes model v2m (`live-2026.27-v2m`; in testing, then published from `V2M_PUBLISH_ET_DATE`)

Sources: `docs/live/registration-v2m.md` (the development check, Stage B and "Wiring as built"),
`docs/live/evaluation-v2m-stage-a.json`, v2m's shadow file `site/{season}/shadow-v2m.json` and the
`inTesting` fields of `site/{season}/players/index.json` on `live-data`. These claims appear on
`/record` (before its publish date a row under "In testing", after v2c's), on `/players/{athleteId}` (one labelled
line under 548 impact) and in `/how-it-works/method#minutes-in-testing`. v2m seals beside v2, v1, v4 and
v5 in the ledger from `V2M_FIRST_ET_DATE` (`src/lib/season/params-v2m.ts`); it is not the
published forecast and changes no published number. "548 impact" stays the published model's
number everywhere.

**May be stated:**

- What it is: v2 with a new rule for a player's expected minutes. Recent games count more (a
  five-game half-life), minutes in blowouts count less (full weight to a 15-point margin, a fifth
  of it from 25), and a game he left hurt, confirmed by the next injury report, is set aside.
  Everything else is v2's.
- That it is a registered candidate that passed a not-worse check against v2 on the development
  seasons 2021-22 to 2023-24, always worded as the registration words it: "not worse than v2 on
  the development seasons within the registered margins; v2's half-life was fitted on these games
  and v2m has no fitted parameter". Never shown without that wording.
- That it is unproven and is not the published forecast.
- On a player page, his v2m expected minutes and impact, labelled "In testing (v2m)" and "Not
  what the forecast uses", beside the published model's expected minutes and impact.
- Its own running record from its first seal, with scored games, Brier score and log loss,
  labelled small-sample below 500 scored games and "running numbers, not a reading", with no
  other version's numbers beside it.
- After the stop switch is set (`V2M_STOP_ET_DATE` in `src/lib/season/params-v2m-live.ts`), that
  it sealed from its first to its last ET date and then stopped.
- A Stage B reading only once it is formed, and only in its registered words ("worse than v2",
  "not worse than v2 over 500 games", "not settled"), always with D and its interval and the
  registration's sentence that 500 games cannot separate the two models.
- Before the reading, on `/record`, Stage B's progress only: how many games are counted toward
  500, with no difference, interval, word or other version's number (from `stageB` in v2m's
  shadow file, computed by `src/lib/season/v2m-readout.ts`).

**Never claim:**

- That v2m is better or more accurate than v2, v1, v4, v5 or the market, or more accurate than
  anything, from the development check, the minutes comparisons in its registration or its live
  record. The development check was a not-worse check on seasons v2 was fitted on.
- That its expected minutes or any single player's v2m impact are validated or correct.
- That v2m fixes the under-priced star absences.
- That v2m is the published forecast, or feeds any published forecast, seal, injury list, season
  odds or "548 impact" (until the publish date; below).

**From the publish date** (`V2M_PUBLISH_ET_DATE` in `src/lib/season/params-v2m-publish.ts`,
2026-12-15 provisionally; the registration's "Publication as built"), v2m is the published model.
The items above that rest on its not being published (that it is not the published forecast, the
"In testing" labels and the in-testing line on player pages) no longer apply; every other item
still does. In addition:

- May be stated: that v2m is the published model since that date, that v2 and v1 keep sealing beside
  it as references with their own records, and that "548 impact", expected minutes, injury lists,
  game forecasts and season odds are v2m's from that date. `/how-it-works/method#minutes` says what
  changed, dated, in the words of "May be stated" above (the rule, the development check in its
  registered wording, the record and Stage B).
- `/record` leads with v2m's record from its first seal (Dec 12, including the seals it wrote before
  it was published), labelled small-sample below 500 scored games, beside v2's (with its revision
  breakdown) and v1's. Showing the three records side by side is not a comparison claim: no copy may
  say one is ahead, and Stage B's progress and reading follow the rules above.
- Never claim that v2m was chosen because it forecasts better, that the switch improved the
  forecast, or that v2's record or revisions were restated (they were not).
- From that date v2m's published season odds, the state's absences, projections and team injury
  lists take policy revision 4's adjustment, exactly as v2's did: a player is not charged to his old
  team once the latest report to list him is another team's, and a player on the hand-kept
  not-expected-back list (today Kristaps Porziņģis) is charged for every remaining game. This may be
  stated in the words of the v2 section above. Seals, v2's and v2m's, are unchanged by it. The list
  stays the owner's judgement from public news, not a model output (v2m's or v2's), and must be
  described that way; "revision 4" names v2's policy revision, and v2m's seals carry no
  `policyRevision`.

## Banded status weights v2a (`live-2026.27-v2a`; in testing, not published)

Sources: `docs/live/registration-v2a.md` (the development check, Stage B and "Wiring as built"),
`docs/live/evaluation-v2a-stage-a.json` and v2a's shadow file `site/{season}/shadow-v2a.json` on
`live-data`. These claims appear on `/record` (the "In testing" section for v2a, after v2m's) and
in one line on the game page (`/game/{gameId}`, in the Out section's notes). v2a seals beside v2,
v1, v4, v5 and v2m in the ledger from `V2A_FIRST_ET_DATE` (`src/lib/season/params-v2a.ts`). It is
not the published forecast and changes no published number.

**May be stated:**

- What it is: v2m with one change. How likely a player listed Questionable, Probable or Available
  is to sit out depends on his expected minutes (under 15, 15 to 24, 24 and over). Out and Doubtful
  keep v2m's weights. Everything else is v2m's.
- That it is a registered candidate that passed its development check on the development seasons
  2021-22 to 2023-24, always worded as the registration words it: "not worse than v2m on the
  development seasons; stops charging players listed Available or Probable who play". Never shown
  without that wording. That it is unproven and is not the published forecast.
- Its own running record from its first seal, with scored games, Brier score and log loss,
  labelled small-sample below 500 scored games and "running numbers, not a reading", with no
  other version's numbers beside it.
- Before the reading, on `/record`, Stage B's progress only: how many games are counted toward
  500 against v2m, with no difference, interval or word (from `stageB` in v2a's shadow file).
- A Stage B reading only once it is formed, and only in its registered words ("worse than v2m",
  "not worse than v2m over 500 games", "not settled"), always with D and its interval and the
  registration's sentence that 500 games cannot separate the two models.
- On the game page, labelled "In testing" and "Not the published forecast": the points v2a would
  charge a player where they differ from the shown seal's charge by 0.1 points or more, next to
  the published charge.
- After the stop switch is set (`V2A_STOP_ET_DATE` in `src/lib/season/params-v2a-live.ts`), that
  it sealed from its first to its last ET date and then stopped.

**Never claim:**

- That v2a is better or more accurate than v2m, v2, v1, v4, v5 or the market, from the
  development check, the game-page charges or its live record.
- That v2a's charge for any player is the right one, or that the published charge is wrong where
  they differ.
- That v2a is the published forecast, or feeds any published forecast, seal, injury list, season
  odds or "548 impact".

## 548 score (Stage 1, `score-2026.27-s1`; display only)

Since Stage 2 shipped, the published score is Stage 1's box-score value plus Stage 2's on-court
part (next section), and Stage 1's value is shown as the score's "box score" part. Stage 1 is shown
alone, under its own label (`SCORE_LABEL_BOX`), only when the job could not compute the on-court
part. The claims below are about the box-score part.

Sources: `docs/score/registration.md` (the frozen test and its pass rule), `docs/score/fit.json`
(the frozen weights and book, hashed in `docs/score/freeze.json`), `docs/score/evaluation.json` (the
one test run) and `docs/score/evaluation-training.json` (training era, optimistic). These claims
appear on `/players`, `/players/{athleteId}`, team pages, the game page's squads and `/how-it-works/method#score`. The score is a
signed box-score rating in points per 100 possessions against an average player. It is not a
forecast input, never changes a forecast, a seal, the ledger or the injury model, and has no record
of its own.

**May be stated plainly, with the numbers:**

- In a test registered and frozen before any test season was read, and run once: predicting each
  team's net rating per 100 possessions from its players' ratings at the end of the season before
  (weighted by the minutes then played), over 180 team-seasons from 2020-21 to 2025-26, the 548
  score's root-mean-square error was 3.28 against 4.89 for the rating part of the current number
  (Game Score per minute, as 548 impact uses it). It passed all three registered conditions: at most
  0.90 times the current number's error (ratio 0.672; bootstrap 95% interval 0.604 to 0.746 over
  team-seasons, 0.612 to 0.730 over seasons), below team quality alone (3.66) and below last
  season's team net rating (4.43).
- Game level, reported and not gating: with ratings held before each game, mean absolute error on
  7,230 test-season games was 10.77 points against 11.12 for the current number.
- Most of the gain over the current number comes from adding team context, not from the new
  weights: Game Score's own weights inside the same team frame scored 3.34.
- A position-aware version scored 3.26, 0.03 better; the published score uses one set of weights
  for every position by the owner's choice.
- Measured gaps against three-season adjusted plus-minus (RAPM), test era, score mapped through its
  team line: defence-first players about 2.6 points per 100 too low, low-usage role players about
  1.2 too low, high-assist centres about 1.1 too low.

**Required labels and disclosures, wherever the number appears:**

- Experimental, from box scores only, not validated per player, and not used by the forecast
  (`SCORE_LABEL_BOX` in `src/lib/season/player-stats.ts`) wherever Stage 1 is shown alone; the
  Stage 2 label otherwise (next section).
- Where it is explained: the test is about team-level prediction over those 180 team-seasons and
  says nothing about any one player; it cannot see most defence; early in a season most of a score
  comes from earlier seasons (the player page shows the share from this season).
- "548 impact" stays the number the forecast uses, from Game Score, and must not be called the 548
  score or said to come from it.

**Never claim:**

- That the 548 score ranks players reliably, or is validated for any single player.
- That the box-score part measures defence, or impact beyond the box score (that is what Stage 2
  adds, with its own claims below).
- That it beats or matches any public metric (BPM, EPM, RAPM, RAPTOR, LEBRON or others); it was
  compared only with the site's own Game Score number and team baselines.
- That it feeds, improves or changes the forecast, the injury model, a seal or the record.
- Any training-era number as a result: those seasons fitted the weights and are optimistic.

## 548 score, Stage 2: the on-court part (`score-2026.27-s2`; display only)

Sources: `docs/score/registration-stage2.md` (the frozen test, its pass rule, the stronger statement
and "What a result means"), `docs/score/fit-stage2.json` (λ 16000, ρ 1, the 21-day checkpoints,
hashed in `docs/score/freeze-stage2.json`), `docs/score/evaluation-stage2.json` (the one test run)
and `docs/score/evaluation-stage2-training.json` (training era, optimistic). The rating is Stage 1's
box-score value plus δ, the on-court correction from lineup results. These claims appear on
`/players`, `/players/{athleteId}`, team pages, the game page's squads and `/how-it-works/method#score`. It is not a forecast
input, never changes a forecast, a seal, the ledger or the injury model, and has no record of its
own.

**Every Stage 2 result is a second use of the test seasons.** 2020-21 to 2025-26 were scored once
for Stage 1, and their aggregate results were known when Stage 2 was built (Stage 2's choices came
from the training era only). Wherever a Stage 2 test number appears it carries that label, and it
is supporting evidence, not confirmation. The live 2026-27 season is the clean check.

**May be stated, with the numbers and the second-use label:**

- It is "a small, strongly regularised on-court adjustment" to the box-score rating.
- It was accepted by its registered test: over the same 180 team-seasons, the team-prediction
  root-mean-square error was 3.14 points per 100 possessions against 3.28 for the box-score part
  alone (ratio 0.958) and 4.89 for the old Game Score number; and the forward prediction of five-man
  unit margins in unseen games (208,757 stints) had a 0.04% lower possession-weighted error (ratio
  0.99958), small because a stint's margin is mostly possession luck. 2020-21 was slightly worse for
  Stage 2 on the stint measure (ratio 1.0002); the other five seasons were better.
- Intervals resampling whole seasons: team ratio 0.932 to 0.997, stint ratio 0.9994 to 0.9998. Because
  both lie entirely below one, it may be called an improvement on the box-score part on those
  reused seasons, always with the second-use label.
- Its size: among player-seasons with at least 1,000 minutes in the test era, δ's standard deviation
  was about 0.9 points per 100 against 2.7 for the box-score part.
- Measured gaps against three-season RAPM after adding it, test era, mapped through its team line:
  defence-first players about 2.0 too low (box-score part alone 2.6), low-usage role players about
  1.0 (1.2), high-assist centres about 0.8 (1.1). Always with the caveat that this comparison flatters
  Stage 2, because Stage 2 and RAPM use the same lineup data.

**Required labels and disclosures, wherever the number appears:**

- Experimental, from box scores plus a small on-court adjustment from lineup results, not validated
  per player, and not used by the forecast (`SCORE_LABEL` in `src/lib/season/player-stats.ts`).
- Where the parts are shown: the box part is what his box-score line says; the on-court part is
  what his lineups' results add or take away, measured over several seasons, updated every three
  weeks, and small by design.
- Where the test is explained: the second-use label; the tests are about team-level and stint-level
  errors and say nothing about any one player; the comparison with RAPM flatters Stage 2.

**Never claim:**

- That any single player's rating or rank is right, or that the score ranks players reliably.
- That δ isolates defence or any single skill.
- That teammate and opponent effects are removed.
- That δ reacts quickly to a real change in a player (it is slow by construction: ρ 1 and λ 16000).
- That any forecast improves, or that the score feeds the forecast, the injury model, a seal or the
  record.
- Clean out-of-sample confirmation: the test seasons were reused; only 2026-27 can give that.
- That it beats or matches any public metric (BPM, EPM, RAPM, RAPTOR, LEBRON or others).
- Any training-era number as a result: λ, ρ and Stage 2's lines were chosen on those seasons.

## 548 Top 20 (editorial ranking; display only)

Sources: `data/rankings/{month}/criteria.json` (every weight, the frozen scale constant c and the
frozen playoff-lift fit), `ranking.json` (every player's components, pillars and score, written
by `scripts/rankings/build-ranking.ts`), `status.json` (who was out on the edition date),
`variants.json` and `page.json` (written by `scripts/rankings/build-variants.ts` and
`build-page-data.ts`), and the criteria (v2 from 12 December 2026: criteria v1 with its two
amendments, the trait panel removed, team-centred credit share, a scaled age curve, no
availability charges and playoff lift down-weighted). These claims appear on `/top-20`, in its
section of `/rankings` (`TopTwentySection.tsx`, which repeats what the ranking is, small gaps,
full health and the photographs, and links to the page for the rest) and in the promo line on `/players`. The ranking answers one question: "At full health, which 20 players
would you most want for a playoff series this season?" Each edition is frozen. It has no record,
no registered test and no effect on anything else on the site. `tests/top20-claims.test.ts` gates
the page's copy and its data (including the commentary) against the lists below.

**May be stated plainly:**

- It is an editorial ranking from a published formula, built to answer the one stated question.
- Every weight, the frozen scale constant (c = 0.1477 for December 2026, set so the top score is
  98) and each player's arithmetic (50 plus four pillars) are on the page.
- The rank follows the published score exactly: there is no hidden editorial adjustment.
- What changes under another weighting, from the same engine (the "If you weigh it differently"
  section). Each variant has its own c, set so its top player is 98, and the page says so once.
- What changed from the December 1 edition and why, in plain sentences.

**Required labels and disclosures, on the page:**

- "This is an editorial ranking, not a forecast", and the 548 score is one input among several.
- The eye test is awards votes and media lists, not film study.
- There is no registered test: nothing here is validated or predictive.
- Gaps under about a point mean little (places 20 to 22 were within 0.54 points in December
  2026).
- Players are ranked at full health: an absence costs nothing, and the status section names who
  was out on the edition date, with dates.
- The criteria were written by the AI models that build 548 (Claude Fable and Claude Opus) and
  revised once after review. Copy describes the changes themselves; it does not attribute them to
  an outside reviewer or name one.
- The stated limits of the criteria (credit share repeats part of Impact; MVP voting carries team
  success; games missed cost nothing; the 548 score is experimental), the sources by name, and
  that the photographs are ESPN headshots.
- The 548 score and 548 impact on the cards: each card carries the tag "experimental, not
  validated per player", linked to one note above the first card that gives the full labels
  (`SCORE_LABEL`, `IMPACT_LABEL`, the end-of-2025-26 label, and that the 548 score is one input
  among several); the method section repeats them. As on `/players`, the full label appears once
  per page rather than beside every number.

**Never claim:**

- That the ranking is validated, tested or predictive, or that it says who will win a series or
  a title.
- That the eye-test pillar is film study or a scouting report.
- That it is the 548 score's ranking, or that the 548 score ranks players reliably.
- That it feeds or changes the forecast, the injury model, a seal or the record.
- That a gap under a point is meaningful, or that one player is clearly better than another on
  such a gap.
- That an outside model reviewed, approved or chose the revised criteria.

## The front page (`/`)

Sources: `src/lib/view/front-copy.ts` (every sentence on it, and the site's tagline, description and share
image) and `src/lib/view/front-page.ts` (which games and numbers it shows). Since the owner's decision of
2026-12-22 the site leads with the 548 rating, then the forecasts made from it, and the front page prints
no accuracy figure: those stay on `/record`, day and game pages and `/how-it-works`, under the live
section's rules. Its geometry is `src/lib/view/front-sum.ts` and `src/lib/view/charts/skyline.ts`. `tests/ratings-claims.test.ts`, `tests/copy-claims.test.ts` and `tests/view-front-page.test.ts`
gate it.

**May be stated plainly:**

- What 548 does: it rates all 30 teams, and turns those ratings into a forecast for every game, the
  playoff race and the title. "Updated through the day" promises no interval.
- The 548 rating of every team under the rules of the next section, and its largest changes in seven days.
- The skyline: a column for each team, solid to the rating now and outlined to full strength, so the
  outline is what the absent players would add. It may say "Taller is better".
- One coming game worked through: the two ratings on the Elo scale, each with its points a game, then the
  parts in points a game (ratings, home court, rest, absences), the expected margin they add up to, and the
  chance the model gives it. They are the parts its game page shows. "The model expects two finals in three
  to land within N points of that margin" describes the model's own spread, not a measured result.
- How many games have been scored with the published model, as part of the short form on sealing.

**Required, on the page:**

- Under the ratings, in short: the model's estimate and not a measurement; full strength is a hypothetical;
  Now takes off current absences, and a team's next game can count others; the scale is for reading, and
  game odds are not computed from it; how close two teams can be and still not be reliably ordered.
- With the skyline: where its columns start, in its text alternative at every width and in print on small
  screens, because the scale has no zero.
- Beside the title odds, at every width: that no skill is claimed for them.
- What a tile that is not solid means, wherever one shows: a live estimate, or a number that is never scored.
- On the example: whether its number is sealed, provisional or a projection, and that the sum is in points
  a game.
- Beside the largest changes: that a change of the published model is part of them, when one falls inside
  the seven days.

**Never claim:**

- That the count of scored games is a result, or anything about how well the ratings or forecasts have done.
- That a game's odds come from the Elo-scale number: no game row prints one, and the example says its sum
  is in points a game.

## The v13 pages (display only)

Sources: the pages rebuilt in December 2026 (`docs/design/v13.md`) and their view helpers in
`src/lib/view/`. Nothing here is a new model number except where it says so: each figure is a published
one, or `predictGame` on the published ratings. Every rule of the live section still holds. The shared
marks mean the same everywhere: a solid tile was sealed before tip and is scored, an outline is the live
estimate, a dashed one is provisional or a projection; the last two are never scored, and a page that
shows them says so.

**May be stated plainly:**

- Games: the day's sentence counts only finals whose seal favored a side. Its biggest miss is the lost
  favorite with the highest Brier. A game that tipped unsealed is named as missed in the same place.
- Games and `/odds`: "Moved" lists teams whose published chance changed by the stated amount since the slate
  before. The team's own game stands beside the change and is not named as its cause.
- A hill is every margin the forecast allows, split at even. Its bracket and its words say what 548 expects
  ("548 expects two of three games within 11 points of that"), from the forecast's own spread.
- `/odds`, the road to the title: every band is a team's published chance to get that far. Not a claim of
  accuracy.
- Injuries: "Healthy" is the same projection without the injury points on either side, with the same
  ratings, home court and rest (`src/lib/season/healthy-chance.ts`). It is a projection, never sealed or
  scored, and says nothing validated about any one player.
- Team pages: the bars to come in "82 games" are 548's expected margins, with injuries for the coming week
  and from ratings alone after it, never scored. "Likely" wins are the 10th to 90th percentile of the
  simulations. A dot under "Who has played" means that neither ESPN's box score nor a stored NBA report has
  the player for that game.
- `/players`, the scoring map: true shots per 36 minutes and true shooting, from this season's stored box
  scores (true shots are field-goal attempts plus 0.44 of free throws), for players with at least 100 true
  shots.
- `/players` and a player's page, the season as bars: his points in each stored game; a hollow mark is a game
  his team played while he was with it and he did not. When he joined is inferred from box scores and from
  injury reports, stored since Nov 2, 2026.
- `/how-it-works`, the calculation: the projection for any two teams from today's ratings, home court, rest
  and the points each team's injury list counts for its next game (`src/lib/season/how-sum.ts`). It is never
  sealed, stored or scored. A sealed number keeps the report it was made with, so the two can differ, and
  the page says so.
- `/how-it-works`, the sealed game: chosen by rule, the largest Brier of the newest day that has a game with
  both seals, so it is a miss more often than not. It is no evidence of skill in either direction.
- `/how-it-works` prints 0.201 and 0.206 from `docs/live/evaluation-injury.json`, always with: the first
  model to count injuries; two thin seasons, both seen when the form was chosen; the seal an hour before tip,
  not the rules added since; that the market stayed ahead and no claim is made against it; and that the
  sealed record is the real test. Its "Known issues" are the method page's three in short form, and change
  together with them.
- `/record`, "Every game, as sealed": one number a game, the seal it is scored on, for the chosen version.
  Morning and reissued seals of the same game are in the ledger. A missed game stands in it as "×", and a
  game without a final seal is marked.
- `/record`, "52 of 77, 51 expected": favorites that won, and the sum of their sealed chances. Every page
  counts favorites the same way: only a seal of exactly one half has no favorite and is left out, with
  their number said. One of 50.3% prints as 50% and still names its side.
- `/record`, by chance: "solid tiles should reach the marks" describes calibration; the mark is the sum of
  the sealed chances in that step. It opens with the calibration chart, at a version's 100th scored game.
- Game pages name the model published on the game's date: v1 on Nov 1, v2 from Nov 2, v2m from Dec 15.
  v2m's seals of Dec 12 to 14 are marked "in testing then".
- Game pages, "Season so far": a final's playoff odds before and after are the published odds of the last
  date before the game's day and of the day itself.

**Required, on the page:**

- With a chance field: that it is an estimate from the score and the time left, worked out from ESPN's
  play-by-play, not a forecast issued during the game, never scored, and checked at the ends of quarters
  only.
- With season odds: that midseason odds are not claimed to be well calibrated, and that no skill is claimed
  for title odds.
- With points lost to an absence: that they are the model's own estimate, not validated player by player.
- With a line known only at lineup changes (`detail: "lineups"`): that it has one point per lineup change,
  not one per basket.
- With playoff odds before and after a game: that the day's other games are in the change.
- With a box score that does not add up to the final score: by how much. The lines are ESPN's.
- The market stands beside finals only, as a reference: on a game page its expected margin on the hill or
  the chart and its chance in a note.
- "Missed" and "No final seal" are said of a game only by data written after its tip. With older data a
  game without any seal reads "Not in this copy", and one with an earlier seal shows it and is not counted
  for or against a favorite.
- On the days v2m sealed before it was published (Dec 12 to 14): that its numbers were in testing then.
- With playoff moves across a change of the published model: that part of a move can be that change.

**Never claim:**

- That two of three games do land within the forecast's spread. Real margins vary by about 13 points around
  the expected one, wider than the 11 or so the published odds imply (the live section's overconfidence).
- That favorites winning more often than expected, or less, shows skill or its absence below 500 games.
- That a dot or a hollow mark says why a player was out, or that a projected margin is a scored prediction.
- That a result, an injury or a trade caused a change in a team's odds.
- That the scoring map ranks players, says anything about defense, or adjusts for opponents, teammates or role.

## 548 rating on the Elo scale (display only)

Sources: `src/lib/elo/scale.ts` (the one constant, with its derivation, and the likely range),
`src/lib/view/ratings.ts` and `src/lib/view/ratings-copy.ts` (the page's numbers and sentences), from
the published `state.json` and `odds-history.json`. These claims appear on `/rankings`, in short on `/`
and `/about`, in the section "The 548 rating" and the glossary of `/how-it-works/method`, and beside the
rating wherever `/teams`, a team page (its "Rating over time" chart too) or the table on `/odds` prints it.
Game pages stay in points per game, the unit an expected margin is made of. The front page's worked example
and the calculation on `/how-it-works` print the two Elo-scale ratings and add up their parts in points.
The number is the published full-strength rating in other units. It has no record and no registered test of its own, and
no forecast, seal, ledger row or injury number reads it (`tests/elo-isolation.test.ts`).
`tests/ratings-claims.test.ts` gates the copy against the lists below.

**May be stated plainly:**

- The number is 1500 plus 22 times the published full-strength rating in points per game. Nothing new
  is estimated.
- 1500 is an average team at full strength, and the 30 ratings average 1500.
- Where 22 comes from: matching the Elo curve to NBA games, whose final margins vary by about 13 points
  around the expected margin, gives about 22 Elo points for one point per game. It is a rounded unit
  conversion, chosen once and fixed.
- "Now" is the rating with the points the season odds count for current absences taken off. Nothing is
  added back, so its league average is below 1500 whenever players are out.
- The likely range is one standard deviation against the league average, about two chances in three,
  and teams within about the day's mean pair gap (60 points in December 2026) are not reliably ordered.
- Home court in the same units, from the same published state.
- A team's place among the 30 in the column the table is sorted by (1 is the highest number, ties share
  the better place; under "Lost", 1 is the team that has lost the most points), so it can differ from the
  place by full-strength rating that other pages print.
- Two orders side by side, at full strength and now, with a line from each team's place in one to its place
  in the other. Colored lines are the teams that move most. Sorted by anything else, both sides show the
  one order and no line claims a move.

**Required, on the page:**

- That the Elo scale is for display only, and no forecast changes with it.
- That it is the model's estimate, not a measurement, and that full strength is a hypothetical for
  every team.
- That 548 does not compute game odds from this number, and what a game's forecast counts instead.
- Beside "Now": that a team's next game can count other absences once its NBA injury report is filed, and
  that the team page shows that game's number. The two can differ on the same day.
- Beside the season line: that it carries a change of the published model, when there was one.

**Never claim:**

- "548 Elo", or that the 548 rating is an Elo rating or comes from an Elo system.
- A win probability, a spread or odds derived from the rating.
- That the rating or its scale was tested, scored or validated on its own, or that it is more accurate
  than, beats or outperforms Elo, FiveThirtyEight, the market or any other rating.
- That 22 was fitted to results, or that it is the published model's own scale. The published game
  odds are still somewhat more confident than this scale implies (the live section's limitation).
- That a rank difference inside the likely range means one team is better.

## Past teams (display only)

Sources: `src/lib/elo/past-teams-data.ts` (generated by `scripts/elo/past-teams.ts` from stored results),
`src/lib/view/past-teams.ts` and `src/lib/view/ratings-copy.ts`. These claims appear on `/rankings`, in
"Past teams" and in one sentence under the team ratings, in "Reading the ratings", and in "The 548 rating"
of `/how-it-works/method`. The numbers are the published model's replay read at two moments of each season. They
have no record and no registered test, and nothing that forecasts reads them. The list passes through
2024-25 and 2025-26, test seasons of 548's models: it prints ratings of theirs and scores nothing.
`tests/past-teams.test.ts` rebuilds the file and checks every fact beside a team; the copy is gated by
`tests/ratings-claims.test.ts`.

**May be stated plainly:**

- The champion and the highest-rated team of each season from 2020-21 to 2025-26, and six famous teams
  from before: their ratings at the end of the regular season and after the playoffs, their place among
  that season's 30, their record and how the season ended.
- What the highest-rated team, the champion, the 16 playoff teams and the other 14 averaged at the end of
  the regular season over those six seasons (1692, 1628, 1569 and 1421), and how many of today's teams
  rate above each.
- How many of those champions had the highest rating, and the lowest place of one. It is a count read off
  the table, not a test of the rating.
- Missing players are counted from 2010-11 on. The live job starts in 2020-21, so its own replay has other
  numbers for these teams: by at most 16.4 points (the 2012-13 Heat), and by at most 5.8 from 2020-21 on.
- Games without a box score count at their final score. Before 2020-21 those are every playoff game and,
  from 2012-13 to 2017-18, all but one of Chicago's and New Orleans's games and 7 others (978 of the
  7,379 regular-season games of those six seasons).
- Teams within about 60 points of each other are not reliably ordered: the mean SD of the difference
  between two teams at the end of these regular seasons is 57 to 58 points.

The player lines of 2010-11 to 2019-20 lack made shots, which the script works out from the points. Checked
on 2026-12-21 against full box scores kept outside this repository (10,910 games, 228,856 player lines):
88% of the player scores come out the same and 95% within 0.4; with the exact ones, no listed rating moves
by more than 0.21 points, and no team's rating at the end of a regular season by more than 0.81.

**Required, on the page:**

- That these are worked out afterwards by the current method, and were not published at the time.
- That they are taken at the end of the regular season.
- That 1500 is each season's own average, so a rating says how far a team stood above its own league and
  not who would win across years.
- That teams closer than about 60 points are not reliably ordered.
- In the full method: which games have no box scores and count at their final score.

**Never claim:**

- That one season's team would beat another's, or that a team is the greatest or best ever.
- That 548 predicted a champion, or would have, or any accuracy read from this table.
- That these ratings were published, sealed or scored.

## Classic Elo (display only)

Sources: `src/lib/elo/classic.ts` (the formula and FiveThirtyEight's credit),
`src/lib/elo/classic-data.ts` (the starting ratings, generated by `scripts/elo/build-classic-data.ts`),
`tests/fixtures/classic-elo-538.json` and `tests/classic-elo.test.ts` (the reproduction), and the live
season's stored results. These claims appear on `/rankings`, beside the 548 rating, and in the section
"The 548 rating" of `/how-it-works/method`. Classic Elo is another organization's formula, shown
for comparison. It is not a 548 forecast, it has no registered test, and nothing that forecasts reads it.
It passes through 2024-25 and 2025-26 only to carry the ratings forward: only the ratings after the last
game are kept. `tests/ratings-claims.test.ts` gates the copy.

**May be stated plainly:**

- It is FiveThirtyEight's published NBA Elo formula with its constants, started from FiveThirtyEight's
  ratings before 2014-15 and continued by 548 with every final score since.
- The rebuild matches the last ratings FiveThirtyEight published, at the end of 2022-23, within one point
  for every team (0.53 at most).
- It moves only with final scores, and knows nothing about who played or about injuries.
- A team's rating and its place among the 30.

**Required, wherever it is shown or explained:**

- The credit to FiveThirtyEight with links to its data page and the licence (CC BY 4.0), what 548 did with
  it, and that FiveThirtyEight is not involved with 548 (`ClassicEloCredit`, the one place it is written).
- That it is not a 548 forecast and is not sealed or scored here.
- In the full method: that 548 makes no claim about which of the two ratings is more accurate, and that the
  Elo row under "How it tested" is a different one.

**Never claim:**

- That 548 is more accurate than, beats or outperforms Classic Elo or FiveThirtyEight, or the reverse. No
  registered test compares them.
- A win probability, a spread or odds from it.
- That FiveThirtyEight made, checked or endorses these ratings, or that they are its current ones: it no
  longer publishes any.
- That a gap between the two numbers in one row is a finding. They use different information.
