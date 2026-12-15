# Registration: candidate `live-2026.27-v2a` (v2m with status weights banded by expected minutes)

Registered 2026-12-13 (UTC) on branch `feature/v2a-shadow`, on top of the commit that adds its engine layer,
constants, tests and reproduction script, and before the in-repo reproduction's gate run. It precedes
`docs/live/evaluation-v2a-stage-a.json`. The registration is frozen by its push to GitHub, not by the local commit
that first writes it.

v2a is v2m exactly, except for one thing: the weight a listed player's lost value is multiplied by, P(did not play |
status), depends for Questionable, Probable and Available on his v2m expected minutes at that point. v2m charges every
Available or Probable listing 0.1863 of his value; v2a charges a 24-minute player listed Available 0.0134 of it.

**Words.** v2a is "not worse than v2m on the development seasons; stops charging players listed Available or Probable
who play". That is the only thing this registration says about how it forecasts. **No sentence here or anywhere says
v2a is more accurate than v2m, v2, v1, v4, v5 or the market.** Its development check passed on its non-inferiority
branch with a correctness gain; the Brier interval is not wholly below zero.

Nothing about v2a is wired into the job by this registration: it writes no seal and moves no published number. v2
(and v2m from its publication) stays the published model whatever happens to v2a. Whether v2a is published is a later
step (PR B), and publication is the owner's decision.

## Provenance (read first)

- **The protocol was hashed outside the repository before any number was computed.** The lead wrote
  `research-protocol.md` in the owner's review folder and recorded its SHA-256,
  `4ca6d5a0e8adb3a21d97a36fb8d6d71b386ef0ace29ee2002263a800d6caf461`, in `run-log.md` at 2026-12-13T06:51:55Z, before
  the research agent started. The research agent verified the hash before starting. The research ran outside the
  repository, in a separate worktree at origin/main `594049073` with no changes to the repo, and wrote its scripts and
  outputs to `/Users/bilguutei/dev/548-review-research/`.
- **The record is committed unchanged** in `docs/live/research/2026-12-13-review/`:
  - `research-protocol.md` (SHA-256 above) and `run-log.md`, the lead's log. The committed `run-log.md` is a
    snapshot as of the registration commit; later entries live outside the repository, in the owner's review folder;
  - the review's verified summary (`summary.md`), the lead's decision memo (`decision-memo.md`), Neon's two rulings
    (`neon-decisions.md`, `neon-decisions-2.md`) and the lead's second ruling request (`ruling-request-2.md`);
  - `research/`: the research batch's scripts, reports and machine-readable results, exactly as written. Two CSVs
    are over 1 MB and are not committed; their SHA-256 are:
    - `research/d3/listings.csv` (6,941,045 bytes): `6fb02d8750c09358d7621b1cf18c9bcbed5924d456e7c575dec650161e167929`
    - `research/d5/absentees.csv` (4,359,636 bytes): `86468826aba085d9622bf672324696ae703fa48b81ee38eddccd92c3d23f6a81`

    The research scripts import from the research worktree by absolute path, so they run only from such a worktree
    (`research/README.md`). `tsconfig.json` and the ESLint config leave `docs/live/research/` out for that reason.
- **Decision record.** Gemini 4 Neon reviewed the live model on 2026-12-12 (finding 1: Available and Probable
  listings charge playing stars). Neon ruled D3 (b) in `neon-decisions.md` (a check now, and a candidate on v2m if it
  passes), and R1 (a) in `neon-decisions-2.md`: register `live-2026.27-v2a` and ship it by v2m's path. Where this file
  and Neon's rulings differ, the rulings win and the difference is a defect of this file.

### Every look at data that bears on this candidate, before this registration

- **The review's live look (2026-12-12, `summary.md` finding 1):** 268 v2 final seals of the live 2026-27 season
  carry 301 Available listings, worth 50.3 points of charge in total; Giannis Antetokounmpo listed Available costs
  Miami about 0.84 points almost every game. Charges only: no forecast was scored and no outcome was read.
- **The research run (D3, 2026-12-13), development seasons only** (2021-22 to 2023-24 scored, 2020-21 warm-up, all
  through `scripts/live/v4/dev-data.ts`, which refuses the closed seasons): the four leave-one-season-out arms A0, A1
  (v2, unbanded and banded) and B0, B1 (v2m, unbanded and banded), the final tables, and the reference arms "v2 and
  v2m as published". `research/d3/report.md`. The lead recomputed D3's primary numbers from the per-game and
  per-listing rows and they match (`run-log.md`).
- **A first D3 run that produced no numbers.** It stopped on a harness check that required the development-data
  in-sample table to equal v2's published counts; the difference is the name index (below).
  `research/d3/harness-first-run-strict-check.json`.
- **D4 and D5** ran in the same batch (training era 2010-20 for D4; the same development seasons for D5). Neither
  bears on the table. Their results are in the research register (`docs/live/research/README.md`).
- **The builder's, before this registration (2026-12-13):** three `--smoke` runs of `scripts/live/evaluate-v2a.ts`,
  which recomputes D3's B0 and B1 arms with the repository's code. Every number it forms already exists in the
  research output; all three matched all of them with a difference of exactly 0 (below). No other forecast was computed, and
  nothing on any closed or live season.
- **Not looked at, by anyone:** any v2a forecast on the live 2026-27 season; anything on 2024-25 or 2025-26.

## Why a new version

