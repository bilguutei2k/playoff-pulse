# Gap run, 2026-11-30: rules for every agent

The owner asked (2026-11-30) to proceed with shrinking 548's gap to the betting market, "carefully and
meticulously and with statistical rigour", Opus doing the work and the session lead (Fable) deciding.
Background you may read: `/Users/bilguutei/Desktop/548-reviews/2026-11-30-scorecard/index.html` (the
scorecard, built from `template.html` there) and `docs/live/research/README.md` on main (the research
register: read it whole before you start; a study that repeats a listed experiment must say what differs).

The repository's rules are in `AGENTS.md` **on origin/main** (a checkout of main's head, read-only for you,
is at `/Users/bilguutei/dev/548-v5-shadow`, commit 7b4aa3e0). They bind you. The points below are the ones
this run most depends on.

## Data rules (hard)

1. **Development seasons only: 2015-16 to 2023-24.** 2024-25 and 2025-26 are closed. Nothing is computed,
   printed, scored or inspected on them. The one exception is the one the registered v4 and v5 harnesses
   already make: filter state may pass through them when an existing registered harness does so; no
   prediction on those seasons is formed for reading, and none is written to a file you produce.
2. **Live 2026-27 games:** compute nothing that uses the result of a game already played. Timing facts
   (when a report was published, when a seal was written) are allowed. The lead already scored v2's margins
   at a 13-point scale on 204 live games on 2026-11-30 (0.2101 against 0.2125); that look is disclosed and
   must not be repeated or extended by anyone.
3. **Protocol first.** Your protocol file states the arms, endpoints and decision rules. Do not add arms or
   endpoints. If something forces a departure, write it down with the reason, before you look at the result
   it affects where that is possible, and report it. Every arm you run is reported, including the ones that
   show nothing.
4. **Reproduce before you experiment.** Reproduce the registered baseline named in your protocol to six
   decimals first. If it does not reproduce, stop and report; do not experiment on a harness that disagrees
   with the record.
5. **Intervals.** 95% intervals by bootstrap over ET dates (whole game days resampled), 10,000 draws, seed
   20261130, paired differences computed game by game. Always report: games, point estimate, interval, the
   value per season, and how many seasons share the pooled sign. Brier to six decimals in files.
6. Report results in Brier units (not × 10⁻⁴) and say which direction is better every time.

## Git and machine rules (hard)

- Never touch `/Users/bilguutei/Desktop/projects/playoff-pulse` (a stale checkout holding the owner's
  uncommitted work), other than your own prepared worktree if you were given one.
- Never run a job script (`scripts/live/*.sh`, `pipeline.ts` in sealing mode) outside a throwaway clone.
  Never `git fetch --depth`. Never push to `main` or `live-data`. Never force-push.
- Registered files are frozen: registration documents are append-only; `docs/live/*.json` evaluation and
  fit files, `src/lib/season/roster-state.ts`, `roster-state-v5.ts`, every `params*.ts` fit constant and
  everything under `docs/score/` are never edited or regenerated.
- Existing worktrees under `/Users/bilguutei/dev/` belong to earlier runs. Read from them; do not commit,
  switch branches or edit files in them. If you need to change a script, copy it into your own output
  folder and run the copy.
- Kill servers by port, not by name.

## Working rules

- You are the workhorse; the lead decides. When your protocol says "stop and report", end your turn with
  the report. Do not run past a stop on your own judgment.
- Write results to files in your output folder as you go (JSON for numbers, a short Markdown for the
  reading), so nothing is lost if your session is cut off. Say in your report what is in each file.
- Do not start subagents. Keep an eye on cost: read excerpts, not whole large files.
- Final report: at most 500 words plus tables. State what you did not do. Use plain sentences. If a check
  failed, show its output.
