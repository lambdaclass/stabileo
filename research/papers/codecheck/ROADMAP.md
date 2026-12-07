# `codecheck/` Roadmap

Priority next steps for automated building-code contradiction auditing and Lean 4 proof generation. See [`CHANGELOG.md`](CHANGELOG.md) for completed milestones.

## Completed (2026-12-04 – 2026-12-05)

- Formalized and adversarially audited **7 international codes across 3 continents** (`248` checks, `57` Tier-1/Tier-2 contradictions, **61 zero-`sorry` Lean 4 proofs**, `20/20` worked examples; all Tier-3 rounding and false-positive claims purged, including Eurocode 2, invalid `HEB 300 S460`, out-of-scope AISC `G2.2`, and uncalibrated ACI/EC8 "drop-in fixes"): **CIRSOC 301-2018**, **CIRSOC 201-2025**, **INPRES-CIRSOC 103-I (2018)**, **ANSI/AISC 360-22**, **ACI 318-19 / 318-25 One-Way Shear**, **Eurocode 3 (`EN 1993-1-1:2005` / `1-5:2006`)**, and **Eurocode 8 (`EN 1998-1:2004`)**.
- Drafted **4 audited building-code dossiers** in [`../docs/errata/`](../docs/errata/) (`INTI-CIRSOC` Spanish, `AISC 360-22`, `ACI 318-19/25`, `CEN/TC 250 Eurocodes 3 & 8`).

## Now: Tier-1 Committee Dispatch & End-to-End Building Artifact

- Prioritize Tier-1 actionable errata first: send the **INTI-CIRSOC** dossier (led by `INPRES-CIRSOC 103-I §7.3.4 [7.7]`, `CIRSOC 301 F.7.16 / F.5.2`, and `CIRSOC 201-2025 §11.6` `0.5 → 0.04`) with an end-to-end Lean-verified eligible building drift calculation for `[7.7]`, and verify AISC 360-22 `§E7.2` against the Jan 2025 / Sep 2026 AISC errata sheets.

## Next: 2nd-Generation Eurocodes & Deeper Connections/Concrete Coverage

- **2nd-Gen Eurocodes (`EN 1993-1-1:2022`, `EN 1992-1-1:2023`, `EN 1998-1-1:2024`):** Audit whether 2nd-gen semi-compact `W_ep`, Taras–Greiner LTB, and revised Annex B / shear clauses close or retain the 1st-gen paradoxes.
- **CIRSOC 301 / AISC 360-22:** Chapters E.4–E.6, F.12, G.3/G.5, and Chapter J (bolted/welded connections).
- **ACI 318-19/25:** Expand beyond `Table 22.5.5.1` to `§22.6.5.2` two-way punching shear size effect, `§21.2.2` $\phi(\varepsilon_t)$, and `§25.4` development lengths.

## Pipeline Engineering

- Add `rpow` (`Real.rpow`) interval-bounding tactics in `lean.py` to close the remaining 6 `E.3` flexural-buckling witnesses (`3` CIRSOC 301 + `3` AISC 360-22) and nested-sqrt witnesses (`4` AISC 360-22).
- Add a GitHub Actions / Nix CI gate that fails if any worked example regresses or any generated Lean file fails `lake build CodeContradictions`.
- Unify `codecheck/` and `building-codes/formal/axioms.py` JSON schemas so all findings publish to one machine-readable registry.
