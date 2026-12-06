# Strategic Research, Code-Impact & Stabileo Roadmap (`v8.0.0 → v9.0.0`)

**Authors:** Federico Carrone¹²\*, Bautista Chesta¹², and Diego Kingston¹²  
**Affiliations:** ¹ Facultad de Ingeniería, Universidad de Buenos Aires (FIUBA) · ² Stabileo  
**Core Strategic Principle:** Prioritize **verifiable impact and falsifiable tests** over paper count. Every new track must either (a) ship concrete engineering/code-committee impact (errata, drop-in code fixes, Stabileo product features) or (b) pass an explicit quantitative kill-gate before committing manuscript effort.

---

## Completed Foundation (`v1.0.0 → v8.2.0`)

### Phase 1 — Mathematical Mechanics, Verified FEM & Seismic Flagship Portfolio *(COMPLETE)*
- **19 complete manuscripts + 14 plain-English Engineering Practice Companions** (`34` reproducible Typst PDFs + `14` compiled journal-native LaTeX PDFs across **10 ready submission kits**: Papers `01, 04, 06, 07, 08, 14, 15, 16, 17, 19`).
- **14 mechanics Lean 4 libraries (`616` core theorems, `0 sorry`)** + `10` compiled exact-rational certificate verifiers + `certstruct v0.5.0` + `StructLean-Hard` (`79` theorems).
- **100% real strong-motion catalog expanded to 750 records / 116 historical earthquakes** (`earthquake-benchmark/data/extended_catalog_waveforms.npz`, zero synthetic records).

### Phase 2 — High-Impact Code-Committee & Solver Deliverables *(COMPLETE — 2026-12-04)*
1. **Track A — Formal Building-Code Verification (`codecheck/` + `CodeContradictions/`, `cea8fd6` & `494e18d`):**
   - Formalized **CIRSOC 301-2018**, **CIRSOC 201-2025 vs. ACI 318-19**, **INPRES-CIRSOC 103 Parte I (2018)**, and **ANSI/AISC 360-22** with Z3 SMT + **58 zero-`sorry` Lean 4 proofs** (`lake build CodeContradictions` PASS).
   - Packaged **3 ready-to-send errata dossiers** in [`docs/errata/`](docs/errata/) (INTI-CIRSOC Spanish, AISC 360-22 English, OpenSees 3.8.0 `IMKBilin` rollback bug).
2. **Track B — Sharp Floor Response Spectra & 750-Record Nonstructural Audit (`explorations/phase2_floor_spectra/`, `a9390f2`):**
   - Exact BIBO floor-to-component amplification (`12.80×` at `5%`, `31.86×` at `2%`); proved ASCE 7-22 Ch. 13 and CIRSOC 103 Ch. 10 share the identical `4.0 × PGA` hard cap (exceeded `45.5%–74.5%` on `R=4` 4-story roofs); discovered **Bang-Bang Clipping** (`FRS/PFA` jumps to `5.0–7.8×` under yielding) and `+28%–114%` mid-height PFA inversion.
3. **Track C — Calibrated Separation Rule, Real Kelvin–Voigt Contact Pounding & Urban Land Cost (`explorations/phase2_separation_fix/`):**
   - Built C99/OpenMP 12-DOF Newmark–Newton contact kernel (verified `1.11e-12` vs. pure NumPy), ran **1,500 oriented contact trials per rule** across 750 real records (`R=(1,1)`, `(4,4)`, `(4,1)`), and proved **$S = \min(1.25\,\mathrm{SRSS},\, D_1 + D_2)$** cuts real collisions **5×–18×** for only **`+1.86–2.23 cm` per lot** (`0.12%–0.26%` of lot width).
