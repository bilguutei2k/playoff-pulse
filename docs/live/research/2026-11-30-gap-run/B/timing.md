# Protocol B, B0: report timing facts

Written 2026-11-30, before any arm was run or scored. No outcome was read for anything here.
The rule in section 4 was fixed before the header reads finished; the measured numbers in section 2 were filled in afterwards, still before any arm ran.

## 1. The stored historical reports

- Parsed reports sit outside git in `/Users/bilguutei/dev/548-v4/data/historical/raw/injury-reports/`
  (the backfill cache of `scripts/live/fetch-reports.ts`). Each file is named `YYYY-MM-DD_HHAM.json` or
  `_HHPM.json`, the NBA's hourly name, and holds `{issuedEt, rows[]}`; a file the host did not serve is
  stored as `.missing`. I opened only names dated on or before 2024-06-30. Files from the closed seasons
  in that folder were not opened.
- Development-season files: 2,806 (2,793 parsed, 13 `.missing`: 2021-11-08 07PM and a run of names from
  2023-10-23 6 PM to 2023-10-24 5 AM).
- **The header stamp is always the hour in the name plus 30 minutes.** That holds in all 2,793 parsed files
  (`05PM` = 17:30 ET, on the same date).
- The cache does not hold every hourly report. It holds only the files the backfill needed for its two
  targets (06:00 ET and tip minus 60). Hours present: 05 (632 files) and 17 to 21 (406, 508, 368, 414, 128),
  with a few elsewhere. Later arms need reports the backfill never downloaded, so I downloaded them into
  `reports-cache/` in this folder, using the same parser (`scripts/live/report-pdf.ts`, identical on main's
  head and on the 548-research and 548-v4 checkouts). Check: three cached files downloaded again and parsed
  came out byte-identical to the cache (`scripts/parse-check.ts`).

## 2. When each report was actually available

The host (`ak-static.cms.nba.com/referee/injury/`) is a versioned S3 bucket. Every response carries
`Last-Modified` (the upload time of the version served) and `x-amz-version-id`. That is a direct record of
when each file's current content became available. If a file was replaced later, the time is later, and
the content I parse is the replacement. Either way the time is conservative.

The first three files read: 2022-01-15 05PM uploaded 17:30:02 ET (stamp 17:30), 2021-12-03 06PM at
18:30:02, 2023-01-20 07PM at 19:30:04. Over all **3,226 files** any arm uses or steps back over (dates 2021-10-19 to 2024-06-17): upload minus stamp is 1 to 6 seconds for 3,225 files (median 3 s, 99th percentile 6 s). No file was uploaded before its stamp, and the host serves every name read. **One exception:** `2024-01-15_05PM` was uploaded 74 s after its stamp. Under the rule below it counts as available from 17:32 ET. Details are in `upload-lag.json`.

Downloaded for this study: 842 PDFs and 242 more in a second round (1,084), none missing. Header reads: 3,226 names in all. Requests were spaced at 400 ms or more with a generic user agent, and the host refused nothing.

I read `Last-Modified` for every file selected by any arm, and for each earlier candidate it had to step
back over (scripts `select.py` and `fetch.ts`, saved in `last-modified.json`). No time is assumed: every
report an arm uses has a measured upload time.

## 3. How the registered replay picks the final point ("T−60")

- `scripts/live/fetch-reports.ts` (`collectSeason`) sets the final target to the ET wall clock of
  tip − 3,600,000 ms. `reportAt` walks back over 12 hourly names from the newest stamp at or before the
  target. It skips a report whose header `issuedEt` is later than the target, and returns the first
  report that lists any row for the game's ET date. `pointFor` keeps that game's two teams' rows. A team
  printed as `NOT YET SUBMITTED` goes into `notSubmitted`.
- The result is stored as `final` in `data/season/reports/{season}.json`. `engine-run.ts` `finalPoint()`
  returns it from 2021-22 on. `isQualifying()` keeps regular-season games whose final point has no team
  missing and is at most 3 hours old. All 3,690 regular games of 2021-22 to 2023-24 qualify.
- So T−60 means: **the latest report whose header stamp is at or before tip − 60 minutes (inclusive)**. The
  replay judges availability by the header stamp alone.
- With hourly stamps at :30, a tip on the hour (19:00) is played under the 17:30 report, 90 minutes old. A
  tip on the half hour (19:30) is played under the 18:30 report, whose stamp equals the cutoff.

