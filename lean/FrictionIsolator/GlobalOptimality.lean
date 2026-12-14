import FrictionIsolator.MultiReversal
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Inverse
import Mathlib.Analysis.SpecialFunctions.Trigonometric.InverseDeriv
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Arctan
import Mathlib.Analysis.SpecialFunctions.Trigonometric.ArctanDeriv

/-!
# Paper 3: Complete Global Bellman Optimality Across All Reversal Sequences
# (Including the Analytic Deadband Lemma & Same-Sign Continuation Subadditivity)

This module proves (zero `sorry`, core Lean axioms only):
1. `V_star_mono`: monotonicity of the global value function `V_star μ a = a² E_star(μ / a)`.
2. `V0_same_sign_subadd`: exact 3-line proof `V0 μ b ≤ V0 μ a + C_half_star a b μ` via
     the identity `C_half_star a b μ = V0 (a + μ) (b - a)` and `T_ab < T_0b`.
3. `regime2_same_sign_subadd`: exact proof via `N''(T) = 4 sin T (π cos T - sin T)` that
     `(2/π)(b - a)(a + b + 2μ) ≤ C_half_star a b μ`, giving `V_star μ b ≤ V_star μ a + C_half_star a b μ`
     for all same-sign arcs `0 < a < b`.
4. `bellman_subsolution_reversal_ge_mu`: Cauchy-Schwarz collapse proving
     `V_star μ b ≤ V_star μ a + (2/π)(b - a + 2μ)²` for all Regime II reversals `μ ≤ a < b`.
5. `deadband_no_advantage`: complete 2-case analytic proof (Case 1: `0 < b ≤ 5/2` via exact
     monotonicity of `V0(1, a)/a` from `w'(T) = 2 cos T (cos T - 1)` and `cos T / T ≥ -17/50`;
     Case 2: `5/2 ≤ b` via strict concavity `g'' < 0` on `(0, ã]` and `g' ≤ 0` on `[ã, 1]`) proving
     `V_star μ b ≤ V0 μ a + C_half_star (-a) b μ` for ALL `0 < a < min μ b`.
6. `bellman_subsolution_upward`, `bellman_subsolution_downward`, & `global_optimality_all_chains`:
     EVERY finite-reversal piecewise-monotone `C²` trajectory from rest (`x₀ = 0`) reaching
     `|x_N| ≥ 1` under `x'' + x ± μ = u` spends total energy `≥ E_star μ = ⨅ K : ℕ, EK K μ`!
-/

noncomputable section

open Real MeasureTheory Filter Topology

namespace FrictionIsolator

/-! ### 0. Self-Contained Elementary Taylor Enclosures -/

