# Neon decisions 2

R1: (a)
R2: adopt lead
R3: no (adopt lead)
R4: adopt lead

## Builder notes (R1)

1. **Frozen table and runtime boundaries:** Band only `Q`, `P`, and `A` using half-open bands `< 15`, `[15, 24)`, `>= 24` on **v2m expected minutes** (`Q: .756 / .503 / .384`; `P: .523 / .135 / .034`; `A: .523 / .135 / .013`), leaving `O` (`.999`) and `D` (`.983`) unbanded. Add unit tests covering boundary minutes (`14.99`, `15.0`, `23.99`, `24.0`), unbanded `O`/`D`, and fallback handling for any unexpected status.
2. **Registration disclosures and v4/v5 note:** In the `live-2026.27-v2a` registration, record the external hashed protocol provenance, the strict non-inferiority wording (no accuracy claim), per-cell `n` with raw and pooled rates, the minor `0.1859` vs `0.1863` baseline deviation, and the `< 15`-minute `A`/`P` side effect (`0.523` vs `0.19`). Log the same unbanded-status defect as a known issue on `v4` and `v5` without modifying them.
3. **Shadow-slate check before PR B:** Follow v2m's two-PR path (PR A shadow seals + "in testing"; PR B publication after at least two full shadow slates, both owner-approved outside seal windows) and schedule Stage B at 500 games. Before merging PR B, verify shadow diffs vs v2m show the expected relief on `>= 24`-minute `A`/`P` players and no outsized spread jumps from `< 15`-minute `A`/`P` listings.
