# Outside review of a registration before it is frozen: candidate `live-2026.27-v2c`

You are reviewing, read-only, a pre-registration for a small change to an NBA win-probability model (548,
repository playoff-pulse). Your job is to find what is wrong or weak **before** the registration is frozen
and its gate is run. Do not edit anything. Do not run the gate script. Do not compute anything on game
results.

## Where to read (all under one checkout; read only these)

Checkout: `/Users/bilguutei/.t3/worktrees/playoff-pulse/t3-54d6faef-bd1886c1872d027c` (branch
`feature/v2c-calibration`, local head b4eb7115 or later; nothing pushed).

1. `docs/live/registration-v2c.md` (the document under review; read it all).
2. `src/lib/season/calibration.ts`, `src/lib/season/params-v2c.ts`, `src/lib/season/v2c-readout.ts`.
3. `scripts/live/evaluate-v2c.ts` (the gate, not yet run) and `scripts/live/score-v2c.ts`.
4. `docs/live/research/2026-11-30-gap-run/protocol-A-calibration.md` and `build-brief-A.md` (what was fixed
   in advance), and `research.md` beside them (what was then found).
5. For context only, the sentence this candidate answers: `docs/live/registration.md`, "2026-11-01, G3
   result" ("Any correction must be a new version chosen on prospective data").

## What the candidate is

One number: `p_c = Phi(0.85 * Phi^-1(p))` applied to the published model's sealed home win probability.
k was estimated on development seasons (no-intercept probit, 3,690 games), a registered reproduction on
those seasons is the gate, and one live reading at the 500th game from 2026-12-02 follows, in four fixed
words. It writes no forecast of its own: it is a function of rows already sealed.

## Questions, in priority order

1. **Integrity.** Is any look at data missing from the disclosure? Does anything let a number on the closed
   seasons (2024-25, 2025-26) or on an already-played 2026-27 game enter the gate or the live reading? Is
   the git order right for a pre-registration (gate output absent, constants pinned)?
2. **The live reading.** Can the counted-games rule (first 500 in tip order, waiting on earlier unfinished
   games, the scored seal) be gamed, go wrong, or stall? Are the four words well defined and exhaustive? Is
   anything about the reading left to a later choice that should be fixed now?
3. **The statistics.** Is the estimator of k sound and is rounding to two decimals harmless? Is the
   leave-one-season-out check a fair out-of-sample check for a constant fitted on the pooled seasons? Are
   gates C1 to C3 meaningful or decorative? Is the operating-characteristics simulation an honest guide
   (independence of games, drawing z from development forecasts, days of 7 games), and does the document
   read its table correctly?
4. **The code.** Any error in `inverseNormalCdf`, the probit fit, the date bootstrap, or the word logic.
5. **The words on the page.** Does any sentence claim more than the evidence gives?

## Answer format (strict)

At most 450 words. Findings ranked: **Blocking** (must change before the freeze), then **Should change**,
then **Notes**. Each with file and line, one or two sentences, and the fix you would make. If you find
nothing blocking, say so in the first line. No summary of what the documents say.
