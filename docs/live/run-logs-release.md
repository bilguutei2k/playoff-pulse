GitHub's own logs of the runs that sealed 548's forecasts, one file for each UTC day.

The times in 548's ledger are the job's own clock. GitHub keeps a record that is not ours: a log of every run with a time in front of each line, and the times its servers saw the run start and finish. GitHub deletes both after 90 days, so a daily job saves them here and has GitHub sign each file.

**Check it yourself** (needs the [GitHub CLI](https://cli.github.com), Node 24 and a copy of this repository):

```bash
gh release download run-logs-2026-27 --repo bilguutei2k/playoff-pulse --dir run-logs

for file in run-logs/*.tar.gz; do
  gh attestation verify "$file" --repo bilguutei2k/playoff-pulse \
    --signer-workflow bilguutei2k/playoff-pulse/.github/workflows/save-run-logs.yml
done

node scripts/live/check-run-logs.mjs run-logs
```

The last command looks for every sealed forecast in the log of the run that sealed it: same model, same game, same number, before tip.

What this shows, and what it does not, is in [docs/live/run-logs.md](https://github.com/bilguutei2k/playoff-pulse/blob/main/docs/live/run-logs.md).

Files are only ever added. This is a record, not a version of the site.
