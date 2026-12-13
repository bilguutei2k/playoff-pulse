# 548 Top 20, December 2026

Criteria v2, built on 12 December 2026 from data through that date. The December 1 edition used
criteria v1 (its parameters are kept in `tests/fixtures/top20-criteria-v1.json`). v2 removes the
trait panel, measures credit share against the team's own average, scales the age curve per
metric, drops the availability charges and halves the weight of playoff lift (8 to 4 points,
shrinkage 500 to 1,000 playoff minutes). The panel's files (`panel.json`, `panel-graders/`) were
removed with it.

Files in this folder:

| File | Written by | What it is |
|---|---|---|
| `criteria.json` | by hand; `c` by `build-ranking.ts --freeze-c`; `winning.playoffLift.expectation` by `fit-playoff-expectation.ts --write` | Every weight and parameter of criteria v2 |
| `outside/` | `scripts/rankings/build-outside.ts` | Compact copies of the outside data, keyed by ESPN athlete ID, with `sources.json` |
| `inhouse.json` | `scripts/rankings/build-inhouse.ts` | The in-house dataset (box lines, stints, on/off, team seasons, availability, series, 548 score values, team records, plain and team-centred credit shares) |
| `ranking.json` | `scripts/rankings/build-ranking.ts` | The ranking: every player's components, pillars, load, availability (shown, not charged), playoff runs, display fields, and the age scales |
| `evidence.json` | `scripts/rankings/build-evidence.ts` | The stat sheets the December 1 trait panel graded, top 40, alphabetical, rebuilt for reference only: nothing reads them (markdown copy at `argv[2]`, default `/Users/bilguutei/dev/548-top20/out/evidence-sheets.md`) |
| `status.json` | the lead (optional) | Players out for the season (removed from the list) and the out-long list (as of 9 December), used only by the "With availability charges" variant |
| `commentary.json` | the lead | The page's words: standfirst, intro, each top-20 player's kicker, body and why, the just-missed lines, omissions, disagreements, what changed since the last edition, and status notes. Never edited by a script |
| `variants.json` | `scripts/rankings/build-variants.ts` | The top 30 (athlete ID, rank, score) under each "If you weigh it differently" variant, from the same engine; each variant has its own c, frozen so its top player scores 98 |
| `page.json` | `scripts/rankings/build-page-data.ts` | Only what `/top-20` shows, every figure computed (pool ranks among the 240 pool players only, media consensus); under 400 KB |

Without `status.json` the build removes nobody and the availability variant charges nobody for
being out long.

Two notes on the December 12 build:

- Age scales (BPM 0.95, on/off 1.80, LEBRON 0.58; the 548 box rating is 1) are each metric's pool
  SD over the 548 box rating's, both taken before shrinkage. The age shift is applied before
  shrinkage and is shrunk with the value, so pre-shrinkage SDs put every metric's shift in the
  same z units for a typical player.
- `build-inhouse.ts` reports 57 players whose 2026-27 regular-season line differs from the site's
  player index. Every one differs by one game (three for one player): the index counts the
  December 11 NBA Cup final and zero-minute appearances as games, and the ranking's
  regular-season lines leave both out by design.

## Rebuilding from a clean state

Run every command from the repository root (`feature/top-20`) after `corepack pnpm install`. The
December 12 build used the scratch folder `/Users/bilguutei/dev/548-top20/dec12/` (`out/` and
`external/` under it): pass `dec12/out` as the first argument of `build-inhouse.ts` and
`build-history-extras.ts`, and `dec12/external` to `build-outside.ts` and `fetch-espn-bios.ts`.

These are read-only inputs outside the repository:

- `/Users/bilguutei/dev/548-score/data/historical/raw/score/` holds the 548 score's built
  games 2023-24 to 2025-26 and its raw summaries. Nothing here writes to it.
- `/Users/bilguutei/dev/548-top20/external/` holds the outside data: `manifest.json`,
  `crosswalk.json` and `parsed/`, fetched by the outside-data agent.

Scratch output goes to `/Users/bilguutei/dev/548-top20/out/`. Nothing below writes under
`data/live`, `data/season`, `data/score`, `docs/` or `src/lib/{season,model,score}`.

```sh
# 1. Live season, read from the live-data branch into scratch (the December 12 build used commit
#    a7289aaf, through 2026-12-12). COMMIT records the archived commit for inhouse.json's label.
git fetch origin live-data
mkdir -p /Users/bilguutei/dev/548-top20/dec12/out/live
git archive a7289aaf09ea0ae5db9fa1b12f5118a4af26cec3 data/live | tar -x -C /Users/bilguutei/dev/548-top20/dec12/out/live
echo a7289aaf09ea0ae5db9fa1b12f5118a4af26cec3 > /Users/bilguutei/dev/548-top20/dec12/out/live/COMMIT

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

# 6. Ranking. --freeze-c sets c so the top score is scale.targetTop (98.0; c = 0.1477 for this
#    build). Then the reference evidence sheets (markdown path as argv[2]).
corepack pnpm exec tsx scripts/rankings/build-ranking.ts --freeze-c
corepack pnpm exec tsx scripts/rankings/build-evidence.ts /Users/bilguutei/dev/548-top20/dec12/out/evidence-sheets.md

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
# 9. Variants: reruns the engine six ways besides the published one, each with its own c frozen so
#    its top player is 98, and writes variants.json.
corepack pnpm exec tsx scripts/rankings/build-variants.ts

# 10. Headshots: ESPN's headshot of ranks 1 to 30, fetched once (an existing file is kept), at most
#     480 px wide, WebP under 60 KB, into public/headshots/nba/{athleteId}.webp. WebP comes from the
#     sharp that Next.js already depends on. A missing file shows an initials block on the page.
corepack pnpm exec tsx scripts/rankings/fetch-headshots.ts

# 11. Page data: page.json from ranking.json, criteria.json, status.json, outside/media.json,
#     variants.json, commentary.json and the headshots present. Without commentary.json it uses the
#     layout fixture tests/fixtures/top20-commentary.json and says so (never ship that). It fails when any
#     of the top 20 lacks a kicker, body or why.
corepack pnpm exec tsx scripts/rankings/build-page-data.ts

# 12. Page tests (page.json reproduced exactly, arithmetic, commentary, variants, copy against the claims ledger).
corepack pnpm exec vitest run tests/top20-page.test.ts tests/top20-claims.test.ts
```

## Scoring in one paragraph

The score is 50 plus the pillar points. It is exact in hundredths.

- Pillar points are c × Σ weight × z, where z is the anchored score for playoff resume, awards
  and media.
- Positive Impact and Production points are multiplied by the load factor
  L = min(1, m / 30). m is the recency-weighted minutes per game played, over the regular
  season and playoffs.
- Credited team success uses each player's rating minus his team's minutes-weighted mean rating
  before the credit share is taken.
- Availability is shown on each card but costs nothing (`availability.apply` is false); the
  "With availability charges" variant applies the v1 charges.

`ranking.json`'s `notes` give every formula.
