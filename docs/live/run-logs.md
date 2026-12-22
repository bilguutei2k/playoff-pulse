# Saved run logs

548's record rests on forecasts being sealed before tip. The times in the ledger are the job's own
clock, and the git history is ours, so a careful reader has to take our word for them. GitHub keeps
a record that is not ours: a log of every run, with a time in front of each line, and the times its
servers saw the run start and finish.

GitHub deletes both 90 days after a run ([logs](https://docs.github.com/en/organizations/managing-organization-settings/configuring-the-retention-period-for-github-actions-artifacts-and-logs-in-your-organization),
and run records too since 1 October 2026). The first would have gone on 30 January 2027. So
`.github/workflows/save-run-logs.yml` saves them every day: one file for each UTC day on which a run
sealed a forecast, signed by GitHub, in the release
[`run-logs-2026-27`](https://github.com/bilguutei2k/playoff-pulse/releases/tag/run-logs-2026-27).

## Check it yourself

You need the [GitHub CLI](https://cli.github.com), Node 24, and a copy of this repository.

```bash
# 1. Download the saved days.
gh release download run-logs-2026-27 --repo bilguutei2k/playoff-pulse --dir run-logs

# 2. Check GitHub's signature: each file is exactly what this workflow made.
for file in run-logs/*.tar.gz; do
  gh attestation verify "$file" --repo bilguutei2k/playoff-pulse \
    --signer-workflow bilguutei2k/playoff-pulse/.github/workflows/save-run-logs.yml
done

# 3. Compare every sealed forecast with the log of the run that sealed it.
node scripts/live/check-run-logs.mjs run-logs
```

The third command reads the public ledger from the `live-data` branch and needs no install and no
account. For each sealed forecast it looks for the line its run printed, with the same model
version, the same seal (morning, reissued or final), the same game and the same home chance, and
compares the time GitHub put on that line with the tip.

## What is in a file

`548-run-logs-2026-11-03.tar.gz` holds the runs whose first seal was on 3 November 2026 UTC:

- `<run id>.zip`: the log archive exactly as GitHub returned it. A run that was started again also
  has `<run id>-attempt-2.zip`.
- `index.json`: for each run, the SHA-256 of its archive and what GitHub's record of it said when it
  was saved: when it was created, started and finished, the commit it ran, and how it ended. It
  also names the `live-data` commit whose ledger was used to list the runs.

## What it shows

- **When a forecast was printed.** GitHub's runner writes the time in front of each line, not the
  job.
- **When the run was over.** `completedAt` comes from GitHub's servers. If it is before tip, the
  forecast was made before tip, whatever the clock on the runner said.
- **Which code ran.** `headSha` is the commit, so anyone can read what the job did.
- **That the files have not changed since they were saved.** The signature covers every byte, and
  GitHub's certificate in it names this workflow and the commit it ran at.

## What the first check found

On 22 December 2026, over the 51 days saved by then:

```text
Saved days: 51. Runs: 257. Sealed forecasts: 1,995.
In their run's log with the same number, before tip: 1,991, the closest 59 minutes before
  of those, whole run finished before tip by GitHub's record: 1,991
Different from their log: 0
Printed at or after tip: 0
Not in their run's log: 4
  2026-11-01 live-2026.27-v1 morning seal, game 401909903, run 41303466616
  2026-11-01 live-2026.27-v1 morning seal, game 401909904, run 41303466616
  2026-11-01 live-2026.27-v1 morning seal, game 401909905, run 41303466616
  2026-11-01 live-2026.27-v1 morning seal, game 401909906, run 41303466616
Sealed by runs that are not in this folder: 25
```

The four are opening day's first, explained below. The 25 were sealed that same day, which is
saved once it is over. This is one day's result: the three commands above print today's.

## What it does not show

- **It rests on GitHub.** The runner, the times, the log and the signature are all GitHub's. Nobody
  else watched.
- **The signature is as old as the save, not the forecast.** Logs from before 22 December 2026 were
  saved together on the day this began, from the copies GitHub still had. Since then a day is
  usually saved the day after.
- **Opening day's first four forecasts are not in their log.** Run 41303466616 printed "4 sealed"
  and not the numbers. The same log shows it pushing commit `1123b54` at 11:48 UTC on 1 November,
  before the first tip at 20:30, and that commit holds the four rows as they are today.
- **A game nobody sealed has nothing to save.** The record counts it as missed.
- **It says nothing about how good a forecast was.** That is the record's job.

## Rules

- A file is only ever added. `publish-run-logs.sh` stops if the release already has the name.
- The job never touches the ledger, the live job or `live-data`.
- `scripts/live/run-logs.mjs` reads the line that `describeSeal` in `scripts/live/pipeline.ts`
  prints. `tests/run-logs.test.ts` fails if one changes without the other, and the daily check fails
  if a new forecast is missing from its log.
- What may be said about these logs in public is in `docs/claims-ledger.md` ("Saved run logs").
