# Protocol C: a second, differently built forecast to blend with v4 (replay study)

Written by the lead on 2026-11-30, before any number below was computed. Read `run-rules.md` first.

## Question

On 2026-11-30 the lead found that a fixed 50/50 log-odds blend of v4's replay with FiveThirtyEight's
archived RAPTOR game forecast scored 0.0021 better than v4 alone on 4,599 games of 2019-20 to 2022-23
(interval −0.0036 to −0.0006, better in 4 of 4 seasons) and cut the market's lead on the 2,460 spread
games from 0.0050 to 0.0033 (`/Users/bilguutei/Desktop/548-reviews/2026-11-30-scorecard/analyze_blend.py`).
RAPTOR is gone. Can 548 build its own second forecast, from player ratings it already has, that earns part
of that gain when blended with v4? The register's earlier blend (v4 with v1) was null: v1 is the same kind
of model as v4. The second forecast has to be built differently to help.

The material: the 548 score (`src/lib/score/`, `docs/score/plan.md`, registrations under `docs/score/`):
a signed player rating per 100 possessions, the sum of a box-score value and a lineup part, with raw and
built data for 2010-11 to 2025-26 in `/Users/bilguutei/dev/548-score` (read-only; the data is git-ignored
and exists only there).

## C0. Scoping (do this first, then stop)

Answer, from code and files, computing no forecast:

1. Can the score's engine produce each player's rating **as of a past date using only games before that
   date**, for 2015-16 to 2023-24? At what dates (every day, 21-day checkpoints)? At what compute cost?
2. Which development seasons are inside the data that fitted the score's frozen parameters, and which are
   outside? (A forecast on seasons that fitted the weights is in-sample for the weights. Say which.)
3. What v4 already uses of the same information (its box observation; v5's on-court observation), so the
   second forecast is not v4 again.
4. The simplest honest construction of a pregame margin from the ratings: team strength as the
   minutes-weighted sum of ratings over the players expected to play. Where do expected minutes come from
   without leaking the game itself (v4's own expected minutes are one option)? How are absences applied on
   report seasons and on seasons without reports?
5. A recommended construction with every choice listed, and what it would cost to run for 2015-16 to
   2023-24.

**Stop and report** (`/Users/bilguutei/dev/548-gap-out/C/scoping.md`). The lead fixes the construction
before any forecast is computed, so that the construction cannot be tuned on its own result.

## C1. Measurement (only on the lead's go, with the construction fixed in writing)

Arms (fixed):

- S: the second forecast alone. Its margin-to-probability spread and its home-court term are fitted by
  forward chaining (on seasons before S's season only).
- **B50: the fixed 50/50 blend of v4 and S on the probit scale (primary).** No fitted weight.
- BW: a blend weight fitted by forward chaining (secondary).

Protocol: forward chaining, held-out seasons 2018-19 to 2023-24 (the residual study's 7,059 games), v4
from the residual study's table (reproduce 0.212104 on 10,749 games first).

Endpoints: Brier and log loss of each arm minus v4 (negative is better), interval, per season; the logit
calibration slope of B50; on the 2,460 spread games, the market's lead over B50; and, on 2019-20 to
2022-23, the correlation between (S − v4) and (RAPTOR − v4) on the probit scale, which says whether S
carries what RAPTOR carried.

Decision rule (fixed now): B50 becomes a candidate for a registered version in a later run only if its
Brier interval against v4 is wholly below zero on the 7,059 held-out games and it is better in at least
5 of the 6 seasons. Anything less is recorded as a null in the register. Do not tune the construction
after seeing a result; a second construction is a new protocol.

## Output

`/Users/bilguutei/dev/548-gap-out/C/`: `scoping.md`, then `results.json` and `report.md`.
