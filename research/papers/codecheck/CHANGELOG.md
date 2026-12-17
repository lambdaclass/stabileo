# Changelog

All notable changes to `codecheck/`, the pipeline that searches building codes for mathematical contradictions and proves each algebraic witness automatically in Lean 4 (`0 sorry`).

## 2026-12-05 (Audit Purge) — Adversarial False-Positive & Tier-3 Purge (`7` Codes · `248` Checks · `57` Contradictions · `61` Lean 4 Proofs)

Following a cold, blind primary-standard adversarial audit against official ACI 318-25, EN 1992-1-1:2004/2023, EN 1993-1-1:2005/2022, EN 1998-1:2004/1-2:2026, AISC 360-22, and INTI-CIRSOC PDFs:

### Purged (False Positives & Tier-3 Pedantic / Superseded Claims)
- **Removed `specs/eurocode2.py` & `CodeContradictions/Auto/Eurocode2.lean`:** `§6.2.2 vs §6.2.3` ("adding minimum stirrups drops shear `-77%`") misread `§6.2.1(3)–(5)`; `Table 3.1` `C50` `3.496‰`/`1.99904` was fitted-curve rounding removed in **EN 1992-1-1:2023 §8.1.2**.
- **Replaced invalid `HEB 300 S460` Eurocode 3 witness** (which used wrong Table 6.2 `a₀` and Table 6.5 `a` curves) with a 100%-clause-valid Class 1 **`HEB 400 S460`** witness (`ec3_heb400_s460_longer_column_passes_exact_curves`: `ψ = -0.5`, exact Table 6.2 `a₀` & Table 6.5 `b`, §6.2.9.1 & §6.2.8 shear `V_Ed ≤ 0.5 V_pl,Rd` satisfied, BOTH Eq. 6.61 & Eq. 6.62 verified).
- **Updated `specs/aci318_19_shear.py` for ACI 318-25 §22.5.5.1.1:** Added the real ACI 318M-25 `0.083·λ·√f'c·bw·d` SI lower bound (`aci318_25_fc_Vn_residual_cliff_exact`, proving the residual `-37.5%` SI / `-36.36%` US drop vs. `-51.8%` in ACI 318-19 & CIRSOC 201-2025) and purged Tier-3 SI-vs-US rounding and uncalibrated linear-blend "drop-in fix" claims.
- **Purged Tier-3 AISC 360-22 & CIRSOC 301 items:** Removed out-of-scope `G2.2` beyond $a/h \le 3$, `H1.1` off-surface DCR note, `E7.1` `c2` table rounding, `E3` `4.71` vs `1.5π`, and sub-1% rounding steps (`F3` built-up, `F8`, `F10.3`, `F11`, `G2.2 Cv2`, `Qs`); fixed INTI worked example citation for `F.5.2` (**Ejemplo 15**, not 14) and removed the erroneous `10%` rolled-section penalty attached to `G.2.2`'s broken pointer.
- **Purged Tier-3 Eurocode 8 & CIRSOC 103-I items:** Removed `EN 1998-1 §3.2.2.5(4)` short-period slope (`q > 3.75`, replaced in 2024), constant-$S_d$ 3-storey building claim, and `CIRSOC 103-I §4.3` policy waiver; corrected `CIRSOC 201-2025 §11.6` README description (`0.5 → 0.04` double SI conversion = `12.5×` smaller / `-92%`, not dropped `√f'c`) and `§6.2.4.1` roof-share percentage (`+115%` relative to `0.08`).
- **Renamed & cleaned CEN dossier:** Replaced `CEN-TC250-Eurocode-2-3-8-errata-note-en.md` with [`../docs/errata/CEN-TC250-Eurocode-3-8-technical-note-en.md`](../docs/errata/CEN-TC250-Eurocode-3-8-technical-note-en.md); rebuilt `CodeContradictions` cleanly (`61` zero-`sorry` Lean 4 proofs, `lake build CodeContradictions` PASS `8934/8934`, `0` warnings).

## 2026-12-05 — Initial Transcontinental Expansion (Superseded by Audit Purge Above)

