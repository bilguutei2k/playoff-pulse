# Research register: the live game model

Every experiment on the live forecast's game model is listed here, whether or not it led to a
version. An entry is appended when the experiment's numbers exist and is never edited afterwards;
a correction is a new entry that names the one it corrects. The register exists so that a later
candidate starts from what was already tried, and so that the number of looks at the development
seasons is on record.

Rules for anyone adding to it:

- Read the whole register before proposing a model change. A candidate that repeats a listed
  experiment must say what is different.
- Development seasons are 2015-16 to 2023-24 under rolling origin. 2024-25 and 2025-26 are closed
  (see `docs/live/registration-v3.md` and `registration-v4.md`): nothing is computed on them.
- State the protocol once, before any result, and apply it to every candidate in the entry. Record
  every candidate tried, including the ones that showed nothing, and every departure.
- Nothing here is a public claim. Claims on the site follow `docs/claims-ledger.md`. No entry
  says a model beats another model or the market.
- Scripts that are not part of a registered version live outside the repository; an entry says
  where, and what can and cannot be reproduced from the repository alone.

## Entries

### 2026-11-23, residual study of v4

Record: `2026-11-23-residual-study.md` (the full report), `2026-11-23-summary.json` (its headline
numbers). Run by a research agent for the session lead; scripts and the per-game table are
outside the repository (`/Users/bilguutei/dev/548-research-out/`, copied to the owner's review
folder), so only the parts that became `live-2026.27-v5` can be reproduced from the repository.

Question: on the development seasons the vig-free market scores 0.2123 against v4's 0.2173 on
2,460 games with a stored spread. Where is that 0.0050, and is any of it reachable?

What was established (development seasons; changes in Brier × 10⁻⁴ against v4, negative better):

