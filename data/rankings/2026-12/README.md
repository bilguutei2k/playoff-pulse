# 548 Top 20, December 2026

Files in this folder:

| File | Written by | What it is |
|---|---|---|
| `criteria.json` | by hand; `c` by `build-ranking.ts --freeze-c`; `winning.playoffLift.expectation` by `fit-playoff-expectation.ts --write` | Every weight and parameter of criteria v1 as the Stage 2 and 2b briefs pin them down |
| `outside/` | `scripts/rankings/build-outside.ts` | Compact copies of the outside data, keyed by ESPN athlete ID, with `sources.json` |
| `inhouse.json` | `scripts/rankings/build-inhouse.ts` | The in-house dataset (box lines, stints, on/off, team seasons, availability, series, 548 score values, team records) |
| `ranking.json` | `scripts/rankings/build-ranking.ts` | The ranking: every player's components, pillars, load, availability, playoff runs, display fields |
| `evidence.json` | `scripts/rankings/build-evidence.ts` | Evidence for the trait panel, top 40 by pre-panel score, alphabetical (also written as `/Users/bilguutei/dev/548-top20/out/evidence-sheets.md`) |
| `status.json` | the lead (optional) | Players out for the season (removed from the list) and out long (× `availability.outLongFactor`) |
| `panel.json` | the lead (optional) | Trait-panel grades: athlete ID → grader → `{ scalability, playoffTranslatability, defensiveVersatility }` |
| `commentary.json` | the lead | The page's words: standfirst, intro, each top-20 player's kicker, body and why, the just-missed lines, omissions, disagreements and status notes. Never edited by a script |
| `variants.json` | `scripts/rankings/build-variants.ts` | The top 30 (athlete ID, rank, score) under each "If you weigh it differently" variant, from the same engine with c, the lift fit and the panel as published |
| `page.json` | `scripts/rankings/build-page-data.ts` | Only what `/top-20` shows, every figure computed (pool ranks among the 240 pool players only, media consensus, pre-panel rank); under 400 KB |

Without `status.json` and `panel.json` the build removes nobody, applies no out-long factor and
gives every player 0 panel points.

## After adding status.json and panel.json (the lead's step)

Run from the repository root. This does not refreeze `c`:

```sh
corepack pnpm exec tsx scripts/rankings/build-ranking.ts && corepack pnpm exec tsx scripts/rankings/build-evidence.ts
```

The evidence sheets only change if `status.json` removes someone from the top 40. Never pass
`--freeze-c` at this step. `c` stays frozen at the value in `criteria.json`, which was set with
neither file present.

## Rebuilding from a clean state

Run every command from the repository root (`feature/top-20`) after `corepack pnpm install`.

These are read-only inputs outside the repository:

- `/Users/bilguutei/dev/548-score/data/historical/raw/score/` holds the 548 score's built
  games 2023-24 to 2025-26 and its raw summaries. Nothing here writes to it.
- `/Users/bilguutei/dev/548-top20/external/` holds the outside data: `manifest.json`,
  `crosswalk.json` and `parsed/`, fetched by the outside-data agent.

Scratch output goes to `/Users/bilguutei/dev/548-top20/out/`. Nothing below writes under
`data/live`, `data/season`, `data/score`, `docs/` or `src/lib/{season,model,score}`.

