# Protocol C, C1: choices the amendment does not cover (written before any probability was formed)

Written 2026-11-30 after the reproduction check (`repro.json`) and the coverage count (`coverage.json`),
before S, S_A or any blend was computed. Each choice is the one that uses less information, or no extra
information at all.

1. **v4 dates without a score game.** A v4 game whose ET date has no built score game (only Chicago or New
   Orleans games in 2015-16 to 2017-18) takes its ratings from the walk's next date event in the same
   season. No score game lies between the two dates, so the ratings are those from games before the v4
   game's own date: no extra information. (Every v4 game found an event; none fell after a season's last
   score date.)
2. **BW's z_S on its fit seasons.** S on 2015-16 cannot be forward-chained (no earlier season), so for scored
   season s, BW's three coefficients are fitted on seasons 2015-16 to s−1 with z_S computed there by the
   S fit used for season s (a, b fitted on 2015-16 to s−1). Every number in the BW fit therefore comes
   from seasons before s; S's two parameters are in-sample on those fit seasons only. The alternative
   (out-of-fold S per fit season) would drop 2015-16 from BW's fit.
3. **Logit calibration slope.** b in a logistic regression of the result on [1, logit(p_B50)] by maximum
   likelihood, reported on the primary 4,770 games and on the six-season 7,059.
4. **RAPTOR join.** Exactly `analyze_blend.py`'s: ESPN team IDs to 538 codes, date ±1 day, regular season,
   538's `raptor_prob1` (games where only CARM-Elo exists are not RAPTOR and are left out of the
   correlation), seasons 2019-20 to 2022-23. z = Φ⁻¹(p).
5. **Numerics.** Φ is `statistics.NormalDist().cdf`, Φ⁻¹ is `statistics.NormalDist().inv_cdf` (Wichura's
   AS241, about 1e-16 relative accuracy); probabilities are clipped to [1e-12, 1 − 1e-12] before Φ⁻¹ and in
   log loss (no game is expected to reach the clip; the count is reported). Probit and logistic fits by
   Newton–Raphson to a step below 1e-12. Bootstrap: `random.Random(20261130)`, 10,000 draws of whole ET
   dates with replacement within each game set, every comparison of a set computed on the same draws;
   2.5th and 97.5th percentiles of the paired mean difference (a draw's sum of game differences ÷ its
   number of games). Log loss is natural log.