### Added
- **`specs/aci318_19_shear.py`**, **`specs/eurocode3.py`**, **`specs/eurocode2.py`**, and **`specs/eurocode8.py`** (`11/11` new worked examples passing, `23/23` across all 8 codes).
- **`CodeContradictions/TranscontinentalTheorems.lean`:** 11 zero-`sorry`, zero-warning universal & catalog Lean 4 theorems (including `HEB 300 S460` `L_cr,z = L_b` longer-column-passes, `Table B.2 → B.1` bracing penalty, universal ACI 318-19 linear-blend monotonicity in $A_v$ and $f'_c$, universal EC8 continuous monotone $\lambda(T)$ fix, EC8 `q > 15/4` short-period inversion, EC8 3-storey paradox, and exact rational EC2 `50 MPa` gap/fix), raising `CodeContradictions` to **100 zero-`sorry` Lean 4 proofs** (`80` auto-Lean + `20` hand-proved; `lake build CodeContradictions` PASS `8938/8938`).
- Authored ready-to-send errata dossiers: [`../docs/errata/ACI-318-19-25-shear-errata-note-en.md`](../docs/errata/ACI-318-19-25-shear-errata-note-en.md) and `CEN-TC250-Eurocode-2-3-8-errata-note-en.md` *(superseded above by [`../docs/errata/CEN-TC250-Eurocode-3-8-technical-note-en.md`](../docs/errata/CEN-TC250-Eurocode-3-8-technical-note-en.md))*.

## 2026-12-04 — INPRES-CIRSOC 103 Parte I (2018) & ANSI/AISC 360-22 (+27 Lean 4 Proofs, `58` Total)

### Added
- **`specs/cirsoc103_i.py` (`INPRES-CIRSOC 103 Parte I`, 2018 seismic standard):** Formalized `§3.3` elastic design spectra, `§6.2.2 [6.5]–[6.6]` seismic coefficient `C` and minimum base shear `C_min`, `§6.2.4.1 [6.11]–[6.13]` vertical force distribution (`F_n` / `F_k`), `§7.3.4 [7.7]` inelastic displacement `d_u`, and `§8.4.4.1 [8.3]/[8.5]` P–Δ stability coefficient `CE` / amplification `Ψ` (`4/4` worked checks passing).
- **`specs/aisc360_22.py` (`ANSI/AISC 360-22`, US steel specification):** Formalized `E3`, `E7.1` Table E7.1 effective widths, `E7.2` round HSS effective area, `F3.2` rolled/welded flange local buckling, `F4-6`, `F5-3/F5-4`, `F6-2/F6-4`, `F8.2`, `F9-14/F9-15`, `F10.3`, `F11.2`, `G2.1/G2.2` web shear (`Cv1`, `Cv2`, `kv`), and `H1-1a/b` interaction surface (`4/4` worked checks passing).
- Registered both specs in `codecheck/run.py` and `CodeContradictions.lean`, compiling **27 new zero-`sorry` Lean 4 theorems** (`10` in `CodeContradictions/Auto/Cirsoc103I.lean` + `17` in `CodeContradictions/Auto/Aisc36022.lean`; full `lake build CodeContradictions` PASS, `8930/8930` jobs, **58 machine-checked code proofs total**).
- Authored ready-to-send errata dossiers: [`../docs/errata/INTI-CIRSOC-erratas-verificadas-es.md`](../docs/errata/INTI-CIRSOC-erratas-verificadas-es.md) and [`../docs/errata/AISC-360-22-errata-note-en.md`](../docs/errata/AISC-360-22-errata-note-en.md).

### Found
- **INPRES-CIRSOC 103-I `§7.3.4 [7.7]` (`85.7%` / `7×` error, Lean proved):** Divides `d_e` by `R` a second time (`d_u = C_d d_e / (R γ_r)`) even though `§7.3.4` defines `d_e` already reduced by `R`.
- **INPRES-CIRSOC 103-I `§6.2.2 [6.5]–[6.6]` Seismic Hazard Inversion (5 Lean proofs):** Dropping `γ_r` from `[6.5]` and making Zones 3–4 mutually exclusive with `[6.6]` causes a Group Ao hospital (`γ_r = 1.5, R = 7`, Soil SE) in **Zone 3** (`C_min = 0.0343`) to receive **30.7% lower** minimum base shear than **Zone 2** (`0.0495`), and even **Zone 4** (`0.0480`) to fall **3.0% below Zone 2** (propagating into dynamic analysis via `§7.2.5 / §7.3.2` `0.85 V_oe`).
- **INPRES-CIRSOC 103-I `§8.4.4.1` P–Δ Ordering Contradiction (`40%`) & Jump (`+11.1%`, 2 Lean proofs):** For `C_d > 5, β = 1.0`, `CE_MAX = 0.5/(β C_d) < 0.10`, leaving `[0.10, CE_MAX]` empty; where non-empty, `Ψ` jumps `+11.1%` at `CE = 0.10`.
- **INPRES-CIRSOC 103-I `§6.2.4.1` (`53.5%` / `-10%`, 2 Lean proofs):** Discontinuous jump in top concentrated force `F_n` and `-10%` drop in intermediate `F_k` at `T = 2 T_2`.
- **ANSI/AISC 360-22 Confirmed Fixed (`6` Z3 `unsat` proofs):** `F4-6a/b`, `F5-3/F5-4`, `F6-2/F6-4` (`0.69 → 0.70`), `F9-14/F9-15`, `G2.1 Cv1`, and `H1-1a/b`.
- **ANSI/AISC 360-22 Proved Still Broken / New (`17` Lean proofs):** `F3.2` rolled I-shapes (`50.7%` cliff at `λ_rf = 1.0√(E/Fy)` via `k_c`); `G2.1(b)(2)` & `G2.2` (`3.88%` cliff at `a/h = 3.0`); `E7.2` round HSS (`+1.21%` non-monotonic jump producing `A_e = 1.0121 A_g > A_g`); `E7.1` Table E7.1 rounding (`b_e/b = 1.0011` and `1.0016 > 1` in Cases a & c); `F8.2` (`2.76%`); `F10.3` (`0.857%`); `G2.2 Cv2` (`0.199%`); `F11.2`.

## 2026-11-30 (later)

### Added

- CIRSOC 301 F.10.2 and F.10.3 (single angles) and G.2.1 (web shear: Cv against h/tw, and Cv against a/h).
- Web slenderness for stiffened girders bounded by F.13.3 and F.13.4, so every witness is a legal girder.

### Found

- **G.2.1 kv cliff (major):** kv = 5 + 5/(a/h)² drops to 5 once a/h > [260/(h/tw)]². Spacing stiffeners slightly
  wider drops Vn by up to 73 % (h/tw = 332, Fy = 238, legal under F.13.4). Inherited from AISC 360-05.
- **G.2.2 dangling reference (reading):** it cites "Sección G.2.1 (b)", which does not exist. CIRSOC dropped
  AISC's G2.1(a) (rolled I-shapes, φv = 1.0) and relabelled (b) as (a).
- **kv undefined (reading)** for unstiffened webs with h/tw > 260.
- Small gaps: F.10.3 at b/t = 0.91√(E/Fy) (0.6 %), G.2.1 at 1.37√(kvE/Fy) (0.2 %).
- Clean: F.10.2 is continuous and increasing in Mob/My.

### Fixed

- The search crashed when a check had no free variables.

## 2026-11-30

### Added

- CIRSOC 301 coverage of E.7.1 (a)–(d), F.4.6, F.6.2, F.7.4, F.7.16, F.8.2, F.9.3 and F.11.
- Table B.4.1b case 21 checked against INTI's Ej. 16 (λrw = 5.70√(E/FL) in the table, 2550/√Fy in the example).
- A *reading* severity for findings that come from reading the text rather than from a formula: F.5 uses FL and
  Fr without defining them; FL is undefined for box sections.
- Two readings of F.3 for rolled sections, one per FL that can feed λrf (note (b) 0.7·Fy, or F.3's own Fy − 69).
  This reconciles our 17 % jump with the continuity reported by `building-codes/formal/axioms.py` (AX4).
- Positivity check (Mn > 0), with witnesses rounded to exact rationals.

### Found

- **F.7.16 typo:** the denominator is printed as (λrw − λw) instead of (λrw − λpw). Mn goes negative and
  diverges near λrw; Lean proves Mn ≈ −1.26 × 10⁶ kNm at h/tw = 168.
- **Case 21 vs INTI Ej. 16:** the two λrw differ by 28 %.
- **F.4.6:** FL jumps 26 % at Sxt/Sxc = 0.7 and is non-monotone.
- Small gaps inherited from AISC 360 in E.7.1, F.6, F.8, F.9.3 and F.11 (0.06–1.6 %).

### Fixed

- Lean theorem names that started with a digit.
- Monotonicity statements had their sides swapped.
- The gcongr side-goal closer let `norm_num` rewrite goals before `linarith` saw them.
- Positivity findings broke the theorem docstring, because they have no gap.

## 2026-11-29

### Added

- First version: an expression DSL compiled to mpmath, Z3, Lean and a units check; clause specs; generic checks
  (units, continuity, ordering, monotonicity, agreement, worked examples); random and pattern search with focus
  near breakpoints; Z3 existence; Lean witnesses proved by bounds on √ and π plus `gcongr`.
- `flake.nix` dev shell with elan, z3, and Python with z3-solver and mpmath.
- Specs for CIRSOC 301 (E.3, F.2, F.3, F.5, FL) and CIRSOC 201 §11.6.1 against ACI 318-19.
- Hand-written proofs in `CodeContradictions/Cirsoc301.lean` for E-02 (F.5 jump, and the 0.2 % left after the
  fix) and E-03 (the two FL definitions agree iff Fy = 230).
- All four INTI worked examples used reproduce.
