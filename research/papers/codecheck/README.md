# codecheck

Searches national and international structural building codes for verified Tier-1 errata and Tier-2 mathematical discontinuities/non-monotonicities and proves each algebraic witness automatically in **Lean 4** (`0 sorry`, standard core axioms only). All Tier-3 pedantic rounding and false-positive claims have been **purged** following primary-standard adversarial review.

```bash
nix develop --command python3 -I codecheck/run.py            # run all 7 specs + emit & compile Lean 4 proofs
nix develop --command python3 -I codecheck/run.py --no-lean aci318_19_shear eurocode3 eurocode8
(cd ../../lean && lake build CodeContradictions)              # compile all 61 machine-checked code proofs
```

Outputs:
- [`../findings/REPORT.md`](../findings/REPORT.md) — full human-readable contradiction table across all 7 codes
- [`../findings/findings.json`](../findings/findings.json) — machine-readable witnesses, Z3 verdicts (`unsat` at `1e-9` tolerance under encoded assumptions), and Lean theorem names
- [`../CodeContradictions/Auto/`](../../../lean/CodeContradictions/Auto/) + [`../CodeContradictions/TranscontinentalTheorems.lean`](../../../lean/CodeContradictions/TranscontinentalTheorems.lean) — **61 zero-`sorry` Lean 4 proofs** (`46` auto-generated + `15` hand-proved)
- [`../docs/errata/`](../docs/errata/) — **4 building-code dossiers** (INTI-CIRSOC Spanish, AISC 360-22 English, ACI 318-19/25 English, CEN/TC 250 Eurocodes 3 & 8 English)

## Live Audited Coverage (`7` Codes / `3` Continents · `248` checks · `57` Tier-1/Tier-2 contradictions · `61` Lean 4 proofs)

