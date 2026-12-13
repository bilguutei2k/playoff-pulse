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

## Rate limit and resume (2026-12-01T06:29:47Z)

A's build and B's replay were cut off by the Opus rate limit at about 05:01 UTC, 35 minutes after launch.
Both threads were resumed at 06:30 UTC with their files intact (A: four local commits on
feature/v2c-calibration, head be2eb26e, plus uncommitted /record work; B: timing rule fixed in timing.md,
baseline reproduced, header reads 1800 of 1870).

## Lead's review of A's committed work (head be2eb26e), findings to apply before the freeze

Read in full: calibration.ts, params-v2c.ts, v2c-readout.ts, score-v2c.ts, evaluate-v2c.ts,
v2c-params.test.ts, registration-v2c.md. The maths is right (Halley-refined inverse, probit Newton with the
correct information, paired date bootstrap with one seed for all three statistics, words in the brief's
sense). Findings:

1. params-v2c.ts takes V2C_BASE_MODEL_VERSION from LIVE_MODEL_VERSION and the pin test asserts they are
   equal. The day another version is published, v2c would silently follow it or the test would block the
   change. Use the literal "live-2026.27-v2".
2. Disclosure is missing two of the lead's 2026-11-30 looks at the 204 live games: a logit shrink grid
   (0.6 to 1.1; 0.7 scored 0.2094) and a spread grid (10.5 to 14 points; 0.2135 to 0.2096), and an in-sample
   logistic recalibration (0.2089). Add them.
3. Say that k was estimated on regular-season games and that nothing is claimed for postseason games.
4. "Waiting for 900 buys little" understates the table: a real effect reads as supported or confirmed 79%
   of the time at 900 against 69% at 500, and no effect reads so 15% against 21%. State the numbers.
5. Hashes in the registration are refreshed in the last commit before the push; the registration is frozen
   by the push, not by the local commit.

## A, Stop 2 reviewed (2026-12-01T06:33:56Z)

Builder stopped with six local commits (head 02c591b6), checks green (verify, test 1098 passed, lint,
build), /record loaded in Chromium, WebKit and Firefox at two widths with no error. Nothing pushed; gate
not run for the record (one disclosed smoke run to a file outside docs/).

Lead applied the review findings as commit b4eb7115 (base version by name; the lead's other live looks
disclosed; regular-season scope; the 500-against-900 numbers; the page heading says "moved toward 50%").
The four v2c test files pass (23 tests).

Outside review requested (gpt-6-astra, effort high, one capped consult): astra-brief-A.md. Freeze, push and
the gate wait for it.

## Outside review and the fixes before the freeze (2026-12-01T06:40:54Z)

gpt-6-astra reviewed the registration, the readout code and the gate script at local head b4eb7115
(astra-brief-A.md; its answer and the lead's rulings are in astra-review-A.md). Three blocking findings, three
should-change, one note; all seven accepted. The lead applied them: a fixed eligibility window
(2026-12-02 to 2027-04-11, the 2026-27 ledger only), abandoned games after seven days, a season-end
reading, a reading formed on the shortest complete prefix of the append-only ledger with a write-once
archive, and the wording changes. Tests added for each rule (28 v2c tests pass). The readout script was
exercised on a synthetic ledger (reading, archive, refusal to overwrite, running numbers, --all, a
wrong-season file) and run once on the live 2026-27 ledger as fetched on 2026-12-01 01:20 UTC to check that
it accepts the file: it counted no game, because no game on or after 2026-12-02 had been played.

## Freeze, gate and PR (2026-12-01T06:45:32Z)

- Registration frozen by its push: head 75a114c0, 2026-12-01 06:43:28 UTC, before any game of 2026-12-02.
  verify (1103 tests), lint, build green on that tree; /record checked in three browsers at two widths.
- Gate run once in a fresh clone of 75a114c0 at 06:43:52 UTC: passed. C1 slope 0.9956; C2 −0.000560
  (−0.001304, +0.000170); C3 −0.001840; C4 28 tests. Output sha256 2e52996a… (equal to the smoke run's).
- Result and register entries (lead's looks, protocol C, protocol A) committed as 18d96219 and pushed.
- PR #48 opened: https://github.com/bilguutei2k/playoff-pulse/pull/48. Merge is the owner's decision.
- Still open: protocol B (the agent was resumed at 06:30 UTC); its register entry follows its numbers.

## B result (2026-12-01T06:46:23Z): not a candidate

v4, 3,690 report-era games, arm minus the registered 60-minute read (Brier, negative is lower):
C30 −0.000121 (−0.000484, +0.000247); C15 (primary) −0.000127 (−0.000490, +0.000242), 3 of 3 seasons;
C0 −0.000470 (−0.000907, −0.000033). The rule needed C15's interval wholly below zero and a gain of at least
0.0003: neither holds. v2: C15 −0.000002 (−0.000553, +0.000556). Baselines reproduced exactly (0.212932,
0.213927) and the rebuilt C60 equals the registered final report for every game.

Lead's independent check from the agent's per-game outputs: Brier per arm and the per-season differences
are identical.

Lead's reading: a later seal is not worth building on this evidence. The "lineup-time seal" step in the
lead's 2026-11-30 target ladder was too optimistic: what "knowing who played" is worth (0.0016 on spread
games) is mostly knowledge no pregame report carries. The targets are restated in the final report.
