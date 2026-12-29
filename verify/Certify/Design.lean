/-
Certified design-check interval soundness (`engine/src/certify/design.rs`,
`engine/src/certify/real.rs`, `testing/docs/CERTIFY.md`, "Certified design checks").

Formalizes `DESIGN-01` (`design_utilization_interval_and_aisc_h1_boundary`):
* positive-denominator utilization ratio interval enclosure `d_lo / c_hi ≤ d / c ≤ d_hi / c_lo`;
* monotonicity of both AISC 360 H1-1a and H1-1b interaction formulas in `(Pr/Pc, Mrx/Mcx, Mry/Mcy)`;
* exact boundary discontinuity identity `H1a - H1b = 1/10 - (1/9)(mx + my)` at `Pr/Pc = 0.2`,
  explaining why straddling boxes must take the interval hull of both branches.
-/
import Mathlib

namespace Certify

/-- **DESIGN-01:** Utilization ratio interval enclosure, monotonicity of AISC 360
H1-1a and H1-1b interaction branches, and exact branch jump `1/10 - (1/9)(mx + my)`
at the `Pr / Pc = 1 / 5` switch boundary (vanishing only at `mx + my = 9 / 10`). -/
theorem design_utilization_interval_and_aisc_h1_boundary :
    (∀ d_lo d d_hi c_lo c c_hi : ℝ,
      0 ≤ d_lo → d_lo ≤ d → d ≤ d_hi →
      0 < c_lo → c_lo ≤ c → c ≤ c_hi →
      d_lo / c_hi ≤ d / c ∧ d / c ≤ d_hi / c_lo) ∧
    (∀ pr1 pr2 mx1 mx2 my1 my2 : ℝ,
      pr1 ≤ pr2 → mx1 ≤ mx2 → my1 ≤ my2 →
      pr1 + (8 / 9 : ℝ) * (mx1 + my1) ≤ pr2 + (8 / 9 : ℝ) * (mx2 + my2) ∧
      pr1 / 2 + (mx1 + my1) ≤ pr2 / 2 + (mx2 + my2)) ∧
    (∀ mx my : ℝ,
      let H1a : ℝ := (1 / 5 : ℝ) + (8 / 9 : ℝ) * (mx + my)
      let H1b : ℝ := (1 / 5 : ℝ) / 2 + (mx + my)
      (H1a - H1b = (1 / 10 : ℝ) - (1 / 9 : ℝ) * (mx + my)) ∧
      (mx + my = 9 / 10 → H1a = 1 ∧ H1b = 1)) := by
  constructor
  · intro d_lo d d_hi c_lo c c_hi hd_lo_nonneg hd_lo_le_d hd_le_d_hi
      hc_lo_pos hc_lo_le_c hc_le_c_hi
    have hc_pos : 0 < c := lt_of_lt_of_le hc_lo_pos hc_lo_le_c
    have hc_hi_pos : 0 < c_hi :=
      lt_of_lt_of_le hc_lo_pos (le_trans hc_lo_le_c hc_le_c_hi)
    have hd_nonneg : 0 ≤ d := le_trans hd_lo_nonneg hd_lo_le_d
    have hd_hi_nonneg : 0 ≤ d_hi := le_trans hd_nonneg hd_le_d_hi
    constructor
    · have hcross : d_lo * c ≤ d * c_hi :=
        mul_le_mul hd_lo_le_d hc_le_c_hi (le_of_lt hc_pos) hd_nonneg
      field_simp [ne_of_gt hc_hi_pos, ne_of_gt hc_pos]
      nlinarith [hcross]
    · have hcross : d * c_lo ≤ d_hi * c :=
        mul_le_mul hd_le_d_hi hc_lo_le_c (le_of_lt hc_lo_pos) hd_hi_nonneg
      field_simp [ne_of_gt hc_pos, ne_of_gt hc_lo_pos]
      nlinarith [hcross]
  · constructor
    · intro pr1 pr2 mx1 mx2 my1 my2 hpr12 hmx12 hmy12
      constructor <;> nlinarith
    · intro mx my
      dsimp only
      constructor
      · ring
      · intro h
        constructor <;> rw [h] <;> norm_num

end Certify
