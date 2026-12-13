# Protocol C, amendment 1: the construction and the endpoint, fixed before any forecast

Written by the lead after reading the scoping note (`/Users/bilguutei/dev/548-gap-out/C/scoping.md`) and
before any forecast, rating, margin or accuracy number of this study exists. It replaces the parts of
protocol C that it names; everything else in protocol C and in the run rules stands.

## The construction (fixed)

**Construction B of the scoping note, rules 1 to 7 as written there**, with the note's addition to rule 6:
the fit of S's home term and spread excludes every 2015-16 to 2017-18 game involving Chicago or New
Orleans. In words: each player's rating on the game's date is the score's box value plus its lineup part,
both from games before that date; a player with no box value takes −7; weights are v4's own pregame
expected weights; the margin is home minus away with no other offset; the probability is a probit on home
court and that margin fitted on earlier seasons only, from 2015-16; a game with no S is left out of the
fit and, when scored, takes v4's probability (counted and reported).

## Why the endpoint changes (a departure, recorded before any result)

The scoping note established that every frozen constant of the score was fitted on 2010-11 to 2019-20, and
that its decay and shrinkage were tuned on predicting those seasons' margins. Two of protocol C's six
held-out seasons (2018-19, 2019-20) are therefore inside the data that tuned S's ratings. A gain there
could be the tuning. The lead did not know this when protocol C was written.

## Endpoints and decision rule (replace protocol C's)

- **Primary: B50 against v4 on 2020-21 to 2023-24** (the four seasons outside the score's fitting data;
  4,770 games). B50 = `Phi(0.5 * Phi^-1(p_v4) + 0.5 * Phi^-1(p_S))`, no fitted weight.
- **Decision rule:** B50 becomes a candidate for a registered version in a later run only if its Brier
  interval against v4 on those 4,770 games is wholly below zero **and** it is better in at least 3 of the
  4 seasons. Anything less is recorded as a null.
- Secondary, reported and labelled: the six-season reading on 2018-19 to 2023-24 (7,059 games), marked as
  including two seasons that fitted the score's constants; S alone against v4; BW against v4, where BW =
  `Phi(c0 + c1 * z_v4 + c2 * z_S)` with the three coefficients fitted on all seasons before the scored
  season, from 2015-16 (same Chicago and New Orleans exclusion); the logit calibration slope of B50; the
  market's lead over v4 and over B50 on the 2,460 spread games (2021-22 and 2022-23, both outside the
  score's fitting data); and the correlation, on 2019-20 to 2022-23, between `z_S − z_v4` and
  `z_RAPTOR − z_v4` (RAPTOR from `/Users/bilguutei/Desktop/548-reviews/2026-11-30-scorecard/`,
  `nba_elo_538_wayback.csv`, joined as `analyze_blend.py` there does it).
- **One diagnostic arm, never eligible for the rule:** construction A (the box value alone, everything else
  identical), giving S_A and B50_A on the same games. Its only purpose is to say whether any gain of B50
  comes from the lineup part or from averaging two differently built estimates of the same information.

## Limits to state in the report

The comparator is v4's replay, not v5's; a candidate would have to show its gain against v5 as well. The
weights are v4's, so S carries none of the playing-time knowledge RAPTOR had. Four seasons are a small
number of clusters. v4's own parameters were chosen on these seasons.

## Order of work

1. Run the v4 replay with weight capture; its probabilities must equal `games.csv` to six decimals on all
   10,749 games (and give 0.212104) before anything else is read.
2. Count, before forming any probability, how many player-weights and how many games lack a score rating,
   per season. Report it. Do not change the construction because of it.
3. Form S and S_A, the blends, then the endpoints, in that order, once.