```sh
# 1. Live season, read from the live-data branch into scratch (the build used commit 9dfee23d).
git fetch origin live-data
mkdir -p /Users/bilguutei/dev/548-top20/out/live
git archive 9dfee23d14bd89a37c4565208702121de78fa52b data/live | tar -x -C /Users/bilguutei/dev/548-top20/out/live

# 2. Playoff games 2023-24 to 2025-26: ESPN summaries (restartable; 8 games of 2026 return 404),
#    then box lines, stints and did-not-play lists into out/playoff-games and out/rosters.
corepack pnpm exec tsx scripts/rankings/fetch-playoff-summaries.ts
corepack pnpm exec tsx scripts/rankings/build-history-extras.ts

# 3. ESPN bios of pool players missing from parsed/espn_bios.json (cached under external/raw; never refetched).
corepack pnpm exec tsx scripts/rankings/fetch-espn-bios.ts

# 4. In-house dataset, outside copies, then the in-house dataset again (it reads outside/ids.json,
#    teams.json and series.json for Basketball Reference playoff minutes and credit shares; the pool stays 240).
corepack pnpm exec tsx scripts/rankings/build-inhouse.ts
corepack pnpm exec tsx scripts/rankings/build-outside.ts
corepack pnpm exec tsx scripts/rankings/build-inhouse.ts

# 5. Playoff-lift expectation, fitted once (n = 372, a = 0.471, b = 0.749). Already frozen in criteria.json;
#    rerun with --write only if the criteria file is lost or the brief changes the fit rule.
corepack pnpm exec tsx scripts/rankings/fit-playoff-expectation.ts

# 6. Ranking. --freeze-c sets c so the top score before panel points is 96.0, computed without
#    status.json and panel.json (c = 0.1794 for this build). Then the evidence sheets.
corepack pnpm exec tsx scripts/rankings/build-ranking.ts --freeze-c
corepack pnpm exec tsx scripts/rankings/build-evidence.ts

# 7. Checks (print only): cross-checks and the absence list; the amendments' effects. Pass a
#    Stage 2 ranking.json (git show 02941f6b:data/rankings/2026-12/ranking.json > /tmp/stage2.json)
#    to verify that the draft is reproduced exactly with both amendments off.
corepack pnpm exec tsx scripts/rankings/report-checks.ts
corepack pnpm exec tsx scripts/rankings/report-amendments.ts /tmp/stage2.json

# 8. Tests and lint.
corepack pnpm exec vitest run tests/rankings.test.ts
npx eslint src/lib/rankings scripts/rankings tests/rankings.test.ts
```

## The page (/top-20)

Run from the repository root after the ranking is final and `commentary.json` is in place. None
of these steps changes a score, weight or rank: `ranking.json` is their input.

```sh
# 9. Variants: reruns the engine seven ways and writes variants.json.
corepack pnpm exec tsx scripts/rankings/build-variants.ts

# 10. Headshots: ESPN's headshot of ranks 1 to 30, fetched once (an existing file is kept), at most
#     480 px wide, WebP under 60 KB, into public/headshots/nba/{athleteId}.webp. WebP comes from the
#     sharp that Next.js already depends on. A missing file shows an initials block on the page.
corepack pnpm exec tsx scripts/rankings/fetch-headshots.ts

# 11. Page data: page.json from ranking.json, criteria.json, status.json, panel-graders/, outside/media.json,
#     variants.json, commentary.json and the headshots present. Without commentary.json it uses the
#     layout fixture tests/fixtures/top20-commentary.json and says so (never ship that). It fails when any
#     of the top 20 lacks a kicker, body or why.
corepack pnpm exec tsx scripts/rankings/build-page-data.ts

# 12. Page tests (page.json reproduced exactly, arithmetic, commentary, variants, copy against the claims ledger).
corepack pnpm exec vitest run tests/top20-page.test.ts tests/top20-claims.test.ts
```

## Scoring in one paragraph

The score is 50 plus the pillar points, minus the availability cost and the out-long cost. It
is exact in hundredths.

- Pillar points are c × Σ weight × z, where z is the anchored score for playoff resume, awards
  and media.
- Panel points are added inside the eye test.
- Positive Impact and Production points are multiplied by the load factor
  L = min(1, m / 30). m is the recency-weighted minutes per game played, over the regular
  season and playoffs.
- Availability multiplies the part above 50 by 0.75 + 0.25 A.
- A player listed out long has the remaining part above 50 multiplied by 0.95 after that.

`ranking.json`'s `notes` give every formula.
