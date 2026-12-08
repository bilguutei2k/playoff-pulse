# Protocol B: what a later reading of the injury report is worth (replay study)

Written by the lead on 2026-11-30, before any number below was computed. Read `run-rules.md` first.

## Question

v2 (and the v4 and v5 shadows) seal a final forecast with the latest report at or before the first run
inside 60 minutes of tip. The market keeps moving until tip. On the development seasons that have reports
(2021-22, 2022-23, 2023-24; 3,690 games), how much better is the same model when it reads the report
closer to tip? The answer decides whether a later seal is worth building. Nothing is built in this study.

What is already known (research register, 2026-11-23): telling v4 exactly who played is worth 0.00216 on
9,845 games, and 0.0016 on spread games. That is the ceiling for any report-timing gain, and it includes
knowledge no report has (who actually played). This study measures the part a later report can reach.

## B0. Establish the timing facts first (no outcomes)

- Where the parsed historical reports are, their naming, and **when each stored report was actually
  available** (publication time against the time in its name). Reports were hourly in these seasons. If
  the true publication time of a file is uncertain, treat it as available only at the latest time it could
  have been (fail closed) and say what you assumed.
- How the registered replay picks the report for the final point, in code, and what "T-60" means there.
- For the live season, from stored reports and the ledger's `issuedAt` and `reportAt` fields only: how old
  the report is at the final seal, how long before tip final seals are actually written, and how reliably a
  report exists in each 15-minute slot of the last hour. This is a feasibility fact for a later seal; score
  nothing.

## B1. Reproduce

With the residual study's harness (`/Users/bilguutei/dev/548-research-out/gen-games.ts`, which replays v4
as the registered Stage A does) reproduce v4 on the report era: 3,690 games, Brier 0.212932. Use copies of
scripts in your own folder; edit nothing in place. v4 is the primary engine. If v2's replay harness lets the
report cutoff be varied without editing engine code, run v2 as a second engine (reproduce 0.213927 first);
if it does not, say so and skip it.

## B2. Arms (fixed)

The report used for each game is the latest one available at or before tip minus the cutoff:

- C60: 60 minutes (the registered final point; must equal B1 exactly).
- C30: 30 minutes.
- **C15: 15 minutes (primary).**
- C0: 0 minutes (an upper arm: a seal cannot be made at tip).

Everything else is identical across arms: ratings, expected minutes, hazards, parameters.

## B3. Endpoints (fixed)

For each arm against C60, on all 3,690 games: Brier and log loss difference (negative is better) with the
interval, per season, seasons sharing the sign. Also: the share of games whose report differs from C60's;
the share whose forecast moves by more than 1 and by more than 3 percentage points; the mean absolute
move; and the Brier difference restricted to the games whose forecast moved at all. On the 2,460 games
with a stored spread (2021-22, 2022-23): the market's lead over each arm.

Secondary, same arms: the split by tip minute (:00 against :30 and others), because hourly reports make
the cutoffs bite differently, and the number of status changes by type (Questionable to Out, Questionable
to Available, new listings) between C60 and C15.

## Decision rule (fixed now)

A later seal becomes a candidate to build only if C15's Brier interval against C60 is wholly below zero
**and** its point estimate is at or beyond −0.0003. A smaller gain does not justify sealing 15 minutes
before tip, where a late or failed run means a missed seal. State plainly which side of the rule the
result falls on. Do not propose a build.

## Limits to state in the report

Hourly reports in these seasons against 15-minute reports now; reports list statuses, not minutes or
starters; three seasons; v4's parameters were chosen on these seasons.

## Output

`/Users/bilguutei/dev/548-gap-out/B/`: `timing.md`, `results.json`, `report.md`. No stop before the end
unless a reproduction fails or report timing cannot be established.