| Tried | Result | Standing |
|---|---|---|
| Twenty add-on signals under one forward-chaining protocol (7,059 held-out games): rest and schedule density, travel and time zones, altitude, team-specific home court, v4's own recent error, three-point makes above a team's norm, blowouts, contention after March 1, a blend with v1, team age | None has an interval wholly below zero. Altitude −1.9 (−3.9, +0.0) is the nearest; team-specific home court and age shares are reliably worse | Closed. Altitude may be retested only with new seasons |
| Where the market's lead sits | 95% of it is in the third of games where the market and v4 disagree most (0.2174 against 0.2317); the other two thirds are level. Measured features explain under a tenth of the disagreement | Finding |
| Persistent against game-specific disagreement (lead's analysis) | A team's trailing mean disagreement predicts its next one (correlation 0.45 to 0.47), but adding it to v4 gains 2 to 5 of the 53 | Finding: about nine-tenths of the lead is game-specific, not a better standing opinion of teams |
| Telling v4 who plays (its own expected minutes over the players who played) | −21.6 (−27.5, −15.7) on 9,845 games, most of it in seasons without reports; on spread games it recovers 16 of 45, and 23 of 131 in the largest-disagreement third | Finding: lineup knowledge is about a third of the lead and not where it is largest |
| Absence pricing, told who plays | The result is 0.21 points worse (SE 0.09, 7 of 9 seasons) per point v4 charges; for absentees with 28+ expected minutes 0.58 (SE 0.19, 8 of 9); measured almost entirely on first games missed | **Open anomaly.** Worth roughly 1 to 2 on game Brier if fixed; larger for season odds of a team missing a star |
| Mechanism 1 for it: cap redistributed minutes at 1.15 × a player's average | −0.2 (−0.5, +0.1) told; +1.0 on report seasons | Null |
| Mechanism 2: an on-court observation per player per game (team margin rate with him on minus off) | −1.1 (−1.8, −0.4) on 10,749 games; −3.3 (−4.9, −1.6) on the report era, 3 of 3 seasons; calibration unchanged; the anomaly does not move (0.58 → 0.565) | **Registered as `live-2026.27-v5`** (`docs/live/registration-v5.md`) |
| Mechanism 3: minutes as evidence of quality (a term in the box observation) | −0.1 (−0.6, +0.4); chosen zero at the last three origins | Null |
| Process idea: interim looks at v4's 500-game Stage B | On the first 200 to 300 games of each report season the v4 − v2 difference ranges from −0.014 to +0.009 | Rejected: an early look would be noise |

Not tried, recorded so they are not mistaken for nulls: three-point and free-throw percentages
(the stored lines have makes without attempts); lineup interactions; whether the absence anomaly
persists past the first game missed (too few report seasons); a non-linear effect of a star's
absence on his replacements.

Looks at the development seasons to date for the v4 family: the inquiry spike (2026-11-21),
Stage A (2026-11-21), this study and its two spikes (2026-11-23), v5's Stage A′.

### 2026-11-23, Stage A′ of `live-2026.27-v5` (the on-court observation)

Record: `docs/live/registration-v5.md` (result section) and `docs/live/evaluation-v5-stage-a.json`. Passed: Brier
against v4 −0.000111 (−0.000182 to −0.000043) on 10,749 games and −0.000328 on the report era (3 of 3 seasons);
calibration slope 0.988; season-level odds within every non-inferiority limit against v4 (the one part not seen
before registration). A registered candidate only: not wired, and wiring is the owner's decision.

### 2026-11-23, outside review of v5's registration

gpt-6-astra reviewed the registration, the gate script and the engine block: git order, closed seasons, the
observation's signs and the disclosure were clean. One change followed, recorded as Amendment 1 in
`docs/live/registration-v5.md`: a future Stage B pass is worded "not clearly worse", not "not worse", unless
the interval's upper end is within the margin.

### 2026-11-24, `live-2026.27-v5` wired as a second shadow model

On the owner's decision of 2026-11-24, v5 seals morning, reissued and final rows beside v1, v2 and v4 from its first
ET date (`V5_FIRST_ET_DATE` in `src/lib/season/params-v5-live.ts`), in its own guard after v4, and keeps its own
prospective record from its first seal (`docs/live/registration-v5.md`, "Wiring as built"). It is not published.
No number on any game already played was computed for it.

### 2026-11-24, reviews of v5's shadow wiring and of v4's Stage B wording

No experiment and no number. The wiring of v5 as a second shadow was reviewed by the session lead and by
gpt-6-astra before v5's first seal: two ways its shadow file could have blocked a push were fixed, and the warm
state's pass through 2024-25 and 2025-26 was ruled filter state, as v4's is (`docs/live/registration-v5.md`,
"review of PR #44"). On the owner's decision the same day, v4's Stage B wording was amended as v5's had been
(`docs/live/registration-v4.md`, Amendment 2).

### 2026-11-30, the lead's scorecard looks (development seasons and the live record)

Record: none in the repository; scripts and outputs are in the owner's review folder
(`/Users/bilguutei/Desktop/548-reviews/2026-11-30-scorecard/`: `analyze_live.py`, `analyze_hist.py`,
`analyze_blend.py`). Run by the session lead for a performance report the owner asked for. Listed here because they
are looks at the development seasons and at live results, and because two of them led to the protocols below. No
protocol was written before these looks: they are descriptive, and nothing in them is a test.

- **Live record, 204 games to 2026-11-29** (v2's final seals against results and the stored line): Brier, log loss,
  calibration slope (0.74, SE 0.14), splits by disagreement with the line, by team and by week; v2's sealed margins
  rescored on a grid of spreads (10.5 to 14 points) and its probabilities on a grid of logit shrinks; an in-sample
  recalibration. These looks motivated `live-2026.27-v2c` and are disclosed in its registration. No game in them can
  count toward its reading.
- **Development seasons, from the residual study's per-game table:** calibration slopes of v1, v2 and v4; a logit
  recalibration fitted on the other seasons (v1 −0.00035 on 10,749 games, v2 −0.00026 on 3,690); fixed logit shrinks
  for v2.
- **FiveThirtyEight's archived game forecasts** (Elo, CARM-Elo, RAPTOR; a Wayback copy of `nba_elo.csv`) joined to that
  table on date and teams: 9,519 games of 2015-16 to 2022-23 matched, every matched result agreeing. Brier on the same
  games: v4's replay 0.2131, FiveThirtyEight's published forecast 0.2151, v1's replay 0.2169, its Elo 0.2200. On the
  2,460 spread games: spread 0.2123, v4 0.2173, v2 0.2178, RAPTOR 0.2186. 548's numbers are replays on seasons that
  shaped its design; FiveThirtyEight's were issued live. This is a description, not a claim.
- **A fixed 50/50 log-odds blend of v4's replay with RAPTOR:** −0.0021 Brier against v4 (−0.0036 to −0.0006) on 4,599
  games of 2019-20 to 2022-23, lower in 4 of 4 seasons. This look led to protocol C.

### 2026-11-30, gap run, protocol C: a second forecast from the 548 score, blended with v4

Record: `2026-11-30-gap-run/` (`protocol-C-second-model.md`, `protocol-C-amendment-1.md`, and `C/`: `scoping.md`,
`report.md`, `results.json`, `departures.md`). Run by a research agent for the session lead; the scripts are outside
the repository (`/Users/bilguutei/dev/548-gap-out/C/`). Protocol and construction were fixed in writing before any
forecast existed; the amendment moved the primary reading to the four seasons outside the score's fitting data
(2020-21 to 2023-24) before any result, because the score's constants were fitted on 2010-11 to 2019-20.

Question: does a forecast built from the 548 score (box value plus lineup part, weighted by v4's own expected
minutes), averaged 50/50 with v4 on the probit scale, score lower than v4?

| Arm (minus v4; Brier, negative is lower) | 2020-21 to 2023-24, 4,770 games | Seasons lower |
|---|---|---|
| **50/50 blend (primary)** | **−0.000918 (−0.001883, +0.000051)** | 4 of 4 |
| The second forecast alone | +0.000489 (−0.001411, +0.002415) | 1 of 4 |
| Blend with weights fitted on earlier seasons (secondary) | −0.000745 (−0.001263, −0.000225) | 4 of 4 |
| 50/50 blend without the lineup part (diagnostic) | −0.000389 (−0.001404, +0.000640) | 3 of 4 |
| Blend with the lineup part minus blend without it | −0.000529 (−0.001013, −0.000055) | 3 of 4 |

**Standing: a null by the rule fixed in advance** (the primary interval had to lie wholly below zero; its upper end is
+0.000051). The lead recomputed the primary number independently (own probit fit and blend from the agent's rating
sums): the point and all four season values are identical. Secondary readings: six seasons including two that fitted
the score's constants, −0.000613 (−0.001380, +0.000150), lower in 5 of 6; the spread's lead on 2,460 spread games is
0.005002 over v4 and 0.003993 over the blend; the correlation of (second forecast − v4) with (RAPTOR − v4) is 0.25.

Closed on the development seasons: they have now been read for this question, and a second construction on them
would be a new protocol with these results already seen. Only games not yet played could settle it. Not tried: a
comparison against v5; any construction with its own playing-time model.

### 2026-11-30 to 2026-12-01, gap run, protocol A: a calibrated scale for v2, registered as `live-2026.27-v2c`

Record: `docs/live/registration-v2c.md`, `docs/live/evaluation-v2c-stage-a.json`, and `2026-11-30-gap-run/`
(`protocol-A-calibration.md`, `build-brief-A.md`, `research.md`, `research.json`, `departures.md`,
`v2c-operating-characteristics.json`, the outside review). Research scripts are outside the repository
(`/Users/bilguutei/dev/548-gap-out/A/`); the gate and the property tests reproduce from the repository alone.

Question: v1 and v2 turn a margin into a probability with a spread of about 10.9 points, and final margins miss by
about 13.4. Does one number that widens the spread, `p_c = Phi(k * Phi^-1(p))`, correct it?

| Tried | Result | Standing |
|---|---|---|
| k by no-intercept probit on v2's 3,690 development games | 0.8528 (0.7792, 0.9304); by season 0.877, 0.787, 0.884 | k = 0.85 by the rule fixed in advance |
| The same for v1 on 10,749 games | 0.873 (0.828, 0.920); below 1 in 8 of 9 seasons | Robustness line |
| An intercept; six month groups; thirds of the favourite's size; the logit scale | Intercept +0.014 (−0.031, +0.057); month and size intervals wide and overlapping; logit 0.844 | Diagnostics, not candidates |
| v2 with k fitted on the other two seasons | Brier −0.000560 (−0.001304, +0.000170), 3 of 3 seasons; logit slope 0.838 → 0.996 | Retrospective cross-validation |
| v1 with k fitted on earlier seasons only | −0.000492 (−0.000804, −0.000187) on 8,289 games, 7 of 7 seasons; slope 0.837 → 0.928 | The one forward check |
| The same wider spread in the season simulator (12.35 points) | Make-playoffs Brier +0.000221, −0.000157, +0.000741 at Dec 1, Feb 1, Apr 1; pooled higher | **Null: not in the candidate.** Widening the simulator does not improve season odds |
| Design of the live reading, by simulation | A real effect of the estimated size reads "confirmed" 10% of the time at 500 games and "supported, not established" 59%; no effect reads "supported" 21% | The reading is a description in fixed words, not a test with power |

The registered development check (a reproduction, run once in a fresh clone of the frozen head on 2026-12-01) passed
C1 to C4 with the numbers above. gpt-6-astra reviewed the registration before the freeze; its seven findings (the
eligibility window, cancelled games, a reading that later rows cannot move, and four wordings) were all applied.
v2c is a registered candidate: it writes no seal, the job is unchanged, and its one live reading is taken at the
500th counted game from 2026-12-02. Publishing it is the owner's decision.

Looks at the development seasons in this run: the lead's scorecard looks, protocol A (research, one smoke run of the
gate, the registered gate), protocol C (one measurement and the lead's recomputation of its primary number), and
protocol B, entered separately when its numbers exist.

### 2026-11-30 to 2026-12-01, gap run, protocol B: what a later reading of the injury report is worth

Record: `2026-11-30-gap-run/` (`protocol-B-late-report.md`, and `B/`: `timing.md`, `report.md`, `results.json`).
Run by a research agent for the session lead; scripts, the per-game outputs and 1,084 newly downloaded report files
are outside the repository (`/Users/bilguutei/dev/548-gap-out/B/`). The arms, endpoints and decision rule were fixed
before any number; the availability rule was fixed in `timing.md` before any arm ran.

Question: v2, v4 and v5 seal their final forecast with the report at 60 minutes before tip. On the report-era
development seasons (2021-22 to 2023-24, 3,690 games), how much lower does the same model score when it reads the
latest report available 30, 15 or 0 minutes before tip?

Timing facts established first: the host records each report's upload time; 3,225 of 3,226 files were uploaded within
six seconds of their stamp (hourly, at :30), and the one late file was held back. The rebuilt 60-minute arm equals the
registered final report for all 3,962 games, and both baselines reproduce exactly (v4 0.212932, v2 0.213927).

| Arm (minus the 60-minute read; Brier, negative is lower) | v4, 3,690 games | Seasons lower | v2 |
|---|---|---|---|
| 30 minutes | −0.000121 (−0.000484, +0.000247) | 3 of 3 | not lower |
| **15 minutes (primary)** | **−0.000127 (−0.000490, +0.000242)** | 3 of 3 | −0.000002 (−0.000553, +0.000556) |
| 0 minutes (an upper arm; no seal can be made at tip) | −0.000470 (−0.000907, −0.000033) | 3 of 3 | −0.000478 (−0.001151, +0.000195) |

**Standing: not a candidate to build**, by the rule fixed in advance (the 15-minute interval had to lie wholly below
zero with a gain of at least 0.0003; neither holds). The lead recomputed every arm's Brier and the per-season
differences from the agent's per-game outputs: identical. With hourly reports the 30- and 15-minute arms read a later
report only for tips on the hour (−0.000182 there, interval −0.000720 to +0.000351); the 0-minute arm's gain sits in
half-hour tips, where it reads the report stamped at tip (−0.001132, interval −0.001916 to −0.000368). On the 2,460
spread games the spread's lead over v4 is 0.005002 at 60 minutes, 0.004834 at 15 and 0.004659 at 0. Between the
60- and 15-minute reports: Questionable to Available 1,543, Questionable to Out 1,278, Probable to Available 785,
Doubtful to Out 315, new listings 366.

Finding: most of what "telling v4 who played" was worth (register, 2026-11-23) is not in any report a seal could
read; a later report recovers about a tenth of it. Limits: reports were hourly in these seasons and are every
15 minutes now, which this replay cannot price; v4's status table was fitted on 60-minute reports and not refitted;
three seasons. Live timing facts (no result read): all 211 v2 final seals were written 59.5 to 59.8 minutes before
tip, and a usable report existed in every 15-minute slot of the last hour. May be retested only with seasons that
have 15-minute reports.

### 2026-12-08, `live-2026.27-v2m` (a new rule for expected minutes): development check and shadow wiring

Record: `docs/live/registration-v2m.md` (disclosure, estimator, check, Stage B, "Wiring as built"),
`docs/live/evaluation-v2m-stage-a.json`, and the decision record `docs/live/research/2026-12-08-minutes/`
(`brief.md`, `decisions.md` and the reference scripts in `fable-reference/`).

- **Protocol, fixed before the check.** v2 with only its expected-minutes rule changed: a decayed mean per game at
  half-life 5, blowout weights 1 to a 15-point margin falling to 0.2 at 25 and beyond, and a game in which the
  player played under 70% of his expectation (expected at least 20, at least 3 prior games) held until his team's
  next game, and discarded if he misses it and its final-point report lists him (any reason but G League or a
  coach's decision). No fitted parameter. One registered run on 2021-22 to 2023-24 (2020-21 warm-up), against v2's 3,690 qualifying games at
  the final point; reproductions R1 (v2's numbers) and R2 (rules off returns v2's probabilities) blocking; gates
  M1 to M6 hard.
- **Forms looked at before registration, live 2026-27 season only, minutes only** (no forecast, rating or result
  computed or scored): 17 forms in `forms.py` (decayed means at half-lives 3, 5 and 10, with and without blowout
  weights and a box-only exit rule, and three kinds of median) and 14 in `forms2.py` (the registered mechanics at
  half-lives 3, 4, 5, 7 and 10, and variants of the blowout scale and the short share), plus the lead's six rules
  for eight players in `brief.md`. What they changed: half-life 10 dropped for 5; decay per game, not per weight;
  an exit confirmed by a report row, not by a missed game alone; medians rejected. Disclosed against the choice:
  half-life 3 was marginally better than 5 on four of five minutes-error columns. Nothing was computed on any
  development or closed season before the check.
- **Result: passed** (R1, R2 and M1 to M6), worded "not worse than v2 on the development seasons within the
  registered margins; v2's half-life was fitted on these games and v2m has no fitted parameter". Brier difference
  v2m − v2 +0.0000149 (95% interval −0.000186 to +0.000215, 489 ET dates); log loss +0.000165; by season −0.000139,
  +0.000198 and −0.000014; calibration slope 0.832 against v2's 0.838; season-level odds within every limit at
  Dec 1, Feb 1 and Apr 1. This is not evidence that v2m forecasts better than v2.
- **Wired as a third shadow model** (PR A, the registration's "Wiring as built"): it seals beside v2, v1, v4 and
  v5 from 2026-12-12 and keeps its own record from its first seal; its one reading is taken once at 500 games.
  It is not published; whether it is, is the owner's decision. No number on a game already played was computed
  for it.

### 2026-12-13, status weights banded by expected minutes (D3): passed, candidate `live-2026.27-v2a`

Record: `2026-12-13-review/` (the hashed protocol `research-protocol.md`, `run-log.md`, the review summary, the lead's
memo, Neon's rulings, and the research batch's scripts and outputs under `research/`; two CSVs over 1 MB are kept as
SHA-256 in `docs/live/registration-v2a.md`). Run by a research agent for the session lead, outside the repository
(`/Users/bilguutei/dev/548-review-research/`), on origin/main `594049073` without changes. The candidate's code and
an in-repo reproduction (`scripts/live/evaluate-v2a.ts`) are in the repository.

- **Question** (the Gemini 4 Neon review's finding 1): v2's table charges every Available or Probable listing 0.1863
  of the player's value, and a live look counted 50.3 points of such charge over 268 v2 final seals. Does charging
  A, P and Q by the player's expected minutes do better?
- **Protocol, hashed before any number** (SHA-256 `4ca6d5a0…caf461`): P(did not play | status, band) for A, P and Q
  in bands < 15, [15, 24), ≥ 24 expected minutes at the final report point; O and D unbanded; v2's pooling within each
  band; tables fitted leave one season out on 2021-22 to 2023-24 (2020-21 warm-up). Arms: v2 and v2m, each unbanded
  (A0, B0) and banded (A1, B1). Gate: A1 − A0 interval wholly below zero, or upper ≤ +0.0002 with a correctness gain
  (mean weight on A/P listings with 24+ minutes who played at most halved); slope within 0.02; no season above
  +0.0005; and B1 − B0 meeting the same on v2m's minutes.
- **Result: passed, on the non-inferiority branch with the correctness gain.** A1 − A0 −0.000265 (−0.000618,
  +0.000070); B1 − B0 −0.000234 (−0.000582, +0.000098), by season +0.000126, −0.000645, −0.000184; slopes within
  0.0005; mean weight on playing 24+ minute A/P listings 0.1861 → 0.0183 (v2, n 2,096) and → 0.0213 (v2m, n 2,233).
  The interval is not wholly below zero: this is not evidence that banding forecasts better.
- **Side effect:** listings under 15 minutes are charged more (P and A 0.523, Q 0.756). **Deviation:** the
  development-data refit gives P = A 0.1859, not v2's 0.1863 (the name index leaves out the closed seasons'
  identities).
- **Standing:** registered as `live-2026.27-v2a` (v2m with the banded table fitted on all three seasons by v2m's
  minutes), to be shipped by v2m's path (Neon's ruling R1 (a)), worded "not worse than v2m on the development seasons;
  stops charging players listed Available or Probable who play". v4 and v5 use the same unbanded rule: a known issue,
  unchanged.

### 2026-12-13, the 548 score's team frame and the missing 3PA (D4): two nulls against the review

Record: `2026-12-13-review/research/d4/` (report, results and per-player rows; the research copy of the score code in
`lib/`). Training era 2010-11 to 2019-20 only; the frozen Stage 1 β reproduced to a maximum difference of 0 first.

- **Mover test (the review's finding 2, that `team net / 5` passes team quality off as player value).** For players
  with 500+ minutes on one team in season N and on a different team in N+1 (n 576), the single-season RAPM in N+1
  regressed on the old team's adjusted net / 5 (T) and the within-team box part (W): bT +0.400 (SE 0.093), bW +0.214
  (0.040). bT is not below bW, so there is no evidence that the frame credits teammates' quality to the player. Stayers
  (n 1,469): bT +0.686, bW +0.288.
- **3PA refit (finding 3, that a missed three is priced like a missed two).** Adding three-point attempts to Stage 1's
  lineup regression: 3PA's own coefficient is positive (+0.168 on 2010-20, +0.199 on 2015-19), 3PM falls from 0.776 to
  0.358, the registration's training endpoint is slightly worse (2.80782 against 2.80646), and missed threes become
  cheaper (break-even 15.4% against 18.7%), not dearer. The finding's premise is contradicted.
- **Standing:** no change to `score-2026.27-s1`, Stage 2 or the β in v4 and v5. Both results are nulls against the
  review's findings.

### 2026-12-13, star under-pricing (D5): the shortfall is v4's, not v2's

Record: `2026-12-13-review/research/d5/` (report, results, per-game rows; the per-absentee CSV is kept as SHA-256).
The 3,690 development games, told who played, under v2's own machinery; residual against v2's expected margin with
the actual absentees; OLS with errors clustered by ET date. No gate.

- **The known +0.58 per point charged for 28+ minute absentees is v4's.** It reproduces exactly from the 2026-11-23
  study's stored v4 outputs (+0.580 against +0.214 for the rest). Under v2 on the same three seasons, 28+ absentees
  show +0.05 (0.08). The lead's brief had misattributed the figure to v2.
- **No convexity signal under v2.** Player-level convexity (Σ lostValue²) +0.010 (0.014); multi-injury compounding
  ((Σ lostValue)²) −0.009 (0.004); the as-of 548 score value −0.099 (0.063). The regressors correlate about 0.9, so the
  coefficients of the joint fits are not separately interpretable.
- **Standing:** no action on v2 or v2m. Any star fix belongs in v4's construction; recheck at v4's Stage B reading.
