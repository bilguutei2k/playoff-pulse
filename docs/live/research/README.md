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
