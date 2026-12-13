# Gemini 4 Neon review, 2026-12-12: verified summary

Four runs on `brief.md`: A (forecast, 548 impact, 548 score) and B (Top 20), each at medium and at xhigh thinking.
Raw answers are in `gemini-review-{A,B}.md` and `gemini-review-{A,B}-xhigh.md`. The lead checked each finding against
the code and the data; the verdict follows each one.

## Holds up

1. **"Available" (and "Probable") listings charge playing stars** (A, both runs). The status table gives P(out) 0.1863
   to both statuses; it was pooled because the raw rate for Available was higher. Verified live: 268 v2 final seals
   carry 301 Available listings, worth 50.3 points of charge in total. Giannis Antetokounmpo listed Available costs
   Miami about 0.84 points almost every game.
   Check: on 2021-22 to 2023-24 reports, P(did not play | Available or Probable) split by expected minutes (≥ 24 vs
   < 15). A fix is a new version or a policy revision.
2. **`team net / 5` in the 548 score lets team quality pass as player value** (A and B, both runs). The team-level
   RMSE test cannot see it, since teammates' shares sum back to the team. It also feeds the Top 20's credit share:
   verified, because `pieceRating` uses `seasonPieceRatings`, which adds the team's adjusted net.
   Check: on 2010-20 movers, regress the new team's result separately on the prior `team net / 5` and on the
   within-team box part.
3. **Stage 1 has no 3PA term** (A). A missed three costs the same as a missed two (−0.415), and the break-even on threes
   is 18.7%. 3PM likely carries spacing and era effects, and v4/v5 reuse these β.
   Check: refit on 2010-20 with 3PA, and compare β across 2010-14 and 2015-19.
4. **Star under-pricing (+0.58 per point charged): linear charge, flat replacement, and Game Score's compressed top**
   (A). The top 25 span 1.8× in 548 impact but 2.7× in the 548 score. The xhigh run's "41% shrink" arithmetic is
   right (steady-state weight on own data 0.594), but it is nearly the same at 15 and 35 minutes (0.592 vs 0.594), so
   the fitted beta absorbs it. It is not a star-specific cause.
   Check: on dev games with actual lineups, regress the residual on lostValue, lostValue², and
   (548 score × minutes − lostValue).
5. **Top 20 trait panel** (B): up to ±4 points in a band where gaps are about 0.6, and it decides first place.
   Agrees with the earlier Astra review and the lead's view.
6. **Top 20 age curve in raw points per 100 hits low-spread metrics harder** (B): on the on-court part, ±1 is about
   1.1 SD. Check: scale it by each metric's SD, or switch it off.

## Plausible, lower priority

- The season simulator concentrates playoff and title odds on favorites: sigma 10.5 and playoffSpread 1.1 give an
  effective playoff scale of about 9.5. Check: series calibration on dev seasons.
- v5's on/off term and Stage 2's δ would double-count the same stints if both ever fed one number. Not the case today.
- Stage 2's ρ = 1 never decays δ for aging or returning players. It was chosen on the training era.

## Wrong (fault in the brief)

- "pts/75 × relative TS punishes volume below average efficiency" (B, both runs). The engine uses rts = TS / league
  TS, a ratio near 1 (`engine.ts:353`, `build-inhouse.ts:637`), so volume always helps. The brief said "relative TS"
  without defining it.

## Challenges to decisions (owner's call)

- v2m publishes Dec 15 on a non-inferiority gate (+0.000015), while v2c waits for its 500-game reading although its
  evidence is stronger: development −0.00056, live slope 0.74, and a quick live read of −0.0031 on 272 games. Raised
  by both A runs.
- Top 20 pick (both B runs): Astra's budget (panel off, Winning 14), plus dropping the availability and out-long
  charges because the question says "at full health". The medium run also proposes a within-team credit share.

## Left alone (Gemini's view)

Governance and the prospective gates; keeping the 548 score out of the forecast until Stage 3; position-neutral
weights; investing in v4 rather than patching v2.
