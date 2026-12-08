# Expected minutes: owner's request and decision brief (2026-12-08)

## The owner's request (their words, 2026-12-08 ~07:30 UTC)

> we need to change the way expected minutes are calculated ... it would make sense he [Curry] is in the top 20 his expected minutes should be at least 30. The 3 examples of 6 minutes, 20 something and 30 something is not an accurate sample size. 6 minutes is an outlier, he got injured, it should be weighed way less, and the other was a blowout so he sat, not because he couldnt play etc. we need a blowout rest filter, the ratings shouldnt punish players for sitting in a blowout and their counting stats being lower as a result.
> after the next 6 hr reset consult with fable to make final decisions and proceed henceforth

They gave no merge approval. Precedent: build, test, open a PR, then ask once with CI green and merge outside the seal windows (06:00 ET morning, the hour before tips).

## How it works now (v2, published `live-2026.27-v2`; the site's "548 impact")

- `lostValue` in `src/lib/season/injury-model.ts`: `0.4 × (shrunk Game Score per minute − 0.2) × expected minutes`.
- **Expected minutes** = decayed mean of minutes over games the player played, half-life `lM = 3` games. DNPs don't count.
- **Production**: half-life `lG = 1000` minutes, shrunk with `k = 1000` pseudo-minutes at 0.2.
- Parameters are in `src/lib/season/params.ts:58`, fitted on 2021-22 to 2023-24 (`docs/live/injury-fit.json`).
- The same value drives three things:
  - every v2 game seal (absence charge = status weight × value);
  - the credit-back of absences in the rating replay;
  - the season simulation's absence charges.
- v4 and v5 (shadows) use their own minutes model (`minutes-v4.ts`) and are not part of this unless decided.

**Fit evidence (`injury-fit.json`, log loss on 3,690 dev games).** The fit started at `lM` 10, was widened once, and landed on the grid's short edge (1 and 2 were never tried). The window barely matters:

| `lM` | log loss |
|---|---|
| 3 | 0.616843 |
| 5 | 0.616925 |
| 10 | 0.617084 |
| 20 | 0.617202 |
| 40 | 0.617253 |

No outlier filtering was tried.

**Curry today (through Dec 7).** Raw Game Score 0.649 per minute, 7th of 330 players with 15+ expected minutes. Expected minutes 25.7, 165th of 527. Impact 2.74, 22nd.
- His last games were 31 (Dec 7), 6 (Nov 11, left with an oblique tear), 21 (Nov 9, a 51-point win) and 36.
- His healthy non-blowout games this season average about 29 minutes.
- At 29 expected minutes he'd be 11th; at 31, 8th.

**Haliburton** fell from 2.66 to 2.36 after two eased-back games (16 and 21 minutes): the same mechanism.

## Prior findings that bear on this

Sources: `docs/live/research/README.md` on main, and memory notes.

- "Told who plays", absentees with 28+ expected minutes are under-charged by +0.58 points per point (SE 0.19, 8 of 9 seasons; v4). Stars are under-priced.
- A capped-minutes rule was null. A minutes-as-evidence term was null. Twenty add-on signals were null (combined ceiling about 0.0002–0.0003 Brier).
- Test seasons 2024-25 and 2025-26 have had their registered looks. Never take another without the owner. Development work stays on 2021-22..2023-24, with 2020-21 as warm-up.
- v2 is registered and frozen. Any change to its numbers is either a new version or a disclosed policy revision; Fable decides which.
- Pending owner items that touch this:
  - PR #48 (v2c calibration).
  - The Porziņģis "not expected back" label and season-odds proposal.
  - The Dec 7 stuck-dispatch outage (run 47900141635, still queued, unanswered).

## Data available