## 4. The rule every arm uses (fixed before any arm ran)

For arm C (60, 30, 15 or 0 minutes), the game uses the latest hourly report that:

- lists the game's ET date;
- was available at or before tip − C, stepping back over at most 12 hourly names, exactly as `reportAt`
  does.

A report counts as available at its header stamp when its upload time falls inside the stamp's minute.
Otherwise it counts as available only from its upload time, rounded up to the next whole minute (fail
closed). A name the host no longer serves counts as never available. Cutoffs and tips are whole minutes.

Why this rule, rather than "upload time to the second ≤ cutoff":

- **It is the rule the protocol already applies at C60.** The registered C60 uses a report stamped exactly
  at the cutoff, and that file was uploaded a few seconds after it. C60 must equal B1, and the protocol
  defines all four arms with one sentence. So "available at or before" has to mean the same thing at every
  cutoff.
- **It matches how seals are made.** Live final seals are written 10 to 30 seconds after T−60 and read the
  report stamped at T−60 (section 5).
- **It still fails closed.** A report uploaded a minute or more after its stamp is held back until it
  actually appeared.

Check, before scoring: C60 under this rule must rebuild the registered final point for every game
(`arms.ts MODE=check`). **Result: 3,962 of 3,962 final games of 2021-22 to 2023-24 are identical,**
counting regular, play-in, playoff and cup-final games, and the one game with no final point (`out/check-C60.txt`).
The 74-second file changes no C60 choice.

Where the rule matters: only at exact boundaries. Those are the C30 cutoff for tips on the hour, and the C0
and C60 cutoffs for tips on the half hour. The primary arm C15 has no boundary for :00 or :30 tips: its
report is 15 minutes clear of the cutoff. The number of games whose report would change under the
strict-to-the-second rule is counted here, and that alternative is not scored (it is not a
protocol arm). Every upload is 1 s or more after its stamp, so these are the scored games whose chosen
report's stamp equals the cutoff: **C60 1,153 (the registered rule already treats these reports as available), C30 2,518, C15 4 (tips at :45), C0 1,154.**
Scored games by tip minute: :00 2,521, :30 1,154, other 15 (:15 7, :45 4, and four odd minutes).
Every arm finds a report for all 3,690 scored games.

What the arms then read, by tip minute (hourly stamps at :30):

| Tip | C60 | C30 | C15 | C0 |
|---|---|---|---|---|
| hh:00 | (hh−2):30 | (hh−1):30 | (hh−1):30 | (hh−1):30 |
| hh:30 | (hh−1):30 | (hh−1):30 | (hh−1):30 | hh:30 |

On these seasons, C15 differs from C60 only for tips on the hour (and other odd minutes), C30 equals C15 for
:00 and :30 tips, and C0 differs from C15 only for half-hour tips. This is the "cutoffs bite differently"
the protocol anticipates.

## 5. Live season, 2026-27 (seal timing and stored report stamps only)

From the `issuedAt`, `reportAt` and `tipUtc` fields of the ledger's final seals on `origin/live-data`
(5541113a), and from the stamps of stored reports. No result rows were read. Full numbers are in
`live-timing.json`.

| Model | Final seals | Written before tip (min) | Report age at seal (min) | Stale / missing |
|---|---|---|---|---|
| v2 | 211 | 59.5 to 59.8 (median 59.8) | 0.2 to 0.5 (median 0.2) | 0 / 0 |
| v4 | 55 | 59.5 to 59.8 | 0.2 to 0.5 | 0 / 0 |
| v5 | 42 | 59.7 to 59.8 | 0.2 to 0.3 | 0 / 0 |

- Every final seal is written 10 to 30 seconds after T−60 and reads the report stamped exactly at T−60. So
  15-minute reports are up within seconds of their stamp, and the seal waits for them.
- Slots in the last hour, over the 211 v2-sealed games: a usable stored report stamped in T−60 to T−45,
  T−45 to T−30, T−30 to T−15 and T−15 to T−0 existed for **211 of 211** games in each slot.
- Stored stamps: 2,594 (2,554 usable), spread evenly over :00, :15, :30 and :45.
- Feasibility fact only: a report exists in every 15-minute slot of the last hour for every live game so far.
  Whether a run at T−15 is as reliable as the T−60 run (scheduler, failures) is not measured here.
