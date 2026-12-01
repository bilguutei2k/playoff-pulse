# Run log, gap run 2026-11-30

Protocols frozen 2026-12-01T04:24:01Z (sha256), before any agent was started:

    8f0e4e4877de45a411ba196778ecd42d24b00787b4935e7933e04c59bd007b2f  run-rules.md
    9fd56c89bc31f0ab9bb8254e9cf83f5b56bca59a983600ac519f2ff6e70c2fcf  protocol-A-calibration.md
    89832b8b6bf675ad62fbc81f62eb538d321a7bcbc6ddf73fcf670df2fc0e9344  protocol-B-late-report.md
    d9f01b907104d6f46349161363578ed8f836eb092befcdb543b697e84be94e11  protocol-C-second-model.md

## Lead's decisions before launch (2026-12-01 04:25 UTC)

- Scope of this run: (A) a registered calibration candidate for v2, `live-2026.27-v2c`, one number k on the
  probit scale; (B) a replay study of reading the injury report later; (C) scoping, then a replay study,
  of a second forecast from the 548 score's player ratings blended with v4.
- Default path for A, on v4's and v5's precedent: a registered development check, then a prospective record
  computed from sealed v2 rows; publication is a separate owner decision. No run on the closed 2024-26
  seasons unless the owner asks for one. No job change: p_c is a function of a sealed v2 probability and a
  constant frozen in the registration commit.
- Dropped from this run: a direct star-absence multiplier. The register's own estimate of its value is
  0.0001 to 0.0002 on game Brier, below the 0.0003 this run treats as worth building.
- No owner questions up front; the merge question is asked once at the end with CI green.

## Agents (Opus 5.5, effort high, started 2026-12-01 04:27 UTC)

- A research: thread:delegated-task:command%3Amcp%3A610b3993-5d89-4f2e-b8b1-a6e3146df27f%3Adelegate-task%3A24e4c3c7-e756-423a-8477-3b22e074fb8a (own worktree, branch feature/v2c-calibration from origin/main)
- B replay:   thread:delegated-task:command%3Amcp%3A610b3993-5d89-4f2e-b8b1-a6e3146df27f%3Adelegate-task%3Ae2e2308c-c249-41fd-a830-229f93e38c7b (outputs /Users/bilguutei/dev/548-gap-out/B)
- C scoping:  thread:delegated-task:command%3Amcp%3A610b3993-5d89-4f2e-b8b1-a6e3146df27f%3Adelegate-task%3Ac33d4b29-a4c6-4183-92f8-388bc17b0684 (outputs /Users/bilguutei/dev/548-gap-out/C)

## C: construction fixed (2026-12-01T04:30:34Z), before any forecast

Scoping returned (nothing computed). Lead's ruling: construction B; primary endpoint moved to 2020-21..2023-24
because 2018-19 and 2019-20 fitted the score's constants; construction A as a diagnostic arm only.

    08433cba290d007ab1dd3041e0b1c2be33fb1a3bf5d4dcb035f0e69bdc3cd9b2  protocol-C-amendment-1.md
    26f32146465f8caf6ebe61d3e181457b3a460ca89efe89c7409611a0fd04d0f3  /Users/bilguutei/dev/548-gap-out/C/scoping.md

- C measurement started in the same thread (task node:delegated-task:command%3Amcp%3A610b3993-5d89-4f2e-b8b1-a6e3146df27f%3Athread-send%3A64f51b95-e194-44c5-82e0-3199a24a9bdf).

## C result (2026-12-01, about 04:40 UTC): a null by the fixed rule

Primary, B50 against v4 on 2020-21 to 2023-24 (4,770 games): −0.000918 Brier, interval −0.001883 to
+0.000051, better in 4 of 4 seasons (−0.000750, −0.001408, −0.000610, −0.000885). The rule needs the whole
interval below zero; the upper end misses by 0.00005. Recorded as a null.

Lead's independent check (own probit fit, own blend, own bootstrap seed, from the agent's rating sums and
the residual study's table): point −0.000918 and all four season values identical; interval −0.001878 to
+0.000047; 96.8% of bootstrap draws below zero. The agent's numbers are right, and the result sits on the
rule's edge.

Secondary: six seasons −0.000613 (−0.001380, +0.000150), 5 of 6; BW −0.000745 (−0.001263, −0.000225);
lineup part against box only (B50 − B50_A) −0.000529 (−0.001013, −0.000055); market lead on 2,460 spread
games 0.005002 over v4, 0.003993 over B50; correlation with what RAPTOR carried 0.25.

Lead's reading: not a candidate under the rule. The direction is consistent and the size (about 0.0009, a
fifth of the market's lead) is worth one prospective test, which the development seasons can no longer
give: they have now been read for this question. No second construction is tried on them.

## A, Stop 1 reviewed (2026-12-01T04:49:23Z); rulings in build-brief-A.md

Research returned: k 0.8528 (0.7792, 0.9304) → k_reg 0.85; v2 leave-one-season-out −0.000560
(−0.001304, +0.000170), 3 of 3; v1 forward chaining −0.000492 (−0.000804, −0.000187), 7 of 7; slope
0.838 → 0.996; simulator spread fails the inclusion rule (pooled +0.000268); Stage B power low on every
rule (at true kappa 0.85, N 900: R1 15%, R2 36%, R3 48%).

Lead's rulings: k_reg 0.85; candidate covers single games only; no closed-season run for this candidate
(registration.md, G3 result: "Any correction must be a new version chosen on prospective data"); live
readout = one reading at the 500th counted game from 2026-12-02, four fixed words, operating
characteristics in the registration; publication stays the owner's decision.

    021fba7fe30acc0b9f01c44d3df3118acd046df6556275b3c1a5166101757a14  build-brief-A.md
