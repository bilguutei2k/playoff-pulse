# 548 review research batch: D3, D4, D5 (2026-12-13)

Protocol: `research-protocol.md`, SHA-256 `4ca6d5a0e8adb3a21d97a36fb8d6d71b386ef0ace29ee2002263a800d6caf461`
(verified before starting). Code: worktree branch `research/review-2026-12-13` at origin/main `594049073`, with no
changes to the repo. Run order: D3, D5, D4. Development data only. No season after 2023-24 was read: D3 and D5 go
through `dev-data.ts`, and the score loaders refuse later seasons; the files read are listed in each `results.json`.

- `harness-check.json`: step 2 of the brief. v2's reference is 3,690 / 0.213927 / 0.616843, and the frozen Stage 1
  β match fit.json with max diff 0. Both passed before any measurement.
- `d3/`:
  - `report.md`;
  - `results.json`: the gate, arms, folds and final tables;
  - `rows.csv`: per game, A0, A1, B0, B1, and v2 and v2m as published;
  - `listings.csv`: per final-point listing, with minutes, lost values and each arm's weight;
  - `harness-first-run-strict-check.json`: the first run, stopped by a check that required the dev-data in-sample
    table to equal v2's published counts. The difference comes from the name index. That run produced no numbers;
    see the report's disclosures.
- `d5/`:
  - `report.md`;
  - `results.json`;
  - `rows.csv`: per game, residual and S1 to S4;
  - `absentees.csv`;
  - `v4-known-split.json`: the +0.58 / +0.21 split recomputed from the 2026-11-23 study's stored v4 outputs.
- `d4/`:
  - `report.md`;
  - `a-results.json` and `a-rows.csv`: the mover test;
  - `b-frozen11.json` and `b-with3PA.json`: the 3PA refit;
  - `lib/`: the research copy of `box-model.ts`, `book.ts` and `score-data.ts`. Imports are rewired; 3PA is added
    only when `D4_3PA=1`. The copy is verified identical to the original otherwise.
- `scripts/`: `check.ts`, `d3.ts`, `d5.ts`, `d5_v4_sanity.py`, `d4a.ts`, `d4b.ts`, `common.ts`. Run the TypeScript
  from the worktree: `corepack pnpm exec tsx /Users/bilguutei/dev/548-review-research/scripts/<name>.ts`.
  `d4b.ts` runs twice, once with `D4_3PA=1`.
