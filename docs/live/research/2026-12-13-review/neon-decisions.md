# Neon decisions

D1: (a)
D2: (a)
D3: (b)
D4: (a)
D5: (a)
D6: (b)
D7: no action
D8.1: off
D8.2: adopt lead
D8.3: adopt lead
D8.4: (i) modified — Impact 41, Production 16 (11/5), Winning 23 (team success 13, resume 6, lift 4 with k = 1,000), awards 9, media 11. Playoff BPM lift is too noisy to outweigh playoff series won or keep k = 500, while keeping Winning at 23 honors the owner's brief once D8.2 fixes credit share.
D8.4b: adopt lead
D8.5: adopt lead
D8.6: adopt lead
D8.7: adopt lead
D9: adopt lead

## Builder notes

1. **D3 banding and v2m check:** Use half-open bands `< 15`, `[15, 24)`, `>= 24` expected minutes; band only `A`, `P`, and `Q` (leave `Out` and `Doubtful` unbanded), and report per-cell `n` alongside raw and pooled rates for the registration review. Before registering the candidate on v2m, verify the same gate holds against v2m (not just v2) on the 3,690 dev games using v2m expected minutes at runtime.
2. **D4 mover test and scope:** Regress teammate-controlled new-team performance (new-team RAPM or within-team stint margin, possession-weighted)—not raw new-team net rating, which confounds assortative signing with player value. Keep both the mover test and 3PA refit strictly inside 2010-20; do not modify live `score-2026.27-s1` or v4/v5 `β`.
3. **D5 star-convexity specification:** Separate player-level convexity `Σ(lostValue_i²)` (summed per absentee, home minus away) from multi-injury compounding `(Σ lostValue_i)²`. Enter `Σ(as-of 548 score × expected minutes)` as its own regressor beside `Σ lostValue_i` rather than subtracting unscaled per-100 and Game Score units, and verify zero future leakage in the 548 score.
4. **D8.2 credit share and D8.3 age curve:** Apply team-centring (`rating − team minutes-weighted mean`) to both regular-season credit share (credited team success) and playoff credit share (playoff resume, using the playoff team mean). For D8.3, compute each metric's pool SD before applying the age curve so scaling is non-circular.
5. **D8.5 load factor and PR #49 hygiene:** Drop only the availability multiplier and the >6-week `× 0.95` penalty; keep the minutes load factor `L = min(1, mpg / 30)`. Rebase PR #49 onto latest `main` before refreshing data and refreezing `c` (top player 97–99), and remove all trait-panel and availability references from commentary and the method section.