| Spec | Code Audited | Worked Examples | Contradictions | Auto-Lean (`0 sorry`) | Headline Machine-Checked Findings *(Tier-1 Errata vs. Tier-2 Cliffs)* |
|---|---|---:|---:|---:|---|
| `cirsoc301` | **CIRSOC 301-2018** *(Argentina Steel)* | `4/4` INTI pass | `18` | **13** *(+9 hand)* | **[Tier 1]** `F.7.16` pole `λrw − λw` (`Mn = -1.26e6 kNm`); `F.5.2` wrong endpoint at `Lr` (`81.9%` / `410%`, used in INTI **Ej. 15**); `F.4.6` (`26.4%`); `FL` dual definition (`17.3%`); `B.4.1b` Case 21 vs. INTI Ej. 16 (`28.2%`); `Mr` MPa/kNm label; `G.2.2` dangling ref. **[Tier 2]** `G.2.1` stiffened-web `kv` cliff (`72.7%`); `F.6`/`F.9` (`1.4%–1.6%`, fixed in AISC 360-22). |
| `cirsoc201_aci318` | **CIRSOC 201-2025 vs. ACI 318-19/25** *(RC Walls)* | — | `2` | **2** | **[Tier 1]** `§11.6.1 / §11.6.2` double SI unit conversion (`0.5 → 0.04` while `αc` is already SI): wall minimum-reinforcement shear threshold is **12.5× too small (`-92%`)**. |
| `cirsoc103_i` | **INPRES-CIRSOC 103 Parte I (2018)** *(Seismic)* | `4/4` pass | `14` | **10** | **[Tier 1]** `§7.3.4 [7.7]` `85.7%` (`7×`) double division by `R` in drift calculation; Tables `2.3/2.4` & `10.1/10.2` editorial errata. **[Tier 2]** `§6.2.2 [6.5]–[6.6]` Zone 3 (`−30.7%`) and Zone 4 (`−3.0%`) minimum floors below Zone 2 for essential hospital areas (`Group Ao, R=7`, Soil SE); `§8.4.4` empty simplified P–Δ range + `+11.1%` step; `§6.2.4.1` `+115%` roof-share step (`0.08 → 0.172`) at `T = 2T2`. |
| `aisc360_22` | **ANSI/AISC 360-22** *(US Steel)* | `3/3` pass | `4` | **4** | Confirms **6 consistent controls** (`Z3 unsat` `< 1e-9`: `F4`, `F5`, `F6`, `F9`, `G2.1 Cv1`, `H1.1`). **[Tier 1 cand.]** `E7.2` round HSS (`Ae = 1.01212 Ag > Ag`). **[Tier 2]** `F3.2` formula-level splice (`50.7%`, standard A992 rolled W-shapes do not reach `λrf`); `G2.1(b)(2)` `kv` (`-3.88%` at `a/h = 3.0`). |
| `aci318_19_shear` | **ACI 318-19 / 318-25 & CIRSOC 201-2025** *(One-Way Shear)* | `3/3` pass | `8` | **6** *(+3 hand)* | **[Tier 2]** Crossing `Av = Av,min` drops calculated `Vn = Vc + Vs` up to **`-51.8%`** in **ACI 318-19 & CIRSOC 201-2025** (no row-(c) floor), mitigated to a residual **`-37.5%` SI (`-36.36%` US)** in **ACI 318-25 §22.5.5.1.1** (`0.083` SI / `1.0` US positive floor). |
| `eurocode3` | **Eurocode 3 (`EN 1993-1-1:2005` & `1-5:2006`)** *(1st-Gen EU Steel)* | `3/3` pass | `8` | **8** *(+2 hand)* | **[Tier 2, 1st-gen]** `Eq. 6.62 + Table B.2` clause-valid Class 1 **`HEB 400 S460`** (`ψ = -0.5`, exact Table 6.2 `a₀` & Table 6.5 `b`, BOTH Eq. 6.61/6.62 & §6.2.8 shear checked: `1.80 m` FAIL `1.034` vs `3.60 m` PASS `0.994`); model-level `Table B.1 vs B.2` gap (`+17.3%` / `+31.1%`); 1st-gen `42ε` (`-5.0%`) & Class 2→3 cliffs (**addressed in 2nd-gen EN 1993-1-1:2022** via `38ε` & Annex B). |
| `eurocode8` | **Eurocode 8 (`EN 1998-1:2004`)** *(1st-Gen EU Seismic)* | `3/3` pass | `3` | **3** *(+1 hand)* | **[Tier 2, 1st-gen]** `§4.3.3.2.2(1)` `+17.65%` base shear step at `T1 = 2·TC` (+ mathematical ramp reference); `§4.4.2.2(2)` `+11.1%` approximate second-order multiplier step at `θ = 0.10`. *(2nd-gen buildings reside in `EN 1998-1-2:2026`.)* |

## How It Works

1. **Specs (`specs/*.py`):** Each clause is transcribed once from the official code text as a typed piecewise expression over one driver variable, with explicit SI units and physical input ranges. Every expression compiles to 50-digit `mpmath`, Z3 SMT, and Lean 4 (`expr.py`).
2. **Worked examples:** Official worked examples (e.g., INTI Ejemplos 301-2018) must reproduce before findings are trusted.
3. **Generic checks (`checks.py`):** Run uniformly across every spec: dimensional consistency, branch continuity at breakpoints, breakpoint ordering, monotonicity, positivity/hazard-monotonicity, and cross-clause agreement.
4. **Search + SMT (`search.py`):** Random restarts + pattern search near breakpoints locate worst-case rational witnesses; Z3 checks whether a gap above `1e-9` exists anywhere in the encoded range (`sat`) or not (`unsat`).
5. **Lean 4 codegen (`lean.py`):** Each rational witness compiles into a standalone `theorem` in `CodeContradictions/Auto/*.lean` proved via rational bounds on `√` and `π`, `gcongr`, and `norm_num` (`0 sorry`).

## Adding a Code

Write `specs/<code>.py` defining `SPEC = Spec(...)`, register it in `SPECS` in [`run.py`](run.py) and [`../CodeContradictions.lean`](../../../lean/CodeContradictions.lean), and add worked-example tests. Official PDFs live in `.sources/` (git-ignored).
