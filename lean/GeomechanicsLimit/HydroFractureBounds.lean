import Mathlib

/-!
# Gravity-Dam Pressurized Heel-Crack Hydro-Fracture Bounds (`OP-06`)

Core complementarity activation, full-uplift overturning floor, and state-dependent
crack-front uplift safety-factor penalty theorems for concrete gravity dams
(ICOLD / USBR / Paper 11).

Proved autonomously by `Goedel-Prover-V3-FP8` and machine-checked in Lean 4.34.1 + Mathlib
against strictly standard axioms `{propext, Classical.choice, Quot.sound}`.
-/

namespace GeomechanicsLimit

/-- State-dependent hydro-fracture contact and uplift state for a gravity dam base joint. -/
structure HydroDamCollapseState (nv : ℕ) (p_res : ℝ) where
  lam : ℝ
  r : Fin nv → ℝ
  p_u : Fin nv → ℝ
  g : Fin nv → ℝ
  hr_nonneg : ∀ k, 0 ≤ r k
  hg_nonneg : ∀ k, 0 ≤ g k
  hcomp_contact : ∀ k, r k * g k = 0
  hp_bounds : ∀ k, 0 ≤ p_u k ∧ p_u k ≤ p_res
  hhydro_penetration : ∀ k, (p_res - p_u k) * g k = 0

/-- Complementarity activation and universal full-uplift overturning lower bound
for a pressurized heel-crack gravity dam. -/
theorem dam_hydrofracture_overturning_lower_bound
    {nv : ℕ} {p_res : ℝ} (_hp : 0 < p_res)
    (x_vert : Fin nv → ℝ) (hx : ∀ k, 0 ≤ x_vert k)
    (W_dead H_base : ℝ) (_hW : 0 < W_dead) (_hH : 0 < H_base)
    (cs : HydroDamCollapseState nv p_res)
    (hmoment : cs.lam * H_base + ∑ k : Fin nv, cs.p_u k * x_vert k =
      W_dead + ∑ k : Fin nv, cs.r k * x_vert k) :
    (∀ k : Fin nv, 0 < cs.g k → cs.r k = 0 ∧ cs.p_u k = p_res) ∧
    (W_dead - p_res * (∑ k : Fin nv, x_vert k) ≤ cs.lam * H_base) := by
  constructor
  · intro k hg
    constructor
    · exact (mul_eq_zero.mp (cs.hcomp_contact k)).resolve_right (ne_of_gt hg)
    · have hzero : p_res - cs.p_u k = 0 :=
        (mul_eq_zero.mp (cs.hhydro_penetration k)).resolve_right (ne_of_gt hg)
      linarith
  · have hsum_pu :
        (∑ k : Fin nv, cs.p_u k * x_vert k) ≤ p_res * (∑ k : Fin nv, x_vert k) := by
      calc
        (∑ k : Fin nv, cs.p_u k * x_vert k)
            ≤ ∑ k : Fin nv, p_res * x_vert k :=
              Finset.sum_le_sum (fun k _ => mul_le_mul_of_nonneg_right (cs.hp_bounds k).2 (hx k))
        _ = p_res * (∑ k : Fin nv, x_vert k) := by rw [Finset.mul_sum]
    have hsum_r_nonneg : 0 ≤ ∑ k : Fin nv, cs.r k * x_vert k :=
      Finset.sum_nonneg (fun k _ => mul_nonneg (cs.hr_nonneg k) (hx k))
    nlinarith

/-- Exact overturning safety-factor loss caused by pressurized reservoir uplift
penetrating an open heel-crack set `S` relative to a drained uplift profile `p_drain`. -/
theorem dam_hydrofracture_crack_front_uplift_monotonicity
    {nv : ℕ} {p_res : ℝ} (_hp : 0 < p_res)
    (x_vert p_drain : Fin nv → ℝ) (hx : ∀ k, 0 ≤ x_vert k)
    (W_dead H_base lam_drain : ℝ) (hH : 0 < H_base)
    (cs : HydroDamCollapseState nv p_res)
    (S : Finset (Fin nv)) (hS : ∀ k ∈ S, 0 < cs.g k)
    (hdrain_le : ∀ k, p_drain k ≤ cs.p_u k)
    (hmoment_hydro : cs.lam * H_base + ∑ k : Fin nv, cs.p_u k * x_vert k =
      W_dead + ∑ k : Fin nv, cs.r k * x_vert k)
    (hmoment_drain : lam_drain * H_base + ∑ k : Fin nv, p_drain k * x_vert k =
      W_dead + ∑ k : Fin nv, cs.r k * x_vert k) :
    (∑ k ∈ S, (p_res - p_drain k) * x_vert k) / H_base ≤ lam_drain - cs.lam := by
  have hS_eq :
      (∑ k ∈ S, (cs.p_u k - p_drain k) * x_vert k) =
        ∑ k ∈ S, (p_res - p_drain k) * x_vert k := by
    refine Finset.sum_congr rfl fun k hk => ?_
    have hp_eq : cs.p_u k = p_res := by
      have : p_res - cs.p_u k = 0 :=
        (mul_eq_zero.mp (cs.hhydro_penetration k)).resolve_right (ne_of_gt (hS k hk))
      linarith
    rw [hp_eq]
  have hsumS_le :
      (∑ k ∈ S, (p_res - p_drain k) * x_vert k) ≤
        ∑ k : Fin nv, (cs.p_u k - p_drain k) * x_vert k := by
    rw [← hS_eq]
    exact Finset.sum_le_sum_of_subset_of_nonneg (Finset.subset_univ S) fun k _ _ =>
      mul_nonneg (sub_nonneg.mpr (hdrain_le k)) (hx k)
  have hsum_sub :
      (∑ k : Fin nv, (cs.p_u k - p_drain k) * x_vert k) =
        (∑ k : Fin nv, cs.p_u k * x_vert k) - ∑ k : Fin nv, p_drain k * x_vert k := by
    rw [← Finset.sum_sub_distrib]
    refine Finset.sum_congr rfl fun k _ => by ring
  have hEq :
      (lam_drain - cs.lam) * H_base =
        ∑ k : Fin nv, (cs.p_u k - p_drain k) * x_vert k := by
    rw [hsum_sub]
    nlinarith [hmoment_hydro, hmoment_drain]
  calc
    (∑ k ∈ S, (p_res - p_drain k) * x_vert k) / H_base
        ≤ ((lam_drain - cs.lam) * H_base) / H_base :=
          div_le_div_of_nonneg_right (hEq ▸ hsumS_le) hH.le
    _ = lam_drain - cs.lam := by field_simp [ne_of_gt hH]

end GeomechanicsLimit
