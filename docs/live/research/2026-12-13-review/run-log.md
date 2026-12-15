# Run log: 548 review follow-up

- 2026-12-12: Gemini 4 Neon review (brief.md); four split runs; verified summary in summary.md.
- 2026-12-13 ~06:50 UTC: lead's decision memo (decision-memo.md); Neon's rulings (neon-decisions.md) adopted as written.
- 2026-12-13T06:51:55Z: research-protocol.md frozen before any D3/D4/D5 number was computed.
  SHA-256 4ca6d5a0e8adb3a21d97a36fb8d6d71b386ef0ace29ee2002263a800d6caf461
- Mechanical choices by the lead (not changes to Neon's rulings):
  - PR #49 is brought up to date by merging origin/main into feature/top-20, not by rebasing. Same result, and no
    force-push.
  - D3 intervals use the project's paired date bootstrap rather than a per-game bootstrap.
  - D3 estimates its tables leave-one-season-out, because v2's table was fitted on the same three seasons.
- 2026-12-13T07:07:30Z: research batch done (/Users/bilguutei/dev/548-review-research/). The lead recomputed
  D3 from d3/rows.csv and d3/listings.csv: A1−A0 −0.000265, B1−B0 −0.000234, per season identical; date bootstrap
  (4,000 draws) upper ends +0.000087 / +0.000108, under +0.0002. Correctness gain 0.1861 → 0.0183 (n 2,096) and
  0.0213 (n 2,233). D3 passes. D4 does not support review findings 2 and 3. D5: the star shortfall is v4's; the
  lead's brief had misattributed it to v2.
  ruling-request-2.md sent to Neon.
- 2026-12-13T07:08:20Z: Top 20 Stop 1 reviewed (local d8b053ae7, branch top20-revise; v1 reproduced on
  all 531 players; c 0.1477, top 98.01; live data a7289aaf, games through Dec 12).
  - Rulings: per-variant c at targetTop 98; age-scale SDs before shrinkage kept; the availability variant is labelled
    with the Dec 9 out-long list; the 57-player line mismatch must be explained or fixed.
  - Copy: no model names on the page.
  - Sent "continue".
- 2026-12-13T07:09:41Z: Neon ruling 2 (neon-decisions-2.md): R1 (a), register live-2026.27-v2a by v2m's path;
  R2 to R4 as the lead proposed. The v2a builder was launched with brief-v2a-build.md (branch feature/v2a-shadow); it
  stops at Stop A before the freeze push.