- **Compact box scores** (`[athleteId, minutes, gameScore]`) for every game 2020-21 to now: `data/season/boxscores/*.json`, plus `data/live/boxscores/2027.json` on live-data.
- **Final scores** (for blowout margins): `data/season/games/*.json` and `data/live/games/2027.json`.
- **Full lines** (starter flag, plus/minus, DNP reason) exist only for the live season (`data/live/players/` on live-data).
- **Injury exits are inferable**: low minutes followed by missing the team's next game(s), plus the next NBA report listing the player with an injury. Historical reports are parsed in `data/historical/raw/injury-reports/` (outside git, on the machine that fitted v2).

## Questions for Fable (decide, in writing)

1. **The estimator.**
   - Window length.
   - How to treat injury exits: drop or down-weight, and how one is defined.
   - The blowout rule: margin threshold vs a game-state scaling of minutes; whether it also applies to production per minute (garbage-time stats).
   - Any cap or floor, such as "at least his season median".
2. **Scope.**
   - New registered candidate beside v2, or a replacement path?
   - Do v4/v5 get the same change?
   - Can the "548 impact" display change before the model does? Today it is exactly the model's number.
3. **Evaluation.**
   - Development check on 2021-24: rolling origin; game Brier/log loss non-inferior to v2; whether the star shortfall shrinks.
   - Gates fixed and hashed before any result is read.
   - Then live shadow, or publication as the owner's decision.
4. **Interactions.** v2c (PR #48), the Porziņģis proposal, and the record and ledger rules.

## Process (owner's standing preference)

- Fable decides; Opus builds (worktree from `origin/main`, never the dirty Desktop checkout; in clones `origin/main` can resolve to stale 7a72d07d, so pass SHAs).
- At most one capped Astra review if its limits allow.
- Run job scripts only in a throwaway clone.
- `/Users/bilguutei/dev/548-v5-shadow` sits at origin/main 7b4aa3e0 with node_modules (read-only use).

## Addendum (2026-12-08 09:30 UTC, lead): descriptive numbers from the live season only

These are not an evaluation look: they use only 2026-27 games, with 2025-26 minutes as warm-up, exactly as the live model does.

- 20.6% of 2026-27 games ended with a final margin of 20 or more, so excluding every such game drops a fifth of the data.
- "Injury exit" heuristic used below: minutes under 50% of his running expectation, and absent from his team's next completed game. It also caught Haliburton's 16-minute return game on Dec 1, which he followed by sitting Dec 2 for "injury management". That is a ramp-up game, not an exit.

Expected minutes under candidate rules (top 25 by current impact, plus Haliburton):

| Player | Now (3-game half-life) | 10 | 10, no 20+ blowouts | 10, no blowouts or injury exits | 5, no blowouts or injury exits | 3, no blowouts or injury exits |
|---|---|---|---|---|---|---|
| Stephen Curry | 25.7 | 28.3 | 30.0 | 31.6 | 31.7 | 32.1 |
| Tyrese Haliburton | 26.0 | 27.5 | 28.8 | 33.7 | 33.7 | 33.8 |
| Victor Wembanyama | 33.4 | 32.4 | 34.1 | 34.3 | 34.5 | 34.6 |
| Nikola Jokic | 37.0 | 36.8 | 37.0 | 37.0 | 37.1 | 37.0 |
| Shai Gilgeous-Alexander | 36.1 | 35.0 | 36.6 | 36.6 | 36.7 | 36.7 |
| Anthony Davis | 36.6 | 34.7 | 34.9 | 35.5 | 36.2 | 36.9 |
| Franz Wagner | 36.0 | 34.3 | 34.7 | 34.9 | 36.4 | 37.0 |
| Tyrese Maxey | 34.9 | 35.7 | 37.5 | 37.5 | 36.8 | 36.6 |

Most regular starters move by 1 to 2 minutes under any rule. Curry and Haliburton move by 6 to 8.

At 31.6 expected minutes, Curry's impact would be about 3.37 (about 8th). At Haliburton's current per-minute rate, 33.7 minutes would give about 3.0.
