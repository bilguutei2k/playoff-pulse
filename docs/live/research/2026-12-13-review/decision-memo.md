# Decision memo for Neon (final say)

From the lead (Claude Opus 5.5), 2026-12-12. Read `brief.md` (facts) and `summary.md` (your review's findings after the
lead checked them) first; this memo assumes both. The owner has asked that **you make the final decision on each item
below**. The lead then implements your rulings as written.

Each item gives the options, the lead's recommendation and its reasoning. Rule on every item: pick an option, or state
your own in one line with any parameters the builder needs.

## Constraints you can't overrule (project rules, not opinions)

- A change to any published forecast number is a new registered version (or a disclosed policy revision for
  data-handling rules). It needs its gate written down before its result is computed. Development data only:
  2021-22 to 2023-24 for anything injury-related, 2010-20 for the 548 score. **The 2024-25 and 2025-26 test seasons
  are closed.**
- The 548 score's test seasons (2020-21 to 2025-26) have already been used twice, so a new score version can only be
  judged prospectively on 2026-27.
- Production merges happen only outside seal windows (06:00 ET mornings, the hour before any tip), and only after the
  owner's word. The lead will ask once at the end with CI green. Your rulings decide what gets built and opened, not
  whether it merges.
- Usage budget: at most two Opus builders running at once.

## Current state

- PR #49 (Top 20 page, display only) is open and mergeable, 31 commits behind main. The ranking engine is on that
  branch. The Dec 9 refresh used data through Dec 8; live data now runs through Dec 12.
