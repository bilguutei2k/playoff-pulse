# 548

548 rates all 30 NBA teams and turns those ratings into a forecast for every game, the playoff race and the title. Forecasts sealed before tip are scored in a public record that counts every miss.

**See it live at [548-sable.vercel.app](https://548-sable.vercel.app)**

[![548's front page on the evening of Monday, December 21, 2026: a skyline of 30 columns in team colors, from the Spurs at 1662 down to the Kings at 1275. Each column is outlined up to the team's rating at full strength and filled up to its rating now, after absences; the Spurs are filled to 1483.](docs/readme/ratings-2026-12-21.png)](https://548-sable.vercel.app)

It updates itself. About every ten minutes a job reads the scores and the NBA injury report, seals the games that are due, and commits what changed to this repository. To seal a forecast is to write it to a public ledger before the game starts. It is never edited after that.

## The ratings

Each team has one number, the 548 rating: the model's estimate of how good it is at full strength. It is shown on the Elo scale, where 1500 is an average team and 22 points is one point per game. Beside it is Now, the same rating with the points 548 counts for players currently out taken off. On December 22, 2026 the Spurs were first at 1661, 7.3 points a game better than average, and at 1482 with their absences.

A Kalman filter keeps the ratings up to date over every final score since 2004-05. Each result moves both teams by how far the margin was from the one expected, adjusted for who was missing. The filter also tracks how unsure it is. Its parameters were fitted on 2005 to 2015, then frozen.

A rating is an estimate and not a measurement, and full strength is a hypothetical for every team. Teams within about 60 points of each other are not reliably ordered. The Elo scale is for display only: game odds are not computed from it. The site has [all 30](https://548-sable.vercel.app/rankings), with past champions to compare them with.

## From rating to forecast

1. **Absences.** Each player on the NBA injury report counts by how often players with his status did not play, times what the model estimates he is worth from his box scores.
2. **The chance.** The two ratings in points per game, home court, a second night in a row and absences give an expected margin. The less the filter knows about a team, the closer the chance is pulled to even.
3. **The seal.** Games are sealed in the morning and again in the hour before tip, and the final seal is the one scored. A game without one is scored on its last earlier seal, and a game that tips unsealed is counted as missed.
4. **The season.** 20,000 simulations of the games left give the playoff and title odds. The tiebreak code reproduced all 100 actual seeds from 2021-22 to 2025-26.

It does not foresee injuries that have not happened, shift minutes to teammates or read matchups. [How it works](https://548-sable.vercel.app/how-it-works) adds one forecast up step by step. The [full method](https://548-sable.vercel.app/how-it-works/method) has the rules, the tests and the [three known defects](https://548-sable.vercel.app/how-it-works/method#known-issues) that are still in it.

## One game

Lakers at Nuggets, December 19, 2026. Of the published model's first 79 games, this is the one whose forecast moved most between its two seals.

| Pacific time | | Denver's chance |
|---|---|---:|
| 3:00 AM | Morning seal. The Lakers have not filed an injury report yet, so they are charged for the players who missed their last game. | 40.2% |
| 5:00 PM | Final seal. The report now has Luka Dončić out, worth 4.5 points by the model's estimate. | 58.4% |
| 6:00 PM | Tip. | |
| 8:40 PM | Lakers 114, Nuggets 106. The final seal is the one scored. | Brier 0.342 |

The news moved the forecast the wrong way that night, and it counts in full.

## Check the record yourself

You can do all three without the site.

**Recompute the score.** Every forecast and every result is a line in [one public file](https://github.com/bilguutei2k/playoff-pulse/tree/live-data/data/live/ledger). This reads that file and nothing else:

```bash
curl -s https://raw.githubusercontent.com/bilguutei2k/playoff-pulse/live-data/data/live/ledger/2026-27.jsonl |
python3 -c '
import json, sys
rows = [json.loads(line) for line in sys.stdin]
won = {r["gameId"]: r["homeScore"] > r["awayScore"] for r in rows if r["type"] == "result"}
chance = {r["gameId"]: r["homeWinProbability"] for r in rows
          if r["type"] == "seal" and r["modelVersion"] == "live-2026.27-v2m"}
errors = [(chance[g] - won[g]) ** 2 for g in chance if g in won]
print(len(errors), "games, Brier score", round(sum(errors) / len(errors), 3))'
```

On December 22, 2026 it printed `79 games, Brier score 0.223`, the same as the [record page](https://548-sable.vercel.app/record). The Brier score is the average squared error: lower is better, and always saying 50% scores 0.250. Below 500 games the sample is small and says little about skill.

**See that nothing was rewritten.** The file only grows. In a clone of this repository:

```bash
git log --numstat --format= origin/live-data -- data/live/ledger/2026-27.jsonl |
  awk '{ added += $1; removed += $2 } END { print added, "lines added,", removed, "removed" }'
```

That day it printed `2371 lines added, 0 removed`.

**See that the forecasts came first.** The times in the ledger are the job's own clock. GitHub keeps a log of each run with its own time on every line, so a daily job [saves those logs](https://github.com/bilguutei2k/playoff-pulse/releases/tag/run-logs-2026-27) and has GitHub sign them. This is the line GitHub logged for the game below, 59 minutes before tip:

```text
2026-12-20T01:00:45.1359830Z [live] v2m live-2026.27-v2m final seal 401910148 LAL@DEN: home 58.4% (v1 46.3%), absences LAL 5.3 / DEN 1.3 pts, report 2026-12-19T20:00
```

On December 22, 2026 the checker compared 1,995 sealed forecasts with those logs. It found 1,991 with the same number, before tip, and none that differed. The other four are opening day's first, when the job logged a count and not the numbers. [Saved run logs](docs/live/run-logs.md) has the three commands to repeat this, and what the logs do not show.

## How it tested

Brier scores on regular-season games, each forecast made from earlier games only. Lower is better.

| Test | Games | 548 | Compared with |
|---|---:|---:|---|
| Ratings alone, 2016 to 2022 | 8,289 | 0.2153 | Elo with margin 0.2165, the usual home-win rate 0.2458 |
| With injuries, 2024-25 and 2025-26 | 2,460 | 0.2009 | the same ratings without injuries 0.2061 |
| Those games with a stored market line | 978 | 0.2008 | **the market 0.1965** |

- **The market was better.** Its line comes from ESPN, and nobody recorded when it was set. 548 makes no claim against it.
- **The injury test is thin.** Its rules were written down before it ran, and it ran once. But it covers two seasons, both already seen when the form of the ratings was chosen. It also covers only the sealing rules as first registered, not the changes since.
- **The published model is one step newer.** Since December 15, 2026 it counts a player's recent minutes differently. That version, v2m, passed a check against the one in the table, v2. In the registration's words, it is "not worse than v2 on the development seasons within the registered margins; v2's half-life was fitted on these games and v2m has no fitted parameter".
- **It is a little too sure of itself.** Game forecasts are mildly overconfident. Playoff odds failed their registered reliability check at opening night, December 1 and February 1, in small groups of teams. Title odds cannot be judged yet: there have been too few champions.

So the sealed record is the real test.

## How the model may change

- **A changed parameter is a new version with its own record.** The two versions before the published one, v2 and v1, keep sealing beside it. Changes to how v2 seals were numbered and dated instead, and [all of them are listed](https://548-sable.vercel.app/how-it-works/method#policy-revisions).
- **A new idea is registered before it goes live:** what it is, how it will be judged, and which words may describe the result. It then keeps its own record on the site, marked "In testing".
- **An idea that fails stays out.** v3 was built to fix the three known defects. It missed one of its registered limits by 0.0013, so it never sealed a forecast, and the defects are still listed. The [registrations](docs/live) and [v3's result](docs/live/registration-v3.md#2026-11-21-gate-result-did-not-pass) are here.
- **No version may be called better than another** before 500 scored games.
- **What the site may say is a file too.** [The claims ledger](docs/claims-ledger.md) lists it with sources, and what must never be said. Tests check the wording against it, this page included.

## How it runs

There is no database, and no server to look after: a scheduled job, a branch and a website.

- **The job** runs on GitHub Actions ([workflow](.github/workflows/live-forecast.yml), [code](scripts/live/pipeline.ts)). Each run starts the next, and a [watchdog](.github/workflows/live-watchdog.yml) restarts the chain if it stops. Before each push it checks that the ledger only grew and that the files it is about to publish are sound.
- **The data** is the [`live-data`](https://github.com/bilguutei2k/playoff-pulse/tree/live-data/data/live) branch: the ledger, the published odds and ratings, results, box scores and injury reports.
- **The site** is a Next.js app on Vercel. Each page reads that branch as it renders, always from a single commit, and says so if it has to show an older copy.

## Run it

You need Node 24.

```bash
corepack enable
corepack pnpm install
corepack pnpm dev      # http://localhost:3000, with today's live data
```

Add `LIVE_DATA_SOURCE=bundled` to use the copy in this repository instead of the network. Before a change goes in:

```bash
corepack pnpm lint
corepack pnpm verify   # tests, then the model's own checks
corepack pnpm build
```

| Where | What |
|---|---|
| [`src/lib/season/`](src/lib/season) | The model: ratings, injuries, sealing rules, season simulation. Pure functions, no network and no files. |
| [`src/lib/live-data/`](src/lib/live-data) | Reading and checking what comes from outside, and what the job publishes. |
| [`src/lib/elo/`](src/lib/elo) | The scale the ratings are shown on, past teams and Classic Elo. Nothing that forecasts reads it. |
| [`src/lib/score/`](src/lib/score) | The 548 score, an experimental player rating the forecast does not use. |
| [`src/app/`](src/app), [`src/components/`](src/components), [`src/lib/view/`](src/lib/view) | The pages. |
| [`scripts/live/`](scripts/live) | The job, the tests of each model version, and the log checker. |
| [`docs/live/`](docs/live) | Registrations, frozen test results and saved run logs. |
| [`AGENTS.md`](AGENTS.md) | The rules for changing any of it. |

## Why the repository is called playoff-pulse

That was the first project here: a forecast of the 2026 playoffs from hand-entered data. It is finished and frozen, and kept with its own evidence in [the 2026 archive](https://548-sable.vercel.app/retrospective).

## Sources

Scores, schedules and box scores come from ESPN's public feeds, and injury statuses from the NBA's public injury report. The market line shown beside some games is DraftKings', via ESPN. It is a reference and never an input. All of it is read unofficially, without any arrangement with its owners.

Classic Elo on the rankings page is FiveThirtyEight's formula and [ratings](https://github.com/fivethirtyeight/data/tree/master/nba-forecasts) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), continued with 548's stored results. FiveThirtyEight is not involved with 548.

548 is not affiliated with or endorsed by the NBA or its teams, whose names and logos are their trademarks. It is not betting advice.

## License

548's own code and text are under the [MIT license](LICENSE). It does not cover what comes from others:

- The scores, schedules, box scores, injury reports, market lines and outside player ratings in [`data/`](data) and on the `live-data` branch.
- Team names and logos, and the player photos in [`public/`](public).
- FiveThirtyEight's ratings, which are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- The typeface in [`src/app/fonts/`](src/app/fonts), Schibsted Grotesk, which comes with its own license, the SIL Open Font License.