4. **Track D — Stabileo Nonlinear Dynamic IDA Solver (`lambdaclass/stabileo`, PR [`#2740`](https://github.com/lambdaclass/stabileo/pull/2740)):**
   - Production Rust + Rayon + WASM solver (`4`-file PR), live OpenSeesPy 3.8.0 parity (`100.0%` pushover coverage at `0.002%–0.007%` max err, `0.00693%` period err, `0.0401%` roof err, `47/48` strict oracle gate + upstream OpenSees 3.8.0 rollback bug isolated), hardened across **7 rounds** of Cold Blind Codex 6.2 Astra (`high`) reviews down to **`0 P0`**.

### Phase 3A — Transcontinental Formal Verification (Audited & Purged), 345-Pair `L_p` Biaxial Collapse & 284-Doublet Real MS–AS *(COMPLETE — 2026-12-05)*
1. **Transcontinental Building-Code Verification (`7` Codes / `3` Continents / `61` Lean 4 Proofs — Zero False Positives):**
   - Added **ACI 318-19 / 318-25 One-Way Shear**, **Eurocode 3 (`EN 1993-1-1:2005 / 1-5:2006`)**, and **Eurocode 8 (`EN 1998-1:2004`)** to `codecheck/` + `CodeContradictions/TranscontinentalTheorems.lean`, then ran a cold blind primary-standard audit purging all Tier-3 rounding & false-positive items (removing Eurocode 2, replacing invalid `HEB 300 S460` with clause-valid `HEB 400 S460`, adding ACI 318-25's `0.083` floor, and trimming AISC/CIRSOC rounding noise) to **`248` checks · `57` verified Tier-1/Tier-2 contradictions · `61` zero-`sorry` Lean 4 proofs · `20/20` worked examples**.
   - Packaged **5 audited dossiers** in [`docs/errata/`](docs/errata/): [`INTI-CIRSOC-erratas-verificadas-es.md`](docs/errata/INTI-CIRSOC-erratas-verificadas-es.md), [`AISC-360-22-errata-note-en.md`](docs/errata/AISC-360-22-errata-note-en.md), [`ACI-318-19-25-shear-errata-note-en.md`](docs/errata/ACI-318-19-25-shear-errata-note-en.md), [`CEN-TC250-Eurocode-3-8-technical-note-en.md`](docs/errata/CEN-TC250-Eurocode-3-8-technical-note-en.md), and [`OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md`](docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md) (pinpointing `IMKBilin.cpp#L311-L415` unsaved `KgetTangent`).
2. **345-Pair Real `(H1, H2)` `L_p` & 3D MDOF Biaxial Collapse (`explorations/phase3_biaxial_collapse/` + `BiaxialCollapse/`):**
   - Built **16th zero-`sorry` Lean 4 library** (`BiaxialCollapse/LpYieldCollapse.lean`, `7` `theorem` + `1` `lemma`, `0` warnings) proving universal sharp `100% + α*(p)%` combination $\alpha^*(p) = 2^{1/p} - 1$ for all $p \ge 1$.
   - Bit-exact (`0.0` err) C99/OpenMP study across **345 real `(H1, H2)` pairs** + 4st/8st 3D shear models shows `-25.2%` to `-36.9%` collapse drop, benchmarked explicitly against **FEMA P-695 §6.4.5's existing `1.2` 3D CMR factor** and `RotD100` IM-normalization sensitivity.
3. **284 Disjoint Real Same-Station MS–AS Doublets (`explorations/phase3_ms_as_greentag/`):**
   - Directly verified at exact `1.0000×` amplitude real sequence-collapse traps (**2016 Amatrice → Norcia** at simulated `RIDR = 0.127%`, `f/f₀ = 0.9985`; **1999 Izmit → Düzce**; **2011 Feb → June Christchurch**) with explicit distinction between numerical screening proxies and multi-factor ATC-20 visual inspections.
4. **Honest Kill-Gate Discipline:** Tested and discarded ductile SDOF AISC 341-22 symmetric-protocol twins (`+5.6%` / `-0.8%` median).

---

## Phase 3 — Immediate Execution: Ship, Submit & Validate in 3D *(Q4 2026 – Q1 2027)*

*Exact step-by-step commands live in the internal submission playbook (not distributed in public archives).*

### 3.1 Immediate Impact (Zero Peer-Review Wait — Weeks 1–2)
1. **Zenodo Archival:** Upload & publish full-portfolio DOI + stage 10 Open per-paper artifact zips.
2. **Dispatch Tier-1 Actionable Dossiers & Upstream PR First:**
   - **OpenSees / OpenSeesPy GitHub PR:** Fix `IMKBilin::KgetTangent` in `IMKBilin.cpp#L311-L415` with single-material `commit → trial → revert` unit test + patched same-build A/B frame replay.
   - **INTI-CIRSOC (via FIUBA):** Submit Tier-1 errata (`INPRES-CIRSOC 103-I §7.3.4 [7.7]`, `CIRSOC 301-2018 F.7.16 / F.5.2`, `CIRSOC 201-2025 §11.6` `0.5 → 0.04`) backed by an end-to-end Lean-verified eligible building drift calculation for `[7.7]`.
   - **AISC / ACI 318 / CEN/TC 250:** Share cleaned technical consistency notes (`AISC 360-22` after checking 2025/2026 errata sheets; `ACI 318-19/25` Tier-2 floor comparison; `CEN/TC 250` 1st-gen EC3/EC8 Tier-2 note).
3. **Merge Stabileo PR ([`lambdaclass/stabileo#2740`](https://github.com/lambdaclass/stabileo/pull/2740)):** Land `research/flagship-c-nonlinear-ida` via standard team code review (respecting branch protection).

### 3.2 Staggered Academic Publication Waves (Weeks 1–5)
- Execute the 5-week staggered **arXiv + engrXiv + journal portal** launch for all **10 audited flagship papers**, leading with **Papers 17 & 19** (seismic separation), **Papers 14 & 16** (SIAM A+), **Papers 01 & 04** (*JMPS* / *EESD* Stabileo), **Papers 15 & 08** (*SIAP* / *CMAME*), and **Papers 07 & 06** (*EESD*).

### 3.3 Practice-Oriented Code-Committee Papers & Higher-Fidelity Validation (Months 1–4)
Every validation below directly answers the remaining question a code committee raises after 1D/planar shear-building models:

| Priority | Validation / Paper Target | What It Tests | Mandatory Kill-Gate / Deliverable |
|---:|---|---|---|
| **1** | **Seismic Separation Practice Paper (*Earthquake Spectra* / *STRUCTURE*)** | Combine Papers 17 & 19 + Phase-2 Track C (`min(1.25·SRSS, ABS)`, Kelvin–Voigt contact, cm/lot cost) + 3D FEMA P-695 frames with gravity P–Δ on PEER NGA-West2 (requires PEER login). | Verify `min(1.25·SRSS, ABS)` holds collision rates `< 10%` on 3D torsionally coupled frames; draft concrete ASCE 7-28 & Eurocode 8 Gen-2 public comment. |
| **2** | **Floor Response Spectra Paper (*EESD* / *Earthquake Spectra*)** | Expand Phase-2 Track B (exact BIBO norm + Bang-Bang Clipping + `4.0 × PGA` cap failure + mid-height PFA inversion) to nonlinear moment frames (Stabileo/OpenSeesPy) and secondary-component ductility `R_p > 1`. | Quantify exact `R_p` threshold where `4.0 × PGA` becomes safe vs. unsafe for hospitals & data centers (`I_p = 1.5`). |
| **3** | **Formal Building-Code Verification Paper (*J. Comput. Civil Eng.* / *ITP / CPP*)** | Expand `codecheck/` to **Eurocode 3 (`EN 1993-1-1:2022`)**, **CIRSOC 301 Ch. H & J**, and `Real.rpow` Lean tactics (closing `E.3` proofs) + announce `StructLean-Hard` on Lean Zulip. | Prove the DSL finds non-trivial machine-checked contradictions across **3 independent code families** (CIRSOC, AISC, Eurocode). |
| **4** | **Instrumented-Building & Shake-Table Ground Truth** | Test Paper 15 two-sensor monitoring on real **CESMD** instrumented buildings with real sensor noise; test Papers 06/07/16 against **NHERI DesignSafe** shake-table tests. | Report real-noise error bars honestly (kill any claim that degrades below engineering usefulness under real ambient SNR). |

---

## Phase 4 — Next-Wave Research Backlog (Strict Kill-Gate Discipline)

Only start a new pure-mechanics paper from this backlog **after** Phase 3.1–3.2 submissions are out the door, and ONLY if it clears its 2-hour falsifiable kill-gate:

1. **Symmetric Cyclic Lab Tests (`AISC 341` / `FEMA 461`) vs. Biased Collapse (`JMPS` candidate):** Already proved `23/23` zero-mean rainflow cycles & `0.0e+00` Preisach nullspace on AISC 341. *Kill-gate:* verify ambiguity survives OpenSees `Fatigue` partial-cycle rules and produces a clean gravity-collapse split resolved by one asymmetric lab excursion.
2. **Non-Destructive Poke-Test Buckling Certificates (`JMPS` / `Proc. R. Soc. A` candidate):** Specimen-specific knockdown bound conditioned on finite noisy subcritical probe data. *Kill-gate:* two admissible shallow arches within `1%` probe error and `> 10%` apart in limit load, shrunk sharply by optimal probe relocation.
3. **Stationary Bridge Proof-Test Multipliers (`Structural Safety` candidate):** Exact $(m+1)/m$ 1-span multiplier; *kill-gate:* check whether plastic mechanism redistribution on a 2-span continuous girder differs non-trivially from the standard elastic influence-line envelope.

*Explicitly not pursuing (crowded or low-ROI after literature audits):* Post-mainshock red-tagging identifiability, linear biharmonic spine localization, standard geometric shakedown, progressive collapse isolation, and linearized buckling SDP weight bounds.

---

## Phase 5 — High-ROI Productization Inside Stabileo (Rust/WASM)

Ship only zero-friction, millisecond browser-tab features that directly differentiate **Stabileo PRO & AI**:

| Feature | Research Source | Stabileo Surface | Engineering Value |
|---|---|---|---|
| **Code-Contradiction Guardrails (`AISC 360-22` / `CIRSOC` / `ACI` / `EC3/8`)** | `codecheck/` (`61` Lean proofs) | **PRO Steel & Seismic Checkers** | Flag exact design inputs sitting on verified code cliffs (`E7.2`, `F3.2`, `G2.1`, `CIRSOC 103 §6.2.2/§7.3.4`, `ACI Table 22.5.5.1`) with transparent edition-scoped warnings. |
| **Seismic Separation & Pounding Advisor (`min(1.25·SRSS, ABS)`)** | Papers 17 & 19 + Track C | **PRO + Stabileo AI** | Instant comparison of `EC8`, `ASCE 7`, `CIRSOC 103`, and `min(1.25·SRSS, ABS)` with lot-setback cm cost and asymmetric-yielding pounding warning. |
| **Nonstructural Floor-Spectrum Check (Bang-Bang & Mid-Height Alert)** | Phase-2 Track B | **PRO + Hospital/MEP Check** | Warn when elastic/low-ductility critical rooftop or mid-height equipment (`R_p = 1–1.5`, `ζ = 2–5%`) sits beyond the `4.0 × PGA` cap. |
| **Upper-Story Collapse-Mode Inversion & $\Omega_{\mathrm{upper}}$ Advisor** | Papers 03 & 04 | **PRO + Stabileo AI** | Millisecond WASM check flagging higher-mode roof-whipping risk (`+24.4%` collapse capacity at `-1.34%` steel on 8-story frames). |
| **$P\text{--}\Delta$ "Ductility Cliff" ($\alpha_i \le \theta_i$) & Prager–Synge Mesh Bounds** | Papers 01 & 08 | **PRO (`engine/src/certify/`)** | Instant post-yield stability diagnostic plus mathematically guaranteed FEM energy-norm error brackets (`<= X%`) in Rust/WASM. |