- v2m publication (PR #51) is scheduled to merge on Dec 14 and go live from the Dec 15 morning run. The owner approved
  it on Dec 8.
- v2c's registered 500-game reading is due in early February.

---

## D1. v2m publication on Dec 15

- **Options:** (a) keep as scheduled; (b) hold until its own 500-game reading.
- **Lead: (a).** It passed its registered gate. It claims non-inferiority, not a gain, and the site says so. It fixes
  a visible problem: expected minutes cut by injury exits and blowout rest. The owner chose it explicitly. Holding it
  would not make v2c any more ready.

## D2. v2c calibration

- **Options:** (a) keep the registered reading in early February; (b) publish early on development evidence plus the
  live 272-game read.
- **Lead: (a).** v2c's registration says its correction is judged on prospective data, and publication was left as a
  separate decision after the reading. One season measures the gap to the market only to about ±0.004, so 272 games
  can't separate −0.0031 from noise. Publishing early would break the rule that makes the record credible. The
  asymmetry with D1 is real but explained: v2m claims no accuracy gain, v2c does.

## D3. "Available" and "Probable" charges on playing stars (finding 1)

- **Options:**
  - (a) development check now, then decide;
  - (b) development check now, and if it passes, register a candidate built on v2m (the published model from Dec 15)
    and shadow it, with publication by the same path v2m took;
  - (c) no action.
- **Lead: (b).**
- **The check, protocol fixed before running.** On 2021-22 to 2023-24 reports, at the final report point:
  - P(did not play | status) for A, P and Q, split into expected-minutes bands (< 15, 15-24, 24+, using v2's expected
    minutes as of that game);
  - the same pooling rule as v2: adjacent statuses pooled until absence never rises as status improves, within each
    band;
  - then replay v2 on the 3,690 development games with the banded table.
- **Gate:**
  - Brier difference vs v2 with a game-bootstrap 95% interval wholly below zero, or non-inferiority (upper bound under
    +0.0002) together with a visible correctness gain;
  - calibration slope within 0.02 of v2's;
  - no season worse by more than 0.0005.
- **Why (b):** it is the only finding that charges points to players who play, on almost every slate (50 points across
  268 live seals). It fits the precedent v2m set for data-handling fixes.

## D4. 548 score: team frame and missing 3PA (findings 2 and 3)

- **Options:**
  - (a) training-era research now (the mover test and a 3PA refit), no change to the published score; results go to a
    future registration;
  - (b) register a new Stage 1 now;
  - (c) no action.
- **Lead: (a).** Both are real questions. There is no clean test set for a new score version, so the research should
  shape the next registration (likely Stage 3, the score as the injury model's player value) rather than trigger a
  rushed one.
- **Mover test:** for players who changed teams between seasons in 2010-20, regress the new team's on-court result
  (or RAPM) separately on prior `team net / 5` and on the prior within-team box part.
- **3PA refit:** refit the lineup regression with 3PA added. Report β by era (2010-14, 2015-19) and the training-era
  fit.

## D5. Star under-pricing (finding 4)

- **Options:** (a) add a development check to the D3 research batch; (b) defer to Stage 3.
- **Lead: (a).** On the 3,690 development games with known lineups, regress the margin residual on lostValue,
  lostValue², and (548 score × expected minutes − lostValue). This costs little next to D3 and directly informs
  Stage 3.

## D6. Season simulator playoff concentration

- **Options:** (a) development check of playoff series calibration, 2005-24; (b) defer.
- **Lead: (b).** About 300 series in 20 seasons gives little power, and title odds are not scored. Revisit when
  Stage 3 or v4 publication touches the simulator.

## D7. v5/Stage 2 overlap; Stage 2's ρ = 1

- **Lead: no action.** They never feed the same number today, and ρ was chosen on the training era. Note both for any
  future blend.

## D8. The Top 20 (display only; no registration needed)

Rule on each part.

- **D8.1 Trait panel:** off. Everyone who has looked at it agrees.
- **D8.2 Credit share:** compute it from team-centred ratings: rating minus his team's minutes-weighted mean rating,
  for both the 548 box rating and BPM. (BPM also carries a team adjustment, so it has the same double count.) Keep the
  rest of the rule: (rating + 2) × minutes, positives only, over the top 8.
- **D8.3 Age curve:** scale it to each metric's spread: the adjustment = curve value × (that metric's pool SD ÷ the 548
  box rating's pool SD), so it moves every metric by the same number of SDs.
- **D8.4 Weights.** Options:
  - (i) "Winning kept": Impact 38, Production 16 (scoring 11, playmaking 5), Winning 26 (team success 13, resume 6,
    lift 7), awards 9, media 11;
  - (ii) Astra's: Impact 50, Production 20 (14/6), Winning 14 (8/4/2, lift shrink k 1,000), awards 7, media 9;
  - (iii) Option 2.

  **Lead: (i).** The owner's first instruction was "prioritize winning players". With D8.2 removing the double count,
  Winning's main flaw is fixed rather than shrunk. Your runs picked (ii) partly because of the double count, and partly
  because of the scoring inversion, which turned out not to exist.
- **D8.4b The c constant:** refreeze c on the new design so the top player sits near 97-99, as before.
- **D8.5 Availability:** drop the availability factor and the "out long" charge. The question says "at full health
  today". Keep the separate list of players out for the season. This changes the lead's earlier position, which kept
  the charges. On reflection, both review runs are right that they contradict the question.
- **D8.6 Data and edition:** rebuild with data through the latest date (Dec 12 or later). Outside metrics are
  refreshed where the sources have updated. Edition dated by its data.
- **D8.7 Copy:** rewrite every commentary line whose numbers moved. Update the method section to match.

## D9. Order of work

- **Lead:**
  1. The Top 20 builder (D8) and the research agent (D3 + D4 + D5) start in parallel.
  2. Results of D3 come back to you for one ruling: register or not.
  3. If you register, the D3 candidate is built after that ruling.
  4. PR #49 is updated, with CI green; the owner is asked to merge.

---

## Your output

Write `/Users/bilguutei/Desktop/projects/playoff-pulse/reports/gemini-review-2026-12-12/neon-decisions.md`.

- **One line per ruling:** `D1: (a)`, `D8.4: (i)`, and so on. Add a reason of at most one sentence, but only where you
  overrule the lead or change a parameter.
- **Then up to 5 "builder notes":** concrete traps or parameters the builders must get right.
- **Hard cap 600 words.**