private lemma sin_taylor_bounds {x : ℝ} (hx0 : 0 ≤ x) (hx2 : x ≤ 2) :
    x - x ^ 3 / 6 ≤ Real.sin x ∧ Real.sin x ≤ x - x ^ 3 / 6 + x ^ 5 / 120 := by
  have hcos_lb : ∀ t, 0 ≤ t → 1 - t ^ 2 / 2 ≤ Real.cos t := by
    intro t ht
    rcases eq_or_lt_of_le ht with rfl | hpos
    · simp
    · let g : ℝ → ℝ := fun s => Real.cos s - (1 - s ^ 2 / 2)
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => s - Real.sin s) hpos
        (by dsimp only [g]; exact (Real.continuous_cos.sub (continuous_const.sub ((continuous_id.pow 2).div_const 2))).continuousOn)
        (fun s _ => by
          dsimp only [g]
          have h1 := Real.hasDerivAt_cos s
          have h2 := (hasDerivAt_const s (1 : ℝ)).sub (((hasDerivAt_id' s).pow 2).div_const 2)
          convert h1.sub h2 using 1; simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]; ring)
      have hpos' : 0 < c - Real.sin c := T_sub_sin_pos hc.1
      have hg0 : g 0 = 0 := by simp [g]
      rw [hg0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hpos)] at hmv
      dsimp only [g] at hmv; nlinarith
  have hsin_lb : ∀ t, 0 ≤ t → t - t ^ 3 / 6 ≤ Real.sin t := by
    intro t ht
    rcases eq_or_lt_of_le ht with rfl | hpos
    · simp
    · let g : ℝ → ℝ := fun s => Real.sin s - (s - s ^ 3 / 6)
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => Real.cos s - (1 - s ^ 2 / 2)) hpos
        (by dsimp only [g]; exact (Real.continuous_sin.sub (continuous_id.sub ((continuous_id.pow 3).div_const 6))).continuousOn)
        (fun s _ => by
          dsimp only [g]
          have h1 := Real.hasDerivAt_sin s
          have h2 := (hasDerivAt_id' s).sub (((hasDerivAt_id' s).pow 3).div_const 6)
          convert h1.sub h2 using 1; simp only [Nat.cast_ofNat, show (3 : Nat) - 1 = 2 from rfl]; ring)
      have hnn : 0 ≤ Real.cos c - (1 - c ^ 2 / 2) := by linarith [hcos_lb c (le_of_lt hc.1)]
      have hg0 : g 0 = 0 := by simp [g]
      rw [hg0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hpos)] at hmv
      dsimp only [g] at hmv; nlinarith
  have hcos_ub : ∀ t, 0 ≤ t → Real.cos t ≤ 1 - t ^ 2 / 2 + t ^ 4 / 24 := by
    intro t ht
    rcases eq_or_lt_of_le ht with rfl | hpos
    · simp
    · let g : ℝ → ℝ := fun s => (1 - s ^ 2 / 2 + s ^ 4 / 24) - Real.cos s
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => Real.sin s - (s - s ^ 3 / 6)) hpos
        (by dsimp only [g]; exact (((continuous_const.sub ((continuous_id.pow 2).div_const 2)).add ((continuous_id.pow 4).div_const 24)).sub Real.continuous_cos).continuousOn)
        (fun s _ => by
          dsimp only [g]
          have h1 := ((hasDerivAt_const s (1 : ℝ)).sub (((hasDerivAt_id' s).pow 2).div_const 2)).add (((hasDerivAt_id' s).pow 4).div_const 24)
          convert h1.sub (Real.hasDerivAt_cos s) using 1
          simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, show (4 : Nat) - 1 = 3 from rfl, pow_one]; ring)
      have hnn : 0 ≤ Real.sin c - (c - c ^ 3 / 6) := by linarith [hsin_lb c (le_of_lt hc.1)]
      have hg0 : g 0 = 0 := by simp [g]
      rw [hg0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hpos)] at hmv
      dsimp only [g] at hmv; nlinarith
  constructor
  · exact hsin_lb x hx0
  · rcases eq_or_lt_of_le hx0 with rfl | hpos
    · simp
    · let g : ℝ → ℝ := fun s => (s - s ^ 3 / 6 + s ^ 5 / 120) - Real.sin s
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => (1 - s ^ 2 / 2 + s ^ 4 / 24) - Real.cos s) hpos
        (by dsimp only [g]; exact (((continuous_id.sub ((continuous_id.pow 3).div_const 6)).add ((continuous_id.pow 5).div_const 120)).sub Real.continuous_sin).continuousOn)
        (fun s _ => by
          dsimp only [g]
          have h1 := ((hasDerivAt_id' s).sub (((hasDerivAt_id' s).pow 3).div_const 6)).add (((hasDerivAt_id' s).pow 5).div_const 120)
          convert h1.sub (Real.hasDerivAt_sin s) using 1
          simp only [Nat.cast_ofNat, show (3 : Nat) - 1 = 2 from rfl, show (5 : Nat) - 1 = 4 from rfl]; ring)
      have hnn : 0 ≤ (1 - c ^ 2 / 2 + c ^ 4 / 24) - Real.cos c := by linarith [hcos_ub c (le_of_lt hc.1)]
      have hg0 : g 0 = 0 := by simp [g]
      rw [hg0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hpos)] at hmv
      dsimp only [g] at hmv; nlinarith

private lemma cos_taylor_bounds {x : ℝ} (hx0 : 0 ≤ x) (hx2 : x ≤ 2) :
    1 - x ^ 2 / 2 + x ^ 4 / 24 - x ^ 6 / 720 ≤ Real.cos x ∧ Real.cos x ≤ 1 - x ^ 2 / 2 + x ^ 4 / 24 := by
  constructor
  · rcases eq_or_lt_of_le hx0 with rfl | hpos
    · simp
    · let g : ℝ → ℝ := fun s => Real.cos s - (1 - s ^ 2 / 2 + s ^ 4 / 24 - s ^ 6 / 720)
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => (s - s ^ 3 / 6 + s ^ 5 / 120) - Real.sin s) hpos
        (by dsimp only [g]; exact (Real.continuous_cos.sub ((((continuous_const.sub ((continuous_id.pow 2).div_const 2)).add
          ((continuous_id.pow 4).div_const 24)).sub ((continuous_id.pow 6).div_const 720)))).continuousOn)
        (fun s _ => by
          dsimp only [g]
          have h1 := (((hasDerivAt_const s (1 : ℝ)).sub (((hasDerivAt_id' s).pow 2).div_const 2)).add
            (((hasDerivAt_id' s).pow 4).div_const 24)).sub (((hasDerivAt_id' s).pow 6).div_const 720)
          convert (Real.hasDerivAt_cos s).sub h1 using 1
          simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, show (4 : Nat) - 1 = 3 from rfl,
            show (6 : Nat) - 1 = 5 from rfl, pow_one]; ring)
      have hnn : 0 ≤ (c - c ^ 3 / 6 + c ^ 5 / 120) - Real.sin c := by
        linarith [(sin_taylor_bounds (le_of_lt hc.1) (le_trans (le_of_lt hc.2) hx2)).2]
      have hg0 : g 0 = 0 := by simp [g]
      rw [hg0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hpos)] at hmv
      dsimp only [g] at hmv; nlinarith
  · rcases eq_or_lt_of_le hx0 with rfl | hpos
    · simp
    · let g : ℝ → ℝ := fun s => (1 - s ^ 2 / 2 + s ^ 4 / 24) - Real.cos s
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => Real.sin s - (s - s ^ 3 / 6)) hpos
        (by dsimp only [g]; exact (((continuous_const.sub ((continuous_id.pow 2).div_const 2)).add ((continuous_id.pow 4).div_const 24)).sub Real.continuous_cos).continuousOn)
        (fun s _ => by
          dsimp only [g]
          have h1 := ((hasDerivAt_const s (1 : ℝ)).sub (((hasDerivAt_id' s).pow 2).div_const 2)).add (((hasDerivAt_id' s).pow 4).div_const 24)
          convert h1.sub (Real.hasDerivAt_cos s) using 1
          simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, show (4 : Nat) - 1 = 3 from rfl, pow_one]; ring)
      have hnn : 0 ≤ Real.sin c - (c - c ^ 3 / 6) := by
        linarith [(sin_taylor_bounds (le_of_lt hc.1) (le_trans (le_of_lt hc.2) hx2)).1]
      have hg0 : g 0 = 0 := by simp [g]
      rw [hg0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hpos)] at hmv
      dsimp only [g] at hmv; nlinarith

/-! ### 1. Global Value Function `V_star μ a = a² E_star(μ / a)` & Monotonicity -/

/-- Exact minimum energy to reach amplitude `a ≥ 0` from rest under friction `μ > 0`. -/
def V_star (μ a : ℝ) : ℝ :=
  if 0 < a then a ^ 2 * E_star (μ / a) else 0

/-- Exact `K`-reversal value function `V_K μ a = a² EK K (μ / a)` at amplitude `a > 0`. -/
def VK (K : ℕ) (μ a : ℝ) : ℝ :=
  if 0 < a then a ^ 2 * EK K (μ / a) else 0

lemma V_star_zero (μ : ℝ) : V_star μ 0 = 0 := by unfold V_star; simp

lemma V_star_at_one (μ : ℝ) : V_star μ 1 = E_star μ := by
  unfold V_star; simp

lemma V_star_nonneg {μ : ℝ} (hμ : 0 < μ) (a : ℝ) : 0 ≤ V_star μ a := by
  unfold V_star
  split_ifs with ha
  · exact mul_nonneg (sq_nonneg a) (Real.iInf_nonneg (fun K => EK_nonneg K (div_pos hμ ha)))
  · exact le_refl 0

lemma V_star_eq_iInf_VK {μ a : ℝ} (_hμ : 0 < μ) (ha : 0 < a) :
    V_star μ a = ⨅ K : ℕ, VK K μ a := by
  unfold V_star VK E_star
  simp only [ha, ↓reduceIte]
  exact Real.mul_iInf_of_nonneg (sq_nonneg a) (fun K => EK K (μ / a))

lemma V_star_le_VK (K : ℕ) {μ a : ℝ} (hμ : 0 < μ) (ha : 0 < a) :
    V_star μ a ≤ VK K μ a := by
  rw [V_star_eq_iInf_VK hμ ha]
  apply ciInf_le ⟨0, fun _ ⟨k, hk⟩ => hk ▸ by unfold VK; simp only [ha, ↓reduceIte]; exact mul_nonneg (sq_nonneg a) (EK_nonneg k (div_pos hμ ha))⟩ K

lemma VK_zero_eq_V0 {μ a : ℝ} (hμ : 0 < μ) (ha : 0 < a) :
    VK 0 μ a = V0 μ a := by
  unfold VK; simp only [ha, ↓reduceIte, EK_zero]
  exact (V0_scaling hμ ha).symm

lemma V_star_le_V0 {μ a : ℝ} (hμ : 0 < μ) (ha : 0 < a) : V_star μ a ≤ V0 μ a := by
  rw [← VK_zero_eq_V0 hμ ha]; exact V_star_le_VK 0 hμ ha

lemma V_star_eq_V0_of_le_mu {μ a : ℝ} (hμ : 0 < μ) (ha0 : 0 < a) (haμ : a ≤ μ) :
    V_star μ a = V0 μ a := by
  unfold V_star; simp only [ha0, ↓reduceIte]
  have hge : mu_c ≤ μ / a := by
    have h1 : (1 : ℝ) ≤ μ / a := (one_le_div ha0).mpr haμ
    linarith [mu_c_bounds.2]
  rw [monotonic_optimal_above_mu_c hge, ← V0_scaling hμ ha0]

lemma VK_le_obj {K : ℕ} (hK : 1 ≤ K) {μ a a1 : ℝ} (hμ : 0 < μ) (ha : 0 < a) (ha1 : μ ≤ a1) :
    VK K μ a ≤ V0 μ a1 + (2 / (Real.pi * (K : ℝ))) * (a - a1 + 2 * (K : ℝ) * μ) ^ 2 := by
  unfold VK; simp only [ha, ↓reduceIte]
  have h1 := EK_le_E_K_obj hK (div_pos hμ ha) (show μ / a ≤ a1 / a from div_le_div_of_nonneg_right ha1 (le_of_lt ha))
  have hmul := mul_le_mul_of_nonneg_left h1 (sq_nonneg a)
  refine le_trans hmul ?_
  unfold E_K_obj
  have ha1_pos : 0 < a1 := lt_of_lt_of_le hμ ha1
  have hV0_sc : a ^ 2 * V0 (μ / a) (a1 / a) = V0 μ a1 := by
    rw [V0_scaling (div_pos hμ ha) (div_pos ha1_pos ha), V0_scaling hμ ha1_pos]
    have hrat : (μ / a) / (a1 / a) = μ / a1 := by field_simp [ne_of_gt ha, ne_of_gt ha1_pos]
    rw [hrat]; field_simp [ne_of_gt ha]
  have hK0 : (K : ℝ) ≠ 0 := by exact_mod_cast (by omega : K ≠ 0)
  have hpi0 : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
  have ha0 : a ≠ 0 := ne_of_gt ha
  have h2 : a ^ 2 * ((2 / (Real.pi * (K : ℝ))) * (1 - a1 / a + 2 * (K : ℝ) * (μ / a)) ^ 2) =
      (2 / (Real.pi * (K : ℝ))) * (a - a1 + 2 * (K : ℝ) * μ) ^ 2 := by
    field_simp [hpi0, hK0, ha0]
  rw [mul_add, hV0_sc, h2]

lemma VK_exists_rep {K : ℕ} (hK : 1 ≤ K) {μ b : ℝ} (hμ : 0 < μ) (hb : 0 < b) :
    ∃ a1, μ ≤ a1 ∧ (μ ≤ b → a1 ≤ b) ∧
      VK K μ b = V0 μ a1 + (2 / (Real.pi * (K : ℝ))) * (b - a1 + 2 * (K : ℝ) * μ) ^ 2 := by
  have hK0 : (K : ℝ) ≠ 0 := by exact_mod_cast (by omega : K ≠ 0)
  have hpi0 : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
  have hb0 : b ≠ 0 := ne_of_gt hb
  have hscale_obj : ∀ x, 0 < x →
      b ^ 2 * E_K_obj K (μ / b) (x / b) =
        V0 μ x + (2 / (Real.pi * (K : ℝ))) * (b - x + 2 * (K : ℝ) * μ) ^ 2 := by
    intro x hx
    unfold E_K_obj
    have hV0_sc : b ^ 2 * V0 (μ / b) (x / b) = V0 μ x := by
      rw [V0_scaling (div_pos hμ hb) (div_pos hx hb), V0_scaling hμ hx]
      have hrat : (μ / b) / (x / b) = μ / x := by field_simp [hb0, ne_of_gt hx]
      rw [hrat]; field_simp [hb0]
    have h2 : b ^ 2 * ((2 / (Real.pi * (K : ℝ))) * (1 - x / b + 2 * (K : ℝ) * (μ / b)) ^ 2) =
        (2 / (Real.pi * (K : ℝ))) * (b - x + 2 * (K : ℝ) * μ) ^ 2 := by
      field_simp [hpi0, hK0, hb0]
    rw [mul_add, hV0_sc, h2]
  unfold VK EK
  simp only [hb, show K ≠ 0 by omega, ↓reduceIte]
  split_ifs with hle
  · set T1 := T1_of_u K (1 / (μ / b))
    set a1 := μ * Phi 0 T1
    have hp := EK_exact_parametric hK (div_pos hμ hb) hle
    have ha1_div : (μ / b) * Phi 0 T1 = a1 / b := by dsimp only [a1]; ring
    have ha1_ge : μ ≤ a1 := by
      have h1 : μ / b ≤ a1 / b := by rw [← ha1_div]; exact hp.1
      rwa [div_le_div_iff_of_pos_right hb] at h1
    have ha1_le_b : μ ≤ b → a1 ≤ b := by
      intro _
      have hTm := T1_of_u_mem hle
      have hT0 : 0 < T1 := lt_of_lt_of_le T_stick_mem.1 hTm.1
      have hsin_pos : 0 < Real.sin T1 := Real.sin_pos_of_pos_of_lt_pi hT0 hTm.2
      have hsin_le : Real.sin T1 ≤ 1 := Real.sin_le_one T1
      have hPhi_lt : Phi 0 T1 < Phi K T1 := by
        unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
        have hKpos : (0 : ℝ) < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
        have h1 : 2 < Real.pi / Real.sin T1 := by rw [lt_div_iff₀ hsin_pos]; linarith [Real.pi_gt_three]
        rw [add_div, mul_div_assoc]; nlinarith
      have hPhiK : Phi K T1 = b / μ := by
        have h := Phi_T1_of_u hle
        conv_rhs at h => rw [one_div_div]
        exact h
      have hlt : a1 < b := by
        dsimp only [a1]
        have := mul_lt_mul_of_pos_left (hPhiK ▸ hPhi_lt) hμ
        rwa [mul_div_cancel₀ b (ne_of_gt hμ)] at this
      exact le_of_lt hlt
    refine ⟨a1, ha1_ge, ha1_le_b, ?_⟩
    rw [← hp.2.1, ha1_div]
    exact hscale_obj a1 (lt_of_lt_of_le hμ ha1_ge)
  · refine ⟨μ, le_refl μ, fun h => h, ?_⟩
    exact hscale_obj μ hμ

lemma V_star_scaling {μ a : ℝ} (hμ : 0 < μ) (ha : 0 < a) :
    V_star μ a = μ ^ 2 * V_star 1 (a / μ) := by
  unfold V_star
  simp only [ha, div_pos ha hμ, ↓reduceIte]
  have h1 : (1 : ℝ) / (a / μ) = μ / a := by field_simp [ne_of_gt hμ, ne_of_gt ha]
  rw [h1]; field_simp [ne_of_gt hμ]

lemma V0_strictMono {μ : ℝ} (hμ : 0 < μ) : StrictMonoOn (V0 μ) (Set.Ici 0) := by
  intro a ha b hb hab
  rcases eq_or_lt_of_le (Set.mem_Ici.mp ha) with rfl | ha_pos
  · have hV00 : V0 μ 0 = 0 := by unfold V0; simp
    rw [hV00, (V0_eq_Psi0 hμ hab).1]
    unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
    have hr0 : 0 < μ / (b + μ) := div_pos hμ (by linarith)
    have hr1 : μ / (b + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    have hTm := sincInv_mem hr0 hr1
    exact mul_pos (sq_pos_of_pos hμ) (div_pos (by linarith [T_sub_sin_cos_pos hTm.1])
      (sq_pos_of_pos (Real.sin_pos_of_pos_of_lt_pi hTm.1 hTm.2)))
  · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (V0 μ)
      (fun x => 4 * μ / Real.sin (sincInv (μ / (x + μ)))) hab
      (fun t ht => (hasDerivAt_V0 hμ (lt_of_lt_of_le ha_pos ht.1)).continuousAt.continuousWithinAt)
      (fun t ht => hasDerivAt_V0 hμ (lt_trans ha_pos ht.1))
    have hc0 : 0 < c := lt_trans ha_pos hc.1
    have hr0 : 0 < μ / (c + μ) := div_pos hμ (by linarith)
    have hr1 : μ / (c + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    have hTm := sincInv_mem hr0 hr1
    have hpos : 0 < 4 * μ / Real.sin (sincInv (μ / (c + μ))) :=
      div_pos (by linarith) (Real.sin_pos_of_pos_of_lt_pi hTm.1 hTm.2)
    rw [eq_div_iff (by linarith)] at hmv; nlinarith

/-- **Monotonicity of the Global Value Function `V_star μ` on `[0, ∞)`:** -/
theorem V_star_mono {μ a b : ℝ} (hμ : 0 < μ) (ha : 0 ≤ a) (hab : a ≤ b) :
    V_star μ a ≤ V_star μ b := by
  rcases eq_or_lt_of_le ha with rfl | ha_pos
  · rw [V_star_zero]; exact V_star_nonneg hμ b
  · have hb_pos : 0 < b := lt_of_lt_of_le ha_pos hab
    rw [V_star_eq_iInf_VK hμ hb_pos]
    apply le_ciInf
    intro K
    rcases Nat.eq_zero_or_pos K with rfl | hK
    · rw [VK_zero_eq_V0 hμ hb_pos]
      refine le_trans (V_star_le_V0 hμ ha_pos) ?_
      rcases eq_or_lt_of_le hab with rfl | hlt
      · exact le_refl _
      · exact le_of_lt (V0_strictMono hμ (le_of_lt ha_pos) (le_of_lt hb_pos) hlt)
    · obtain ⟨a1, ha1_ge, _, hVK_eq⟩ := VK_exists_rep hK hμ hb_pos
      rw [hVK_eq]
      rcases lt_or_ge a a1 with hlt | hge
      · have h1 := le_of_lt (V0_strictMono hμ (le_of_lt ha_pos) (le_of_lt (lt_of_lt_of_le hμ ha1_ge)) hlt)
        have h2 : 0 ≤ 2 / (Real.pi * (K : ℝ)) * (b - a1 + 2 * (K : ℝ) * μ) ^ 2 := by positivity
        linarith [V_star_le_V0 hμ ha_pos]
      · refine le_trans (V_star_le_VK K hμ ha_pos) (le_trans (VK_le_obj hK hμ ha_pos ha1_ge) ?_)
        have hKpos : (0 : ℝ) < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
        have hpos_a : 0 < a - a1 + 2 * (K : ℝ) * μ := by nlinarith
        have hsq : (a - a1 + 2 * (K : ℝ) * μ) ^ 2 ≤ (b - a1 + 2 * (K : ℝ) * μ) ^ 2 := by nlinarith
        have hmul := mul_le_mul_of_nonneg_left hsq (show 0 ≤ 2 / (Real.pi * (K : ℝ)) by positivity)
        linarith

/-! ### 2. Same-Sign Continuation Subadditivity (`0 < a < b`) -/

/-- Exact Regime I shift identity: `C_half_star a b μ = V0 (a + μ) (b - a)` whenever `0 < a + μ` and `a < b`! -/
lemma C_half_star_eq_V0_shift {a b μ : ℝ} (hya : 0 < a + μ) (hab : a < b) :
    C_half_star a b μ = V0 (a + μ) (b - a) := by
  have hd : 0 < b - a := by linarith
  unfold V0 C_half_star
  simp only [hya, hd, zero_add, ↓reduceIte]
  have h1 : b - a + (a + μ) = b + μ := by ring
  rw [h1]

/-- **Exact `K = 0` Same-Sign Subadditivity:** `V0 μ b ≤ V0 μ a + C_half_star a b μ` for all `0 < a < b`. -/
theorem V0_same_sign_subadd {μ a b : ℝ} (hμ : 0 < μ) (ha : 0 < a) (hab : a < b) :
    V0 μ b ≤ V0 μ a + C_half_star a b μ := by
  rw [C_half_star_eq_V0_shift (by linarith) hab]
  let h : ℝ → ℝ := fun s => V0 μ a + V0 (a + μ) (s - a) - V0 μ s
  let h' : ℝ → ℝ := fun s =>
    4 * (a + μ) / Real.sin (sincInv ((a + μ) / (s + μ))) -
    4 * μ / Real.sin (sincInv (μ / (s + μ)))
  have hh_d : ∀ s > a, HasDerivAt h (h' s) s := by
    intro s hs
    dsimp only [h, h']
    have h1 : HasDerivAt (fun x => V0 (a + μ) (x - a))
        (4 * (a + μ) / Real.sin (sincInv ((a + μ) / ((s - a) + (a + μ))))) s := by
      have hd := hasDerivAt_V0 (by linarith : 0 < a + μ) (by linarith : 0 < s - a)
      have hsub : HasDerivAt (fun x => x - a) 1 s := (hasDerivAt_id' s).sub_const a
      simpa [Function.comp_def, mul_one] using hd.comp s hsub
    have heq : (s - a) + (a + μ) = s + μ := by ring
    rw [heq] at h1
    have h2 := hasDerivAt_V0 hμ (lt_trans ha hs)
    convert ((hasDerivAt_const s (V0 μ a)).add h1).sub h2 using 1; ring
  have hh'_pos : ∀ s > a, 0 < h' s := by
    intro s hs
    dsimp only [h']
    have hsm : 0 < s + μ := by linarith
    have hr1_0 : 0 < (a + μ) / (s + μ) := div_pos (by linarith) hsm
    have hr1_1 : (a + μ) / (s + μ) < 1 := (div_lt_one hsm).mpr (by linarith)
    have hr0_0 : 0 < μ / (s + μ) := div_pos hμ hsm
    have hr0_1 : μ / (s + μ) < 1 := (div_lt_one hsm).mpr (by linarith)
    set T1 := sincInv ((a + μ) / (s + μ))
    set T0 := sincInv (μ / (s + μ))
    have hT1m := sincInv_mem hr1_0 hr1_1
    have hT0m := sincInv_mem hr0_0 hr0_1
    have hrat_lt : μ / (s + μ) < (a + μ) / (s + μ) := div_lt_div_of_pos_right (by linarith) hsm
    have hT_lt : T1 < T0 := sincInv_strictAntiOn ⟨hr0_0, hr0_1⟩ ⟨hr1_0, hr1_1⟩ hrat_lt
    -- Rewrite `4 (a + μ) / sin T1 = 4 (s + μ) / T1` and `4 μ / sin T0 = 4 (s + μ) / T0`!
    have h1 : 4 * (a + μ) / Real.sin T1 = 4 * (s + μ) / T1 := by
      have hs1 := sinc_sincInv hr1_0 hr1_1; unfold sinc at hs1
      change Real.sin T1 / T1 = (a + μ) / (s + μ) at hs1
      have hsin1 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi hT1m.1 hT1m.2)
      rw [div_eq_div_iff (ne_of_gt hT1m.1) (ne_of_gt hsm)] at hs1
      rw [div_eq_div_iff hsin1 (ne_of_gt hT1m.1)]; linarith
    have h0 : 4 * μ / Real.sin T0 = 4 * (s + μ) / T0 := by
      have hs0 := sinc_sincInv hr0_0 hr0_1; unfold sinc at hs0
      change Real.sin T0 / T0 = μ / (s + μ) at hs0
      have hsin0 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi hT0m.1 hT0m.2)
      rw [div_eq_div_iff (ne_of_gt hT0m.1) (ne_of_gt hsm)] at hs0
      rw [div_eq_div_iff hsin0 (ne_of_gt hT0m.1)]; linarith
    rw [h1, h0]
    linarith [div_lt_div_of_pos_left (by linarith : 0 < 4 * (s + μ)) hT1m.1 hT_lt]
  -- Contradiction if `h b < 0`: pick `b0 ∈ (a, b)` close to `a` by continuity of `V0 μ` at `a`!
  by_contra hlt; push Not at hlt
  have hhb_neg : h b < 0 := by dsimp only [h]; linarith
  have hcont_a : ContinuousAt (V0 μ) a := (hasDerivAt_V0 hμ ha).continuousAt
  rw [Metric.continuousAt_iff] at hcont_a
  obtain ⟨δ, hδ0, hδ⟩ := hcont_a ((-h b) / 2) (by linarith)
  set b0 := a + min ((b - a) / 2) (δ / 2)
  have hb0_gt : a < b0 := by dsimp only [b0]; linarith [lt_min (by linarith : 0 < (b - a) / 2) (by linarith : 0 < δ / 2)]
  have hb0_lt : b0 < b := by dsimp only [b0]; linarith [min_le_left ((b - a) / 2) (δ / 2)]
  have hdist : dist b0 a < δ := by
    rw [Real.dist_eq, abs_of_pos (by linarith)]
    dsimp only [b0]; linarith [min_le_right ((b - a) / 2) (δ / 2)]
  have hclose := hδ hdist
  rw [Real.dist_eq, abs_lt] at hclose
  have hV0_nn : 0 ≤ V0 (a + μ) (b0 - a) := by
    rw [(V0_eq_Psi0 (by linarith : 0 < a + μ) (by linarith : 0 < b0 - a)).1]
    unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
    have hr0 : 0 < (a + μ) / ((b0 - a) + (a + μ)) := div_pos (by linarith) (by linarith)
    have hr1 : (a + μ) / ((b0 - a) + (a + μ)) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    have hTm := sincInv_mem hr0 hr1
    exact mul_nonneg (sq_nonneg _) (div_nonneg (by linarith [T_sub_sin_cos_pos hTm.1]) (sq_nonneg _))
  have hhb0_gt : h b < h b0 := by dsimp only [h]; linarith
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope h h' hb0_lt
    (fun t ht => (hh_d t (lt_of_lt_of_le hb0_gt ht.1)).continuousAt.continuousWithinAt)
    (fun t ht => hh_d t (lt_trans hb0_gt ht.1))
  have hpos := hh'_pos c (lt_trans hb0_gt hc.1)
  rw [eq_div_iff (by linarith)] at hmv; nlinarith

/-- Core trigonometric inequality: `T² - sin² T ≤ π (T - sin T cos T)` for ALL `T ∈ (0, π]`. -/
lemma trig_same_sign_ineq {T : ℝ} (hT0 : 0 < T) (hTpi : T ≤ Real.pi) :
    T ^ 2 - Real.sin T ^ 2 ≤ Real.pi * (T - Real.sin T * Real.cos T) := by
  let N : ℝ → ℝ := fun t => Real.pi * (t - Real.sin t * Real.cos t) - (t ^ 2 - Real.sin t ^ 2)
  let N' : ℝ → ℝ := fun t => 2 * Real.pi * Real.sin t ^ 2 - 2 * t + 2 * Real.sin t * Real.cos t
  let N'' : ℝ → ℝ := fun t => 4 * Real.sin t * (Real.pi * Real.cos t - Real.sin t)
  have hN_d : ∀ t, HasDerivAt N (N' t) t := fun t => by
    dsimp only [N, N']
    have hsc := (Real.hasDerivAt_sin t).mul (Real.hasDerivAt_cos t)
    have h1 := ((hasDerivAt_id' t).sub hsc).const_mul Real.pi
    have h2 := ((hasDerivAt_id' t).pow 2).sub ((Real.hasDerivAt_sin t).pow 2)
    convert h1.sub h2 using 1
    have hcs := Real.sin_sq_add_cos_sq t
    simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]; nlinarith
  have hN'_d : ∀ t, HasDerivAt N' (N'' t) t := fun t => by
    dsimp only [N', N'']
    have h1 : HasDerivAt (fun y => 2 * Real.pi * Real.sin y ^ 2) (4 * Real.pi * Real.sin t * Real.cos t) t := by
      convert ((Real.hasDerivAt_sin t).pow 2).const_mul (2 * Real.pi) using 1
      simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]; ring
    have h2 : HasDerivAt (fun y => 2 * y) 2 t := by simpa using (hasDerivAt_id' t).const_mul 2
    have h3 : HasDerivAt (fun y => 2 * Real.sin y * Real.cos y) (2 * (Real.cos t ^ 2 - Real.sin t ^ 2)) t := by
      have hsc : HasDerivAt (fun y => 2 * (Real.sin y * Real.cos y)) (2 * (Real.cos t ^ 2 - Real.sin t ^ 2)) t := by
        convert ((Real.hasDerivAt_sin t).mul (Real.hasDerivAt_cos t)).const_mul 2 using 1; ring
      simpa only [mul_assoc] using hsc
    convert (h1.sub h2).add h3 using 1
    have hcs := Real.sin_sq_add_cos_sq t
    linear_combination -2 * hcs
  have hN0 : N 0 = 0 := by simp [N]
  have hNpi : N Real.pi = 0 := by simp [N]; ring
  have hN'0 : N' 0 = 0 := by simp [N']
  set t0 := Real.arctan Real.pi
  have ht0_pos : 0 < t0 := Real.arctan_pos.mpr Real.pi_pos
  have ht0_lt : t0 < Real.pi / 2 := Real.arctan_lt_pi_div_two Real.pi
  have ht0_lt_pi : t0 < Real.pi := by linarith [Real.pi_pos]
  have hN''_pos : ∀ t ∈ Set.Ioo 0 t0, 0 < N'' t := by
    intro t ht
    dsimp only [N'']
    have hsin : 0 < Real.sin t := Real.sin_pos_of_pos_of_lt_pi ht.1 (lt_trans ht.2 ht0_lt_pi)
    have hcos : 0 < Real.cos t := Real.cos_pos_of_mem_Ioo ⟨by linarith [ht.1, Real.pi_pos], lt_trans ht.2 ht0_lt⟩
    have htan : Real.tan t < Real.pi := by
      have h1 := Real.strictMonoOn_tan ⟨by linarith [ht.1, Real.pi_pos], lt_trans ht.2 ht0_lt⟩
        ⟨by linarith [ht0_pos, Real.pi_pos], ht0_lt⟩ ht.2
      rwa [Real.tan_arctan] at h1
    rw [Real.tan_eq_sin_div_cos, div_lt_iff₀ hcos] at htan
    exact mul_pos (by linarith) (by linarith)
  have hN''_neg : ∀ t ∈ Set.Ioo t0 Real.pi, N'' t < 0 := by
    intro t ht
    dsimp only [N'']
    have hsin : 0 < Real.sin t := Real.sin_pos_of_pos_of_lt_pi (lt_trans ht0_pos ht.1) ht.2
    have hfac : Real.pi * Real.cos t - Real.sin t < 0 := by
      rcases lt_or_ge t (Real.pi / 2) with hlt | hge
      · have hcos : 0 < Real.cos t := Real.cos_pos_of_mem_Ioo ⟨by linarith [ht.1, ht0_pos, Real.pi_pos], hlt⟩
        have htan : Real.pi < Real.tan t := by
          have h1 := Real.strictMonoOn_tan ⟨by linarith [ht0_pos, Real.pi_pos], ht0_lt⟩
            ⟨by linarith [ht.1, ht0_pos, Real.pi_pos], hlt⟩ ht.1
          rwa [Real.tan_arctan] at h1
        rw [Real.tan_eq_sin_div_cos, lt_div_iff₀ hcos] at htan; linarith
      · have hcos : Real.cos t ≤ 0 := Real.cos_nonpos_of_pi_div_two_le_of_le hge (by linarith [ht.2, Real.pi_pos])
        nlinarith [Real.pi_pos]
    exact mul_neg_of_pos_of_neg (by linarith) hfac
  have hN'_pos_on : ∀ t ∈ Set.Ioc 0 t0, 0 < N' t := by
    intro t ht
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope N' N'' ht.1
      (fun s _ => (hN'_d s).continuousAt.continuousWithinAt) (fun s _ => hN'_d s)
    have hpos := hN''_pos c ⟨hc.1, lt_of_lt_of_le hc.2 ht.2⟩
    rw [hN'0, sub_zero, sub_zero, eq_div_iff (ne_of_gt ht.1)] at hmv; nlinarith [ht.1]
  have hN_pos_on : ∀ t ∈ Set.Ioc 0 t0, 0 < N t := by
    intro t ht
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope N N' ht.1
      (fun s _ => (hN_d s).continuousAt.continuousWithinAt) (fun s _ => hN_d s)
    have hpos := hN'_pos_on c ⟨hc.1, le_trans (le_of_lt hc.2) ht.2⟩
    rw [hN0, sub_zero, sub_zero, eq_div_iff (ne_of_gt ht.1)] at hmv; nlinarith [ht.1]
  suffices h : 0 ≤ N T by dsimp only [N] at h; linarith
  rcases le_or_gt T t0 with hle | hgt
  · exact le_of_lt (hN_pos_on T ⟨hT0, hle⟩)
  · rcases eq_or_lt_of_le hTpi with rfl | hlt_pi
    · rw [hNpi]
    · by_contra hneg; push Not at hneg
      have hNt0 : 0 < N t0 := hN_pos_on t0 ⟨ht0_pos, le_refl t0⟩
      obtain ⟨c1, hc1, hmv1⟩ := exists_hasDerivAt_eq_slope N N' hgt
        (fun s _ => (hN_d s).continuousAt.continuousWithinAt) (fun s _ => hN_d s)
      have hN'c1 : N' c1 < 0 := by rw [eq_div_iff (by linarith)] at hmv1; nlinarith
      obtain ⟨c2, hc2, hmv2⟩ := exists_hasDerivAt_eq_slope N N' hlt_pi
        (fun s _ => (hN_d s).continuousAt.continuousWithinAt) (fun s _ => hN_d s)
      have hN'c2 : 0 < N' c2 := by rw [hNpi, eq_div_iff (by linarith)] at hmv2; nlinarith
      obtain ⟨c3, hc3, hmv3⟩ := exists_hasDerivAt_eq_slope N' N'' (lt_trans hc1.2 hc2.1)
        (fun s _ => (hN'_d s).continuousAt.continuousWithinAt) (fun s _ => hN'_d s)
      have hneg3 := hN''_neg c3 ⟨lt_trans hc1.1 hc3.1, lt_trans hc3.2 hc2.2⟩
      rw [eq_div_iff (ne_of_gt (sub_pos.mpr (lt_trans hc1.2 hc2.1)))] at hmv3
      nlinarith [lt_trans hc1.2 hc2.1]

/-- **Regime I vs. Regime II Quadratic Gap Bound:**
For all `0 < a + μ` and `a < b`, `(2 / π) (b - a) (a + b + 2 μ) ≤ C_half_star a b μ`. -/
lemma regime2_same_sign_subadd {a b μ : ℝ} (hya : 0 < a + μ) (hab : a < b) :
    (2 / Real.pi) * (b - a) * (a + b + 2 * μ) ≤ C_half_star a b μ := by
  have hyb : 0 < b + μ := by linarith
  have hr0 : 0 < (a + μ) / (b + μ) := div_pos hya hyb
  have hr1 : (a + μ) / (b + μ) < 1 := (div_lt_one hyb).mpr (by linarith)
  rw [C_half_star_regime1_alt hya hab]
  set T := sincInv ((a + μ) / (b + μ))
  have hTm := sincInv_mem hr0 hr1
  have hTs := sinc_sincInv hr0 hr1
  have hT0 : T ≠ 0 := ne_of_gt hTm.1
  have hya_eq : a + μ = (b + μ) * Real.sin T / T := by
    unfold sinc at hTs; change Real.sin T / T = (a + μ) / (b + μ) at hTs
    field_simp [hT0, ne_of_gt hyb] at hTs ⊢; linarith
  have hba : (b - a) * (a + b + 2 * μ) = (b + μ) ^ 2 - (a + μ) ^ 2 := by ring
  rw [mul_assoc, hba, hya_eq]
  have hineq := trig_same_sign_ineq hTm.1 (le_of_lt hTm.2)
  have hscale : 0 ≤ 2 * (b + μ) ^ 2 / (Real.pi * T ^ 2) := by positivity
  have hmul := mul_le_mul_of_nonneg_left hineq hscale
  have hlhs : 2 * (b + μ) ^ 2 / (Real.pi * T ^ 2) * (T ^ 2 - Real.sin T ^ 2) =
      2 / Real.pi * ((b + μ) ^ 2 - ((b + μ) * Real.sin T / T) ^ 2) := by
    field_simp [ne_of_gt Real.pi_pos, hT0]
  have hrhs : 2 * (b + μ) ^ 2 / (Real.pi * T ^ 2) * (Real.pi * (T - Real.sin T * Real.cos T)) =
      2 * (b + μ) ^ 2 * (T - Real.sin T * Real.cos T) / T ^ 2 := by
    field_simp [ne_of_gt Real.pi_pos, hT0]
  linarith

/-- **Complete Same-Sign Continuation Bellman Subsolution (`0 < a < b`):** -/
theorem bellman_subsolution_same_sign {μ a b : ℝ} (hμ : 0 < μ) (ha : 0 < a) (hab : a < b) :
    V_star μ b ≤ V_star μ a + C_half_star a b μ := by
  rcases le_or_gt a μ with ha_le | ha_gt
  · rw [V_star_eq_V0_of_le_mu hμ ha ha_le]
    exact le_trans (V_star_le_V0 hμ (lt_trans ha hab)) (V0_same_sign_subadd hμ ha hab)
  · rw [V_star_eq_iInf_VK hμ ha, ← sub_le_iff_le_add]
    apply le_ciInf
    intro K
    rw [sub_le_iff_le_add]
    rcases Nat.eq_zero_or_pos K with rfl | hK
    · rw [VK_zero_eq_V0 hμ ha]
      exact le_trans (V_star_le_V0 hμ (lt_trans ha hab)) (V0_same_sign_subadd hμ ha hab)
    · obtain ⟨a1, ha1_ge, ha1_le_fn, hVK_eq⟩ := VK_exists_rep hK hμ ha
      have ha1_le : a1 ≤ a := ha1_le_fn (le_of_lt ha_gt)
      rw [hVK_eq]
      refine le_trans (V_star_le_VK K hμ (lt_trans ha hab))
        (le_trans (VK_le_obj hK hμ (lt_trans ha hab) ha1_ge) ?_)
      have hKpos : (0 : ℝ) < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
      have hK1 : (1 : ℝ) ≤ (K : ℝ) := by exact_mod_cast hK
      have hquad : (2 / (Real.pi * (K : ℝ))) * (b - a1 + 2 * (K : ℝ) * μ) ^ 2 -
          (2 / (Real.pi * (K : ℝ))) * (a - a1 + 2 * (K : ℝ) * μ) ^ 2 ≤
          (2 / Real.pi) * (b - a) * (a + b + 2 * μ) := by
        have hid : (2 / Real.pi) * (b - a) * (a + b + 2 * μ) -
            ((2 / (Real.pi * (K : ℝ))) * (b - a1 + 2 * (K : ℝ) * μ) ^ 2 -
             (2 / (Real.pi * (K : ℝ))) * (a - a1 + 2 * (K : ℝ) * μ) ^ 2) =
            (2 * (b - a) / (Real.pi * (K : ℝ))) *
              (((K : ℝ) - 1) * (a + b) + 2 * a1 - 2 * (K : ℝ) * μ) := by
          field_simp [ne_of_gt Real.pi_pos, ne_of_gt hKpos]; ring
        have hfac1 : 0 ≤ 2 * (b - a) / (Real.pi * (K : ℝ)) := by positivity
        have hfac2 : 0 ≤ ((K : ℝ) - 1) * (a + b) + 2 * a1 - 2 * (K : ℝ) * μ := by
          have h1 : 2 * a1 ≤ a + b := by linarith
          have h2 : ((K : ℝ) - 1) * (2 * a1) ≤ ((K : ℝ) - 1) * (a + b) :=
            mul_le_mul_of_nonneg_left h1 (by linarith)
          nlinarith
        linarith [mul_nonneg hfac1 hfac2]
      linarith [regime2_same_sign_subadd (by linarith : 0 < a + μ) hab]

/-! ### 3. Opposite-Sign Reversal Subsolution (`a ≥ μ`, Regime II) -/

/-- **Regime II Reversal Bellman Subsolution (`μ ≤ a < b`):** -/
theorem bellman_subsolution_reversal_ge_mu {μ a b : ℝ} (hμ : 0 < μ) (ha : μ ≤ a) (hab : a < b) :
    V_star μ b ≤ V_star μ a + (2 / Real.pi) * (b - a + 2 * μ) ^ 2 := by
  have ha_pos : 0 < a := lt_of_lt_of_le hμ ha
  have hb_pos : 0 < b := lt_trans ha_pos hab
  rw [V_star_eq_iInf_VK hμ ha_pos, ← sub_le_iff_le_add]
  apply le_ciInf
  intro K
  rw [sub_le_iff_le_add]
  rcases Nat.eq_zero_or_pos K with rfl | hK
  · rw [VK_zero_eq_V0 hμ ha_pos]
    refine le_trans (V_star_le_VK 1 hμ hb_pos) ?_
    simpa only [Nat.cast_one, mul_one] using VK_le_obj (le_refl 1) hμ hb_pos ha
  · obtain ⟨a1, ha1_ge, _, hVK_eq⟩ := VK_exists_rep hK hμ ha_pos
    rw [hVK_eq]
    refine le_trans (V_star_le_VK (K + 1) hμ hb_pos)
      (le_trans (VK_le_obj (by omega : 1 ≤ K + 1) hμ hb_pos ha1_ge) ?_)
    have hKpos : (0 : ℝ) < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
    set S := a - a1 + 2 * (K : ℝ) * μ
    set d := b - a + 2 * μ
    have hsum : b - a1 + 2 * ((K + 1 : ℕ) : ℝ) * μ = S + d := by
      dsimp only [S, d]; push_cast; ring
    rw [hsum]
    have hcs : (2 / (Real.pi * ((K + 1 : ℕ) : ℝ))) * (S + d) ^ 2 ≤
        (2 / (Real.pi * (K : ℝ))) * S ^ 2 + (2 / Real.pi) * d ^ 2 := by
      have hid : (2 / (Real.pi * (K : ℝ))) * S ^ 2 + (2 / Real.pi) * d ^ 2 -
          (2 / (Real.pi * ((K + 1 : ℕ) : ℝ))) * (S + d) ^ 2 =
          (2 / (Real.pi * (K : ℝ) * ((K : ℝ) + 1))) * (S - (K : ℝ) * d) ^ 2 := by
        push_cast
        have hK1 : (K : ℝ) + 1 ≠ 0 := by linarith
        field_simp [ne_of_gt Real.pi_pos, ne_of_gt hKpos, hK1]; ring
      have hnn : 0 ≤ (2 / (Real.pi * (K : ℝ) * ((K : ℝ) + 1))) * (S - (K : ℝ) * d) ^ 2 := by positivity
      linarith
    linarith

/-! ### 4. Complete 2-Case Analytic Deadband Lemma (`0 < a < μ`) -/

/-- Exact derivative of `a ↦ C_half_star (-a) b 1` for `0 < a < 1`, `b > 0`:
`d/da [C_half_star (-a) b 1] = 4 (b + 1) cos(T2) / T2` where `T2 = sincInv((1 - a) / (b + 1))`. -/
lemma hasDerivAt_C_half_star_neg {b a : ℝ} (hb : 0 < b) (ha0 : 0 < a) (ha1 : a < 1) :
    HasDerivAt (fun s => C_half_star (-s) b 1)
      (4 * (b + 1) * Real.cos (sincInv ((1 - a) / (b + 1))) / sincInv ((1 - a) / (b + 1))) a := by
  have hr0 : 0 < (1 - a) / (b + 1) := div_pos (by linarith) (by linarith)
  have hr1 : (1 - a) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
  set T2 := sincInv ((1 - a) / (b + 1))
  have hTm := sincInv_mem hr0 hr1
  have hT0 : T2 ≠ 0 := ne_of_gt hTm.1
  let f : ℝ → ℝ := fun t => 1 - (b + 1) * sinc t
  let g : ℝ → ℝ := fun s => sincInv ((1 - s) / (b + 1))
  have hf_d : HasDerivAt f ((b + 1) * (Real.sin T2 - T2 * Real.cos T2) / T2 ^ 2) T2 := by
    dsimp only [f]
    have h1 := (hasDerivAt_sinc hT0).const_mul (b + 1)
    convert (hasDerivAt_const T2 (1 : ℝ)).sub h1 using 1; ring
  have hf'_pos : 0 < (b + 1) * (Real.sin T2 - T2 * Real.cos T2) / T2 ^ 2 :=
    div_pos (mul_pos (by linarith) (sin_sub_T_cos_pos hTm.1 (le_of_lt hTm.2))) (sq_pos_of_pos hTm.1)
  have hfg : ∀ s ∈ Set.Ioo (0 : ℝ) 1, f (g s) = s := by
    intro s hs
    dsimp only [f, g]
    have hrs0 : 0 < (1 - s) / (b + 1) := div_pos (by linarith [hs.2]) (by linarith)
    have hrs1 : (1 - s) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith [hs.1])
    rw [sinc_sincInv hrs0 hrs1]; field_simp [show b + 1 ≠ 0 by linarith]; ring
  have hg_cont : ContinuousAt g a := by
    rw [Metric.continuousAt_iff]
    intro ε hε
    set ε' := min (ε / 2) (min (T2 / 2) ((Real.pi - T2) / 2))
    have hε'0 : 0 < ε' := lt_min (by linarith) (lt_min (by linarith [hTm.1]) (by linarith [hTm.2]))
    have hlo_m : T2 - ε' ∈ Set.Ioo 0 Real.pi :=
      ⟨by linarith [min_le_left (T2 / 2) ((Real.pi - T2) / 2), min_le_right (ε / 2) (min (T2 / 2) ((Real.pi - T2) / 2))],
       by linarith [hTm.2]⟩
    have hhi_m : T2 + ε' ∈ Set.Ioo 0 Real.pi :=
      ⟨by linarith [hTm.1],
       by linarith [min_le_right (T2 / 2) ((Real.pi - T2) / 2), min_le_right (ε / 2) (min (T2 / 2) ((Real.pi - T2) / 2))]⟩
    have hflo : f (T2 - ε') < a := by
      have ha_eq : f T2 = a := hfg a ⟨ha0, ha1⟩
      rw [← ha_eq]; dsimp only [f]
      have := sinc_strictAntiOn ⟨hlo_m.1, le_of_lt hlo_m.2⟩ ⟨hTm.1, le_of_lt hTm.2⟩ (by linarith)
      nlinarith
    have hfhi : a < f (T2 + ε') := by
      have ha_eq : f T2 = a := hfg a ⟨ha0, ha1⟩
      rw [← ha_eq]; dsimp only [f]
      have := sinc_strictAntiOn ⟨hTm.1, le_of_lt hTm.2⟩ ⟨hhi_m.1, le_of_lt hhi_m.2⟩ (by linarith)
      nlinarith
    set δ := min (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))
    have hδ0 : 0 < δ := lt_min (lt_min (by linarith) (by linarith)) (lt_min (by linarith) (by linarith))
    refine ⟨δ, hδ0, fun s hs => ?_⟩
    rw [Real.dist_eq, abs_lt] at hs
    have hs0 : 0 < s := by
      linarith [min_le_left (a / 2) ((1 - a) / 2),
                min_le_left (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))]
    have hs1 : s < 1 := by
      linarith [min_le_right (a / 2) ((1 - a) / 2),
                min_le_left (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))]
    have hslo : f (T2 - ε') < s := by
      linarith [min_le_left (a - f (T2 - ε')) (f (T2 + ε') - a),
                min_le_right (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))]
    have hshi : s < f (T2 + ε') := by
      linarith [min_le_right (a - f (T2 - ε')) (f (T2 + ε') - a),
                min_le_right (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))]
    have hgm : g s ∈ Set.Ioo 0 Real.pi := by
      have hrs0 : 0 < (1 - s) / (b + 1) := div_pos (by linarith) (by linarith)
      have hrs1 : (1 - s) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
      exact sincInv_mem hrs0 hrs1
    have h1 : T2 - ε' < g s := by
      by_contra hle; push Not at hle
      have heq := hfg s ⟨hs0, hs1⟩
      rcases eq_or_lt_of_le hle with hEq | hlt'
      · rw [hEq] at heq; linarith
      · have := sinc_strictAntiOn ⟨hgm.1, le_of_lt hgm.2⟩ ⟨hlo_m.1, le_of_lt hlo_m.2⟩ hlt'
        dsimp only [f] at hslo heq; nlinarith
    have h2 : g s < T2 + ε' := by
      by_contra hle; push Not at hle
      have heq := hfg s ⟨hs0, hs1⟩
      rcases eq_or_lt_of_le hle with hEq | hlt'
      · rw [← hEq] at heq; linarith
      · have := sinc_strictAntiOn ⟨hhi_m.1, le_of_lt hhi_m.2⟩ ⟨hgm.1, le_of_lt hgm.2⟩ hlt'
        dsimp only [f] at hshi heq; nlinarith
    rw [show g a = T2 from rfl, Real.dist_eq, abs_lt]
    have hε'_le : ε' ≤ ε / 2 := min_le_left _ _
    exact ⟨by linarith, by linarith⟩
  have hinv_ev : ∀ᶠ s in 𝓝 a, f (g s) = s := by
    filter_upwards [Ioo_mem_nhds ha0 ha1] with s hs
    exact hfg s hs
  have hg_d : HasDerivAt g ((b + 1) * (Real.sin T2 - T2 * Real.cos T2) / T2 ^ 2)⁻¹ a :=
    HasDerivAt.of_local_left_inverse hg_cont hf_d (ne_of_gt hf'_pos) hinv_ev
  let F : ℝ → ℝ := fun t => 2 * (b + 1) ^ 2 * (t - Real.sin t * Real.cos t) / t ^ 2
  have hF_d : HasDerivAt F (4 * (b + 1) ^ 2 * Real.cos T2 * (Real.sin T2 - T2 * Real.cos T2) / T2 ^ 3) T2 := by
    dsimp only [F]
    have hsc : HasDerivAt (fun t => Real.sin t * Real.cos t) (Real.cos T2 ^ 2 - Real.sin T2 ^ 2) T2 := by
      convert (Real.hasDerivAt_sin T2).mul (Real.hasDerivAt_cos T2) using 1; ring
    have hn : HasDerivAt (fun t => 2 * (b + 1) ^ 2 * (t - Real.sin t * Real.cos t))
        (2 * (b + 1) ^ 2 * (1 - (Real.cos T2 ^ 2 - Real.sin T2 ^ 2))) T2 :=
      ((hasDerivAt_id' T2).sub hsc).const_mul (2 * (b + 1) ^ 2)
    have hd : HasDerivAt (fun t => t ^ 2) (2 * T2) T2 := by
      convert (hasDerivAt_id' T2).pow 2 using 1
      simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]; ring
    convert hn.div hd (pow_ne_zero 2 hT0) using 1
    have hsin2 : Real.sin T2 ^ 2 = 1 - Real.cos T2 ^ 2 := by linarith [Real.sin_sq_add_cos_sq T2]
    field_simp [hT0]
    rw [hsin2]; ring
  have hcomp : HasDerivAt (fun s => F (g s)) (4 * (b + 1) * Real.cos T2 / T2) a := by
    have h1 := hF_d.comp a hg_d
    have h2 : HasDerivAt (fun s => F (g s))
        ((4 * (b + 1) ^ 2 * Real.cos T2 * (Real.sin T2 - T2 * Real.cos T2) / T2 ^ 3) *
          ((b + 1) * (Real.sin T2 - T2 * Real.cos T2) / T2 ^ 2)⁻¹) a := by
      simpa [Function.comp_def] using h1
    convert h2 using 1
    have hnum0 : Real.sin T2 - T2 * Real.cos T2 ≠ 0 := ne_of_gt (sin_sub_T_cos_pos hTm.1 (le_of_lt hTm.2))
    have hnum0' : Real.sin T2 - Real.cos T2 * T2 ≠ 0 := by rw [mul_comm]; exact hnum0
    field_simp [hT0, hnum0, hnum0', show b + 1 ≠ 0 by linarith]
  refine hcomp.congr_of_eventuallyEq ?_
  filter_upwards [Ioo_mem_nhds ha0 ha1] with s hs
  have h1 := C_half_star_regime1_alt (by linarith [hs.2] : 0 < -s + 1) (by linarith [hs.1] : -s < b)
  rw [h1]; dsimp only [F, g]
  have hrew : -s + 1 = 1 - s := by ring
  rw [hrew]

/-- Exact derivative of `a ↦ sincInv ((1 - a) / (b + 1))` and `a ↦ sincInv (1 / (a + 1))`. -/
lemma hasDerivAt_T1_one {a : ℝ} (ha : 0 < a) :
    let T1 := sincInv (1 / (a + 1))
    HasDerivAt (fun s => sincInv (1 / (s + 1))) (Real.sin T1 ^ 2 / (Real.sin T1 - T1 * Real.cos T1)) a := by
  have hr0 : 0 < 1 / (a + 1) := div_pos (by norm_num) (by linarith)
  have hr1 : 1 / (a + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
  set T1 := sincInv (1 / (a + 1))
  have hTm := sincInv_mem hr0 hr1
  have hsin0 : Real.sin T1 ≠ 0 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi hTm.1 hTm.2)
  have hPhi_d : HasDerivAt (Phi 0) ((Real.sin T1 - T1 * Real.cos T1) / Real.sin T1 ^ 2) T1 := by
    simpa only [Nat.cast_zero, zero_mul, zero_add] using (hasDerivAt_Phi_Psi_relation 0 hTm.1 hTm.2).1
  have hPhi'_pos : 0 < (Real.sin T1 - T1 * Real.cos T1) / Real.sin T1 ^ 2 :=
    div_pos (sin_sub_T_cos_pos hTm.1 (le_of_lt hTm.2)) (sq_pos_of_pos (Real.sin_pos_of_pos_of_lt_pi hTm.1 hTm.2))
  let g : ℝ → ℝ := fun s => sincInv (1 / (s + 1))
  have hfg : ∀ s > 0, Phi 0 (g s) = s := fun s hs => by
    have h := (V0_eq_Psi0 (by norm_num : (0 : ℝ) < 1) hs).2
    simpa [g] using h.symm
  have hg_cont : ContinuousAt g a := by
    rw [Metric.continuousAt_iff]
    intro ε hε
    set ε' := min (ε / 2) (min (T1 / 2) ((Real.pi - T1) / 2))
    have hε'0 : 0 < ε' := lt_min (by linarith) (lt_min (by linarith [hTm.1]) (by linarith [hTm.2]))
    have hlo_m : T1 - ε' ∈ Set.Ioo 0 Real.pi :=
      ⟨by linarith [min_le_left (T1 / 2) ((Real.pi - T1) / 2), min_le_right (ε / 2) (min (T1 / 2) ((Real.pi - T1) / 2))],
       by linarith [hTm.2]⟩
    have hhi_m : T1 + ε' ∈ Set.Ioo 0 Real.pi :=
      ⟨by linarith [hTm.1],
       by linarith [min_le_right (T1 / 2) ((Real.pi - T1) / 2), min_le_right (ε / 2) (min (T1 / 2) ((Real.pi - T1) / 2))]⟩
    have hflo : Phi 0 (T1 - ε') < a := by
      rw [← hfg a ha]; exact Phi_strictMonoOn_zero hlo_m hTm (by linarith)
    have hfhi : a < Phi 0 (T1 + ε') := by
      rw [← hfg a ha]; exact Phi_strictMonoOn_zero hTm hhi_m (by linarith)
    set δ := min (a / 2) (min (a - Phi 0 (T1 - ε')) (Phi 0 (T1 + ε') - a))
    have hδ0 : 0 < δ := lt_min (by linarith) (lt_min (by linarith) (by linarith))
    refine ⟨δ, hδ0, fun s hs => ?_⟩
    rw [Real.dist_eq, abs_lt] at hs
    have hs0 : 0 < s := by linarith [min_le_left (a / 2) (min (a - Phi 0 (T1 - ε')) (Phi 0 (T1 + ε') - a))]
    have hslo : Phi 0 (T1 - ε') < s := by
      linarith [min_le_left (a - Phi 0 (T1 - ε')) (Phi 0 (T1 + ε') - a),
                min_le_right (a / 2) (min (a - Phi 0 (T1 - ε')) (Phi 0 (T1 + ε') - a))]
    have hshi : s < Phi 0 (T1 + ε') := by
      linarith [min_le_right (a - Phi 0 (T1 - ε')) (Phi 0 (T1 + ε') - a),
                min_le_right (a / 2) (min (a - Phi 0 (T1 - ε')) (Phi 0 (T1 + ε') - a))]
    have hgm : g s ∈ Set.Ioo 0 Real.pi := by
      have hrs0 : 0 < (1 : ℝ) / (s + 1) := div_pos (by norm_num) (by linarith)
      have hrs1 : (1 : ℝ) / (s + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
      exact sincInv_mem hrs0 hrs1
    have h1 : T1 - ε' < g s := by
      by_contra hle; push Not at hle
      have heq := hfg s hs0
      rcases eq_or_lt_of_le hle with hEq | hlt'
      · rw [hEq] at heq; linarith
      · linarith [Phi_strictMonoOn_zero hgm hlo_m hlt']
    have h2 : g s < T1 + ε' := by
      by_contra hle; push Not at hle
      have heq := hfg s hs0
      rcases eq_or_lt_of_le hle with hEq | hlt'
      · rw [← hEq] at heq; linarith
      · linarith [Phi_strictMonoOn_zero hhi_m hgm hlt']
    rw [show g a = T1 from rfl, Real.dist_eq, abs_lt]
    exact ⟨by linarith [min_le_left (ε / 2) (min (T1 / 2) ((Real.pi - T1) / 2))],
           by linarith [min_le_left (ε / 2) (min (T1 / 2) ((Real.pi - T1) / 2))]⟩
  have hinv_ev : ∀ᶠ s in 𝓝 a, Phi 0 (g s) = s := by
    filter_upwards [Ioi_mem_nhds ha] with s hs; exact hfg s hs
  have hg_d := HasDerivAt.of_local_left_inverse hg_cont hPhi_d (ne_of_gt hPhi'_pos) hinv_ev
  convert hg_d using 1
  rw [inv_div]

lemma hasDerivAt_T2_one {b a : ℝ} (hb : 0 < b) (ha0 : 0 < a) (ha1 : a < 1) :
    let T2 := sincInv ((1 - a) / (b + 1))
    HasDerivAt (fun s => sincInv ((1 - s) / (b + 1)))
      (T2 ^ 2 / ((b + 1) * (Real.sin T2 - T2 * Real.cos T2))) a := by
  have hr0 : 0 < (1 - a) / (b + 1) := div_pos (by linarith) (by linarith)
  have hr1 : (1 - a) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
  set T2 := sincInv ((1 - a) / (b + 1))
  have hTm := sincInv_mem hr0 hr1
  have hT0 : T2 ≠ 0 := ne_of_gt hTm.1
  let f : ℝ → ℝ := fun t => 1 - (b + 1) * sinc t
  let g : ℝ → ℝ := fun s => sincInv ((1 - s) / (b + 1))
  have hf_d : HasDerivAt f ((b + 1) * (Real.sin T2 - T2 * Real.cos T2) / T2 ^ 2) T2 := by
    dsimp only [f]
    convert (hasDerivAt_const T2 (1 : ℝ)).sub ((hasDerivAt_sinc hT0).const_mul (b + 1)) using 1; ring
  have hf'_pos : 0 < (b + 1) * (Real.sin T2 - T2 * Real.cos T2) / T2 ^ 2 :=
    div_pos (mul_pos (by linarith) (sin_sub_T_cos_pos hTm.1 (le_of_lt hTm.2))) (sq_pos_of_pos hTm.1)
  have hfg : ∀ s ∈ Set.Ioo (0 : ℝ) 1, f (g s) = s := by
    intro s hs; dsimp only [f, g]
    have hrs0 : 0 < (1 - s) / (b + 1) := div_pos (by linarith [hs.2]) (by linarith)
    have hrs1 : (1 - s) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith [hs.1])
    rw [sinc_sincInv hrs0 hrs1]
    field_simp [show b + 1 ≠ 0 by linarith]; ring
  have hg_cont : ContinuousAt g a := by
    rw [Metric.continuousAt_iff]
    intro ε hε
    set ε' := min (ε / 2) (min (T2 / 2) ((Real.pi - T2) / 2))
    have hε'0 : 0 < ε' := lt_min (by linarith) (lt_min (by linarith [hTm.1]) (by linarith [hTm.2]))
    have hlo_m : T2 - ε' ∈ Set.Ioo 0 Real.pi :=
      ⟨by linarith [min_le_left (T2 / 2) ((Real.pi - T2) / 2), min_le_right (ε / 2) (min (T2 / 2) ((Real.pi - T2) / 2))],
       by linarith [hTm.2]⟩
    have hhi_m : T2 + ε' ∈ Set.Ioo 0 Real.pi :=
      ⟨by linarith [hTm.1],
       by linarith [min_le_right (T2 / 2) ((Real.pi - T2) / 2), min_le_right (ε / 2) (min (T2 / 2) ((Real.pi - T2) / 2))]⟩
    have hflo : f (T2 - ε') < a := by
      rw [← hfg a ⟨ha0, ha1⟩]; dsimp only [f]
      nlinarith [sinc_strictAntiOn ⟨hlo_m.1, le_of_lt hlo_m.2⟩ ⟨hTm.1, le_of_lt hTm.2⟩ (by linarith)]
    have hfhi : a < f (T2 + ε') := by
      rw [← hfg a ⟨ha0, ha1⟩]; dsimp only [f]
      nlinarith [sinc_strictAntiOn ⟨hTm.1, le_of_lt hTm.2⟩ ⟨hhi_m.1, le_of_lt hhi_m.2⟩ (by linarith)]
    set δ := min (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))
    have hδ0 : 0 < δ := lt_min (lt_min (by linarith) (by linarith)) (lt_min (by linarith) (by linarith))
    refine ⟨δ, hδ0, fun s hs => ?_⟩
    rw [Real.dist_eq, abs_lt] at hs
    have hs0 : 0 < s := by
      linarith [min_le_left (a / 2) ((1 - a) / 2),
                min_le_left (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))]
    have hs1 : s < 1 := by
      linarith [min_le_right (a / 2) ((1 - a) / 2),
                min_le_left (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))]
    have hslo : f (T2 - ε') < s := by
      linarith [min_le_left (a - f (T2 - ε')) (f (T2 + ε') - a),
                min_le_right (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))]
    have hshi : s < f (T2 + ε') := by
      linarith [min_le_right (a - f (T2 - ε')) (f (T2 + ε') - a),
                min_le_right (min (a / 2) ((1 - a) / 2)) (min (a - f (T2 - ε')) (f (T2 + ε') - a))]
    have hgm : g s ∈ Set.Ioo 0 Real.pi := by
      have hrs0 : 0 < (1 - s) / (b + 1) := div_pos (by linarith) (by linarith)
      have hrs1 : (1 - s) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
      exact sincInv_mem hrs0 hrs1
    have h1 : T2 - ε' < g s := by
      by_contra hle; push Not at hle
      have heq := hfg s ⟨hs0, hs1⟩
      rcases eq_or_lt_of_le hle with hEq | hlt'
      · rw [hEq] at heq; linarith
      · have := sinc_strictAntiOn ⟨hgm.1, le_of_lt hgm.2⟩ ⟨hlo_m.1, le_of_lt hlo_m.2⟩ hlt'
        dsimp only [f] at hslo heq; nlinarith
    have h2 : g s < T2 + ε' := by
      by_contra hle; push Not at hle
      have heq := hfg s ⟨hs0, hs1⟩
      rcases eq_or_lt_of_le hle with hEq | hlt'
      · rw [← hEq] at heq; linarith
      · have := sinc_strictAntiOn ⟨hhi_m.1, le_of_lt hhi_m.2⟩ ⟨hgm.1, le_of_lt hgm.2⟩ hlt'
        dsimp only [f] at hshi heq; nlinarith
    rw [show g a = T2 from rfl, Real.dist_eq, abs_lt]
    exact ⟨by linarith [min_le_left (ε / 2) (min (T2 / 2) ((Real.pi - T2) / 2))],
           by linarith [min_le_left (ε / 2) (min (T2 / 2) ((Real.pi - T2) / 2))]⟩
  have hinv_ev : ∀ᶠ s in 𝓝 a, f (g s) = s := by
    filter_upwards [Ioo_mem_nhds ha0 ha1] with s hs; exact hfg s hs
  have hg_d := HasDerivAt.of_local_left_inverse hg_cont hf_d (ne_of_gt hf'_pos) hinv_ev
  convert hg_d using 1
  rw [inv_div]

/-- Exact continuity of `s ↦ C_half_star (-s) b 1` on `[0, 1]` for any `b > 0`. -/
lemma continuousOn_C_half_star_neg {b : ℝ} (hb : 0 < b) :
    ContinuousOn (fun s => C_half_star (-s) b 1) (Set.Icc 0 1) := by
  intro s hs
  rcases eq_or_lt_of_le hs.1 with rfl | hs0
  · -- Right continuity at `s = 0` (`T2(s) → T2(0) ∈ (0, π)`)
    have hr0 : 0 < 1 / (b + 1) := div_pos (by norm_num) (by linarith)
    have hr1 : 1 / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    set T0 := sincInv (1 / (b + 1))
    have hTm := sincInv_mem hr0 hr1
    -- `C_half_star (-s) b 1 = 2 (b+1)² (T2(s) - sin T2(s) cos T2(s)) / T2(s)²` on `(-b, 1)`!
    have hfg : ∀ x ∈ Set.Ioo (-b) 1, 1 - (b + 1) * sinc (sincInv ((1 - x) / (b + 1))) = x := by
      intro x hx
      have hrx0 : 0 < (1 - x) / (b + 1) := div_pos (by linarith [hx.2]) (by linarith)
      have hrx1 : (1 - x) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith [hx.1])
      rw [sinc_sincInv hrx0 hrx1]
      field_simp [show b + 1 ≠ 0 by linarith]; ring
    have hg_cont : ContinuousAt (fun x => sincInv ((1 - x) / (b + 1))) 0 := by
      rw [Metric.continuousAt_iff]
      intro ε hε
      set ε' := min (ε / 2) (min (T0 / 2) ((Real.pi - T0) / 2))
      have hε'0 : 0 < ε' := lt_min (by linarith) (lt_min (by linarith [hTm.1]) (by linarith [hTm.2]))
      have hlo_m : T0 - ε' ∈ Set.Ioo 0 Real.pi :=
        ⟨by linarith [min_le_left (T0 / 2) ((Real.pi - T0) / 2), min_le_right (ε / 2) (min (T0 / 2) ((Real.pi - T0) / 2))],
         by linarith [hTm.2]⟩
      have hhi_m : T0 + ε' ∈ Set.Ioo 0 Real.pi :=
        ⟨by linarith [hTm.1],
         by linarith [min_le_right (T0 / 2) ((Real.pi - T0) / 2), min_le_right (ε / 2) (min (T0 / 2) ((Real.pi - T0) / 2))]⟩
      have h0eq : 1 - (b + 1) * sinc T0 = 0 := by
        have h := hfg 0 ⟨by linarith, by norm_num⟩
        simpa only [sub_zero] using h
      have hflo : 1 - (b + 1) * sinc (T0 - ε') < 0 := by
        nlinarith [sinc_strictAntiOn ⟨hlo_m.1, le_of_lt hlo_m.2⟩ ⟨hTm.1, le_of_lt hTm.2⟩ (by linarith), h0eq]
      have hfhi : 0 < 1 - (b + 1) * sinc (T0 + ε') := by
        nlinarith [sinc_strictAntiOn ⟨hTm.1, le_of_lt hTm.2⟩ ⟨hhi_m.1, le_of_lt hhi_m.2⟩ (by linarith), h0eq]
      set δ := min (min (b / 2) (1 / 2)) (min (-(1 - (b + 1) * sinc (T0 - ε'))) (1 - (b + 1) * sinc (T0 + ε')))
      have hδ0 : 0 < δ := lt_min (lt_min (by linarith) (by norm_num)) (lt_min (by linarith) (by linarith))
      refine ⟨δ, hδ0, fun x hx => ?_⟩
      rw [Real.dist_eq, sub_zero, abs_lt] at hx
      have hx_lo : -b < x := by
        linarith [min_le_left (b / 2) (1 / 2),
                  min_le_left (min (b / 2) (1 / 2)) (min (-(1 - (b + 1) * sinc (T0 - ε'))) (1 - (b + 1) * sinc (T0 + ε')))]
      have hx_hi : x < 1 := by
        linarith [min_le_right (b / 2) (1 / 2),
                  min_le_left (min (b / 2) (1 / 2)) (min (-(1 - (b + 1) * sinc (T0 - ε'))) (1 - (b + 1) * sinc (T0 + ε')))]
      have hx_f1 : 1 - (b + 1) * sinc (T0 - ε') < x := by
        linarith [min_le_left (-(1 - (b + 1) * sinc (T0 - ε'))) (1 - (b + 1) * sinc (T0 + ε')),
                  min_le_right (min (b / 2) (1 / 2)) (min (-(1 - (b + 1) * sinc (T0 - ε'))) (1 - (b + 1) * sinc (T0 + ε')))]
      have hx_f2 : x < 1 - (b + 1) * sinc (T0 + ε') := by
        linarith [min_le_right (-(1 - (b + 1) * sinc (T0 - ε'))) (1 - (b + 1) * sinc (T0 + ε')),
                  min_le_right (min (b / 2) (1 / 2)) (min (-(1 - (b + 1) * sinc (T0 - ε'))) (1 - (b + 1) * sinc (T0 + ε')))]
      have hrx0 : 0 < (1 - x) / (b + 1) := div_pos (by linarith) (by linarith)
      have hrx1 : (1 - x) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
      have hgm := sincInv_mem hrx0 hrx1
      have heq := hfg x ⟨hx_lo, hx_hi⟩
      have h1 : T0 - ε' < sincInv ((1 - x) / (b + 1)) := by
        by_contra hle; push Not at hle
        rcases eq_or_lt_of_le hle with hEq | hlt'
        · rw [hEq] at heq; linarith
        · nlinarith [sinc_strictAntiOn ⟨hgm.1, le_of_lt hgm.2⟩ ⟨hlo_m.1, le_of_lt hlo_m.2⟩ hlt']
      have h2 : sincInv ((1 - x) / (b + 1)) < T0 + ε' := by
        by_contra hle; push Not at hle
        rcases eq_or_lt_of_le hle with hEq | hlt'
        · rw [← hEq] at heq; linarith
        · nlinarith [sinc_strictAntiOn ⟨hhi_m.1, le_of_lt hhi_m.2⟩ ⟨hgm.1, le_of_lt hgm.2⟩ hlt']
      rw [sub_zero, Real.dist_eq, abs_lt]
      exact ⟨by linarith [min_le_left (ε / 2) (min (T0 / 2) ((Real.pi - T0) / 2))],
             by linarith [min_le_left (ε / 2) (min (T0 / 2) ((Real.pi - T0) / 2))]⟩
    let F0 : ℝ → ℝ := fun t => 2 * (b + 1) ^ 2 * (t - Real.sin t * Real.cos t) / t ^ 2
    let G0 : ℝ → ℝ := fun x => sincInv ((1 - x) / (b + 1))
    have hF_cont : ContinuousAt F0 T0 :=
      (continuousAt_const.mul (continuousAt_id.sub (Real.continuous_sin.continuousAt.mul Real.continuous_cos.continuousAt))).div
        (continuousAt_id.pow 2) (pow_ne_zero 2 (ne_of_gt hTm.1))
    have hcomp : ContinuousAt (fun x => F0 (G0 x)) 0 := by
      have h0' : G0 0 = T0 := by simp [G0, T0]
      have hF_cont' : ContinuousAt F0 (G0 0) := by rwa [h0']
      have hG_cont : ContinuousAt G0 0 := hg_cont
      exact hF_cont'.comp hG_cont
    refine (hcomp.congr ?_).continuousWithinAt
    filter_upwards [Ioo_mem_nhds (by linarith : -b < (0 : ℝ)) (by norm_num : (0 : ℝ) < 1)] with x hx
    have h1 := C_half_star_regime1_alt (by linarith [hx.2] : 0 < -x + 1) (by linarith [hx.1] : -x < b)
    rw [h1]; dsimp only [F0, G0]; simp only [show -x + 1 = 1 - x by ring]
  · rcases eq_or_lt_of_le hs.2 with rfl | hs1
    · -- Left continuity at `s = 1` (`T2(s) → π⁻`, `C_half_star (-s) b 1 → (2/π)(b+1)²`)
      have hval1 : C_half_star (-1) b 1 = (2 / Real.pi) * (b + 1) ^ 2 := by
        unfold C_half_star; simp only [show ¬(0 < (-1 : ℝ) + 1) by norm_num, ↓reduceIte]; ring
      have hT_tend : Tendsto (fun x => sincInv ((1 - x) / (b + 1))) (nhdsWithin 1 (Set.Iio 1)) (nhds Real.pi) := by
        rw [Metric.tendsto_nhds]
        intro ε hε
        set δ := min (ε / 2) (Real.pi / 2)
        have hδ0 : 0 < δ := lt_min (by linarith) (by linarith [Real.pi_pos])
        have hdm : Real.pi - δ ∈ Set.Ioo 0 Real.pi := ⟨by linarith [min_le_right (ε / 2) (Real.pi / 2)], by linarith⟩
        set r0 := sinc (Real.pi - δ)
        have hr0_pos : 0 < r0 := sinc_pos hdm.1 hdm.2
        have hr0_lt1 : r0 < 1 := sinc_lt_one hdm.1
        set η := min 1 ((b + 1) * r0)
        have hη0 : 0 < η := lt_min (by norm_num) (mul_pos (by linarith) hr0_pos)
        have hev : ∀ᶠ x in nhdsWithin (1 : ℝ) (Set.Iio 1), dist x 1 < η :=
          eventually_nhdsWithin_of_eventually_nhds (Metric.eventually_nhds_iff.mpr ⟨η, hη0, fun _ h => h⟩)
        filter_upwards [hev, self_mem_nhdsWithin] with x hx_d hx_lt
        have hx1 : x < 1 := hx_lt
        rw [Real.dist_eq, abs_of_neg (by linarith)] at hx_d
        have h1mx_lt : 1 - x < (b + 1) * r0 := lt_of_lt_of_le (by linarith) (min_le_right _ _)
        have hrat_pos : 0 < (1 - x) / (b + 1) := div_pos (by linarith) (by linarith)
        have hrat_lt : (1 - x) / (b + 1) < r0 := (div_lt_iff₀ (by linarith)).mpr (by linarith)
        have hrat_lt1 : (1 - x) / (b + 1) < 1 := lt_trans hrat_lt hr0_lt1
        have hTm := sincInv_mem hrat_pos hrat_lt1
        have hgt : Real.pi - δ < sincInv ((1 - x) / (b + 1)) := by
          have h1 := sincInv_strictAntiOn ⟨hrat_pos, hrat_lt1⟩ ⟨hr0_pos, hr0_lt1⟩ hrat_lt
          rwa [sincInv_sinc hdm.1 hdm.2] at h1
        rw [Real.dist_eq, abs_lt]
        exact ⟨by linarith [min_le_left (ε / 2) (Real.pi / 2)], by linarith [hTm.2]⟩
      have hF_tend : Tendsto (fun t => 2 * (b + 1) ^ 2 * (t - Real.sin t * Real.cos t) / t ^ 2)
          (nhds Real.pi) (nhds ((2 / Real.pi) * (b + 1) ^ 2)) := by
        have hc : ContinuousAt (fun t => 2 * (b + 1) ^ 2 * (t - Real.sin t * Real.cos t) / t ^ 2) Real.pi :=
          (continuousAt_const.mul (continuousAt_id.sub (Real.continuous_sin.continuousAt.mul Real.continuous_cos.continuousAt))).div
            (continuousAt_id.pow 2) (pow_ne_zero 2 (ne_of_gt Real.pi_pos))
        convert hc.tendsto using 1
        rw [Real.sin_pi, zero_mul, sub_zero]
        field_simp [ne_of_gt Real.pi_pos]
      have hleft : Tendsto (fun x => C_half_star (-x) b 1) (nhdsWithin 1 (Set.Iio 1)) (nhds (C_half_star (-1) b 1)) := by
        rw [hval1]
        refine (hF_tend.comp hT_tend).congr' ?_
        have hev0 : ∀ᶠ x in nhdsWithin (1 : ℝ) (Set.Iio 1), 0 < x :=
          eventually_nhdsWithin_of_eventually_nhds (Ioi_mem_nhds (by norm_num : (0 : ℝ) < 1))
        filter_upwards [hev0, self_mem_nhdsWithin] with x hx0 hx1
        have hx1' : x < 1 := Set.mem_Iio.mp hx1
        have h1 := C_half_star_regime1_alt (by linarith : 0 < -x + 1) (by linarith : -x < b)
        rw [h1]; simp only [show -x + 1 = 1 - x by ring, Function.comp_def]
      rw [ContinuousWithinAt, Metric.tendsto_nhdsWithin_nhds]
      intro ε hε
      rw [Metric.tendsto_nhdsWithin_nhds] at hleft
      obtain ⟨δ, hδ0, hδ⟩ := hleft ε hε
      refine ⟨δ, hδ0, fun x hx hd => ?_⟩
      rcases eq_or_lt_of_le hx.2 with rfl | hlt
      · simpa using hε
      · exact hδ hlt hd
    · exact (hasDerivAt_C_half_star_neg hb hs0 hs1).continuousAt.continuousWithinAt

/-- **Case 1 Helper A (`cos T / T ≥ -17 / 50` on `(0, π]`):** -/
lemma cos_div_ge_neg_17_50 {T : ℝ} (hT0 : 0 < T) (hTpi : T ≤ Real.pi) :
    -(17 / 50 : ℝ) ≤ Real.cos T / T := by
  rcases le_or_gt T (Real.pi / 2) with hle | hgt
  · have hcos : 0 ≤ Real.cos T := Real.cos_nonneg_of_mem_Icc ⟨by linarith [Real.pi_pos], hle⟩
    have hnn : 0 ≤ Real.cos T / T := div_nonneg hcos (le_of_lt hT0)
    linarith
  · rw [le_div_iff₀ hT0]
    suffices hq : 0 ≤ Real.cos T + (17 / 50) * T by linarith
    let q : ℝ → ℝ := fun t => Real.cos t + (17 / 50) * t
    let q' : ℝ → ℝ := fun t => 17 / 50 - Real.sin t
    have hq_d : ∀ t, HasDerivAt q (q' t) t := fun t => by
      dsimp only [q, q']
      convert (Real.hasDerivAt_cos t).add ((hasDerivAt_id' t).const_mul (17 / 50)) using 1; ring
    set Tstar := Real.pi - Real.arcsin (17 / 50)
    have harc_pos : 0 < Real.arcsin (17 / 50) := Real.arcsin_pos.mpr (by norm_num)
    have harc_lt : Real.arcsin (17 / 50) < Real.pi / 2 := Real.arcsin_lt_pi_div_two.mpr (by norm_num)
    have hTstar_mem : Real.pi / 2 < Tstar ∧ Tstar < Real.pi := ⟨by linarith, by linarith⟩
    have hsin_star : Real.sin Tstar = 17 / 50 := by
      dsimp only [Tstar]; rw [Real.sin_pi_sub, Real.sin_arcsin (by norm_num) (by norm_num)]
    have hq_star_pos : 0 < q Tstar := by
      dsimp only [q]
      have hcos_star : Real.cos Tstar = -Real.sqrt (1 - (17 / 50 : ℝ) ^ 2) := by
        dsimp only [Tstar]; rw [Real.cos_pi_sub, Real.cos_arcsin]
      have hsqrt_lt : Real.sqrt (1 - (17 / 50 : ℝ) ^ 2) < 4703 / 5000 := by
        rw [Real.sqrt_lt' (by norm_num)]; norm_num
      have harc_lt35 : Real.arcsin (17 / 50) < 35 / 100 := by
        have hsin35 : (17 / 50 : ℝ) < Real.sin (35 / 100) := by
          have hs := (sin_taylor_bounds (by norm_num : (0 : ℝ) ≤ 35 / 100) (by norm_num)).1
          norm_num at hs; linarith
        have h1 : Real.arcsin (17 / 50) < Real.arcsin (Real.sin (35 / 100)) :=
          Real.arcsin_lt_arcsin (by norm_num) hsin35 (Real.sin_le_one _)
        rwa [Real.arcsin_sin (by linarith [Real.pi_pos]) (by linarith [Real.pi_gt_three])] at h1
      have hpi_lo : (3.1415 : ℝ) < Real.pi := Real.pi_gt_d4
      dsimp only [Tstar] at hcos_star ⊢
      rw [hcos_star]; linarith
    suffices hge : q Tstar ≤ q T by dsimp only [q] at hge hq_star_pos; linarith
    rcases lt_trichotomy T Tstar with hlt | rfl | hgt'
    · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope q q' hlt
        (fun s _ => (hq_d s).continuousAt.continuousWithinAt) (fun s _ => hq_d s)
      have hsin_gt : 17 / 50 < Real.sin c := by
        rw [← hsin_star]
        have h1 := Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith [Real.pi_pos, hTstar_mem.2])
          (by linarith [hgt, hc.1]) (by linarith [hc.2] : Real.pi - Tstar < Real.pi - c)
        rw [Real.sin_pi_sub Tstar, Real.sin_pi_sub c] at h1
        exact h1
      have hneg : q' c < 0 := by dsimp only [q']; linarith
      rw [eq_div_iff (by linarith)] at hmv; nlinarith
    · exact le_refl _
    · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope q q' hgt'
        (fun s _ => (hq_d s).continuousAt.continuousWithinAt) (fun s _ => hq_d s)
      have hsin_lt : Real.sin c < 17 / 50 := by
        rw [← hsin_star]
        have h1 := Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith [Real.pi_pos, hc.2, hTpi])
          (by linarith [hTstar_mem.1]) (by linarith [hc.1] : Real.pi - c < Real.pi - Tstar)
        rw [Real.sin_pi_sub c, Real.sin_pi_sub Tstar] at h1
        exact h1
      have hpos : 0 < q' c := by dsimp only [q']; linarith
      rw [eq_div_iff (by linarith)] at hmv; nlinarith

/-- **Case 1 Helper B (`4.88 * a ≤ V0 1 a` for ALL `a ∈ (0, 1]`):**
Uses the exact identity `w(T) = T - 2 sin T + sin T cos T < 0` on `(0, T_stick]`
(since `w'(T) = 2 cos T (cos T - 1)` and `w(T_stick) = sin T_stick cos T_stick < 0`)! -/
lemma V0_one_ge_linear_on_unit {a : ℝ} (ha0 : 0 < a) (ha1 : a ≤ 1) :
    (488 / 100 : ℝ) * a ≤ V0 1 a := by
  have hPsi_lb : (488 / 100 : ℝ) < V0 1 1 := by
    have h1 := (V0_eq_Psi0 (by norm_num : (0 : ℝ) < 1) (by norm_num : (0 : ℝ) < 1)).1
    have hrat : (1 : ℝ) / (1 + 1) = 1 / 2 := by norm_num
    rw [hrat, one_pow, one_mul] at h1
    change V0 1 1 = Psi 0 T_stick at h1
    rw [h1]; unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
    have hTs := T_stick_bounds
    have hsin_eq : Real.sin T_stick = T_stick / 2 := by
      have := sinc_T_stick; unfold sinc at this
      field_simp [ne_of_gt T_stick_mem.1] at this ⊢; linarith
    have hsin_pos : 0 < Real.sin T_stick := Real.sin_pos_of_pos_of_lt_pi T_stick_mem.1 T_stick_mem.2
    have hcos_ub : Real.cos T_stick < -(318 / 1000 : ℝ) := by
      set z := T_stick - Real.pi / 2
      have hz_lo : (0.3242 : ℝ) < z := by dsimp only [z]; linarith [Real.pi_lt_d4]
      have hz_hi : z < (0.326 : ℝ) := by dsimp only [z]; linarith [Real.pi_gt_d4]
      have hcos_eq : Real.cos T_stick = -Real.sin z := by
        have : T_stick = z + Real.pi / 2 := by dsimp only [z]; ring
        rw [this, Real.cos_add_pi_div_two]
      rw [hcos_eq]
      have hs := (sin_taylor_bounds (by linarith : 0 ≤ z) (by linarith : z ≤ 2)).1
      have hz2 : z ^ 2 < 0.107 := by nlinarith only [hz_lo, hz_hi]
      have hz3 : z ^ 3 < 0.035 := by nlinarith only [hz_lo, hz_hi, hz2]
      linarith
    rw [lt_div_iff₀ (sq_pos_of_pos hsin_pos), hsin_eq]; nlinarith
  -- Prove `V0 1 1 ≤ V0 1 a / a`, i.e., `s ↦ V0 1 s / s` is strictly decreasing on `(0, 1]`!
  suffices hmono : V0 1 1 ≤ V0 1 a / a by
    rw [le_div_iff₀ ha0] at hmono; nlinarith
  rcases eq_or_lt_of_le ha1 with rfl | halt
  · simp
  · let r : ℝ → ℝ := fun s => V0 1 s / s
    let r' : ℝ → ℝ := fun s => (s * (4 / Real.sin (sincInv (1 / (s + 1)))) - V0 1 s) / s ^ 2
    have hr_d : ∀ s > 0, HasDerivAt r (r' s) s := fun s hs => by
      dsimp only [r, r']
      have h1 := hasDerivAt_V0 (by norm_num : (0 : ℝ) < 1) hs
      convert h1.div (hasDerivAt_id' s) (ne_of_gt hs) using 1; ring
    have hw_neg : ∀ T ∈ Set.Ioo 0 T_stick, T - 2 * Real.sin T + Real.sin T * Real.cos T < 0 := by
      let w : ℝ → ℝ := fun t => t - 2 * Real.sin t + Real.sin t * Real.cos t
      let w' : ℝ → ℝ := fun t => 2 * Real.cos t * (Real.cos t - 1)
      have hw_d : ∀ t, HasDerivAt w (w' t) t := fun t => by
        dsimp only [w, w']
        have h1 := (hasDerivAt_id' t).sub ((Real.hasDerivAt_sin t).const_mul 2)
        have h2 := (Real.hasDerivAt_sin t).mul (Real.hasDerivAt_cos t)
        convert h1.add h2 using 1
        have hcs := Real.sin_sq_add_cos_sq t; nlinarith
      have hw0 : w 0 = 0 := by simp [w]
      have hw_stick : w T_stick < 0 := by
        dsimp only [w]
        have hsin_eq : 2 * Real.sin T_stick = T_stick := by
          have := sinc_T_stick; unfold sinc at this
          field_simp [ne_of_gt T_stick_mem.1] at this ⊢; linarith
        have hsin_pos : 0 < Real.sin T_stick := Real.sin_pos_of_pos_of_lt_pi T_stick_mem.1 T_stick_mem.2
        have hcos_neg : Real.cos T_stick < 0 := Real.cos_neg_of_pi_div_two_lt_of_lt pi_div_two_lt_T_stick
          (by linarith [T_stick_mem.2, Real.pi_pos])
        nlinarith
      intro T hT
      rcases le_or_gt T (Real.pi / 2) with hle | hgt
      · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope w w' hT.1
          (fun s _ => (hw_d s).continuousAt.continuousWithinAt) (fun s _ => hw_d s)
        have hc_cos : 0 < Real.cos c := Real.cos_pos_of_mem_Ioo ⟨by linarith [hc.1, Real.pi_pos], lt_of_lt_of_le hc.2 hle⟩
        have hc_lt1 : Real.cos c < 1 := by
          have h1 := Real.cos_sq_add_sin_sq c
          have h2 : 0 < Real.sin c ^ 2 := sq_pos_of_pos (Real.sin_pos_of_pos_of_lt_pi hc.1 (by linarith [hc.2, hle, Real.pi_pos]))
          nlinarith
        have hneg : w' c < 0 := by dsimp only [w']; nlinarith
        rw [hw0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hT.1)] at hmv; nlinarith [hT.1]
      · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope w w' hT.2
          (fun s _ => (hw_d s).continuousAt.continuousWithinAt) (fun s _ => hw_d s)
        have hc_cos : Real.cos c < 0 := Real.cos_neg_of_pi_div_two_lt_of_lt (lt_trans hgt hc.1)
          (by linarith [hc.2, T_stick_mem.2, Real.pi_pos])
        have hpos : 0 < w' c := by dsimp only [w']; nlinarith
        rw [eq_div_iff (by linarith [hT.2])] at hmv; nlinarith [hT.2]
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope r r' halt
      (fun s hs => (hr_d s (lt_of_lt_of_le ha0 hs.1)).continuousAt.continuousWithinAt)
      (fun s hs => hr_d s (lt_trans ha0 hs.1))
    have hc0 : 0 < c := lt_trans ha0 hc.1
    set Tc := sincInv (1 / (c + 1))
    have hrc0 : 0 < (1 : ℝ) / (c + 1) := div_pos (by norm_num) (by linarith)
    have hrc1 : (1 : ℝ) / (c + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    have hTcm := sincInv_mem hrc0 hrc1
    have hTc_lt : Tc < T_stick := by
      have hrat : (1 / 2 : ℝ) < 1 / (c + 1) := by rw [div_lt_div_iff₀ (by norm_num) (by linarith)]; linarith [hc.2]
      exact sincInv_strictAntiOn ⟨by norm_num, by norm_num⟩
        ⟨div_pos (by norm_num) (by linarith), (div_lt_one (by linarith)).mpr (by linarith)⟩ hrat
    have hV0c := V0_eq_Psi0 (by norm_num : (0 : ℝ) < 1) hc0
    have hnum_neg : c * (4 / Real.sin Tc) - V0 1 c < 0 := by
      have hV1 : V0 1 c = Psi 0 Tc := by simpa [Tc] using hV0c.1
      have hV2 : c = Phi 0 Tc := by simpa [Tc] using hV0c.2
      rw [hV1]
      conv_lhs => arg 1; arg 1; rw [hV2]
      unfold Psi Phi; simp only [Nat.cast_zero, zero_mul, mul_zero, zero_add]
      have hsin_pos : 0 < Real.sin Tc := Real.sin_pos_of_pos_of_lt_pi hTcm.1 hTcm.2
      have hid : (Tc / Real.sin Tc - 1) * (4 / Real.sin Tc) - 2 * (Tc - Real.sin Tc * Real.cos Tc) / Real.sin Tc ^ 2 =
          2 * (Tc - 2 * Real.sin Tc + Real.sin Tc * Real.cos Tc) / Real.sin Tc ^ 2 := by
        field_simp [ne_of_gt hsin_pos]; ring
      rw [hid]
      exact div_neg_of_neg_of_pos (by linarith [hw_neg Tc ⟨hTcm.1, hTc_lt⟩]) (sq_pos_of_pos hsin_pos)
    have hr'_neg : r' c < 0 := div_neg_of_neg_of_pos hnum_neg (sq_pos_of_pos hc0)
    rw [eq_div_iff (by linarith)] at hmv; dsimp only [r] at hmv; nlinarith

/-- Helper trig enclosures at `T = 2.51` and `T = 1.15` for Case 2 (`b ≥ 5/2`). -/
private lemma trig_at_251 :
    (0.5903 : ℝ) < Real.sin (251 / 100) ∧
    Real.cos (251 / 100) < -(0.8010 : ℝ) ∧
    (0.2351 : ℝ) < sinc (251 / 100) := by
  have hpi_lo : (3.1415 : ℝ) < Real.pi := Real.pi_gt_d4
  have hpi_hi : Real.pi < (3.1416 : ℝ) := Real.pi_lt_d4
  set z := (251 / 100 : ℝ) - Real.pi / 2
  have hz_lo : (0.9392 : ℝ) < z := by dsimp only [z]; linarith
  have hz_hi : z < (0.93925 : ℝ) := by dsimp only [z]; linarith
  have hsin_eq : Real.sin (251 / 100 : ℝ) = Real.cos z := by
    have : (251 / 100 : ℝ) = z + Real.pi / 2 := by dsimp only [z]; ring
    rw [this, Real.sin_add_pi_div_two]
  have hcos_eq : Real.cos (251 / 100 : ℝ) = -Real.sin z := by
    have : (251 / 100 : ℝ) = z + Real.pi / 2 := by dsimp only [z]; ring
    rw [this, Real.cos_add_pi_div_two]
  have hc := (cos_taylor_bounds (by linarith : 0 ≤ z) (by linarith : z ≤ 2)).1
  have hs := (sin_taylor_bounds (by linarith : 0 ≤ z) (by linarith : z ≤ 2)).1
  have hz2l : (0.8820 : ℝ) < z ^ 2 := by nlinarith only [hz_lo, hz_hi]
  have hz2h : z ^ 2 < (0.8822 : ℝ) := by nlinarith only [hz_lo, hz_hi]
  have hz3h : z ^ 3 < (0.8287 : ℝ) := by nlinarith only [hz_lo, hz_hi, hz2h]
  have hz4l : (0.7779 : ℝ) < z ^ 4 := by nlinarith only [hz2l]
  have hz4h : z ^ 4 < (0.7783 : ℝ) := by nlinarith only [hz2l, hz2h]
  have hz6h : z ^ 6 < (0.6867 : ℝ) := by
    rw [show z ^ 6 = z ^ 2 * z ^ 4 by ring]; nlinarith only [hz2l, hz2h, hz4l, hz4h]
  have hsin_lb : (0.5903 : ℝ) < Real.sin (251 / 100) := by rw [hsin_eq]; linarith
  have hcos_ub : Real.cos (251 / 100) < -(0.8010 : ℝ) := by rw [hcos_eq]; linarith
  refine ⟨hsin_lb, hcos_ub, ?_⟩
  unfold sinc; rw [lt_div_iff₀ (by norm_num)]; linarith

private lemma trig_at_115 :
    (0.912 : ℝ) < Real.sin (115 / 100) ∧ Real.sin (115 / 100) < (0.914 : ℝ) ∧
    (0.408 : ℝ) < Real.cos (115 / 100) := by
  have hpi_lo : (3.1415 : ℝ) < Real.pi := Real.pi_gt_d4
  have hpi_hi : Real.pi < (3.1416 : ℝ) := Real.pi_lt_d4
  set z := Real.pi / 2 - (115 / 100 : ℝ)
  have hz_lo : (0.4207 : ℝ) < z := by dsimp only [z]; linarith
  have hz_hi : z < (0.4208 : ℝ) := by dsimp only [z]; linarith
  have hsin_eq : Real.sin (115 / 100 : ℝ) = Real.cos z := by
    have : (115 / 100 : ℝ) = Real.pi / 2 - z := by dsimp only [z]; ring
    rw [this, Real.sin_pi_div_two_sub]
  have hcos_eq : Real.cos (115 / 100 : ℝ) = Real.sin z := by
    have : (115 / 100 : ℝ) = Real.pi / 2 - z := by dsimp only [z]; ring
    rw [this, Real.cos_pi_div_two_sub]
  have hc := cos_taylor_bounds (by linarith : 0 ≤ z) (by linarith : z ≤ 2)
  have hs := (sin_taylor_bounds (by linarith : 0 ≤ z) (by linarith : z ≤ 2)).1
  have hz2l : (0.1769 : ℝ) < z ^ 2 := by nlinarith only [hz_lo, hz_hi]
  have hz2h : z ^ 2 < (0.1771 : ℝ) := by nlinarith only [hz_lo, hz_hi]
  have hz3h : z ^ 3 < (0.0746 : ℝ) := by nlinarith only [hz_lo, hz_hi, hz2h]
  have hz4l : (0.0312 : ℝ) < z ^ 4 := by nlinarith only [hz2l]
  have hz4h : z ^ 4 < (0.0314 : ℝ) := by nlinarith only [hz2l, hz2h]
  have hz6h : z ^ 6 < (0.0056 : ℝ) := by
    rw [show z ^ 6 = z ^ 2 * z ^ 4 by ring]; nlinarith only [hz2l, hz2h, hz4l, hz4h]
  rw [hsin_eq, hcos_eq]
  exact ⟨by linarith, by linarith, by linarith⟩

/-- On `[2.51, π]`, `cos T / T ≤ -1 / π` (by convexity of `q(T) = cos T + T / π`!). -/
private lemma cos_div_le_neg_inv_pi {T : ℝ} (hT_lo : (251 / 100 : ℝ) ≤ T) (hT_hi : T ≤ Real.pi) :
    Real.cos T / T ≤ -(1 / Real.pi) := by
  have hT0 : 0 < T := by linarith
  rw [div_le_iff₀ hT0]
  let q : ℝ → ℝ := fun t => Real.cos t + t / Real.pi
  let q' : ℝ → ℝ := fun t => 1 / Real.pi - Real.sin t
  suffices hq : q T ≤ 0 by
    dsimp only [q] at hq
    have : -(1 / Real.pi) * T = -(T / Real.pi) := by ring
    linarith
  have hq_d : ∀ t, HasDerivAt q (q' t) t := fun t => by
    dsimp only [q, q']
    convert (Real.hasDerivAt_cos t).add ((hasDerivAt_id' t).div_const Real.pi) using 1; ring
  have hq'_d : ∀ t, HasDerivAt q' (-Real.cos t) t := fun t => by
    dsimp only [q']
    convert (hasDerivAt_const t (1 / Real.pi)).sub (Real.hasDerivAt_sin t) using 1; ring
  have hq_251 : q (251 / 100) < 0 := by
    dsimp only [q]
    have hpi_lo : (3.1415 : ℝ) < Real.pi := Real.pi_gt_d4
    have hdiv : (251 / 100 : ℝ) / Real.pi < 0.7990 := by
      rw [div_lt_iff₀ Real.pi_pos]; linarith
    linarith [trig_at_251.2.1]
  have hq_pi : q Real.pi = 0 := by
    dsimp only [q]; rw [Real.cos_pi, div_self (ne_of_gt Real.pi_pos)]; ring
  rcases eq_or_lt_of_le hT_lo with rfl | hgt
  · exact le_of_lt hq_251
  · rcases eq_or_lt_of_le hT_hi with rfl | hlt
    · rw [hq_pi]
    · by_contra hpos; push Not at hpos
      obtain ⟨c1, hc1, hmv1⟩ := exists_hasDerivAt_eq_slope q q' hgt
        (fun s _ => (hq_d s).continuousAt.continuousWithinAt) (fun s _ => hq_d s)
      have hq'1 : 0 < q' c1 := by rw [eq_div_iff (by linarith)] at hmv1; nlinarith
      obtain ⟨c2, hc2, hmv2⟩ := exists_hasDerivAt_eq_slope q q' hlt
        (fun s _ => (hq_d s).continuousAt.continuousWithinAt) (fun s _ => hq_d s)
      have hq'2 : q' c2 < 0 := by rw [hq_pi, eq_div_iff (by linarith)] at hmv2; nlinarith
      obtain ⟨c3, hc3, hmv3⟩ := exists_hasDerivAt_eq_slope q' (fun s => -Real.cos s) (lt_trans hc1.2 hc2.1)
        (fun s _ => (hq'_d s).continuousAt.continuousWithinAt) (fun s _ => hq'_d s)
      have hc3_cos : Real.cos c3 < 0 :=
        Real.cos_neg_of_pi_div_two_lt_of_lt (by linarith [Real.pi_lt_four, hc1.1, hc3.1])
          (by linarith [hc2.2, hc3.2, Real.pi_pos])
      rw [eq_div_iff (ne_of_gt (sub_pos.mpr (lt_trans hc1.2 hc2.1)))] at hmv3
      nlinarith [lt_trans hc1.2 hc2.1]

/-- Lower bound `(T sin T + cos T) / (sin T - T cos T) > -1 / 2` for ALL `T ∈ (0, π)`. -/
private lemma term2_concave_lb {T : ℝ} (hT0 : 0 < T) (hTpi : T < Real.pi) :
    -(1 / 2 : ℝ) < (T * Real.sin T + Real.cos T) / (Real.sin T - T * Real.cos T) := by
  have hden : 0 < Real.sin T - T * Real.cos T := sin_sub_T_cos_pos hT0 (le_of_lt hTpi)
  have hden_mono : StrictMonoOn (fun t => Real.sin t - t * Real.cos t) (Set.Icc 0 Real.pi) := by
    intro x hx y hy hxy
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (fun t => Real.sin t - t * Real.cos t)
      (fun t => t * Real.sin t) hxy
      (fun t _ => ((Real.hasDerivAt_sin t).sub ((hasDerivAt_id' t).mul (Real.hasDerivAt_cos t))).continuousAt.continuousWithinAt)
      (fun t _ => by convert (Real.hasDerivAt_sin t).sub ((hasDerivAt_id' t).mul (Real.hasDerivAt_cos t)) using 1; ring)
    have hpos : 0 < c * Real.sin c := mul_pos (lt_of_le_of_lt hx.1 hc.1)
      (Real.sin_pos_of_pos_of_lt_pi (lt_of_le_of_lt hx.1 hc.1) (lt_of_lt_of_le hc.2 hy.2))
    rw [eq_div_iff (by linarith)] at hmv; nlinarith
  rw [lt_div_iff₀ hden]
  rcases le_or_gt T (Real.pi / 2) with hle | hgt
  · have hsin : 0 < Real.sin T := Real.sin_pos_of_pos_of_lt_pi hT0 hTpi
    have hcos : 0 ≤ Real.cos T := Real.cos_nonneg_of_mem_Icc ⟨by linarith [Real.pi_pos], hle⟩
    nlinarith
  · rcases le_or_gt T (251 / 100) with hle2 | hgt2
    · have hden_ge1 : 1 ≤ Real.sin T - T * Real.cos T := by
        have h1 := hden_mono ⟨by linarith [Real.pi_pos], by linarith [Real.pi_pos]⟩ ⟨le_of_lt hT0, le_of_lt hTpi⟩ hgt
        dsimp only at h1
        rw [Real.sin_pi_div_two, Real.cos_pi_div_two] at h1; linarith
      have hsin_ge : Real.sin (251 / 100) ≤ Real.sin T := by
        rcases eq_or_lt_of_le hle2 with rfl | hlt2
        · exact le_refl _
        · have h1 := Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith [Real.pi_gt_three])
            (by linarith [hgt]) (by linarith [hlt2] : Real.pi - 251 / 100 < Real.pi - T)
          rw [Real.sin_pi_sub, Real.sin_pi_sub] at h1; exact le_of_lt h1
      have hsin_lb : (0.5903 : ℝ) < Real.sin T := lt_of_lt_of_le trig_at_251.1 hsin_ge
      have hT_lb : (1.57 : ℝ) < T := by linarith [Real.pi_gt_d4]
      have hcos_lb : -1 ≤ Real.cos T := Real.neg_one_le_cos T
      nlinarith
    · have hden_gt2 : 2 < Real.sin T - T * Real.cos T := by
        have h1 := hden_mono ⟨by norm_num, by linarith [Real.pi_gt_three]⟩ ⟨le_of_lt hT0, le_of_lt hTpi⟩ hgt2
        have h2 : (2 : ℝ) < Real.sin (251 / 100) - (251 / 100) * Real.cos (251 / 100) := by
          linarith [trig_at_251.1, trig_at_251.2.1]
        linarith
      have hsin_nn : 0 ≤ Real.sin T := le_of_lt (Real.sin_pos_of_pos_of_lt_pi hT0 hTpi)
      have hcos_lb : -1 ≤ Real.cos T := Real.neg_one_le_cos T
      nlinarith

/-- Fast standalone continuity of `V0 1` on `[0, 1]`. -/
private lemma continuousOn_V0_one : ContinuousOn (V0 1) (Set.Icc 0 1) := by
  intro s hs
  rcases eq_or_lt_of_le hs.1 with rfl | hs0
  · have hV00 : V0 1 0 = 0 := by unfold V0; simp
    rw [ContinuousWithinAt, hV00, Metric.tendsto_nhdsWithin_nhds]
    intro ε hε
    set Te := min (ε / 16) 1
    have hTe0 : 0 < Te := lt_min (by linarith) (by norm_num)
    have hTe_le1 : Te ≤ 1 := min_le_right _ _
    have hTe_lt_pi : Te < Real.pi := by linarith [Real.pi_gt_three]
    set δ := Phi 0 Te
    have hδ0 : 0 < δ := Phi_pos_on_Ioo 0 hTe0 hTe_lt_pi
    refine ⟨δ, hδ0, fun s hs hd => ?_⟩
    rcases eq_or_lt_of_le hs.1 with rfl | hs_pos
    · simpa [hV00] using hε
    · rw [Real.dist_eq, sub_zero, abs_of_pos hs_pos] at hd
      set Ts := sincInv (1 / (s + 1))
      have hrs0 : 0 < (1 : ℝ) / (s + 1) := div_pos (by norm_num) (by linarith)
      have hrs1 : (1 : ℝ) / (s + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
      have hTsm : Ts ∈ Set.Ioo 0 Real.pi := sincInv_mem hrs0 hrs1
      have hTs_lt : Ts < Te := by
        by_contra hle; push Not at hle
        have hs_eq : Phi 0 Ts = s := by
          have h := (V0_eq_Psi0 (by norm_num : (0 : ℝ) < 1) hs_pos).2
          simpa [Ts] using h.symm
        rcases eq_or_lt_of_le hle with hEq | hgt
        · rw [← hEq] at hs_eq; linarith
        · linarith [Phi_strictMonoOn_zero ⟨hTe0, hTe_lt_pi⟩ hTsm hgt]
      have hV0_eq : V0 1 s = 2 * (Ts - Real.sin Ts * Real.cos Ts) / Real.sin Ts ^ 2 := by
        have h := (V0_eq_Psi0 (by norm_num : (0 : ℝ) < 1) hs_pos).1
        simpa [Ts, Psi] using h
      have hV0_nn : 0 ≤ V0 1 s := by
        rw [hV0_eq]; exact div_nonneg (by linarith [T_sub_sin_cos_pos hTsm.1]) (sq_nonneg _)
      have hTs1 : Ts ≤ 1 := le_of_lt (lt_of_lt_of_le hTs_lt hTe_le1)
      have hsin_tay : Ts - Ts ^ 3 / 6 ≤ Real.sin Ts :=
        (sin_taylor_bounds (le_of_lt hTsm.1) (by linarith)).1
      have hsin_lb : Ts / 2 ≤ Real.sin Ts := by
        have hsq1 : Ts ^ 2 ≤ 1 := by nlinarith [hTsm.1, hTs1]
        have hcube : Ts ^ 3 ≤ Ts := by rw [show Ts ^ 3 = Ts * Ts ^ 2 by ring]; nlinarith [hTsm.1, hsq1]
        linarith [hTsm.1]
      have hcos_lb : 1 - Ts ^ 2 / 2 ≤ Real.cos Ts := by
        have hdouble : Real.cos Ts = 1 - 2 * Real.sin (Ts / 2) ^ 2 := by
          have h := Real.cos_two_mul (Ts / 2)
          rw [show 2 * (Ts / 2) = Ts by ring] at h
          linarith [Real.sin_sq_add_cos_sq (Ts / 2)]
        have hsh0 : 0 ≤ Real.sin (Ts / 2) :=
          le_of_lt (Real.sin_pos_of_pos_of_lt_pi (by linarith [hTsm.1]) (by linarith [Real.pi_gt_three]))
        have hsh1 : Real.sin (Ts / 2) ≤ Ts / 2 := le_of_lt (Real.sin_lt (by linarith [hTsm.1]))
        have hsq : Real.sin (Ts / 2) ^ 2 ≤ (Ts / 2) ^ 2 := by nlinarith
        linarith
      have hsin_le : Real.sin Ts ≤ Ts := le_of_lt (Real.sin_lt hTsm.1)
      have hsin_pos : 0 < Real.sin Ts := Real.sin_pos_of_pos_of_lt_pi hTsm.1 hTsm.2
      have hnum_ub : Ts - Real.sin Ts * Real.cos Ts ≤ Ts ^ 3 := by
        have h1 : Real.sin Ts * (1 - Real.cos Ts) ≤ Ts * (Ts ^ 2 / 2) := by
          have h1mc : 0 ≤ 1 - Real.cos Ts := by linarith [Real.cos_le_one Ts]
          nlinarith
        linarith
      have hV0_ub : V0 1 s < ε := by
        rw [hV0_eq, div_lt_iff₀ (sq_pos_of_pos hsin_pos)]
        have hsq : Ts ^ 2 / 4 ≤ Real.sin Ts ^ 2 := by nlinarith [hTsm.1]
        have hTe_le : Te ≤ ε / 16 := min_le_left _ _
        have h1 : 2 * Ts ^ 3 < ε * (Ts ^ 2 / 4) := by
          have h8 : 8 * Ts < ε := by linarith
          nlinarith [sq_pos_of_pos hTsm.1]
        nlinarith [sq_pos_of_pos hTsm.1]
      rw [Real.dist_eq, sub_zero, abs_of_nonneg hV0_nn]; exact hV0_ub
  · exact (hasDerivAt_V0 (by norm_num : (0 : ℝ) < 1) hs0).continuousAt.continuousWithinAt

/-- Case 2 helper 1: structural properties of `ã = Phi 0 (arcsin (π / (b + 1)))` for `b > 5/2`. -/
private lemma deadband_case2_atilde_props {b : ℝ} (hb_gt : (5 / 2 : ℝ) < b) :
    let Ttilde := Real.arcsin (Real.pi / (b + 1))
    let atilde := Phi 0 Ttilde
    (0 < Ttilde ∧ Ttilde < 115 / 100 ∧ Ttilde < Real.pi / 2 ∧ Real.sin Ttilde = Real.pi / (b + 1)) ∧
    (0 < atilde ∧ atilde < 1) ∧
    sincInv (1 / (atilde + 1)) = Ttilde ∧
    (251 / 100 : ℝ) < sincInv ((1 - atilde) / (b + 1)) := by
  have hb0 : 0 < b := by linarith
  have hpi_lo : (3.1415 : ℝ) < Real.pi := Real.pi_gt_d4
  have hpi_hi : Real.pi < (3.1416 : ℝ) := Real.pi_lt_d4
  have hrat_pos : 0 < Real.pi / (b + 1) := div_pos Real.pi_pos (by linarith)
  have hrat_lt1 : Real.pi / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
  set Ttilde := Real.arcsin (Real.pi / (b + 1))
  have hTt_pos : 0 < Ttilde := Real.arcsin_pos.mpr hrat_pos
  have hTt_lt_half : Ttilde < Real.pi / 2 := Real.arcsin_lt_pi_div_two.mpr hrat_lt1
  have hsin_Tt : Real.sin Ttilde = Real.pi / (b + 1) :=
    Real.sin_arcsin (by linarith) (le_of_lt hrat_lt1)
  have hTt_lt_115 : Ttilde < 115 / 100 := by
    have hlt : Real.pi / (b + 1) < Real.sin (115 / 100) := by
      have h1 : Real.pi / (b + 1) < 0.90 := by rw [div_lt_iff₀ (by linarith)]; linarith
      linarith [trig_at_115.1]
    have h2 := Real.arcsin_lt_arcsin (by linarith) hlt (Real.sin_le_one _)
    rwa [Real.arcsin_sin (by linarith [Real.pi_pos]) (by linarith)] at h2
  set atilde := Phi 0 Ttilde
  have hat_pos : 0 < atilde := Phi_pos_on_Ioo 0 hTt_pos (by linarith [Real.pi_pos])
  have hat_lt1 : atilde < 1 := by
    rw [← Phi_zero_T_stick]
    exact Phi_strictMonoOn_zero ⟨hTt_pos, by linarith [Real.pi_pos]⟩ T_stick_mem (lt_trans hTt_lt_half pi_div_two_lt_T_stick)
  have hT1_atilde : sincInv (1 / (atilde + 1)) = Ttilde := by
    have hrat : 1 / (atilde + 1) = sinc Ttilde := by
      dsimp only [atilde]; unfold Phi sinc; simp only [Nat.cast_zero, zero_mul, zero_add]
      have hsin0 : Real.sin Ttilde ≠ 0 := by rw [hsin_Tt]; exact ne_of_gt hrat_pos
      have hden : Ttilde / Real.sin Ttilde - 1 + 1 ≠ 0 := by rw [sub_add_cancel]; exact div_ne_zero (ne_of_gt hTt_pos) hsin0
      field_simp [ne_of_gt hTt_pos, hsin0, hden]; ring
    rw [hrat, sincInv_sinc hTt_pos (by linarith [Real.pi_pos])]
  have hT2_atilde_gt : (251 / 100 : ℝ) < sincInv ((1 - atilde) / (b + 1)) := by
    have hratio_lt : (1 - atilde) / (b + 1) < sinc (251 / 100) := by
      have hsinc_251 : (0.2351 : ℝ) < sinc (251 / 100) := trig_at_251.2.2
      have hPhi_lb_of_sin : ∀ t0 : ℝ, 0 < t0 → t0 < Real.pi / 2 → Real.sin t0 < Real.pi / (b + 1) →
          Phi 0 t0 < atilde := by
        intro t0 ht0_0 ht0_h hsin_lt
        have hlt_t : t0 < Ttilde := by
          have h1 := Real.arcsin_lt_arcsin (by linarith [Real.sin_pos_of_pos_of_lt_pi ht0_0 (by linarith [Real.pi_pos])])
            hsin_lt (le_of_lt hrat_lt1)
          rwa [Real.arcsin_sin (by linarith [Real.pi_pos]) (le_of_lt ht0_h)] at h1
        exact Phi_strictMonoOn_zero ⟨ht0_0, by linarith [Real.pi_pos]⟩ ⟨hTt_pos, by linarith [Real.pi_pos]⟩ hlt_t
      rcases le_or_gt b (27 / 10) with hb1 | hb1
      · have hs101 : Real.sin (101 / 100 : ℝ) < 0.8475 := by
          have hs := (sin_taylor_bounds (by norm_num : (0 : ℝ) ≤ 101 / 100) (by norm_num)).2
          norm_num at hs; linarith
        have hsin_lt : Real.sin (101 / 100 : ℝ) < Real.pi / (b + 1) := by
          rw [lt_div_iff₀ (by linarith)]; nlinarith
        have hat_gt : (0.191 : ℝ) < atilde := by
          have h1 := hPhi_lb_of_sin (101 / 100) (by norm_num) (by linarith) hsin_lt
          have h2 : (0.191 : ℝ) < Phi 0 (101 / 100) := by
            unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
            have hs0 : 0 < Real.sin (101 / 100 : ℝ) := Real.sin_pos_of_pos_of_lt_pi (by norm_num) (by linarith)
            rw [lt_sub_iff_add_lt, lt_div_iff₀ hs0]; linarith
          linarith
        have hdiv : (1 - atilde) / (b + 1) < 0.232 := by rw [div_lt_iff₀ (by linarith)]; linarith
        linarith
      · rcases le_or_gt b 3 with hb2 | hb2
        · have hs90 : Real.sin (90 / 100 : ℝ) < 0.7840 := by
            have hs := (sin_taylor_bounds (by norm_num : (0 : ℝ) ≤ 90 / 100) (by norm_num)).2
            norm_num at hs; linarith
          have hsin_lt : Real.sin (90 / 100 : ℝ) < Real.pi / (b + 1) := by
            rw [lt_div_iff₀ (by linarith)]; nlinarith
          have hat_gt : (0.147 : ℝ) < atilde := by
            have h1 := hPhi_lb_of_sin (90 / 100) (by norm_num) (by linarith) hsin_lt
            have h2 : (0.147 : ℝ) < Phi 0 (90 / 100) := by
              unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
              have hs0 : 0 < Real.sin (90 / 100 : ℝ) := Real.sin_pos_of_pos_of_lt_pi (by norm_num) (by linarith)
              rw [lt_sub_iff_add_lt, lt_div_iff₀ hs0]; linarith
            linarith
          have hdiv : (1 - atilde) / (b + 1) < 0.231 := by rw [div_lt_iff₀ (by linarith)]; linarith
          linarith
        · rcases le_or_gt b (33 / 10) with hb3 | hb3
          · have hs81 : Real.sin (81 / 100 : ℝ) < 0.7250 := by
              have hs := (sin_taylor_bounds (by norm_num : (0 : ℝ) ≤ 81 / 100) (by norm_num)).2
              norm_num at hs; linarith
            have hsin_lt : Real.sin (81 / 100 : ℝ) < Real.pi / (b + 1) := by
              rw [lt_div_iff₀ (by linarith)]; nlinarith
            have hat_gt : (0.117 : ℝ) < atilde := by
              have h1 := hPhi_lb_of_sin (81 / 100) (by norm_num) (by linarith) hsin_lt
              have h2 : (0.117 : ℝ) < Phi 0 (81 / 100) := by
                unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
                have hs0 : 0 < Real.sin (81 / 100 : ℝ) := Real.sin_pos_of_pos_of_lt_pi (by norm_num) (by linarith)
                rw [lt_sub_iff_add_lt, lt_div_iff₀ hs0]; linarith
              linarith
            have hdiv : (1 - atilde) / (b + 1) < 0.221 := by rw [div_lt_iff₀ (by linarith)]; linarith
            linarith
          · have hdiv : (1 - atilde) / (b + 1) < 0.233 := by rw [div_lt_iff₀ (by linarith)]; linarith
            linarith
    have hr_at0 : 0 < (1 - atilde) / (b + 1) := div_pos (by linarith) (by linarith)
    have hr_at1 : (1 - atilde) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    have hsinc_m : 0 < sinc (251 / 100) ∧ sinc (251 / 100) < 1 :=
      ⟨sinc_pos (by norm_num) (by linarith), sinc_lt_one (by norm_num)⟩
    have h1 := sincInv_strictAntiOn ⟨hr_at0, hr_at1⟩ hsinc_m hratio_lt
    rwa [sincInv_sinc (by norm_num) (by linarith)] at h1
  exact ⟨⟨hTt_pos, hTt_lt_115, hTt_lt_half, hsin_Tt⟩, ⟨hat_pos, hat_lt1⟩, hT1_atilde, hT2_atilde_gt⟩

/-- Case 2 helper 2: on `[ã, 1]`, `g'(s) ≤ 0`, so `V_star 1 b ≤ g(1) ≤ g(s)`. -/
private lemma deadband_case2_right {b s : ℝ} (hb_gt : (5 / 2 : ℝ) < b)
    (hs_lo : Phi 0 (Real.arcsin (Real.pi / (b + 1))) ≤ s) (hs_hi : s ≤ 1) :
    V_star 1 b ≤ V0 1 s + C_half_star (-s) b 1 := by
  have hb0 : 0 < b := by linarith
  have hb1_pos : 0 < b + 1 := by linarith
  have hpi_hi : Real.pi < (3.1416 : ℝ) := Real.pi_lt_d4
  have hrat_pos : 0 < Real.pi / (b + 1) := div_pos Real.pi_pos hb1_pos
  obtain ⟨⟨hTt_pos, _, _, hsin_Tt⟩, ⟨hat_pos, hat_lt1⟩, hT1_atilde, hT2_atilde_gt⟩ :=
    deadband_case2_atilde_props hb_gt
  set Ttilde := Real.arcsin (Real.pi / (b + 1))
  set atilde := Phi 0 Ttilde
  let g : ℝ → ℝ := fun x => V0 1 x + C_half_star (-x) b 1
  let g' : ℝ → ℝ := fun x =>
    4 / Real.sin (sincInv (1 / (x + 1))) +
    4 * (b + 1) * Real.cos (sincInv ((1 - x) / (b + 1))) / sincInv ((1 - x) / (b + 1))
  have hg1_ge : V_star 1 b ≤ g 1 := by
    dsimp only [g]
    have hC1 : C_half_star (-1) b 1 = (2 / Real.pi) * (b + 1) ^ 2 := by
      unfold C_half_star; simp only [show ¬(0 < (-1 : ℝ) + 1) by norm_num, ↓reduceIte]; ring
    rw [hC1]
    refine le_trans (V_star_le_VK 1 (by norm_num) hb0) ?_
    have h := VK_le_obj (le_refl 1) (by norm_num : (0 : ℝ) < 1) hb0 (le_refl 1)
    simp only [Nat.cast_one, mul_one] at h
    have hrew : b - 1 + 2 = b + 1 := by ring
    rwa [hrew] at h
  refine le_trans hg1_ge ?_
  rcases eq_or_lt_of_le hs_hi with rfl | hslt
  · exact le_refl _
  · have hg_d : ∀ x ∈ Set.Ioo (0 : ℝ) 1, HasDerivAt g (g' x) x := fun x hx => by
      dsimp only [g, g']
      convert (hasDerivAt_V0 (by norm_num : (0 : ℝ) < 1) hx.1).add
        (hasDerivAt_C_half_star_neg hb0 hx.1 hx.2) using 1; ring
    have hg_cont : ContinuousOn g (Set.Icc 0 1) :=
      continuousOn_V0_one.add (continuousOn_C_half_star_neg hb0)
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g g' hslt
      (hg_cont.mono (Set.Icc_subset_Icc (le_of_lt (lt_of_lt_of_le hat_pos hs_lo)) (le_refl 1)))
      (fun x hx => hg_d x ⟨lt_trans (lt_of_lt_of_le hat_pos hs_lo) hx.1, hx.2⟩)
    have hc_gt : atilde < c := lt_of_le_of_lt hs_lo hc.1
    have hc_lt1 : c < 1 := hc.2
    have hc_pos : 0 < c := lt_trans hat_pos hc_gt
    set T1c := sincInv (1 / (c + 1))
    have hr1c_0 : 0 < (1 : ℝ) / (c + 1) := div_pos (by norm_num) (by linarith only [hc_pos])
    have hr1c_1 : (1 : ℝ) / (c + 1) < 1 := (div_lt_one (by linarith only [hc_pos])).mpr (by linarith only [hc_pos])
    have hr1a_0 : 0 < (1 : ℝ) / (atilde + 1) := div_pos (by norm_num) (by linarith only [hat_pos])
    have hr1a_1 : (1 : ℝ) / (atilde + 1) < 1 := (div_lt_one (by linarith only [hat_pos])).mpr (by linarith only [hat_pos])
    have hT1c_gt : Ttilde < T1c := by
      rw [← hT1_atilde]
      exact sincInv_strictAntiOn ⟨hr1c_0, hr1c_1⟩ ⟨hr1a_0, hr1a_1⟩
        (div_lt_div_of_pos_left (by norm_num) (by linarith only [hat_pos]) (by linarith only [hc_gt]))
    have hT1c_lt : T1c < T_stick := by
      exact sincInv_strictAntiOn ⟨by norm_num, by norm_num⟩ ⟨hr1c_0, hr1c_1⟩
        (by rw [div_lt_div_iff₀ (by norm_num) (by linarith only [hc_pos])]; linarith only [hc_lt1])
    have hsin_T1c_ge : Real.pi / (b + 1) ≤ Real.sin T1c := by
      rcases le_or_gt T1c (Real.pi / 2) with hle | hgt
      · rw [← hsin_Tt]
        exact le_of_lt (Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith only [hTt_pos, Real.pi_pos]) hle hT1c_gt)
      · have hsin_stick_gt : Real.pi / (b + 1) < Real.sin T_stick := by
          have hsin_eq : Real.sin T_stick = T_stick / 2 := by
            have := sinc_T_stick; unfold sinc at this; field_simp [ne_of_gt T_stick_mem.1] at this ⊢; linarith
          rw [hsin_eq, div_lt_iff₀ hb1_pos]; nlinarith only [T_stick_bounds.1, hpi_hi, hb_gt]
        have hsin_lt : Real.sin T_stick < Real.sin T1c := by
          have h1 := Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith only [Real.pi_pos, T_stick_mem.2])
            (by linarith only [hgt]) (by linarith only [hT1c_lt] : Real.pi - T_stick < Real.pi - T1c)
          rw [Real.sin_pi_sub T_stick, Real.sin_pi_sub T1c] at h1; exact h1
        linarith only [hsin_stick_gt, hsin_lt]
    set T2c := sincInv ((1 - c) / (b + 1))
    have hr2c_0 : 0 < (1 - c) / (b + 1) := div_pos (by linarith only [hc_lt1]) hb1_pos
    have hr2c_1 : (1 - c) / (b + 1) < 1 := (div_lt_one hb1_pos).mpr (by linarith only [hc_pos, hb0])
    have hr2a_0 : 0 < (1 - atilde) / (b + 1) := div_pos (by linarith only [hat_lt1]) hb1_pos
    have hr2a_1 : (1 - atilde) / (b + 1) < 1 := (div_lt_one hb1_pos).mpr (by linarith only [hat_pos, hb0])
    have hT2c_m : T2c ∈ Set.Ioo 0 Real.pi := sincInv_mem hr2c_0 hr2c_1
    have hT2c_gt : (251 / 100 : ℝ) < T2c := by
      have h1 := sincInv_strictAntiOn ⟨hr2c_0, hr2c_1⟩ ⟨hr2a_0, hr2a_1⟩
        (div_lt_div_of_pos_right (by linarith only [hc_gt]) hb1_pos)
      exact lt_trans hT2_atilde_gt h1
    have hcos_le := cos_div_le_neg_inv_pi (le_of_lt hT2c_gt) (le_of_lt hT2c_m.2)
    have hg'_le : g' c ≤ 0 := by
      dsimp only [g']
      have hterm1 : 4 / Real.sin T1c ≤ 4 * (b + 1) / Real.pi := by
        have h1 := div_le_div_of_nonneg_left (by norm_num : (0 : ℝ) ≤ 4) hrat_pos hsin_T1c_ge
        have h2 : 4 / (Real.pi / (b + 1)) = 4 * (b + 1) / Real.pi := by field_simp [ne_of_gt Real.pi_pos]
        linarith only [h1, h2]
      have hterm2 : 4 * (b + 1) * Real.cos T2c / T2c ≤ -(4 * (b + 1) / Real.pi) := by
        have h1 := mul_le_mul_of_nonneg_left hcos_le (by linarith only [hb1_pos] : 0 ≤ 4 * (b + 1))
        have hrew : 4 * (b + 1) * (Real.cos T2c / T2c) = 4 * (b + 1) * Real.cos T2c / T2c := by ring
        have hrew2 : 4 * (b + 1) * -(1 / Real.pi) = -(4 * (b + 1) / Real.pi) := by ring
        linarith only [h1, hrew, hrew2]
      linarith only [hterm1, hterm2]
    rw [eq_div_iff (by linarith only [hslt])] at hmv
    nlinarith only [hmv, hg'_le, hslt]

/-- Case 2 helper 3: on `(0, ã)`, `g'' < 0` (strictly concave), so `g(a) ≥ min(g(0), g(ã)) ≥ V_star 1 b`. -/
private lemma deadband_case2_left {b a : ℝ} (hb_gt : (5 / 2 : ℝ) < b)
    (ha0 : 0 < a) (ha_left : a < Phi 0 (Real.arcsin (Real.pi / (b + 1)))) :
    V_star 1 b ≤ V0 1 a + C_half_star (-a) b 1 := by
  have hb0 : 0 < b := by linarith
  have hb1_pos : 0 < b + 1 := by linarith
  obtain ⟨⟨_, hTt_lt_115, _, _⟩, ⟨hat_pos, hat_lt1⟩, hT1_atilde, _⟩ :=
    deadband_case2_atilde_props hb_gt
  set Ttilde := Real.arcsin (Real.pi / (b + 1))
  set atilde := Phi 0 Ttilde
  have ha1 : a < 1 := lt_trans ha_left hat_lt1
  let g : ℝ → ℝ := fun x => V0 1 x + C_half_star (-x) b 1
  let g' : ℝ → ℝ := fun x =>
    4 / Real.sin (sincInv (1 / (x + 1))) +
    4 * (b + 1) * Real.cos (sincInv ((1 - x) / (b + 1))) / sincInv ((1 - x) / (b + 1))
  let g'' : ℝ → ℝ := fun x =>
    let T1 := sincInv (1 / (x + 1));
    let T2 := sincInv ((1 - x) / (b + 1));
    (-4 : ℝ) * (Real.cos T1 / (Real.sin T1 - T1 * Real.cos T1) +
      (T2 * Real.sin T2 + Real.cos T2) / (Real.sin T2 - T2 * Real.cos T2))
  have hg_d : ∀ x ∈ Set.Ioo (0 : ℝ) 1, HasDerivAt g (g' x) x := fun x hx => by
    dsimp only [g, g']
    convert (hasDerivAt_V0 (by norm_num : (0 : ℝ) < 1) hx.1).add
      (hasDerivAt_C_half_star_neg hb0 hx.1 hx.2) using 1; ring
  have hg_cont : ContinuousOn g (Set.Icc 0 1) :=
    continuousOn_V0_one.add (continuousOn_C_half_star_neg hb0)
  have hg0_ge : V_star 1 b ≤ g 0 := by
    dsimp only [g]
    have hV00 : V0 1 0 = 0 := by unfold V0; simp
    have hC0 : C_half_star (-(0 : ℝ)) b 1 = V0 1 b := by unfold V0; simp [hb0]
    rw [hV00, hC0, zero_add]
    exact V_star_le_V0 (by norm_num) hb0
  have hg_atilde_ge : V_star 1 b ≤ g atilde :=
    deadband_case2_right hb_gt (le_refl atilde) (le_of_lt hat_lt1)
  have hg'_d : ∀ s ∈ Set.Ioo (0 : ℝ) atilde, HasDerivAt g' (g'' s) s := by
    intro s hs
    have hs0 : 0 < s := hs.1
    have hs1 : s < 1 := lt_trans hs.2 hat_lt1
    set T1 := sincInv (1 / (s + 1))
    set T2 := sincInv ((1 - s) / (b + 1))
    have hr1_0 : 0 < (1 : ℝ) / (s + 1) := div_pos (by norm_num) (by linarith only [hs0])
    have hr1_1 : (1 : ℝ) / (s + 1) < 1 := (div_lt_one (by linarith only [hs0])).mpr (by linarith only [hs0])
    have hr2_0 : 0 < (1 - s) / (b + 1) := div_pos (by linarith only [hs1]) hb1_pos
    have hr2_1 : (1 - s) / (b + 1) < 1 := (div_lt_one hb1_pos).mpr (by linarith only [hs0, hb0])
    have hT1m := sincInv_mem hr1_0 hr1_1
    have hT2m := sincInv_mem hr2_0 hr2_1
    have hsin1_ne : Real.sin T1 ≠ 0 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi hT1m.1 hT1m.2)
    have hT2_ne : T2 ≠ 0 := ne_of_gt hT2m.1
    have hT1_d := hasDerivAt_T1_one hs0
    have hT2_d := hasDerivAt_T2_one hb0 hs0 hs1
    have hd1 : HasDerivAt (fun x => 4 / Real.sin (sincInv (1 / (x + 1))))
        (-4 * Real.cos T1 / (Real.sin T1 - T1 * Real.cos T1)) s := by
      have hout : HasDerivAt (fun t => 4 / Real.sin t) (-4 * Real.cos T1 / Real.sin T1 ^ 2) T1 := by
        convert (hasDerivAt_const T1 (4 : ℝ)).div (Real.hasDerivAt_sin T1) hsin1_ne using 1; ring
      have hc : HasDerivAt (fun x => 4 / Real.sin (sincInv (1 / (x + 1))))
          ((-4 * Real.cos T1 / Real.sin T1 ^ 2) * (Real.sin T1 ^ 2 / (Real.sin T1 - T1 * Real.cos T1))) s := by
        simpa only [Function.comp_def] using hout.comp s hT1_d
      convert hc using 1
      have hden1 : Real.sin T1 - T1 * Real.cos T1 ≠ 0 := ne_of_gt (sin_sub_T_cos_pos hT1m.1 (le_of_lt hT1m.2))
      field_simp [hsin1_ne, hden1]
    have hd2 : HasDerivAt (fun x => 4 * (b + 1) * Real.cos (sincInv ((1 - x) / (b + 1))) / sincInv ((1 - x) / (b + 1)))
        (-4 * (T2 * Real.sin T2 + Real.cos T2) / (Real.sin T2 - T2 * Real.cos T2)) s := by
      have hout : HasDerivAt (fun t => 4 * (b + 1) * Real.cos t / t)
          (-4 * (b + 1) * (T2 * Real.sin T2 + Real.cos T2) / T2 ^ 2) T2 := by
        convert ((Real.hasDerivAt_cos T2).const_mul (4 * (b + 1))).div (hasDerivAt_id' T2) hT2_ne using 1; ring
      have hc : HasDerivAt (fun x => 4 * (b + 1) * Real.cos (sincInv ((1 - x) / (b + 1))) / sincInv ((1 - x) / (b + 1)))
          ((-4 * (b + 1) * (T2 * Real.sin T2 + Real.cos T2) / T2 ^ 2) *
            (T2 ^ 2 / ((b + 1) * (Real.sin T2 - T2 * Real.cos T2)))) s := by
        simpa only [Function.comp_def] using hout.comp s hT2_d
      convert hc using 1
      have hden2 : Real.sin T2 - T2 * Real.cos T2 ≠ 0 := ne_of_gt (sin_sub_T_cos_pos hT2m.1 (le_of_lt hT2m.2))
      field_simp [hT2_ne, hden2, ne_of_gt hb1_pos]
    dsimp only [g', g'']
    convert hd1.add hd2 using 1; ring
  have hg''_neg : ∀ s ∈ Set.Ioo (0 : ℝ) atilde, g'' s < 0 := by
    intro s hs
    set T1 := sincInv (1 / (s + 1))
    set T2 := sincInv ((1 - s) / (b + 1))
    have hr1_0 : 0 < (1 : ℝ) / (s + 1) := div_pos (by norm_num) (by linarith only [hs.1])
    have hr1_1 : (1 : ℝ) / (s + 1) < 1 := (div_lt_one (by linarith only [hs.1])).mpr (by linarith only [hs.1])
    have hr1a_0 : 0 < (1 : ℝ) / (atilde + 1) := div_pos (by norm_num) (by linarith only [hat_pos])
    have hr1a_1 : (1 : ℝ) / (atilde + 1) < 1 := (div_lt_one (by linarith only [hat_pos])).mpr (by linarith only [hat_pos])
    have hr2_0 : 0 < (1 - s) / (b + 1) := div_pos (by linarith only [hs.2, hat_lt1]) hb1_pos
    have hr2_1 : (1 - s) / (b + 1) < 1 := (div_lt_one hb1_pos).mpr (by linarith only [hs.1, hb0])
    have hT1m := sincInv_mem hr1_0 hr1_1
    have hT2m := sincInv_mem hr2_0 hr2_1
    have hT1_lt : T1 < Ttilde := by
      rw [← hT1_atilde]
      exact sincInv_strictAntiOn ⟨hr1a_0, hr1a_1⟩ ⟨hr1_0, hr1_1⟩
        (div_lt_div_of_pos_left (by norm_num) (by linarith only [hs.1]) (by linarith only [hs.2]))
    have hT1_lt115 : T1 < 115 / 100 := lt_trans hT1_lt hTt_lt_115
    have hterm1 : (1 / 2 : ℝ) < Real.cos T1 / (Real.sin T1 - T1 * Real.cos T1) := by
      have hden1 : 0 < Real.sin T1 - T1 * Real.cos T1 := sin_sub_T_cos_pos hT1m.1 (le_of_lt hT1m.2)
      have hcos_gt : Real.cos (115 / 100) < Real.cos T1 :=
        Real.strictAntiOn_cos ⟨le_of_lt hT1m.1, by linarith only [hT1_lt115, Real.pi_gt_three]⟩
          ⟨by norm_num, by linarith only [Real.pi_gt_three]⟩ hT1_lt115
      have hcos_lb : (0.408 : ℝ) < Real.cos T1 := lt_trans trig_at_115.2.2 hcos_gt
      have hden_ub : Real.sin T1 - T1 * Real.cos T1 < Real.sin (115 / 100) - (115 / 100) * Real.cos (115 / 100) := by
        obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (fun t => Real.sin t - t * Real.cos t)
          (fun t => t * Real.sin t) hT1_lt115
          (fun t _ => ((Real.hasDerivAt_sin t).sub ((hasDerivAt_id' t).mul (Real.hasDerivAt_cos t))).continuousAt.continuousWithinAt)
          (fun t _ => by convert (Real.hasDerivAt_sin t).sub ((hasDerivAt_id' t).mul (Real.hasDerivAt_cos t)) using 1; ring)
        have hpos : 0 < c * Real.sin c := mul_pos (lt_trans hT1m.1 hc.1)
          (Real.sin_pos_of_pos_of_lt_pi (lt_trans hT1m.1 hc.1) (by linarith only [hc.2, Real.pi_gt_three]))
        rw [eq_div_iff (by linarith only [hT1_lt115])] at hmv
        nlinarith only [hmv, hpos, hT1_lt115]
      have hden_lt : Real.sin T1 - T1 * Real.cos T1 < 0.45 := by
        linarith only [hden_ub, trig_at_115.2.1, trig_at_115.2.2]
      rw [lt_div_iff₀ hden1]; linarith only [hcos_lb, hden_lt]
    have hterm2 := term2_concave_lb hT2m.1 hT2m.2
    dsimp only [g'']; linarith only [hterm1, hterm2]
  by_contra hlt; push Not at hlt
  have hga_lt0 : g a < g 0 := lt_of_lt_of_le hlt hg0_ge
  have hga_lt_at : g a < g atilde := lt_of_lt_of_le hlt hg_atilde_ge
  obtain ⟨c1, hc1, hmv1⟩ := exists_hasDerivAt_eq_slope g g' ha0
    (hg_cont.mono (Set.Icc_subset_Icc (le_refl 0) (le_of_lt ha1)))
    (fun x hx => hg_d x ⟨hx.1, lt_trans hx.2 ha1⟩)
  have hg'1 : g' c1 < 0 := by rw [sub_zero, eq_div_iff (ne_of_gt ha0)] at hmv1; nlinarith only [hmv1, hga_lt0, ha0]
  obtain ⟨c2, hc2, hmv2⟩ := exists_hasDerivAt_eq_slope g g' ha_left
    (hg_cont.mono (Set.Icc_subset_Icc (le_of_lt ha0) (le_of_lt hat_lt1)))
    (fun x hx => hg_d x ⟨lt_trans ha0 hx.1, lt_trans hx.2 hat_lt1⟩)
  have hg'2 : 0 < g' c2 := by rw [eq_div_iff (by linarith only [ha_left])] at hmv2; nlinarith only [hmv2, hga_lt_at, ha_left]
  obtain ⟨c3, hc3, hmv3⟩ := exists_hasDerivAt_eq_slope g' g'' (lt_trans hc1.2 hc2.1)
    (fun x hx => (hg'_d x ⟨lt_of_lt_of_le hc1.1 hx.1, lt_of_le_of_lt hx.2 hc2.2⟩).continuousAt.continuousWithinAt)
    (fun x hx => hg'_d x ⟨lt_trans hc1.1 hx.1, lt_trans hx.2 hc2.2⟩)
  have hg''3 := hg''_neg c3 ⟨lt_trans hc1.1 hc3.1, lt_trans hc3.2 hc2.2⟩
  rw [eq_div_iff (ne_of_gt (sub_pos.mpr (lt_trans hc1.2 hc2.1)))] at hmv3
  nlinarith only [hmv3, hg'1, hg'2, hg''3, hc1.2, hc2.1]

/-- **Deadband Lemma at Unit Friction (`μ = 1`):**
For ALL `0 < a < 1` and `a < b`: `V_star 1 b ≤ V0 1 a + C_half_star (-a) b 1`! -/
lemma deadband_no_advantage_unit {a b : ℝ} (ha0 : 0 < a) (ha1 : a < 1) (hab : a < b) :
    V_star 1 b ≤ V0 1 a + C_half_star (-a) b 1 := by
  have hb0 : 0 < b := lt_trans ha0 hab
  rcases le_or_gt b (5 / 2) with hb_le | hb_gt
  · -- **Case 1 (`0 < b ≤ 5/2`):** `V0 1 b - C_half_star (-a) b 1 ≤ 4.76 a < 4.88 a ≤ V0 1 a`!
    refine le_trans (V_star_le_V0 (by norm_num) hb0) ?_
    have hC0 : C_half_star (-(0 : ℝ)) b 1 = V0 1 b := by unfold V0; simp [hb0]
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (fun s => C_half_star (-s) b 1)
      (fun s => 4 * (b + 1) * Real.cos (sincInv ((1 - s) / (b + 1))) / sincInv ((1 - s) / (b + 1)))
      ha0 ((continuousOn_C_half_star_neg hb0).mono (Set.Icc_subset_Icc (le_refl 0) (le_of_lt ha1)))
      (fun s hs => hasDerivAt_C_half_star_neg hb0 hs.1 (lt_trans hs.2 ha1))
    have hrc0 : 0 < (1 - c) / (b + 1) := div_pos (by linarith [hc.2, ha1]) (by linarith)
    have hrc1 : (1 - c) / (b + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith [hc.1])
    have hcTm := sincInv_mem hrc0 hrc1
    have hcos_lb := cos_div_ge_neg_17_50 hcTm.1 (le_of_lt hcTm.2)
    have hderiv_lb : -(34 / 25 : ℝ) * (b + 1) ≤
        4 * (b + 1) * Real.cos (sincInv ((1 - c) / (b + 1))) / sincInv ((1 - c) / (b + 1)) := by
      have h1 := mul_le_mul_of_nonneg_left hcos_lb (by linarith : 0 ≤ 4 * (b + 1))
      have hrew : 4 * (b + 1) * (Real.cos (sincInv ((1 - c) / (b + 1))) / sincInv ((1 - c) / (b + 1))) =
          4 * (b + 1) * Real.cos (sincInv ((1 - c) / (b + 1))) / sincInv ((1 - c) / (b + 1)) := by ring
      linarith
    rw [hC0, sub_zero, eq_div_iff (ne_of_gt ha0)] at hmv
    have hV0_lb := V0_one_ge_linear_on_unit ha0 (le_of_lt ha1)
    nlinarith
  · -- **Case 2 (`5/2 < b`):** Split `[0, 1]` at `ã = Phi 0 (arcsin (π / (b + 1)))`!
    rcases le_or_gt (Phi 0 (Real.arcsin (Real.pi / (b + 1)))) a with ha_right | ha_left
    · exact deadband_case2_right hb_gt ha_right (le_of_lt ha1)
    · exact deadband_case2_left hb_gt ha0 ha_left

/-- **Theorem 3d (Complete Analytic Deadband Lemma — Arbitrary Friction `μ > 0`):**
For EVERY `μ > 0`, EVERY `0 < a < μ`, and EVERY `b > a`:
  `V_star μ b ≤ V0 μ a + C_half_star (-a) b μ`.
Deadband reversals (`|x| < μ`) NEVER improve on the global optimal value function `V_star`! -/
theorem deadband_no_advantage {μ a b : ℝ} (hμ : 0 < μ) (ha0 : 0 < a) (haμ : a < μ) (hab : a < b) :
    V_star μ b ≤ V0 μ a + C_half_star (-a) b μ := by
  have hb0 : 0 < b := lt_trans ha0 hab
  have ha'_0 : 0 < a / μ := div_pos ha0 hμ
  have ha'_1 : a / μ < 1 := (div_lt_one hμ).mpr haμ
  have ha'b' : a / μ < b / μ := div_lt_div_of_pos_right hab hμ
  have hunit := deadband_no_advantage_unit ha'_0 ha'_1 ha'b'
  have hmul := mul_le_mul_of_nonneg_left hunit (sq_nonneg μ)
  have h1 : μ ^ 2 * V_star 1 (b / μ) = V_star μ b := (V_star_scaling hμ hb0).symm
  have h2 : μ ^ 2 * V0 1 (a / μ) = V0 μ a := by
    rw [V0_scaling (by norm_num : (0 : ℝ) < 1) ha'_0, V0_scaling hμ ha0]
    have hrat : (1 : ℝ) / (a / μ) = μ / a := by field_simp [ne_of_gt hμ, ne_of_gt ha0]
    rw [hrat]; field_simp [ne_of_gt hμ]
  have h3 : μ ^ 2 * C_half_star (-(a / μ)) (b / μ) 1 = C_half_star (-a) b μ := by
    rw [C_half_star_eq_V0_shift (by linarith : 0 < -(a / μ) + 1) (by linarith : -(a / μ) < b / μ),
        C_half_star_eq_V0_shift (by linarith : 0 < -a + μ) (by linarith : -a < b)]
    have hμ1 : 0 < -a + μ := by linarith
    have hd1 : 0 < b - -a := by linarith
    have hμ2 : 0 < -(a / μ) + 1 := by linarith
    have hd2 : 0 < b / μ - -(a / μ) := by linarith
    rw [V0_scaling hμ2 hd2, V0_scaling hμ1 hd1]
    have hrat : (-(a / μ) + 1) / (b / μ - -(a / μ)) = (-a + μ) / (b - -a) := by
      have hμ0 := ne_of_gt hμ
      have hden1 : b - -a ≠ 0 := ne_of_gt hd1
      have hden2 : b / μ - -(a / μ) ≠ 0 := ne_of_gt hd2
      field_simp [hμ0, hden1, hden2]
    rw [hrat]; field_simp [ne_of_gt hμ]
  rw [mul_add, h1, h2, h3] at hmul
  exact hmul

/-! ### 5. Master Global Bellman Subsolution & Optimality Over ALL Finite-Reversal Chains -/

/-- **Theorem 3e (Master Bellman Subsolution — Arbitrary Upward Monotone Half-Cycle):**
For ANY `μ > 0`, ANY duration `T > 0`, and ANY upward monotone `C²` half-cycle (`x' ≥ 0`)
solving `x'' + x + μ = u` from rest (`x(0) = xa, x'(0) = 0`) to rest (`x(T) = xb, x'(T) = 0`)
with `xa < xb`:
  `V_star μ |xb| ≤ V_star μ |xa| + ∫₀ᵀ u(t)² dt`! -/
theorem bellman_subsolution_upward {μ T xa xb : ℝ} (hμ : 0 < μ) (hT : 0 < T) (hab : xa < xb)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - x t - μ) t)
    (hmono : ∀ t ∈ Set.Icc 0 T, 0 ≤ x' t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx0 : x 0 = xa) (hx'0 : x' 0 = 0) (hxT : x T = xb) (hx'T : x' T = 0) :
    V_star μ |xb| ≤ V_star μ |xa| + ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  have hint_nn : 0 ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 :=
    intervalIntegral.integral_nonneg (le_of_lt hT) (fun _ _ => sq_nonneg _)
  rcases le_or_gt |xb| |xa| with hle | hgt
  · exact le_trans (V_star_mono hμ (abs_nonneg xb) hle) (by linarith)
  · -- Since `xa < xb` and `|xa| < |xb|`, we MUST have `0 < xb`!
    have hxb_pos : 0 < xb := by
      by_contra hle0; push Not at hle0
      have h1 : |xb| = -xb := abs_of_nonpos hle0
      have h2 : |xa| = -xa := abs_of_nonpos (by linarith)
      linarith
    rw [abs_of_pos hxb_pos] at hgt ⊢
    rcases lt_trichotomy xa 0 with hxa_neg | rfl | hxa_pos
    · -- Opposite-sign arc (`xa < 0 < xb`, `-xa < xb`)
      set a := -xa
      have ha_pos : 0 < a := by dsimp only [a]; linarith
      have ha_lt_b : a < xb := by rw [abs_of_neg hxa_neg] at hgt; exact hgt
      rw [abs_of_neg hxa_neg]
      rcases lt_or_ge a μ with ha_dead | ha_ge_mu
      · -- Deadband reversal (`0 < a < μ`)
        have hlow := half_cycle_global_lower_regime1 hT (by dsimp only [a] at ha_dead; linarith : 0 < xa + μ) hab
          hx hx' hmono hu_cont hx0 hx'0 hxT hx'T
        have hdb := deadband_no_advantage hμ ha_pos ha_dead ha_lt_b
        have hVeq := V_star_eq_V0_of_le_mu hμ ha_pos (le_of_lt ha_dead)
        have hxa_eq : -a = xa := by dsimp only [a]; ring
        rw [hxa_eq] at hdb
        rw [show -xa = a from rfl, hVeq]
        linarith
      · -- Regime II reversal (`a ≥ μ`)
        have hlow := half_cycle_global_lower_regime2 hT (by dsimp only [a] at ha_ge_mu; linarith : xa + μ ≤ 0)
          (by dsimp only [a] at ha_lt_b; linarith : 0 ≤ xa + xb + 2 * μ) hab
          hx hx' hmono hu_cont hx0 hx'0 hxT hx'T
        unfold C_half_star at hlow
        simp only [show ¬(0 < xa + μ) by dsimp only [a] at ha_ge_mu; linarith, ↓reduceIte] at hlow
        have hrev := bellman_subsolution_reversal_ge_mu hμ ha_ge_mu ha_lt_b
        have hrew : xa + xb + 2 * μ = xb - a + 2 * μ := by dsimp only [a]; ring
        rw [hrew] at hlow
        rw [show -xa = a from rfl]
        linarith
    · -- Starting from origin (`xa = 0 < xb`)
      rw [abs_zero, V_star_zero, zero_add]
      have hlow := half_cycle_global_lower_regime1 hT (by linarith : 0 < (0 : ℝ) + μ) hab
        hx hx' hmono hu_cont hx0 hx'0 hxT hx'T
      have hV0_eq : V0 μ xb = C_half_star 0 xb μ := by unfold V0; simp [hxb_pos]
      exact le_trans (V_star_le_V0 hμ hxb_pos) (by linarith)
    · -- Same-sign continuation (`0 < xa < xb`)
      rw [abs_of_pos hxa_pos]
      have hlow := half_cycle_global_lower_regime1 hT (by linarith : 0 < xa + μ) hab
        hx hx' hmono hu_cont hx0 hx'0 hxT hx'T
      have hss := bellman_subsolution_same_sign hμ hxa_pos hab
      linarith

/-- **Theorem 3f (Master Bellman Subsolution — Arbitrary Downward Monotone Half-Cycle):**
By odd symmetry `(x, u) ↦ (-x, -u)`, every downward monotone `C²` half-cycle (`x' ≤ 0`)
solving `x'' + x - μ = u` from rest to rest satisfies `V_star μ |xb| ≤ V_star μ |xa| + ∫₀ᵀ u(t)² dt`! -/
theorem bellman_subsolution_downward {μ T xa xb : ℝ} (hμ : 0 < μ) (hT : 0 < T) (hba : xb < xa)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - x t + μ) t)
    (hmono : ∀ t ∈ Set.Icc 0 T, x' t ≤ 0)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx0 : x 0 = xa) (hx'0 : x' 0 = 0) (hxT : x T = xb) (hx'T : x' T = 0) :
    V_star μ |xb| ≤ V_star μ |xa| + ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  have hup := bellman_subsolution_upward (μ := μ) (T := T) (xa := -xa) (xb := -xb)
    hμ hT (by linarith)
    (x := fun t => -x t) (x' := fun t => -x' t) (u := fun t => -u t)
    (fun t ht => (hx t ht).neg)
    (fun t ht => by convert (hx' t ht).neg using 1; ring)
    (fun t ht => by linarith [hmono t ht])
    hu_cont.neg
    (by simp [hx0]) (by simp [hx'0]) (by simp [hxT]) (by simp [hx'T])
  rw [abs_neg, abs_neg] at hup
  simpa only [neg_sq] using hup

/-- **Theorem 3g (GLOBAL OPTIMALITY OVER ALL FINITE-REVERSAL PIECEWISE-MONOTONE TRAJECTORIES):**
For EVERY `μ > 0`, EVERY number of monotone half-cycles `N : ℕ`, EVERY sequence of rest turning
points `x_pt : Fin (N + 1) → ℝ` starting at rest from the origin (`x_pt 0 = 0`) and reaching
`|x_pt N| ≥ 1`, and EVERY collection of upward or downward monotone `C²` half-cycles connecting
`x_pt j` to `x_pt (j+1)` (including arbitrary deadband reversals, same-sign continuations,
backtracking, or multi-reversal resonance):
  `E_star μ ≤ ∑ j : Fin N, ∫ t in (0 : ℝ)..(T j), (u j t) ^ 2`!
Together with exact attainment (`regime1_optimal_trajectory`, `regime2_optimal_trajectory`,
`EK_exact_parametric`), this proves `E_star μ = ⨅ K : ℕ, EK K μ` is the EXACT global minimum
Arias energy! -/
theorem global_optimality_all_chains {μ : ℝ} (hμ : 0 < μ) (N : ℕ)
    (x_pt : Fin (N + 1) → ℝ)
    (hstart : x_pt ⟨0, Nat.zero_lt_succ N⟩ = 0)
    (htarget : 1 ≤ |x_pt ⟨N, Nat.lt_succ_self N⟩|)
    (T : Fin N → ℝ) (x x' u : Fin N → ℝ → ℝ)
    (hstep : ∀ j : Fin N,
      (0 < T j ∧ ContinuousOn (u j) (Set.Icc 0 (T j)) ∧
       x j 0 = x_pt j.castSucc ∧ x' j 0 = 0 ∧ x j (T j) = x_pt j.succ ∧ x' j (T j) = 0 ∧
       (∀ t ∈ Set.Icc 0 (T j), HasDerivAt (x j) (x' j t) t)) ∧
      ((x_pt j.castSucc < x_pt j.succ ∧
        (∀ t ∈ Set.Icc 0 (T j), HasDerivAt (x' j) (u j t - x j t - μ) t) ∧
        (∀ t ∈ Set.Icc 0 (T j), 0 ≤ x' j t)) ∨
       (x_pt j.succ < x_pt j.castSucc ∧
        (∀ t ∈ Set.Icc 0 (T j), HasDerivAt (x' j) (u j t - x j t + μ) t) ∧
        (∀ t ∈ Set.Icc 0 (T j), x' j t ≤ 0)) ∨
       x_pt j.castSucc = x_pt j.succ)) :
    E_star μ ≤ ∑ j : Fin N, ∫ t in (0 : ℝ)..(T j), u j t ^ 2 := by
  have hstep_ineq : ∀ j : Fin N,
      V_star μ |x_pt j.succ| - V_star μ |x_pt j.castSucc| ≤ ∫ t in (0 : ℝ)..(T j), u j t ^ 2 := by
    intro j
    obtain ⟨⟨hTj, hu_c, hx0, hx'0, hxT, hx'T, hx_d⟩, hdir⟩ := hstep j
    rcases hdir with ⟨hlt, hx'_d, hm⟩ | ⟨hgt, hx'_d, hm⟩ | heq
    · linarith [bellman_subsolution_upward hμ hTj hlt hx_d hx'_d hm hu_c hx0 hx'0 hxT hx'T]
    · linarith [bellman_subsolution_downward hμ hTj hgt hx_d hx'_d hm hu_c hx0 hx'0 hxT hx'T]
    · rw [heq, sub_self]
      exact intervalIntegral.integral_nonneg (le_of_lt hTj) (fun _ _ => sq_nonneg _)
  have htel : ∀ (M : ℕ) (f : Fin (M + 1) → ℝ),
      ∑ j : Fin M, (f j.succ - f j.castSucc) = f ⟨M, Nat.lt_succ_self M⟩ - f ⟨0, Nat.zero_lt_succ M⟩ := by
    intro M
    induction M with
    | zero => intro f; simp
    | succ M ih =>
      intro f
      rw [Fin.sum_univ_castSucc]
      have hih := ih (fun i => f i.castSucc)
      have hrew : ∀ i : Fin M, f i.castSucc.succ - f i.castSucc.castSucc =
          f i.succ.castSucc - f i.castSucc.castSucc := fun _ => rfl
      simp_rw [hrew]; rw [hih]
      have hl : (Fin.last M).succ = ⟨M + 1, Nat.lt_succ_self (M + 1)⟩ := rfl
      have hc : (Fin.last M).castSucc = ⟨M, by omega⟩ := rfl
      have hcM : (⟨M, Nat.lt_succ_self M⟩ : Fin (M + 1)).castSucc = ⟨M, by omega⟩ := rfl
      have hc0 : (⟨0, Nat.zero_lt_succ M⟩ : Fin (M + 1)).castSucc = ⟨0, Nat.zero_lt_succ (M + 1)⟩ := rfl
      rw [hl, hc, hcM, hc0]; ring
  have hsum_le := Finset.sum_le_sum (fun j (_ : j ∈ Finset.univ) => hstep_ineq j)
  rw [htel N (fun i => V_star μ |x_pt i|), hstart, abs_zero, V_star_zero, sub_zero] at hsum_le
  have htarget_le : E_star μ ≤ V_star μ |x_pt ⟨N, Nat.lt_succ_self N⟩| := by
    rw [← V_star_at_one μ]
    exact V_star_mono hμ (by norm_num) htarget
  exact le_trans htarget_le hsum_le

end FrictionIsolator