v2's status table is a registered fitted parameter, and v2m (published from its PR B) takes it unchanged; v2m's
Stage B and v2c's, v4's and v5's readings are defined on v2's and v2m's sealed rows. A status-table change is a new
version with its own record. v2's and v2m's engines, parameters, rows, records and revision tables are untouched, and
no policy revision is appended.

## The rule

- **Expected minutes** are v2m's, `expectedMinutesOf(book, athleteId, V2M_INJURY_PARAMS)` from
  `injury-model-v2m.ts`, as they stand when the seal is priced (games before its ET date). An unknown player has 0.
- **Bands, half-open:** band 0 is under 15 minutes, band 1 is 15 to under 24, band 2 is 24 and over.
- **Weight:** Q, P and A take their band's rate from the table below. O and D take v2m's rate (0.999 and
  0.9834), whatever the minutes.
- **Charge:** a listed player adds `weight × lostValue` (v2m's lost value) to his team's expected absence, in report
  order, exactly where v2m adds `statusTable[status] × lostValue`. Impact is `beta × charge`, beta 0.4.
- **Unexpected listing** (a status code outside O, D, Q, P, A, or a Q/P/A listing whose expected minutes are not a
  finite number at least 0): the tests and the development check throw. The live job falls back to v2m's unbanded
  weight (`INJURY_STATUS_TABLE`, v2's table) for that listing and logs it (`[v2a] unexpected listing …`). The report
  parser only produces O, D, Q, P and A, and v2m's expected minutes are never negative or non-finite, so neither
  case is expected.
- **Unchanged:** ratings and their replay, player values and production, expected minutes, beta, the survival table,
  class stems, name resolution, the report policy (v2's revisions 1 to 3, as v2m takes them) and every v1 parameter.
  Nothing else is refitted.

### Where the table applies

Wherever v2m applies a status weight, and only there: the expected absence a seal is priced from (morning, reissued
and final seals; `absenceDetail` in `live-injury-v2a.ts`) and the drivers stored beside it. In v2m's code nothing else
reads a status weight:

- **Current absences and the season odds** (`currentAbsences`, `simulationAbsences`): a player counts in full if
  listed O or D or if he missed his team's last game and is not listed P or A; no status weight enters. They are v2m's
  under v2a.
- **An unfiled side's charge** (`nextGameAbsenceDetail`) comes from current absences, so it is v2m's too.
- **Team injury lists:** v2m's shadow publishes none; under v2a's publication (PR B) they would come from current
  absences, as above.

### Constants (frozen in `src/lib/season/params-v2a.ts`; `tests/v2a-params.test.ts` pins them to this block)

```v2a-constants
version live-2026.27-v2a
firstEtDate 2026-12-16
lastEtDate 2027-04-11
stageBGames 500
abandonDays 7
seed 20261213
bandEdges 15|24
```

`V2A_FIRST_ET_DATE` (`firstEtDate`) is the first ET date after the shadow wiring (PR A) merges. 2026-12-16 is
provisional; only the lead moves it, by a commit that moves this block with it, before any v2a seal. The seed is the
research protocol's.

### The frozen table (fitted on 2021-22 to 2023-24 by v2m's expected minutes; `tests/v2a-params.test.ts` pins it)

Fitting rule (the protocol's, Neon's builder note 1): the population and point of v2's table (the final report point
before tip, qualifying regular-season games, the listing resolved to an athlete and his team's box score present);
within each band, adjacent statuses pooled in the order Q, P, A until absence never rises as status improves; a cell
with fewer than 30 listings pooled with its neighbouring band toward 15-24 (never needed: no cell was under 30, in
any fold or in the final fit). **O and D are v2m's weights (0.999 and 0.9834)**, so v2a differs from v2m only in the
Q, P and A cells; the research's development-data refit of them (0.998950 and 0.983412) differs by under 0.00005 and
is not used.

| Status | Band | n | Did not play | Raw | Weight (pooled) | v2m's weight |
|---|---|---:|---:|---:|---:|---:|
| Q | < 15 | 765 | 578 | 0.7556 | 0.7556 | 0.4827 |
| Q | 15-24 | 740 | 372 | 0.5027 | 0.5027 | 0.4827 |
| Q | ≥ 24 | 2,257 | 866 | 0.3837 | 0.3837 | 0.4827 |
| P | < 15 | 133 | 41 | 0.3083 | 0.5233 (P+A) | 0.1863 |
| P | 15-24 | 230 | 18 | 0.0783 | 0.1352 (P+A) | 0.1863 |
| P | ≥ 24 | 785 | 27 | 0.0344 | 0.0344 | 0.1863 |
| A | < 15 | 1,111 | 610 | 0.5491 | 0.5233 (P+A) | 0.1863 |
| A | 15-24 | 613 | 96 | 0.1566 | 0.1352 (P+A) | 0.1863 |
| A | ≥ 24 | 1,495 | 20 | 0.0134 | 0.0134 | 0.1863 |
| O | all | | | | 0.999 (v2m's) | 0.999 |
| D | all | | | | 0.9834 (v2m's) | 0.9834 |

At full precision, as frozen (status, band, n, did not play, weight; O and D carry v2m's weight and no counts):

```v2a-table
Q <15 765 578 0.7555555555555555
Q 15-24 740 372 0.5027027027027027
Q >=24 2257 866 0.38369517058041647
P <15 133 41 0.5233118971061094
P 15-24 230 18 0.13523131672597866
P >=24 785 27 0.034394904458598725
A <15 1111 610 0.5233118971061094
A 15-24 613 96 0.13523131672597866
A >=24 1495 20 0.013377926421404682
O all - - 0.999
D all - - 0.9834
```

The P and A weights below 24 minutes are their pooled cell's ratio: (41 + 610) / (133 + 1,111) and (18 + 96) /
(230 + 613). The Q, P and A weights are copied from `research/d3/results.json`
(`finalBandedTableAllThreeSeasons.byV2mMinutes.table`) and recomputed bit for bit by `evaluate-v2a.ts`; O and D equal
v2's `INJURY_STATUS_TABLE`, which v2m uses.

The leave-one-season-out tables the check used are in `research/d3/report.md` ("By fold") and `results.json →
folds`. In every band of every fold the pooling was the same: P+A pooled under 24 minutes, Q, P and A separate at 24
and over.

### Disclosures on the table

- **The 0.1859 against 0.1863 deviation.** The development-data refit of v2's own unbanded rule on these three
  seasons gives P = A = 0.18594, not v2's published 0.1863, and O = 0.998950 on 27,620 rows, not 0.999 on 27,765
  (D and Q identical). `dev-data.ts`'s name index leaves out the closed seasons' identities, so a few listings v2's
  original fit resolved stay unresolved here (O 27,620 against 27,765 rows; A 3,219 against 3,221). It is the
  development-data constraint, not a harness fault. The check's B0 arm is a refit by the same rule, so the comparison
  is like for like. For v2a: every banded weight was fitted on the same slightly smaller index; O and D are not
  taken from the refit (they are v2m's, above).
- **Side effect under 15 minutes.** Listings with low expected minutes are charged more than under v2m: P and A at
  0.523 against 0.1863 (about 0.19), and Q at 0.756 against 0.4827. Their lost values are small and often zero, so
  their effect on the margin is small, but the per-player charge rises, and with it the drivers stored on a seal. If
  v2a is published, the change shows on `/injuries` and on the game page. Before PR B, the shadow slates are checked
  for outsized jumps from these listings (Neon's builder note 3).
- **v2's minutes against v2m's.** The research fitted the banded table twice. The registered one uses v2m's expected
  minutes, the minutes v2a runs on (Neon's builder note 1, the protocol's condition 5). The table by v2's minutes is
  in the research report for reference; v2a never uses it.

## The development check

**The registered check is the research run's D3**, under the hashed protocol, adopted by Neon's ruling R1 (a). This
registration adopts its result; it did not choose it.

Gate (the protocol's, all required) and result:

| # | Condition | Value | Pass |
|---|---|---|---|
| 1 | A1 − A0 (v2): 95% interval wholly below zero, or its upper end ≤ +0.0002 with the correctness gain (4) | −0.000265 (−0.000618, +0.000070) | yes (second branch) |
| 2 | Calibration slope of A1 within 0.02 of A0's | 0.8392 against 0.8387 | yes |
| 3 | No season with A1 − A0 above +0.0005 | worst +0.000121 (2021-22) | yes |
| 4 | Correctness gain: on A/P listings with 24+ expected minutes who played, mean weight under A1 at most half of A0's | 0.0183 against 0.1861 (n 2,096) | yes |
| 5 | B1 − B0 (v2m, v2m's minutes) meets 1 to 3 | −0.000234 (−0.000582, +0.000098); slope 0.8327 against 0.8326; worst season +0.000126; gain 0.0213 against 0.1861 (n 2,233) | yes |

Intervals: `pairedDateBootstrap`, 10,000 draws over whole ET dates (489), seed `"20261213"`. Differences are banded
minus unbanded, so negative is better. Per season, B1 − B0: 2021-22 +0.0001264, 2022-23 −0.0006447, 2023-24
−0.0001843. Log loss B1 − B0 −0.000463.

Because the interval is not wholly below zero, the pass is a non-inferiority pass with a correctness gain, not a
demonstrated improvement. Hence the words above, and no accuracy claim.

### The in-repo reproduction (`scripts/live/evaluate-v2a.ts`): the shipped code is the tested code

Run once, on the lead's go, in a fresh clone of the pushed head:

```
corepack pnpm install --frozen-lockfile
corepack pnpm exec tsx scripts/live/evaluate-v2a.ts --gate
```

It writes `docs/live/evaluation-v2a-stage-a.json`, refuses to run if that file exists, and exits non-zero on failure.
The output is committed unchanged, pass or fail. `--smoke <file>` does the same computation and writes outside
`docs/`.

- **Data.** Only through `scripts/live/v4/dev-data.ts` (directly, and through `engine-run.ts`), as the research run
  read it. The only other files it reads are three committed research files (`research-protocol.md`,
  `research/d3/results.json`, `research/d3/rows.csv`), each checked against its SHA-256 first
  (`tests/v2a-isolation.test.ts`).
- **What it recomputes,** exactly as `research/scripts/d3.ts` did: the v2m replay (rules on) with v2's published table;
  the final-point listings with v2m's expected minutes; the three leave-one-season-out unbanded and banded tables
  (unbanded checked equal to `engine-run.ts`'s `fitStatusTable`); B0 and B1 for every game; the comparison with its
  intervals, log loss and calibration slopes; the correctness gain; and the final table on all three seasons.
- **Through the shipped code.** In a second replay, each game's absences are computed inside the replay, from the
  engine's book at forecast time, by the functions the seals call: `live-injury-v2a.ts`'s `absenceDetail` with the
  fold's banded table for B1 (and required equal to `expectedAbsenceV2a` in "throw" mode, so a listing the table does
  not cover stops the run), and `live-injury-v2m.ts`'s with the fold's unbanded table for B0. With v2's published
  table the same path must equal the engine's own final probability exactly.
- **Pass ("reproduced")** requires every per-game B0 and B1 probability and every full-precision table value within
  1e-9 of the research output, every rounded value equal after the research output's rounding (B1 − B0 pooled and by
  season with intervals, log loss, slopes, every arm metric, the correctness gain), the final table's Q, P and A
  cells equal to `V2A_STATUS_TABLE`'s bit for bit and its O and D equal to v2m's (`INJURY_STATUS_TABLE`), and these tests passing at the commit: `tests/injury-model-v2a.test.ts`,
  `tests/v2a-params.test.ts`, `tests/v2a-isolation.test.ts`, `tests/injury-model-v2m.test.ts`,
  `tests/v2m-params.test.ts`. Anything else is "failed".
- **The builder's smoke runs before this registration** (disclosed above): every reproduction check passed with a
  difference of exactly 0 (per-game B0 and B1 included); B1 − B0 −0.0002342 (−0.0005819, +0.0000982); slopes 0.8327
  and 0.8326; correctness gain 0.1861 → 0.0213 on 2,233 listings. The first run's test step failed only because the
  v2a test files did not exist yet; the second passed it (5 files, 68 tests). Both had O and D at the research's
  refit. After the lead's review set O and D to v2m's weights (which the B arms never read: they use the fold
  tables), the third run, on the registered code, passed all 67 checks and the tests.

## Stage B, the live reading (v2m's rules, against v2m; fixed now, read once)

- **Games.** The first 500 games (`V2A_STAGE_B_GAMES`), in tip order, with a scored v2a seal and a scored v2m seal,
  ET dates from `V2A_FIRST_ET_DATE` through 2027-04-11 (`V2A_LAST_ET_DATE`), each seal on its own scoring order
  (final, else reissued, else morning).
- **Open, cancelled and postponed games** (v2c's and v2m's rule). An eligible sealed game with no result holds the
  reading back while its sealed tip is before the 500th counted game's. If it still has no result seven days after its
  sealed tip (`V2A_ABANDON_DAYS`), measured by the ledger's own latest timestamp, it is abandoned: never counted and
  never blocking.
- **A season that ends short.** If the window closes with fewer than 500 counted games and nothing open (the ledger's
  clock is nine days past 2027-04-11), the reading is formed on the games there are and says how many.
- **Once.** Formed on the shortest prefix of the append-only ledger whose counted set is complete, written once to an
  archive that is never overwritten (`docs/live/evaluation-v2a-reading.json`): the counted games with their seals, the
  statistics, the word, the number of ledger rows used and their sha256. A later correction of a counted result is a
  footnote here, and nothing else changes.
- **Statistic.** D = mean (v2a Brier − v2m Brier) over the counted games, with a 95% interval over whole ET dates,
  10,000 draws, seed `"20261213"`.
- **Words, read in this order:**
  - **"worse than v2m":** the interval lies wholly above zero. The lead then recommends that v2m be the published
    model (if v2a is published) or that v2a stop (if a shadow).
  - **"not worse than v2m over 500 games":** otherwise, and D ≤ +0.0010.
  - **"not settled":** otherwise.
- v2a and v2m differ by too little for 500 games to separate them. The reading is a guard against a mistake, not a
  test of an improvement. The reading's code is built with the wiring (PR A), before the first counted date.
- **If v2m stops** (its own Stage B says "worse than v2") before the 500th counted game, v2a's reading still compares
  with v2m's sealed rows as they stand; the lead raises it with the owner rather than changing this section.

## Known issue: v4 and v5 use the same unbanded rule

v4 and v5 charge listings by a status table built with v2's unbanded rule (v4's registered refit, `engine-run.ts`'s
`fitStatusTable`), so they charge playing Available and Probable stars the same way v2 and v2m do. This is recorded
as a known issue. They are not changed: a fix there would be a new v4 (or v5) version with its own registration, and
v4's and v5's open Stage B readings are defined on their current rows.

## Wiring: none yet

Nothing in the job, the workflows, the ledger rules, the state schema or any published number changes with this
registration. PR A wires v2a as a shadow by PR #50's pattern: it seals morning, reissued and final rows beside v2,
v1, v4, v5 and v2m from `V2A_FIRST_ET_DATE`, last in the job and in its own guard; it shows a small "in testing" line
on the game page where v2a's charge for a player differs from the published one by 0.1 points or more; and `/record`
shows its running record and Stage B progress against v2m. Publication (PR B) needs at least two full shadow slates
after PR A, the shadow-slate check of Neon's builder note 3, and the owner's word, outside seal windows.

## Code

- `src/lib/season/injury-model-v2a.ts`: the status weight (`statusWeightV2a`, `bandOf`), one listing's charge
  (`listedLossV2a`) and a team's expected absence (`expectedAbsenceV2a`), over v2m's engine, which it imports and
  never changes.
- `src/lib/season/live-injury-v2a.ts`: `src/lib/season/live-injury-v2m.ts` byte for byte outside six blocks marked
  `// ---- v2a: begin ----` and `// ---- v2a: end ----`, every one of which only adds lines; removing them returns
  v2m's file exactly (`tests/injury-model-v2a.test.ts`). The blocks add: the header note; the import of v2a's engine
  layer; an optional `statusBands` on the model; that table in `injuryModelHash` (left out of the JSON when absent,
  so a model without it hashes as v2m's); one line at the top of `absenceDetail` that prices the side with the banded
  table when it is set; and the live handler of an unexpected listing with the banded `absenceDetail` itself. Without
  `statusBands` every number is v2m's.
- `src/lib/season/params-v2a.ts`: the constants and the frozen table above.
- `src/lib/season/params-v2a-live.ts` (not registered; the live wiring's file): `V2A_MODEL`, v2m's live model with
  `statusBands` set.
- `scripts/live/evaluate-v2a.ts`: the reproduction.
- Tests: `tests/injury-model-v2a.test.ts` (band edges at 14.99, 15.0, 23.99 and 24.0; O and D unbanded; an unexpected
  listing; the live copy; v2m's numbers without the table), `tests/v2a-params.test.ts` (every table value pinned to
  this file and to the research output), `tests/v2a-isolation.test.ts` (imports, no frozen module importing v2a,
  v2m's registered hashes, the reproduction's data paths).
- No v1, v2, v2m, v4 or v5 file is edited. The only other changes are `tsconfig.json` and `eslint.config.mjs`, which
  leave `docs/live/research/` out.

## File hashes at registration (sha256)

v2a's files:

- `src/lib/season/injury-model-v2a.ts`: `732d3b9246c20d80d6f3ef3d1a693cb153a1c73674403742c65905af9c7b9d2f`
- `src/lib/season/live-injury-v2a.ts`: `9c1196103529f3d15a0fb1915ad147da9dd909b4c8258263cc74f91f7a1a4c51`
- `src/lib/season/params-v2a.ts`: `f738985af3bd41b354eb452deefea7887570308f56eb5f85c8f0adc56f8f1493`
- `scripts/live/evaluate-v2a.ts`: `5efcd15c743d14d4d90b64cc12c1f3630a9d10f4a23c381971238f5b663435e7`
- `tests/injury-model-v2a.test.ts`: `676608fd19fd04915102e9c1e838c3e55109074f90aca244a36a5005cb965e52`
- `tests/v2a-params.test.ts`: `b211c3d25af50cbf2d434b0cd6e0f6dba25f28b1f954b99b1156bb5ee03e9cff`
- `tests/v2a-isolation.test.ts`: `9419fad12f5087d90353b12ddc0cba0143f150a4316a8433b14ee45de7cf0ce3`

Files they read or rely on, as they are at this registration (v2m's registered files match the hashes in
`docs/live/registration-v2m.md`; `tests/v2a-isolation.test.ts` checks that):

- `src/lib/season/injury-model-v2m.ts`: `7e396932a0b6a6bc530c0eb1e0bf5dddb8727d8b0f828b466a3ed2f9c131af5c`
- `src/lib/season/live-injury-v2m.ts`: `a25e611e39958bf16de4b7c44bcde69847a0ec5fa6c340fd17fd7b257f97263c`
- `src/lib/season/params-v2m.ts`: `959b4fe40f416ec8540578f052bef3bf97145754d6ad0c3bac03425c6bb45b14`
- `src/lib/season/injury-model.ts`: `cd666605d19bebacce77baf8490bbf30fddedf7260dc25f91e634627533e248e`
- `src/lib/season/params.ts`: `9b10955bfa0bccd856880ceff1a87c5cbad0e018c85da3ab47f28bd77f0c3a39`
- `src/lib/season/ratings.ts`: `089432b72fbfb88b349351134f942038eec869e1543bad6bd2a04aa080ac211d`
- `src/lib/season/math.ts`: `cd4bb6c91f5e86fab7f1bbf5a11ecff5e6d1b7614d22cf24c2900e47fedfd3d0`
- `src/lib/model/random.ts`: `2c2c4f5fb1d60f6b47b388c8af1e96b804bd485f1c87c91390cf8a729a3ce207`
- `scripts/live/eval-metrics.ts`: `94cbce742de885e9157bba6d8a546cee596d3927f7eecb30f2ac3fec5602900e`
- `scripts/live/v4/dev-data.ts`: `70006194c95ccba2bc9aa9710fb4ef12ee8e55267f42bd5bb7d448559b3467f3`
- `scripts/live/v4/engine-run.ts`: `7299ac34e135d1dd7a5a7d3f093667bc0054772431f7ebf703f4e36f703ef718`
- `tests/injury-model-v2m.test.ts`: `6add784b859487f7fe1e8f588fc89f2868e79fab588d85d9a0f48a6e750064a5`
- `tests/v2m-params.test.ts`: `a29c16966601dd434f1ff0c6cc40abbd6136cc282aa4c0e545fb82105cda319a`

The research record (`docs/live/research/2026-12-13-review/`), copied unchanged (`run-log.md` as a snapshot):

- `decision-memo.md`: `e13f3ac26d4d9efd4b54a11218dadf97f25ff25837422cc6fd8996fc688436ec`
- `neon-decisions-2.md`: `7daff0df80c20b22720718a1c178571aca7afc5632e942b8ee9be51994f3ace8`
- `neon-decisions.md`: `ece31c3b020fd637e9cc936d86f953556acf361a972a0b616ca4c71eee169663`
- `research-protocol.md`: `4ca6d5a0e8adb3a21d97a36fb8d6d71b386ef0ace29ee2002263a800d6caf461`
- `research/README.md`: `b540d3feacd09b754f5c7d6074920d53a17c932657e51d8adad67915a4b6508e`
- `research/d3/harness-first-run-strict-check.json`: `402cefb9c7b9039369264d4ad88d3d0c3ae4c0ee7f06421461515f48017b5b96`
- `research/d3/report.md`: `b97a787b249369509a20a32d5af4f95109f1e4b5c304fe92349eadd843f6d434`
- `research/d3/results.json`: `ff6c1b8473fe9034735f64315e255bac412e8732e28fd3d5b5b86630108d2079`
- `research/d3/rows.csv`: `c5f4f7aa1588d0ac05e0d8b61ffaae318da731a9f1d1302e11a6c569215de3b1`
- `research/d3/run.log`: `0b9bc1bcc4b367b93212b316a38b52ffbc500e74980c5e2d67392c580cc0c830`
- `research/d4/a-results.json`: `f357de61cad8e95f413926fc90a23eae84a29e2df8ca3381f3147a26060d0558`
- `research/d4/a-rows.csv`: `21f7fba99e30068c652519a1831c6ffd09a180f0b0824166274491c25f57ffac`
- `research/d4/a-run.log`: `5614a42b058255d04d8989956ab39f10e34402ad8cde9e77cc8654c0cbf39fd4`
- `research/d4/b-frozen11.json`: `0c7039daa0126621653dbd9478ff9074716bf00867e1bfd26d7cab83ee151a18`
- `research/d4/b-with3PA.json`: `6bb937c28348f04f530b17bad17243ab6948646425781e18b0ca86247ab3b12a`
- `research/d4/lib/book.ts`: `aa97a2de687bd063d9b30afc78c24f4200390be3eba7a05bc4d92a0b3eaa506a`
- `research/d4/lib/box-model.ts`: `9068fdbe8f89f6a354173c1fcdd9a5ae402dd94d94439b1e24d6f238557b2820`
- `research/d4/lib/score-data.ts`: `08ca8ef323ccf1b85fa7d011e1f1a3ac75e7027cc8d0d391124525a9ee58cfdb`
- `research/d4/report.md`: `fa0464bc88f0344ae0fb34b2636a5b232e1a4c3775c73fa4495fb0479af306d9`
- `research/d5/report.md`: `ebd4d82f9cc8fe50d146e4d2f7a03f8c2ef47c809e2f913edb2583d3de6a66bc`
- `research/d5/results.json`: `a01a642bee2cd3eea44f6ddc98ae4a4e8526fb9c75dc5b731efc84e620a2b3a3`
- `research/d5/rows.csv`: `003d7bde7c5a5653add5980cc9eeae6276f737718b27fc71fd8aec0c512214ce`
- `research/d5/run.log`: `f45472bcc07d8d44452215363f1dc77d1ab651cf06fcf09ce8898a171f2e6ebd`
- `research/d5/v4-known-split.json`: `2c53068b9517cb0f77dd992f778d7021b1371c58896846055ef0f69d6136c516`
- `research/harness-check.json`: `ae64abd3ce4cd7dd69b25d2287dda6ea89539bf525fbd9951c3c242e72cec837`
- `research/scripts/check.ts`: `f988ed9e55ca02112f77ca8fb2c16673f909f88b904f364370514f13314c0e72`
- `research/scripts/common.ts`: `7ca232e5f96efd6d2fc33e5d1295b5f7e6cd19260090c94b5b705ef5baa27768`
- `research/scripts/d3.ts`: `ff36c0d56a11e47f101d8a97aaad8340bfd238985f7d27261fa15054b54905ad`
- `research/scripts/d4a.ts`: `1497c6166939cd4b79580d85c45cf985c3d35f2b9c165301619e20e1840de585`
- `research/scripts/d4b.ts`: `26ee38d2308fd0838040c1146fab3a23ca2083e1388c7594134f3d7f4fb49868`
- `research/scripts/d5.ts`: `90bf11647fb4b9b13d84253b24093331f7cb3c51813c3996b37adb913fb0fac3`
- `research/scripts/d5_v4_sanity.py`: `7d5bfac0fe4d872eedda92fb14e08c4a0c6b2233afaa8a7b97dd22b0942a7139`
- `ruling-request-2.md`: `dc5ab6317432e3dba8a7eb212967ae006e87db0a5038d2bb51b81faabf80345c`
- `run-log.md`: `6831c510798b80130ce3d658830f54325f8a147871a251c6aea152499ce57cfa`
- `summary.md`: `a044816b4d95e68bf35c027edeffc1606ac0fec913afd1f65f616f7ea08dcbdd`
- `research/d3/listings.csv` (not committed): `6fb02d8750c09358d7621b1cf18c9bcbed5924d456e7c575dec650161e167929`
- `research/d5/absentees.csv` (not committed): `86468826aba085d9622bf672324696ae703fa48b81ee38eddccd92c3d23f6a81`

## Wiring as built (PR A, appended after the registration and the gate)

Appended after `docs/live/evaluation-v2a-stage-a.json` was committed; nothing above this section changed. The shadow
follows PR #50's pattern for v2m, piece by piece.

- **Ranges.** v2a seals from `V2A_FIRST_ET_DATE` (2026-12-16, provisional: only the lead moves it) to the stop switch
  `V2A_STOP_ET_DATE` in `src/lib/season/params-v2a-live.ts` (null; `inV2aRange`). `V2A_LAST_ET_DATE` is Stage B's
  window, not a stop. Once v2a has sealed, it is stopped by setting `V2A_STOP_ET_DATE` and the watchdog's
  `V2A.stopEtDate`, never by reverting.
- **The job** (`scripts/live/pipeline.ts`): `shadowV2a` (`scripts/live/v2a-shadow/live-v2a.ts`) runs last, after
  v2m, in its own guard. It uses v2's seal decisions (morning; reissued when the morning seal had no report and a report
  is in use; final) on v2a's own rows, limited to its range, and `sealInjuryGames` from
  `src/lib/season/live-injury-v2a.ts` with `V2A_MODEL` and v1's reference. Its rows have v2's shape, with no
  `policyRevision`, and nothing is backfilled. Before anything is kept, the rows go through `ledgerProblems` and the
  file through `shadowV2aFileProblems` (`scripts/live/v2a-shadow/check-v2a.ts`), on exactly the ledger and bytes the run
  writes. A failure of any kind writes no v2a row, keeps the previous `shadow-v2a.json` and sets `shadowV2aProblem` in
  `health.json`. The rows are appended after every other version's. A stored file that today's check would reject is
  withdrawn. A dry run writes nothing.
- **Kept apart.** v1's and v2's path, the site's day and month files and `verify:live`'s published rows exclude v2a
  rows (`isV2aRow`, `SHADOW_VERSIONS`), as they exclude v4's, v5's and v2m's. `state.json`, the projections, team
  injury lists, season odds and "548 impact" never read v2a.
- **Ledger rules** (`scripts/live/verify-ledger.ts`): a v2a seal or missed row outside v2a's range, and a v2a seal with
  a `policyRevision`, without a seal kind or without v1's reference, are rejected.
- **`verify:live`** (`scripts/verify/live-checks.ts`): v2a's invariants on a synthetic season
  (`scripts/live/v2a-shadow/invariants-v2a.ts`). These are v2's three injury invariants for v2a's seals, plus two checks
  that v2a differs from v2m only through the status weights: Out and Doubtful listings seal exactly as v2m's do, and
  each Q, P and A charge is the player's Out charge times his band's weight over Out's. It also checks that no v2a
  key appears in `state.json` or the projections, that no v2a seal precedes its first date, and that the shadow file
  passes the job's check. It does not check which model is published.
- **Shadow file** `data/live/site/{season}/shadow-v2a.json`: version, dates, slate, v2a's own record (final seals), and
  `stageB`, Stage B's standing against v2m (`src/lib/season/v2a-readout.ts`, a port of v2m's readout with v2m as the
  comparator by literal). It also carries `inTesting`, the game page's charges: for every v2a seal, the players whose
  v2a charge (driver points) differs by 0.1 points or more from v2's or v2m's seal of the same game, kind and run. A
  player missing from a seal's drivers counts as 0 there. The check holds every stored entry to the ledger exactly.
- **Watchdog** (`scripts/live/watchdog-decision.mjs`): `V2A` (version, first date, stop), kept equal to the params by
  `tests/v2a-shadow-wiring.test.ts`. A missing v2a seal is reported under `shadow-v2a-unsealed-{gameId}`.
- **Site.** `getShadowV2a` in `src/lib/live-data/published.ts` reads the file at the render's commit, as v2m's is read.
  `/record` shows an "In testing" section for v2a after v2m's: its own running numbers, labelled "not a reading", and
  Stage B's progress toward 500 games against v2m, with no word before the reading. The game page shows one line under
  the Out section's notes, and only when the forecast shown is a sealed one with a v2a seal of the same kind and run
  beside it. The line names each player whose v2a charge differs from the shown seal's by 0.1 points or more
  (`v2aGameLine` in `src/lib/view/shadow-v2a.ts`), for example "In testing: model v2a would charge Stephen Curry (Q)
  1.2 points, not 2.0. Not the published forecast." It compares with whichever model is published.
- **Stage B's reading:** `corepack pnpm score:v2a <ledger.jsonl> [--archive docs/live/evaluation-v2a-reading.json]`
  (`scripts/live/score-v2a.ts`). It writes once.
- **Tests:** `tests/v2a-shadow-wiring.test.ts`, `tests/v2a-shadow-isolation.test.ts` (running v2a changes no input or
  row of v2's or v2m's; with v2m's weights in every band, v2a's live path seals v2m's numbers exactly; the job's
  structure), `tests/v2a-readout.test.ts`, `tests/published-shadow-v2a.test.ts`. `tests/v2m-shadow-isolation.test.ts`'s
  two pipeline lines now include v2a.
- **`tests/v2a-isolation.test.ts` is unchanged** (it is hashed above). Its walk lets only files with "v2a" in their
  name import `injury-model-v2a`, `live-injury-v2a` or `params-v2a*`. So the shared wiring reaches v2a's version,
  dates and stop switch only through `scripts/live/v2a-shadow/range-v2a.ts` (re-exports) and v2a's own modules. The
  site reader (`src/lib/live-data/published.ts`) holds v2a's version and Stage B words as literals, which
  `tests/published-shadow-v2a.test.ts` keeps equal to the registered constants.
- **Proofs** (2026-12-13; throwaway clones with no remote; live-data at 91e4e2b3, the head at 07:40Z; `main` at
  59404907 against the branch at 6a6b7cb3, which differs from this bullet's commit only in this bullet; every fetch
  replayed from one recording per run, and `site.api.espn.com` recorded from its mirror `site.web.api.espn.com`;
  logs outside the repository). (a) **Morning run**, `LIVE_NOW` 2026-12-13T11:01Z, recorded at 07:43Z with the clock
  set ahead: v1, v2, v4, v5 and v2m each sealed the six Dec 13 games. (b) **Final-seal run** on top of (a),
  `LIVE_NOW` 2026-12-13T19:35Z: v2, v4, v5 and v2m each wrote final seals for BOS@BKN and TOR@OKC. Results:
  - `main` gave byte-identical output twice (314 files).
  - As committed (first date 2026-12-16), every output file was byte-identical to `main`'s, in both runs.
  - With the first date moved in the clone to 2026-12-13, v2a wrote 6 morning rows in (a) and 2 final rows in (b),
    each run's v2a rows last, plus `shadow-v2a.json` (3.6 KB). The ledger minus v2a's rows was byte-identical to
    `main`'s. The manifest differed only by the added `shadow-v2a.json`. Every other file was byte-identical.
  - With v2a made to throw, no v2a row or file was written. `health.json` gained only `shadowV2aProblem`. Every
    other file was byte-identical.
  - With v2m's weights in every band (clone only), each of v2a's 8 rows equalled v2m's row of the same game, kind
    and run except for `modelVersion` and `paramsHash`. With the registered table, v2a's rows differed from v2m's
    only in the probability, margin, absence and drivers. The charges that changed were all Q- or A-listed players
    (13 of them in (a), for example Wembanyama, Q, 2.272 → 1.806 and Trey Murphy III, A, 0.378 → 0.027). No O or D
    charge changed.
  - Every run's job, `verify:ledger` and `verify:live` exited 0. v2a's part of a run took 0.5 s.
  - **Dry run** (`LIVE_DRY_RUN=1`, run (a), as committed and with the first date moved): no ledger row and no
    `shadow-v2a.json`; with the date moved, the job logged 6 "would write shadow v2a" seals. Both outputs were
    byte-identical to `main`'s dry run. On `main` and the branch alike, `verify:live` then fails v4's shadow
    record check ("cannot count more games than v4 sealed"). v4 writes its file in a dry run but not its rows, so
    this happens whenever a dry run falls in a seal window. It predates v2a and is not changed here.
- **Merge with v2m's publication** (2026-12-15, lead's instruction after PR #51 merged into `main` as 911d950c).
  From `V2M_PUBLISH_ET_DATE` (2026-12-15) v2m is the published model, and v2a stays a shadow beside it:
  - `scripts/live/pipeline.ts`: the published ledger that rebuilds `state.json`'s seals and records once v2m is
    published leaves out v2a's rows, as it does v4's and v5's. v1 and v2 still read the ledger without v2a's rows.
    v2a still runs last, in its own guard, and its rows are still appended last.
  - `scripts/live/site-files.ts`: v2a is a shadow in both sets, before and after v2m's publication. Its rows are
    never in the day and month files.
  - `scripts/verify/live-checks.ts`: v2a's rows are never among the published rows, whether or not v2m is
    published.
  - Pages: the game page's in-testing line compares v2a with the displayed published seal. From Dec 15 that is
    v2m's, so the line shows only the status-weight difference. The record page shows v2a's section after #51's
    sections. No copy changed; nothing in v2a's copy names v2 as the published model.
  - v2a's registration, parameters, engine, gate and first date (2026-12-16) are unchanged.
  - Proofs of the merge (2026-12-15; throwaway clones with no remote; `main` at 911d950c against the merge
    b147679c, which differs from this bullet's commit only in this bullet; every fetch replayed from a recording):
    - The PR A runs again, on the same recordings and live-data 91e4e2b3, with v2m still a shadow. `main` gave
      byte-identical output twice (314 files). As committed, every output was byte-identical to `main`'s. With the
      first date moved, the throw and the flat table, the differences were exactly those listed above. v2a's 8 rows
      and `shadow-v2a.json` were byte-identical to PR A's.
    - The same runs with v2m published in the clone from 2026-12-13 (on the branch, v2a's first date also moved to
      2026-12-13). `state.json` named v2m in every run. `main` gave byte-identical output twice. With v2a's real
      first date, every output was byte-identical to `main`'s. With it moved, v2a wrote 6 morning and 2 final rows,
      each run's last, byte-identical to its rows with v2m a shadow. The ledger minus v2a's rows was
      byte-identical to `main`'s, and the only other difference was `shadow-v2a.json` and its manifest entry.
      "v2a" appeared in no other file: not `state.json` (its seals and records name only v1, v2 and v2m), not
      `projections.json`, not the day and month files, not `health.json`. With v2a made to throw, `health.json`
      gained only `shadowV2aProblem`. Shown beside v2m's seals, the game-page line named only Q- and A-listed
      players (8 lines).
    - Real dates, code unchanged, live-data 28c6da5b, fetches recorded on 2026-12-15 at about 02:10Z, three
      clocks in sequence: now, 2026-12-15T11:01Z (v2m published) and 2026-12-16T11:01Z (v2a's first date). Each
      run's output was byte-identical to `main`'s, except that on Dec 16 the branch added only `shadow-v2a.json`
      (no rows yet) and its manifest entry. No model sealed on Dec 15 or 16 because those days' injury reports
      did not yet exist. v2a recorded no miss for Dec 15's two games, which fall before its first date.
    - Every job, `verify:ledger` and `verify:live` exited 0.
