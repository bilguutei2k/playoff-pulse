# Protocol B: what a later reading of the injury report is worth (replay)

Run 2026-11-30 by the research agent for the session lead. Development seasons 2021-22 to 2023-24 only.
All differences are arm minus C60, in Brier units; **negative means the later arm is better**. Intervals:
bootstrap over whole ET dates, 10,000 draws, seed 20261130, paired game by game.

## Departures and choices, stated before the results they affect

1. **Availability rule (timing.md, section 4, fixed before any arm ran).** The NBA host is a versioned S3
   bucket, so each PDF's upload time is measured, not assumed. A report counts as available at its header
   stamp when its upload falls inside the stamp's minute (3,225 of 3,226 files: 1 to 6 s late). Otherwise it
   counts from the upload, rounded up to the next minute (one file, 74 s). This is the rule the registered
   C60 already applies. Rebuilt C60 points equal the registered final points for 3,962 of 3,962 games.
2. **Each arm replays the policy for every report-era game,** playoffs and earlier seasons in each origin's
   replay included, because v4's minutes bookkeeping and scale read the listing. As a result, forecasts on
   games whose report did not change still move slightly. That makes the endpoint "games whose forecast
   moved at all" nearly all games (3,681 of 3,690).
3. **1,084 report PDFs were downloaded** (the earlier cache held only the T−60 and morning files), and 3,226
   upload times were read. Requests were slow, with a generic user agent, and none was refused.
4. **v2:** the morning point stays registered, and the 3,690-game set is fixed by the registered final points.

## Reproduction (B1)

v4: 3,690 games, Brier **0.212932**, identical game by game to the residual study's table. v2: **0.213927**.
C60 equals both, game by game.

## Primary engine, v4 (3,690 games)

| Arm | Brier | ΔBrier (95% CI) | Per season 21-22 / 22-23 / 23-24 | Same sign | ΔLog loss (95% CI) |
|---|---|---|---|---|---|
| C60 | 0.212932 | — | — | — | — |
| C30 | 0.212811 | −0.000121 (−0.000484, +0.000247) | −0.000225 / −0.000103 / −0.000035 | 3 of 3 | −0.000255 (−0.001085, +0.000576) |
| **C15** | **0.212806** | **−0.000127 (−0.000490, +0.000242)** | −0.000225 / −0.000111 / −0.000043 | 3 of 3 | −0.000267 (−0.001100, +0.000564) |
| C0 | 0.212462 | −0.000470 (−0.000907, −0.000033) | −0.000369 / −0.000318 / −0.000724 | 3 of 3 | −0.001059 (−0.002030, −0.000075) |

| Arm | Report file differs | Listing differs | Moved >1 pt | >3 pts | Mean \|move\| | Market lead on 2,460 spread games (C60: 0.005002) |
|---|---|---|---|---|---|---|
| C30 | 68.5% | 46.2% | 15.9% | 4.2% | 0.0051 | 0.004838 (0.002136, 0.007583) |
| C15 | 68.6% | 46.3% | 15.9% | 4.2% | 0.0051 | 0.004834 (0.002133, 0.007579) |
| C0 | 99.95% | 59.7% | 21.3% | 6.0% | 0.0068 | 0.004659 (0.001985, 0.007371) |

The ΔBrier on moved games equals the pooled value, because nearly every game moved. A diagnostic, not an
endpoint: on the 1,982 games whose listing is unchanged at C15, the mean |move| is 0.0003. On the 1,708
whose listing changed it is 0.0107.

**By tip minute (secondary).** With hourly :30 stamps, C30 and C15 read a later report only for tips on the
hour. C0 adds the report stamped at tip for half-hour tips.

| Arm | Tips on the hour (2,521) | Half-hour tips (1,154) | Other (15) |
|---|---|---|---|
| C15 | −0.000182 (−0.000720, +0.000351) | −0.000075 (−0.000220, +0.000028), no listing changed | +0.0053 |
| C0 | −0.000198 (−0.000736, +0.000339) | −0.001132 (−0.001916, −0.000368), 3 of 3 | +0.0047 |

**Status changes, C60 to C15 (player rows).** Questionable to Available 1,543; Questionable to Out 1,278;
Probable to Available 785; Doubtful to Out 315; new listings 366 (352 of them Out); other changes 127.

## Second engine, v2

ΔBrier: C30 +0.000008 (−0.000546, +0.000565); **C15 −0.000002 (−0.000553, +0.000556)**, 1 of 3 seasons;
C0 −0.000478 (−0.001151, +0.000195), 3 of 3. Half-hour tips at C0: −0.001537 (−0.002643, −0.000449).
v2 moves more than v4 (15-minute moves over 3 points: 9.2% of games) and gains nothing from them.

## Decision rule

**C15 falls on the "not a candidate" side, on both conditions.** Its interval includes zero
(−0.000490 to +0.000242), and its point estimate (−0.000127) is smaller than the −0.0003 threshold.
Only the upper arm C0, which no seal can reach, clears zero, and its gain sits in half-hour tips reading
the report stamped at tip.

## Limits

- Reports were hourly in these seasons; they are every 15 minutes now. Here C15 differs from C60 only for
  tips on the hour, so this replay cannot measure a 15-minute report cadence.
- Reports list statuses, not minutes or starters.
- Three seasons only.
- v4's parameters were chosen on these seasons. Its status table was fitted on T−60 reports and was not
  refitted for later ones, so a later Questionable is priced like an earlier one.
- Live 2026-27: all 211 final seals were written 59.5 to 59.8 minutes before tip, reading the report stamped at
  T−60. Every 15-minute slot of the last hour held a usable report for all 211 games.

## Not done

No build was proposed or made, no arm or endpoint was added, and the to-the-second alternative rule was
not scored (only counted). Nothing was computed on 2024-25 or 2025-26, and no live result was used. No
repository file was edited, and no subagent was started.

## Files (`/Users/bilguutei/dev/548-gap-out/B/`)

- `timing.md`: B0.
- `results.json`: every endpoint, both engines.
- `live-timing.json`, `upload-lag.json`, `last-modified.json`, `selection.json`: timing, upload lag and the
  report each arm used.
- `b1/`: the reproduction.
- `out/`: per-arm forecasts, report points and the C60 check.
- `reports-cache/`: the downloaded reports.
- `scripts/`: `select.py`, `fetch.ts`, `arms.ts`, `analysis.py`, `gen-games-copy.ts`.
- `logs-*`: run logs.
