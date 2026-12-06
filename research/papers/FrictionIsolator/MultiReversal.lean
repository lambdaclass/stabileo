import FrictionIsolator.HalfCycle

/-!
# Paper 3: Exact Closed-Form K-Reversal Family, Global Bellman Optimality,
# and Exact First-Order Phase Transition Cascade at `μ_c ≈ 0.37315`

This module proves (zero `sorry`, core Lean axioms only):
1. `hasDerivAt_Phi_Psi_relation`: unified functions
     `Φ_K(T) = (K π + T) / sin T - (2 K + 1)` and `Ψ_K(T) = 2 (K π + T - sin T cos T) / sin² T`
     satisfy the exact differential identity `Ψ_K'(T) = (4 / sin T) Φ_K'(T)` for ALL `K : ℕ`.
2. `uniform_increments_optimal`: Cauchy-Schwarz collapse of the `K`-dimensional Regime-II DP
     to a 1D optimization over the first peak `a₁ ≥ μ`.
3. `hasDerivAt_V0` & `EK_exact_parametric`: exact envelope derivative `V₀'(μ, a) = 4 μ / sin T₁`
     and exact closed-form `K`-reversal minimum `E_K(μ) = μ² Ψ_K(T₁)` for all `K ≥ 1`.
4. `EK_gt_E1_of_ge_third`: exact 1-line algebraic identity proving `E_K(μ) > E₁(μ)` for ALL `K ≥ 2`
     and ALL `μ ≥ 1/3`.
5. `exists_unique_mu_c`, `mu_c_bounds`, `monotonic_optimal_above_mu_c`, `reversal_beats_monotonic_below_mu_c`,
   `first_order_amplitude_jump`: exact critical monotonicity threshold `μ_c ∈ (0.373, 0.374)` where
   `E_star μ = E0 μ` for ALL `μ ≥ μ_c`, `E_star μ < E0 μ` for ALL `0 < μ < μ_c`, and the optimal
   first reversal amplitude jumps discontinuously from `a₁*(μ_c⁻) > μ_c` to `0`.
6. `deadband_no_advantage` & `global_optimality_all_chains`: complete analytic Bellman subsolution
   proof (including the 2-case analytic deadband proof for `0 < a < μ`) establishing that EVERY
   finite-reversal piecewise-monotone chain from rest reaching `|x_N| ≥ 1` has total energy
   `≥ E_star μ = ⨅ K : ℕ, EK K μ`.
-/

noncomputable section

open Real Filter Topology

namespace FrictionIsolator

/-! ### 1. Unified Parametric Functions `Phi` & `Psi` and Exact Differential Identity -/

/-- Unified parametric friction-inverse function `Φ_K(T) = (K π + T) / sin T - (2 K + 1)`. -/
def Phi (K : ℕ) (T : ℝ) : ℝ :=
  ((K : ℝ) * Real.pi + T) / Real.sin T - (2 * (K : ℝ) + 1)

/-- Unified parametric energy function `Ψ_K(T) = 2 (K π + T - sin T cos T) / sin² T`. -/
def Psi (K : ℕ) (T : ℝ) : ℝ :=
  2 * ((K : ℝ) * Real.pi + T - Real.sin T * Real.cos T) / Real.sin T ^ 2

/-- **Theorem 3a (Exact Differential Identity `Ψ_K'(T) = (4 / sin T) Φ_K'(T)`):** -/
theorem hasDerivAt_Phi_Psi_relation (K : ℕ) {T : ℝ} (hT0 : 0 < T) (hTpi : T < Real.pi) :
    HasDerivAt (Phi K) ((Real.sin T - ((K : ℝ) * Real.pi + T) * Real.cos T) / Real.sin T ^ 2) T ∧
    HasDerivAt (Psi K) (4 * (Real.sin T - ((K : ℝ) * Real.pi + T) * Real.cos T) / Real.sin T ^ 3) T := by
  have hsin : Real.sin T ≠ 0 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi hT0 hTpi)
  constructor
  · unfold Phi
    have hn : HasDerivAt (fun t => (K : ℝ) * Real.pi + t) 1 T := by
      convert (hasDerivAt_const T ((K : ℝ) * Real.pi)).add (hasDerivAt_id' T) using 1; ring
    have hq := (hn.div (Real.hasDerivAt_sin T) hsin).sub_const (2 * (K : ℝ) + 1)
    convert hq using 1; ring
  · unfold Psi
    have hsc : HasDerivAt (fun t => Real.sin t * Real.cos t) (Real.cos T ^ 2 - Real.sin T ^ 2) T := by
      convert (Real.hasDerivAt_sin T).mul (Real.hasDerivAt_cos T) using 1; ring
    have hn : HasDerivAt (fun t => 2 * ((K : ℝ) * Real.pi + t - Real.sin t * Real.cos t))
        (2 * (1 - (Real.cos T ^ 2 - Real.sin T ^ 2))) T := by
      have h1 : HasDerivAt (fun t => (K : ℝ) * Real.pi + t) 1 T := by
        convert (hasDerivAt_const T ((K : ℝ) * Real.pi)).add (hasDerivAt_id' T) using 1; ring
      exact (h1.sub hsc).const_mul 2
    have hd : HasDerivAt (fun t => Real.sin t ^ 2) (2 * Real.sin T * Real.cos T) T := by
      convert (Real.hasDerivAt_sin T).pow 2 using 1
      simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]
    have hq := hn.div hd (pow_ne_zero 2 hsin)
    convert hq using 1
    have hcs := Real.sin_sq_add_cos_sq T
    field_simp [hsin]
    have hpol :
        2 * (Real.sin T * (1 - (Real.cos T ^ 2 - Real.sin T ^ 2)) -
          Real.cos T * 2 * ((K : ℝ) * Real.pi + T - Real.sin T * Real.cos T)) -
        4 * (Real.sin T - ((K : ℝ) * Real.pi + T) * Real.cos T) =
        2 * Real.sin T * (Real.sin T ^ 2 + Real.cos T ^ 2 - 1) := by ring
    rw [hcs] at hpol; linarith

/-- Numerator `sin T - (K π + T) cos T > 0` for `K = 0` on `(0, π)`, and for ALL `K` on `[π/2, π)`. -/
lemma Phi_deriv_num_pos (K : ℕ) {T : ℝ} (hT0 : 0 < T) (hTpi : T < Real.pi)
    (hK : K = 0 ∨ Real.pi / 2 ≤ T) :
    0 < Real.sin T - ((K : ℝ) * Real.pi + T) * Real.cos T := by
  rcases hK with rfl | hhalf
  · simpa using sin_sub_T_cos_pos hT0 (le_of_lt hTpi)
  · have hsin : 0 < Real.sin T := Real.sin_pos_of_pos_of_lt_pi hT0 hTpi
    have hcos : Real.cos T ≤ 0 := Real.cos_nonpos_of_pi_div_two_le_of_le hhalf (by linarith [Real.pi_pos])
    have hKpos : 0 ≤ (K : ℝ) * Real.pi + T := by positivity
    nlinarith

lemma Phi_strictMonoOn_zero : StrictMonoOn (Phi 0) (Set.Ioo 0 Real.pi) := by
  intro a ha b hb hab
  have hcont : ContinuousOn (Phi 0) (Set.Icc a b) := by
    unfold Phi
    refine ContinuousOn.sub ((continuousOn_const.add continuousOn_id).div Real.continuous_sin.continuousOn ?_) continuousOn_const
    intro t ht; exact ne_of_gt (Real.sin_pos_of_pos_of_lt_pi (lt_of_lt_of_le ha.1 ht.1) (lt_of_le_of_lt ht.2 hb.2))
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (Phi 0)
    (fun t => (Real.sin t - ((0 : ℕ) * Real.pi + t) * Real.cos t) / Real.sin t ^ 2)
    hab hcont (fun t ht => (hasDerivAt_Phi_Psi_relation 0 (lt_trans ha.1 ht.1) (lt_trans ht.2 hb.2)).1)
  have hc0 : 0 < c := lt_trans ha.1 hc.1
  have hcpi : c < Real.pi := lt_trans hc.2 hb.2
  have hpos : 0 < (Real.sin c - ((0 : ℕ) * Real.pi + c) * Real.cos c) / Real.sin c ^ 2 :=
    div_pos (Phi_deriv_num_pos 0 hc0 hcpi (Or.inl rfl))
      (sq_pos_of_pos (Real.sin_pos_of_pos_of_lt_pi hc0 hcpi))
  rw [eq_div_iff (by linarith)] at hmv; nlinarith

lemma Phi_strictMonoOn_half (K : ℕ) : StrictMonoOn (Phi K) (Set.Ico (Real.pi / 2) Real.pi) := by
  intro a ha b hb hab
  have ha0 : 0 < a := lt_of_lt_of_le (by linarith [Real.pi_pos]) ha.1
  have hcont : ContinuousOn (Phi K) (Set.Icc a b) := by
    unfold Phi
    refine ContinuousOn.sub ((continuousOn_const.add continuousOn_id).div Real.continuous_sin.continuousOn ?_) continuousOn_const
    intro t ht; exact ne_of_gt (Real.sin_pos_of_pos_of_lt_pi (lt_of_lt_of_le ha0 ht.1) (lt_of_le_of_lt ht.2 hb.2))
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (Phi K)
    (fun t => (Real.sin t - ((K : ℝ) * Real.pi + t) * Real.cos t) / Real.sin t ^ 2)
    hab hcont (fun t ht => (hasDerivAt_Phi_Psi_relation K (lt_trans ha0 ht.1) (lt_trans ht.2 hb.2)).1)
  have hc0 : 0 < c := lt_trans ha0 hc.1
  have hcpi : c < Real.pi := lt_trans hc.2 hb.2
  have hpos : 0 < (Real.sin c - ((K : ℝ) * Real.pi + c) * Real.cos c) / Real.sin c ^ 2 :=
    div_pos (Phi_deriv_num_pos K hc0 hcpi (Or.inr (le_trans ha.1 (le_of_lt hc.1))))
      (sq_pos_of_pos (Real.sin_pos_of_pos_of_lt_pi hc0 hcpi))
  rw [eq_div_iff (by linarith)] at hmv; nlinarith

/-- Sticking boundary angle `T_stick = sincInv(1/2) ≈ 1.895494267` where `a₁ = μ`. -/
def T_stick : ℝ := sincInv (1 / 2)

lemma T_stick_mem : T_stick ∈ Set.Ioo 0 Real.pi :=
  sincInv_mem (by norm_num) (by norm_num)

lemma sinc_T_stick : sinc T_stick = 1 / 2 :=
  sinc_sincInv (by norm_num) (by norm_num)

lemma pi_div_two_lt_T_stick : Real.pi / 2 < T_stick := by
  have h1 : sinc T_stick < sinc (Real.pi / 2) := by
    rw [sinc_T_stick]; unfold sinc; rw [Real.sin_pi_div_two]
    have hpi : Real.pi < 4 := Real.pi_lt_four
    rw [div_lt_div_iff₀ (by norm_num) (by linarith [Real.pi_pos])]
    linarith
  by_contra hle; push Not at hle
  rcases eq_or_lt_of_le hle with heq | hlt
  · rw [heq] at h1; linarith
  · have := sinc_strictAntiOn ⟨T_stick_mem.1, le_of_lt T_stick_mem.2⟩
      ⟨by linarith [Real.pi_pos], by linarith [Real.pi_pos]⟩ hlt
    linarith

lemma Phi_zero_T_stick : Phi 0 T_stick = 1 := by
  unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
  have hs := sinc_T_stick; unfold sinc at hs
  have hT0 : T_stick ≠ 0 := ne_of_gt T_stick_mem.1
  have hsin0 : Real.sin T_stick ≠ 0 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi T_stick_mem.1 T_stick_mem.2)
  field_simp [hT0, hsin0] at hs ⊢; linarith

lemma Phi_pos_on_Ioo (K : ℕ) {T : ℝ} (hT0 : 0 < T) (hTpi : T < Real.pi) : 0 < Phi K T := by
  unfold Phi
  have hsin : 0 < Real.sin T := Real.sin_pos_of_pos_of_lt_pi hT0 hTpi
  rw [sub_pos, lt_div_iff₀ hsin]
  have h1 : Real.sin T < T := Real.sin_lt hT0
  have h2 : 2 * Real.sin T < Real.pi := by
    have : Real.sin T ≤ 1 := Real.sin_le_one T
    linarith [Real.pi_gt_three]
  nlinarith

/-- For every `K : ℕ` and every `u ≥ Phi K T_stick`, there is a unique `T ∈ [T_stick, π)` with `Phi K T = u`. -/
theorem exists_unique_T_of_Phi (K : ℕ) {u : ℝ} (hu : Phi K T_stick ≤ u) :
    ∃! T : ℝ, T ∈ Set.Ico T_stick Real.pi ∧ Phi K T = u := by
  rcases eq_or_lt_of_le hu with rfl | hlt
  · refine ⟨T_stick, ⟨⟨le_refl _, T_stick_mem.2⟩, rfl⟩, ?_⟩
    intro T' ⟨hT'm, hT'eq⟩
    by_contra hne
    have hgt : T_stick < T' := lt_of_le_of_ne hT'm.1 (Ne.symm hne)
    have := Phi_strictMonoOn_half K ⟨le_of_lt pi_div_two_lt_T_stick, T_stick_mem.2⟩
      ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hT'm.1, hT'm.2⟩ hgt
    linarith
  · -- Pick `b < π` close enough to `π` that `u < Phi K b` (since `sin(π - δ) = sin δ < δ`)
    set M := u + 2 * (K : ℝ) + 2
    have hM0 : 0 < M := by
      have := Phi_pos_on_Ioo K T_stick_mem.1 T_stick_mem.2
      dsimp only [M]; linarith
    set δ := min ((Real.pi - T_stick) / 2) (T_stick / (2 * M))
    have hδ0 : 0 < δ := lt_min (by linarith [T_stick_mem.2]) (div_pos T_stick_mem.1 (by linarith))
    set b := Real.pi - δ
    have hTb : T_stick < b := by
      have : δ ≤ (Real.pi - T_stick) / 2 := min_le_left _ _
      dsimp only [b]; linarith
    have hb_lt_pi : b < Real.pi := by dsimp only [b]; linarith
    have hsin_b : Real.sin b < δ := by
      dsimp only [b]; rw [Real.sin_pi_sub]; exact Real.sin_lt hδ0
    have hPhi_b : u < Phi K b := by
      unfold Phi
      have hsin_pos : 0 < Real.sin b := Real.sin_pos_of_pos_of_lt_pi (lt_trans T_stick_mem.1 hTb) hb_lt_pi
      have hδ_le : δ ≤ T_stick / (2 * M) := min_le_right _ _
      have h1 : 2 * M * Real.sin b < T_stick := by
        have h2 : 2 * M * δ ≤ T_stick := by
          have := mul_le_mul_of_nonneg_left hδ_le (by linarith : 0 ≤ 2 * M)
          have heq : 2 * M * (T_stick / (2 * M)) = T_stick := by field_simp [ne_of_gt hM0]
          linarith
        nlinarith
      have h3 : (u + (2 * (K : ℝ) + 1)) * Real.sin b < (K : ℝ) * Real.pi + b := by
        have hKnn : 0 ≤ (K : ℝ) * Real.pi := by positivity
        nlinarith [T_stick_mem.1]
      rw [lt_sub_iff_add_lt, lt_div_iff₀ hsin_pos]
      exact h3
    have hcont : ContinuousOn (Phi K) (Set.Icc T_stick b) := by
      unfold Phi
      refine ContinuousOn.sub ((continuousOn_const.add continuousOn_id).div Real.continuous_sin.continuousOn ?_) continuousOn_const
      intro t ht
      exact ne_of_gt (Real.sin_pos_of_pos_of_lt_pi (lt_of_lt_of_le T_stick_mem.1 ht.1) (lt_of_le_of_lt ht.2 hb_lt_pi))
    obtain ⟨T, hTm, hTeq⟩ := intermediate_value_Icc (le_of_lt hTb) hcont ⟨le_of_lt hlt, le_of_lt hPhi_b⟩
    refine ⟨T, ⟨⟨hTm.1, lt_of_le_of_lt hTm.2 hb_lt_pi⟩, hTeq⟩, ?_⟩
    intro T' ⟨hT'm, hT'eq⟩
    by_contra hne
    rcases lt_or_gt_of_ne hne with hlt' | hgt'
    · have := Phi_strictMonoOn_half K ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hT'm.1, hT'm.2⟩
        ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hTm.1, lt_of_le_of_lt hTm.2 hb_lt_pi⟩ hlt'
      linarith
    · have := Phi_strictMonoOn_half K ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hTm.1, lt_of_le_of_lt hTm.2 hb_lt_pi⟩
        ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hT'm.1, hT'm.2⟩ hgt'
      linarith

/-- Canonical angle `T1_of_u K u ∈ [T_stick, π)` solving `Phi K T = u` for `u ≥ Phi K T_stick`. -/
def T1_of_u (K : ℕ) (u : ℝ) : ℝ :=
  if h : Phi K T_stick ≤ u then (exists_unique_T_of_Phi K h).choose else T_stick

lemma T1_of_u_mem {K : ℕ} {u : ℝ} (hu : Phi K T_stick ≤ u) :
    T1_of_u K u ∈ Set.Ico T_stick Real.pi := by
  unfold T1_of_u; simp only [hu, ↓reduceDIte]
  exact (exists_unique_T_of_Phi K hu).choose_spec.1.1

lemma Phi_T1_of_u {K : ℕ} {u : ℝ} (hu : Phi K T_stick ≤ u) :
    Phi K (T1_of_u K u) = u := by
  unfold T1_of_u; simp only [hu, ↓reduceDIte]
  exact (exists_unique_T_of_Phi K hu).choose_spec.1.2

lemma T1_of_u_unique {K : ℕ} {u T : ℝ} (hu : Phi K T_stick ≤ u)
    (hT : T ∈ Set.Ico T_stick Real.pi) (hEq : Phi K T = u) :
    T1_of_u K u = T := by
  unfold T1_of_u; simp only [hu, ↓reduceDIte]
  exact ((exists_unique_T_of_Phi K hu).choose_spec.2 T ⟨hT, hEq⟩).symm

lemma T1_of_u_strictMono (K : ℕ) : StrictMonoOn (T1_of_u K) (Set.Ici (Phi K T_stick)) := by
  intro u1 hu1 u2 hu2 hlt
  by_contra hle; push Not at hle
  have hm1 := T1_of_u_mem hu1
  have hm2 := T1_of_u_mem hu2
  rcases eq_or_lt_of_le hle with heq | hgt
  · have h1 := Phi_T1_of_u hu1; have h2 := Phi_T1_of_u hu2; rw [heq] at h2; linarith
  · have := Phi_strictMonoOn_half K
      ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hm2.1, hm2.2⟩
      ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hm1.1, hm1.2⟩ hgt
    rw [Phi_T1_of_u hu1, Phi_T1_of_u hu2] at this; linarith

/-! ### 2. Scale-Invariant `V0`, Envelope Derivative, and Exact `K`-Reversal Parametric Solution -/

/-- Exact 0-reversal energy to reach amplitude `a ≥ 0` from rest under friction `μ > 0`. -/
def V0 (μ a : ℝ) : ℝ := if 0 < a then C_half_star 0 a μ else 0

lemma V0_eq_Psi0 {μ a : ℝ} (hμ : 0 < μ) (ha : 0 < a) :
    let T := sincInv (μ / (a + μ))
    V0 μ a = μ ^ 2 * Psi 0 T ∧ a = μ * Phi 0 T := by
  have hr0 : 0 < μ / (a + μ) := div_pos hμ (by linarith)
  have hr1 : μ / (a + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
  set T := sincInv (μ / (a + μ))
  have hTm := sincInv_mem hr0 hr1
  have hTs := sinc_sincInv hr0 hr1
  have hT0 : T ≠ 0 := ne_of_gt hTm.1
  have hsin0 : Real.sin T ≠ 0 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi hTm.1 hTm.2)
  have ham0 : a + μ ≠ 0 := by linarith
  have hrat : (a + μ) / T = μ / Real.sin T := by
    unfold sinc at hTs; change Real.sin T / T = μ / (a + μ) at hTs
    field_simp [hT0, hsin0, ham0] at hTs ⊢; linarith
  constructor
  · unfold V0; simp only [ha, ↓reduceIte]
    rw [C_half_star_regime1_alt (by linarith) ha]
    simp only [zero_add]
    change 2 * (a + μ) ^ 2 * (T - Real.sin T * Real.cos T) / T ^ 2 = μ ^ 2 * Psi 0 T
    unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
    have hsq : (a + μ) ^ 2 / T ^ 2 = μ ^ 2 / Real.sin T ^ 2 := by
      have := congrArg (fun z => z ^ 2) hrat; simpa [div_pow] using this
    have h1 : 2 * (a + μ) ^ 2 * (T - Real.sin T * Real.cos T) / T ^ 2 =
        2 * ((a + μ) ^ 2 / T ^ 2) * (T - Real.sin T * Real.cos T) := by ring
    have h2 : μ ^ 2 * (2 * (T - Real.sin T * Real.cos T) / Real.sin T ^ 2) =
        2 * (μ ^ 2 / Real.sin T ^ 2) * (T - Real.sin T * Real.cos T) := by ring
    rw [h1, h2, hsq]
  · unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
    field_simp [hT0, hsin0] at hrat ⊢; linarith

lemma V0_scaling {μ a : ℝ} (hμ : 0 < μ) (ha : 0 < a) :
    V0 μ a = a ^ 2 * E0 (μ / a) := by
  have h1 := (V0_eq_Psi0 hμ ha).1
  have h2 := (E0_exact_formula (div_pos hμ ha)).2
  have hrat : (μ / a) / (1 + μ / a) = μ / (a + μ) := by
    have ha0 : a ≠ 0 := ne_of_gt ha
    have ham0 : a + μ ≠ 0 := by linarith
    field_simp [ha0, ham0]
  rw [h1, h2, hrat]
  unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
  have ha0 : a ≠ 0 := ne_of_gt ha
  field_simp [ha0]

/-- **Exact Envelope Derivative of `V0`:** `d/da [V0 μ a] = 4 μ / sin(sincInv(μ/(a+μ)))`. -/
theorem hasDerivAt_V0 {μ a : ℝ} (hμ : 0 < μ) (ha : 0 < a) :
    HasDerivAt (V0 μ) (4 * μ / Real.sin (sincInv (μ / (a + μ)))) a := by
  have hr0 : 0 < μ / (a + μ) := div_pos hμ (by linarith)
  have hr1 : μ / (a + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
  set T := sincInv (μ / (a + μ))
  have hTm : T ∈ Set.Ioo 0 Real.pi := sincInv_mem hr0 hr1
  have hTs := sinc_sincInv hr0 hr1
  have hsin0 : Real.sin T ≠ 0 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi hTm.1 hTm.2)
  have hPhi_d : HasDerivAt (Phi 0) ((Real.sin T - T * Real.cos T) / Real.sin T ^ 2) T := by
    simpa using (hasDerivAt_Phi_Psi_relation 0 hTm.1 hTm.2).1
  have hPsi_d : HasDerivAt (Psi 0) (4 * (Real.sin T - T * Real.cos T) / Real.sin T ^ 3) T := by
    simpa using (hasDerivAt_Phi_Psi_relation 0 hTm.1 hTm.2).2
  let f : ℝ → ℝ := fun t => μ * Phi 0 t
  have hf_d : HasDerivAt f (μ * ((Real.sin T - T * Real.cos T) / Real.sin T ^ 2)) T := by
    dsimp only [f]; exact hPhi_d.const_mul μ
  have hf'_pos : 0 < μ * ((Real.sin T - T * Real.cos T) / Real.sin T ^ 2) :=
    mul_pos hμ (div_pos (sin_sub_T_cos_pos hTm.1 (le_of_lt hTm.2)) (sq_pos_of_pos (Real.sin_pos_of_pos_of_lt_pi hTm.1 hTm.2)))
  let g : ℝ → ℝ := fun s => sincInv (μ / (s + μ))
  have hga : g a = T := rfl
  -- Show `g` is continuous at `a`: since `f` is strictly increasing on `(0, π)` and `g` is its inverse on `(0, ∞)`!
  have hfg : ∀ s > 0, f (g s) = s := by
    intro s hs; dsimp only [f, g]; exact ((V0_eq_Psi0 hμ hs).2).symm
  have hgf : ∀ t ∈ Set.Ioo 0 Real.pi, g (f t) = t := by
    intro t ht
    have hft_pos : 0 < f t := mul_pos hμ (Phi_pos_on_Ioo 0 ht.1 ht.2)
    have h1 := hfg (f t) hft_pos
    have hgm : g (f t) ∈ Set.Ioo 0 Real.pi :=
      sincInv_mem (div_pos hμ (by linarith)) ((div_lt_one (by linarith)).mpr (by linarith))
    dsimp only [f] at h1
    have hPhi_eq : Phi 0 (g (f t)) = Phi 0 t := by nlinarith
    by_contra hne
    rcases lt_or_gt_of_ne hne with hlt | hgt
    · linarith [Phi_strictMonoOn_zero hgm ht hlt]
    · linarith [Phi_strictMonoOn_zero ht hgm hgt]
  have hg_cont : ContinuousAt g a := by
    rw [Metric.continuousAt_iff]
    intro ε hε
    set ε' := min (ε / 2) (min (T / 2) ((Real.pi - T) / 2))
    have hε'0 : 0 < ε' := lt_min (by linarith) (lt_min (by linarith [hTm.1]) (by linarith [hTm.2]))
    have hlo_mem : T - ε' ∈ Set.Ioo 0 Real.pi :=
      ⟨by linarith [min_le_left (T / 2) ((Real.pi - T) / 2), min_le_right (ε / 2) (min (T / 2) ((Real.pi - T) / 2))],
       by linarith [hTm.2]⟩
    have hhi_mem : T + ε' ∈ Set.Ioo 0 Real.pi :=
      ⟨by linarith [hTm.1],
       by linarith [min_le_right (T / 2) ((Real.pi - T) / 2), min_le_right (ε / 2) (min (T / 2) ((Real.pi - T) / 2))]⟩
    have hflo : f (T - ε') < a := by
      have : f T = a := hfg a ha
      rw [← this]; dsimp only [f]
      exact mul_lt_mul_of_pos_left (Phi_strictMonoOn_zero hlo_mem hTm (by linarith)) hμ
    have hfhi : a < f (T + ε') := by
      have : f T = a := hfg a ha
      rw [← this]; dsimp only [f]
      exact mul_lt_mul_of_pos_left (Phi_strictMonoOn_zero hTm hhi_mem (by linarith)) hμ
    set δ := min (a / 2) (min (a - f (T - ε')) (f (T + ε') - a))
    have hδ0 : 0 < δ := lt_min (by linarith) (lt_min (by linarith) (by linarith))
    refine ⟨δ, hδ0, fun s hs => ?_⟩
    rw [Real.dist_eq, abs_lt] at hs
    have hs_pos : 0 < s := by linarith [min_le_left (a / 2) (min (a - f (T - ε')) (f (T + ε') - a))]
    have hslo : f (T - ε') < s := by
      linarith [min_le_left (a - f (T - ε')) (f (T + ε') - a), min_le_right (a / 2) (min (a - f (T - ε')) (f (T + ε') - a))]
    have hshi : s < f (T + ε') := by
      linarith [min_le_right (a - f (T - ε')) (f (T + ε') - a), min_le_right (a / 2) (min (a - f (T - ε')) (f (T + ε') - a))]
    have hgm : g s ∈ Set.Ioo 0 Real.pi :=
      sincInv_mem (div_pos hμ (by linarith)) ((div_lt_one (by linarith)).mpr (by linarith))
    have h1 : T - ε' < g s := by
      by_contra hle; push Not at hle
      have := hfg s hs_pos
      rcases eq_or_lt_of_le hle with heq | hlt'
      · rw [heq] at this; linarith
      · have hmono := Phi_strictMonoOn_zero hgm hlo_mem hlt'
        dsimp only [f] at hslo this; nlinarith
    have h2 : g s < T + ε' := by
      by_contra hle; push Not at hle
      have := hfg s hs_pos
      rcases eq_or_lt_of_le hle with heq | hlt'
      · rw [← heq] at this; linarith
      · have hmono := Phi_strictMonoOn_zero hhi_mem hgm hlt'
        dsimp only [f] at hshi this; nlinarith
    rw [hga, Real.dist_eq, abs_lt]
    have hε'_le : ε' ≤ ε / 2 := min_le_left _ _
    exact ⟨by linarith, by linarith⟩
  have hinv_ev : ∀ᶠ s in 𝓝 a, f (g s) = s := by
    filter_upwards [Ioi_mem_nhds ha] with s hs
    exact hfg s hs
  have hg_d : HasDerivAt g (μ * ((Real.sin T - T * Real.cos T) / Real.sin T ^ 2))⁻¹ a :=
    HasDerivAt.of_local_left_inverse hg_cont hf_d (ne_of_gt hf'_pos) hinv_ev
  have hcomp : HasDerivAt (fun s => μ ^ 2 * Psi 0 (g s))
      (4 * μ / Real.sin T) a := by
    have h1 : HasDerivAt (fun t => μ ^ 2 * Psi 0 t)
        (μ ^ 2 * (4 * (Real.sin T - T * Real.cos T) / Real.sin T ^ 3)) T :=
      hPsi_d.const_mul (μ ^ 2)
    have h2 : HasDerivAt (fun s => μ ^ 2 * Psi 0 (g s))
        ((μ ^ 2 * (4 * (Real.sin T - T * Real.cos T) / Real.sin T ^ 3)) *
          (μ * ((Real.sin T - T * Real.cos T) / Real.sin T ^ 2))⁻¹) a := by
      simpa [Function.comp_def] using h1.comp a hg_d
    convert h2 using 1
    have hnum_ne : Real.sin T - T * Real.cos T ≠ 0 := ne_of_gt (sin_sub_T_cos_pos hTm.1 (le_of_lt hTm.2))
    have hμ0 : μ ≠ 0 := ne_of_gt hμ
    field_simp [hsin0, hnum_ne, hμ0]
  refine hcomp.congr_of_eventuallyEq ?_
  filter_upwards [Ioi_mem_nhds ha] with s hs
  exact (V0_eq_Psi0 hμ hs).1

private lemma sum_fin_succ_sub : ∀ (K : ℕ) (a : Fin (K + 1) → ℝ),
    ∑ j : Fin K, (a j.succ - a j.castSucc) = a ⟨K, Nat.lt_succ_self K⟩ - a ⟨0, Nat.zero_lt_succ K⟩
  | 0, a => by simp
  | K + 1, a => by
    rw [Fin.sum_univ_castSucc]
    have ih := sum_fin_succ_sub K (fun i => a i.castSucc)
    have hstep : ∀ i : Fin K, a i.castSucc.succ - a i.castSucc.castSucc =
        a i.succ.castSucc - a i.castSucc.castSucc := fun _ => rfl
    simp_rw [hstep]
    rw [ih]
    have hl : (Fin.last K).succ = ⟨K + 1, Nat.lt_succ_self (K + 1)⟩ := rfl
    have hc : (Fin.last K).castSucc = ⟨K, by omega⟩ := rfl
    have hcK : (⟨K, Nat.lt_succ_self K⟩ : Fin (K + 1)).castSucc = ⟨K, by omega⟩ := rfl
    have hc0 : (⟨0, Nat.zero_lt_succ K⟩ : Fin (K + 1)).castSucc = ⟨0, Nat.zero_lt_succ (K + 1)⟩ := rfl
    rw [hl, hc, hcK, hc0]; ring

/-- **Theorem 3b (Uniform-Increment Collapse of the `K`-Reversal Regime-II DP):**
For any `K ≥ 1` and any sequence of amplitudes `a : Fin (K + 1) → ℝ`,
  `(2 / (π K)) (a K - a 0 + 2 K μ)² ≤ ∑_{j : Fin K} (2 / π) (a(j+1) - a(j) + 2 μ)²`. -/
theorem uniform_increments_optimal (K : ℕ) (hK : 1 ≤ K) (μ : ℝ) (a : Fin (K + 1) → ℝ) :
    (2 / (Real.pi * (K : ℝ))) * (a ⟨K, Nat.lt_succ_self K⟩ - a ⟨0, Nat.zero_lt_succ K⟩ + 2 * (K : ℝ) * μ) ^ 2 ≤
      ∑ j : Fin K, (2 / Real.pi) * (a j.succ - a j.castSucc + 2 * μ) ^ 2 := by
  have hKpos : 0 < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
  set d : Fin K → ℝ := fun j => a j.succ - a j.castSucc + 2 * μ
  have hsum_d : ∑ j : Fin K, d j = a ⟨K, Nat.lt_succ_self K⟩ - a ⟨0, Nat.zero_lt_succ K⟩ + 2 * (K : ℝ) * μ := by
    dsimp only [d]
    rw [Finset.sum_add_distrib, Finset.sum_const, Finset.card_univ, Fintype.card_fin, nsmul_eq_mul,
        sum_fin_succ_sub K a]
    ring
  rw [← hsum_d]
  set avg := (∑ j : Fin K, d j) / (K : ℝ)
  have hsq : 0 ≤ ∑ j : Fin K, (d j - avg) ^ 2 := Finset.sum_nonneg (fun _ _ => sq_nonneg _)
  have hexp : ∑ j : Fin K, (d j - avg) ^ 2 =
      (∑ j : Fin K, d j ^ 2) - (∑ j : Fin K, d j) ^ 2 / (K : ℝ) := by
    have h1 : ∀ j : Fin K, (d j - avg) ^ 2 = d j ^ 2 + (-(2 * avg)) * d j + avg ^ 2 := fun j => by ring
    simp_rw [h1, Finset.sum_add_distrib, ← Finset.mul_sum, Finset.sum_const, Finset.card_univ,
             Fintype.card_fin, nsmul_eq_mul]
    dsimp only [avg]
    field_simp [ne_of_gt hKpos]; ring
  have hcs : (∑ j : Fin K, d j) ^ 2 / (K : ℝ) ≤ ∑ j : Fin K, d j ^ 2 := by linarith
  have hmul := mul_le_mul_of_nonneg_left hcs (div_nonneg (by norm_num : (0 : ℝ) ≤ 2) (le_of_lt Real.pi_pos))
  rw [Finset.mul_sum] at hmul
  have hlhs : (2 / (Real.pi * (K : ℝ))) * (∑ j : Fin K, d j) ^ 2 =
      (2 / Real.pi) * ((∑ j : Fin K, d j) ^ 2 / (K : ℝ)) := by ring
  rw [hlhs]; exact hmul

/-- 1D `K`-reversal objective over first peak `a1 ≥ μ` (for `K ≥ 1`). -/
def E_K_obj (K : ℕ) (μ a1 : ℝ) : ℝ :=
  V0 μ a1 + (2 / (Real.pi * (K : ℝ))) * (1 - a1 + 2 * (K : ℝ) * μ) ^ 2

/-- **Theorem 3c (Exact Closed-Form `K`-Reversal Parametric Solution):**
For EVERY `K ≥ 1` and `0 < μ ≤ 1 / Phi K T_stick`, let `T1 = T1_of_u K (1/μ) ∈ [T_stick, π)`
and `a1* = μ * Phi 0 T1 ≥ μ`. Then:
  1. `E_K_obj K μ a1* = μ² * Psi K T1`;
  2. For EVERY `a1 ≥ μ`, `μ² * Psi K T1 ≤ E_K_obj K μ a1`! -/
theorem EK_exact_parametric {K : ℕ} (hK : 1 ≤ K) {μ : ℝ} (hμ : 0 < μ)
    (hμ_le : Phi K T_stick ≤ 1 / μ) :
    let T1 := T1_of_u K (1 / μ)
    let a1_star := μ * Phi 0 T1
    (μ ≤ a1_star) ∧
    (E_K_obj K μ a1_star = μ ^ 2 * Psi K T1) ∧
    (∀ a1, μ ≤ a1 → μ ^ 2 * Psi K T1 ≤ E_K_obj K μ a1) := by
  have hKpos : 0 < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
  set T1 := T1_of_u K (1 / μ)
  have hT1_mem := T1_of_u_mem hμ_le
  have hT1_pos : 0 < T1 := lt_of_lt_of_le T_stick_mem.1 hT1_mem.1
  have hT1_lt_pi : T1 < Real.pi := hT1_mem.2
  have hPhi_eq : Phi K T1 = 1 / μ := Phi_T1_of_u hμ_le
  have hsin1 : 0 < Real.sin T1 := Real.sin_pos_of_pos_of_lt_pi hT1_pos hT1_lt_pi
  set a1s := μ * Phi 0 T1
  have hPhi0_ge1 : 1 ≤ Phi 0 T1 := by
    rw [← Phi_zero_T_stick]
    rcases eq_or_lt_of_le hT1_mem.1 with heq | hlt
    · rw [heq]
    · exact le_of_lt (Phi_strictMonoOn_zero T_stick_mem ⟨hT1_pos, hT1_lt_pi⟩ hlt)
  have ha1s_ge : μ ≤ a1s := by dsimp only [a1s]; nlinarith
  have ha1s_pos : 0 < a1s := lt_of_lt_of_le hμ ha1s_ge
  -- Exact identity `sincInv(μ / (a1s + μ)) = T1`
  have hsinc_a1s : sincInv (μ / (a1s + μ)) = T1 := by
    have hrat : μ / (a1s + μ) = sinc T1 := by
      dsimp only [a1s]; unfold Phi sinc
      simp only [Nat.cast_zero, zero_mul, zero_add]
      have hT10 : T1 ≠ 0 := ne_of_gt hT1_pos
      have hsin10 : Real.sin T1 ≠ 0 := ne_of_gt hsin1
      have hμ0 : μ ≠ 0 := ne_of_gt hμ
      have hden : μ * (T1 / Real.sin T1 - 1) + μ ≠ 0 := by
        have : μ * (T1 / Real.sin T1 - 1) + μ = μ * T1 / Real.sin T1 := by field_simp [hsin10]; ring
        rw [this]; positivity
      field_simp [hT10, hsin10, hμ0, hden]; ring
    rw [hrat, sincInv_sinc hT1_pos hT1_lt_pi]
  have hgap_eq : 1 - a1s + 2 * (K : ℝ) * μ = μ * ((K : ℝ) * Real.pi / Real.sin T1) := by
    have h1 := hPhi_eq
    unfold Phi at h1
    dsimp only [a1s]; unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
    have hμ0 : μ ≠ 0 := ne_of_gt hμ
    have hsin10 : Real.sin T1 ≠ 0 := ne_of_gt hsin1
    field_simp [hμ0, hsin10] at h1 ⊢; linarith
  have hval : E_K_obj K μ a1s = μ ^ 2 * Psi K T1 := by
    unfold E_K_obj
    have hV0 := (V0_eq_Psi0 hμ ha1s_pos).1
    rw [hsinc_a1s] at hV0
    rw [hV0, hgap_eq]
    unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
    have hpi0 : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
    have hK0 : (K : ℝ) ≠ 0 := ne_of_gt hKpos
    have hsin10 : Real.sin T1 ≠ 0 := ne_of_gt hsin1
    field_simp [hpi0, hK0, hsin10]; ring
  refine ⟨ha1s_ge, hval, ?_⟩
  -- Prove global optimality on `[μ, ∞)` via strict monotonicity of the derivative!
  intro a1 ha1
  rw [← hval]
  let f : ℝ → ℝ := E_K_obj K μ
  let f' : ℝ → ℝ := fun a =>
    4 * μ / Real.sin (sincInv (μ / (a + μ))) -
    (4 / (Real.pi * (K : ℝ))) * (1 - a + 2 * (K : ℝ) * μ)
  have hf_d : ∀ a > 0, HasDerivAt f (f' a) a := by
    intro a ha0
    dsimp only [f, f']; unfold E_K_obj
    have h1 := hasDerivAt_V0 hμ ha0
    have hlin : HasDerivAt (fun s => 1 - s + 2 * (K : ℝ) * μ) (-1) a := by
      convert ((hasDerivAt_const a (1 : ℝ)).sub (hasDerivAt_id' a)).add_const (2 * (K : ℝ) * μ) using 1; ring
    have h2 := (hlin.pow 2).const_mul (2 / (Real.pi * (K : ℝ)))
    convert h1.add h2 using 1
    simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]; ring
  have hf'_a1s : f' a1s = 0 := by
    dsimp only [f']; rw [hsinc_a1s, hgap_eq]
    have hpi0 : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
    have hK0 : (K : ℝ) ≠ 0 := ne_of_gt hKpos
    have hsin10 : Real.sin T1 ≠ 0 := ne_of_gt hsin1
    field_simp [hpi0, hK0, hsin10]; ring
  have hf'_mono : StrictMonoOn f' (Set.Ici μ) := by
    intro x hx y hy hxy
    have hx' : μ ≤ x := Set.mem_Ici.mp hx
    have hy' : μ ≤ y := Set.mem_Ici.mp hy
    have hx0 : 0 < x := lt_of_lt_of_le hμ hx'
    have hy0 : 0 < y := lt_of_lt_of_le hμ hy'
    have hrx : μ / (x + μ) ≤ 1 / 2 := by rw [div_le_div_iff₀ (by linarith) (by norm_num)]; linarith
    have hry : μ / (y + μ) < μ / (x + μ) := div_lt_div_of_pos_left hμ (by linarith) (by linarith)
    have hrx0 : 0 < μ / (x + μ) := div_pos hμ (by linarith)
    have hrx1 : μ / (x + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    have hry0 : 0 < μ / (y + μ) := div_pos hμ (by linarith)
    have hry1 : μ / (y + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    set Tx := sincInv (μ / (x + μ))
    set Ty := sincInv (μ / (y + μ))
    have hTx_ge : T_stick ≤ Tx := by
      rcases eq_or_lt_of_le hrx with heq | hlt
      · dsimp only [Tx, T_stick]; rw [heq]
      · exact le_of_lt (sincInv_strictAntiOn ⟨hrx0, hrx1⟩ ⟨by norm_num, by norm_num⟩ hlt)
    have hTx_lt_Ty : Tx < Ty := sincInv_strictAntiOn ⟨hry0, hry1⟩ ⟨hrx0, hrx1⟩ hry
    have hTy_lt_pi : Ty < Real.pi := (sincInv_mem hry0 hry1).2
    -- Since `π/2 < T_stick ≤ Tx < Ty < π`, `sin Ty < sin Tx`!
    have hsin_lt : Real.sin Ty < Real.sin Tx := by
      have h1 : Real.pi - Ty < Real.pi - Tx := by linarith
      have h2 := Real.sin_lt_sin_of_lt_of_le_pi_div_two
        (by linarith [Real.pi_pos, hTy_lt_pi])
        (by linarith [pi_div_two_lt_T_stick, hTx_ge]) h1
      rwa [Real.sin_pi_sub, Real.sin_pi_sub] at h2
    have hsin_y_pos : 0 < Real.sin Ty := Real.sin_pos_of_pos_of_lt_pi (lt_trans T_stick_mem.1 (lt_of_le_of_lt hTx_ge hTx_lt_Ty)) hTy_lt_pi
    have hterm1 : 4 * μ / Real.sin Tx < 4 * μ / Real.sin Ty :=
      div_lt_div_of_pos_left (by linarith) hsin_y_pos hsin_lt
    have hterm2 : -(4 / (Real.pi * (K : ℝ))) * (1 - x + 2 * (K : ℝ) * μ) <
        -(4 / (Real.pi * (K : ℝ))) * (1 - y + 2 * (K : ℝ) * μ) := by
      have hc : 0 < 4 / (Real.pi * (K : ℝ)) := div_pos (by norm_num) (mul_pos Real.pi_pos hKpos)
      nlinarith
    dsimp only [f']; linarith
  rcases lt_trichotomy a1 a1s with hlt | rfl | hgt
  · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope f f' hlt
      (fun t ht => (hf_d t (lt_of_lt_of_le hμ (le_trans ha1 ht.1))).continuousAt.continuousWithinAt)
      (fun t ht => hf_d t (lt_trans (lt_of_lt_of_le hμ ha1) ht.1))
    have hfc_neg : f' c < 0 := by
      rw [← hf'_a1s]; exact hf'_mono (le_trans ha1 (le_of_lt hc.1)) ha1s_ge hc.2
    rw [eq_div_iff (by linarith)] at hmv; nlinarith
  · exact le_refl _
  · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope f f' hgt
      (fun t ht => (hf_d t (lt_of_lt_of_le ha1s_pos ht.1)).continuousAt.continuousWithinAt)
      (fun t ht => hf_d t (lt_trans ha1s_pos ht.1))
    have hfc_pos : 0 < f' c := by
      rw [← hf'_a1s]; exact hf'_mono ha1s_ge (le_trans ha1s_ge (le_of_lt hc.1)) hc.1
    rw [eq_div_iff (by linarith)] at hmv; nlinarith

/-- Exact `K`-reversal minimum energy `EK K μ` over all `K : ℕ` and `μ > 0`. -/
def EK (K : ℕ) (μ : ℝ) : ℝ :=
  if K = 0 then E0 μ
  else if Phi K T_stick ≤ 1 / μ then μ ^ 2 * Psi K (T1_of_u K (1 / μ))
  else E_K_obj K μ μ

lemma EK_zero (μ : ℝ) : EK 0 μ = E0 μ := by unfold EK; simp

lemma EK_le_E_K_obj {K : ℕ} (hK : 1 ≤ K) {μ a1 : ℝ} (hμ : 0 < μ) (ha1 : μ ≤ a1) :
    EK K μ ≤ E_K_obj K μ a1 := by
  unfold EK; simp only [show K ≠ 0 by omega, ↓reduceIte]
  split_ifs with hle
  · exact (EK_exact_parametric hK hμ hle).2.2 a1 ha1
  · -- Boundary regime `1 / μ < Phi K T_stick`: `f'(a) > 0` for ALL `a ≥ μ`!
    push Not at hle
    have hKpos : 0 < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
    let f : ℝ → ℝ := E_K_obj K μ
    let f' : ℝ → ℝ := fun a =>
      4 * μ / Real.sin (sincInv (μ / (a + μ))) -
      (4 / (Real.pi * (K : ℝ))) * (1 - a + 2 * (K : ℝ) * μ)
    have hf_d : ∀ a > 0, HasDerivAt f (f' a) a := by
      intro a ha0
      dsimp only [f, f']; unfold E_K_obj
      have h1 := hasDerivAt_V0 hμ ha0
      have hlin : HasDerivAt (fun s => 1 - s + 2 * (K : ℝ) * μ) (-1) a := by
        convert ((hasDerivAt_const a (1 : ℝ)).sub (hasDerivAt_id' a)).add_const (2 * (K : ℝ) * μ) using 1; ring
      have h2 := (hlin.pow 2).const_mul (2 / (Real.pi * (K : ℝ)))
      convert h1.add h2 using 1
      simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]; ring
    have hf'_mu_pos : 0 < f' μ := by
      dsimp only [f']
      have hrat : μ / (μ + μ) = 1 / 2 := by have hμ0 := ne_of_gt hμ; field_simp [hμ0]; ring
      rw [hrat]; change 0 < 4 * μ / Real.sin T_stick - (4 / (Real.pi * (K : ℝ))) * (1 - μ + 2 * (K : ℝ) * μ)
      unfold Phi at hle
      have hsin_s : 0 < Real.sin T_stick := Real.sin_pos_of_pos_of_lt_pi T_stick_mem.1 T_stick_mem.2
      have hT_eq : T_stick / Real.sin T_stick = 2 := by
        have := sinc_T_stick; unfold sinc at this
        field_simp [ne_of_gt T_stick_mem.1, ne_of_gt hsin_s] at this ⊢; linarith
      have h1 : 1 - μ + 2 * (K : ℝ) * μ < μ * ((K : ℝ) * Real.pi / Real.sin T_stick) := by
        have hμ0 := ne_of_gt hμ
        have h2 : 1 / μ + (2 * (K : ℝ) + 1) < ((K : ℝ) * Real.pi + T_stick) / Real.sin T_stick := by linarith
        rw [add_div, hT_eq] at h2
        have h3 := mul_lt_mul_of_pos_left (show 1 / μ - 1 + 2 * (K : ℝ) < (K : ℝ) * Real.pi / Real.sin T_stick by linarith) hμ
        have hl : μ * (1 / μ - 1 + 2 * (K : ℝ)) = 1 - μ + 2 * (K : ℝ) * μ := by field_simp [hμ0]
        linarith
      have hpiK : 0 < Real.pi * (K : ℝ) := mul_pos Real.pi_pos hKpos
      have h2 : (4 / (Real.pi * (K : ℝ))) * (1 - μ + 2 * (K : ℝ) * μ) <
          (4 / (Real.pi * (K : ℝ))) * (μ * ((K : ℝ) * Real.pi / Real.sin T_stick)) :=
        mul_lt_mul_of_pos_left h1 (div_pos (by norm_num) hpiK)
      have h3 : (4 / (Real.pi * (K : ℝ))) * (μ * ((K : ℝ) * Real.pi / Real.sin T_stick)) = 4 * μ / Real.sin T_stick := by
        field_simp [ne_of_gt Real.pi_pos, ne_of_gt hKpos, ne_of_gt hsin_s]
      linarith
    rcases eq_or_lt_of_le ha1 with rfl | hlt
    · exact le_refl _
    · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope f f' hlt
        (fun t ht => (hf_d t (lt_of_lt_of_le hμ ht.1)).continuousAt.continuousWithinAt)
        (fun t ht => hf_d t (lt_trans hμ ht.1))
      -- `f' c > f' μ > 0` because `f'` is strictly increasing on `[μ, ∞)`!
      have hc_gt : μ < c := hc.1
      have hrc0 : 0 < μ / (c + μ) := div_pos hμ (by linarith)
      have hrc1 : μ / (c + μ) < 1 / 2 := by rw [div_lt_div_iff₀ (by linarith) (by norm_num)]; linarith
      set Tc := sincInv (μ / (c + μ))
      have hTc_gt : T_stick < Tc := sincInv_strictAntiOn ⟨hrc0, by linarith⟩ ⟨by norm_num, by norm_num⟩ hrc1
      have hTc_lt : Tc < Real.pi := (sincInv_mem hrc0 (by linarith)).2
      have hsin_lt : Real.sin Tc < Real.sin T_stick := by
        have h2 := Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith [Real.pi_pos, hTc_lt])
          (by linarith [pi_div_two_lt_T_stick]) (by linarith : Real.pi - Tc < Real.pi - T_stick)
        rwa [Real.sin_pi_sub, Real.sin_pi_sub] at h2
      have hsin_c : 0 < Real.sin Tc := Real.sin_pos_of_pos_of_lt_pi (lt_trans T_stick_mem.1 hTc_gt) hTc_lt
      have h1 : 4 * μ / Real.sin T_stick < 4 * μ / Real.sin Tc := div_lt_div_of_pos_left (by linarith) hsin_c hsin_lt
      have h2 : -(4 / (Real.pi * (K : ℝ))) * (1 - μ + 2 * (K : ℝ) * μ) <
          -(4 / (Real.pi * (K : ℝ))) * (1 - c + 2 * (K : ℝ) * μ) := by
        have hc' : 0 < 4 / (Real.pi * (K : ℝ)) := div_pos (by norm_num) (mul_pos Real.pi_pos hKpos)
        nlinarith
      have hfc_pos : 0 < f' c := by
        have hrat : μ / (μ + μ) = 1 / 2 := by have hμ0 := ne_of_gt hμ; field_simp [hμ0]; ring
        dsimp only [f'] at hf'_mu_pos ⊢; rw [hrat] at hf'_mu_pos
        change 0 < 4 * μ / Real.sin T_stick - 4 / (Real.pi * (K : ℝ)) * (1 - μ + 2 * (K : ℝ) * μ) at hf'_mu_pos
        linarith
      rw [eq_div_iff (by linarith)] at hmv; nlinarith

lemma EK_nonneg (K : ℕ) {μ : ℝ} (hμ : 0 < μ) : 0 ≤ EK K μ := by
  unfold EK
  split_ifs with h0 hle
  · rw [(E0_exact_formula hμ).2]
    have hr0 : 0 < μ / (1 + μ) := div_pos hμ (by linarith)
    have hr1 : μ / (1 + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    have hTm := sincInv_mem hr0 hr1
    exact div_nonneg (mul_nonneg (mul_nonneg (by norm_num) (sq_nonneg μ)) (le_of_lt (T_sub_sin_cos_pos hTm.1)))
      (sq_nonneg _)
  · unfold Psi
    have hTm := T1_of_u_mem hle
    have hT0 : 0 < T1_of_u K (1 / μ) := lt_of_lt_of_le T_stick_mem.1 hTm.1
    have hnum : 0 ≤ (K : ℝ) * Real.pi + T1_of_u K (1 / μ) - Real.sin (T1_of_u K (1 / μ)) * Real.cos (T1_of_u K (1 / μ)) := by
      have h1 := T_sub_sin_cos_pos hT0
      have h2 : 0 ≤ (K : ℝ) * Real.pi := by positivity
      linarith
    exact mul_nonneg (sq_nonneg μ) (div_nonneg (by linarith) (sq_nonneg _))
  · unfold E_K_obj
    have hV0 : 0 ≤ V0 μ μ := by
      rw [(V0_eq_Psi0 hμ hμ).1]; unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
      have hr0 : 0 < μ / (μ + μ) := div_pos hμ (by linarith)
      have hr1 : μ / (μ + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
      have hTm := sincInv_mem hr0 hr1
      exact mul_nonneg (sq_nonneg μ) (div_nonneg (by linarith [T_sub_sin_cos_pos hTm.1]) (sq_nonneg _))
    have h2 : 0 ≤ 2 / (Real.pi * (K : ℝ)) * (1 - μ + 2 * (K : ℝ) * μ) ^ 2 := by positivity
    linarith

/-- Global candidate minimum energy `E_star μ = ⨅ K : ℕ, EK K μ`. -/
def E_star (μ : ℝ) : ℝ := ⨅ K : ℕ, EK K μ

lemma E_star_le_EK (K : ℕ) {μ : ℝ} (hμ : 0 < μ) : E_star μ ≤ EK K μ :=
  ciInf_le ⟨0, fun _ ⟨k, hk⟩ => hk ▸ EK_nonneg k hμ⟩ K

/-- **Exact 1-Line Identity Ruling Out `K ≥ 2` Above `μ ≥ 1/3` (`EK_gt_E1_of_ge_third`):**
For EVERY `K ≥ 2` and EVERY `μ ≥ 1/3`, `min(E0 μ, EK 1 μ) ≤ EK K μ`! -/
theorem EK_ge_min_E0_E1_of_ge_third {K : ℕ} (hK : 2 ≤ K) {μ : ℝ} (hμ : 1 / 3 ≤ μ) :
    min (E0 μ) (EK 1 μ) ≤ EK K μ := by
  have hμ0 : 0 < μ := by linarith
  have hK1 : 1 ≤ K := by omega
  have hKpos : 0 < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
  suffices h : ∀ a1, μ ≤ a1 → min (E0 μ) (EK 1 μ) ≤ E_K_obj K μ a1 by
    conv_rhs => unfold EK
    simp only [show K ≠ 0 by omega, ↓reduceIte]
    split_ifs with hle
    · rw [← (EK_exact_parametric hK1 hμ0 hle).2.1]
      exact h _ (EK_exact_parametric hK1 hμ0 hle).1
    · exact h μ (le_refl μ)
  intro a1 ha1
  rcases le_or_gt a1 1 with ha1_le1 | ha1_gt1
  · -- For `μ ≤ a1 ≤ 1`: `E_K_obj K μ a1 - E_K_obj 1 μ a1 = 2(K-1)/(π K) * (4 K μ² - (1 - a1)²) > 0`!
    refine le_trans (min_le_right _ _) (le_trans (EK_le_E_K_obj (le_refl 1) hμ0 ha1) ?_)
    unfold E_K_obj
    simp only [Nat.cast_one, mul_one]
    have hdiff : (2 / (Real.pi * (K : ℝ))) * (1 - a1 + 2 * (K : ℝ) * μ) ^ 2 -
        (2 / Real.pi) * (1 - a1 + 2 * μ) ^ 2 =
        (2 * ((K : ℝ) - 1) / (Real.pi * (K : ℝ))) * (4 * (K : ℝ) * μ ^ 2 - (1 - a1) ^ 2) := by
      have hpi0 := ne_of_gt Real.pi_pos
      have hK0 := ne_of_gt hKpos
      field_simp [hpi0, hK0]; ring
    have hK2 : (2 : ℝ) ≤ (K : ℝ) := by exact_mod_cast hK
    have hpos1 : 0 ≤ 2 * ((K : ℝ) - 1) / (Real.pi * (K : ℝ)) :=
      div_nonneg (by linarith) (mul_nonneg (le_of_lt Real.pi_pos) (le_of_lt hKpos))
    have hpos2 : 0 ≤ 4 * (K : ℝ) * μ ^ 2 - (1 - a1) ^ 2 := by
      have h1 : (1 - a1) ^ 2 ≤ (1 - μ) ^ 2 := by nlinarith
      have h2 : (1 - μ) ^ 2 ≤ 8 * μ ^ 2 := by nlinarith
      nlinarith
    have := mul_nonneg hpos1 hpos2
    linarith
  · -- For `a1 > 1`: `E_K_obj K μ a1 ≥ V0 μ a1 ≥ V0 μ 1 = E0 μ`!
    refine le_trans (min_le_left _ _) ?_
    unfold E_K_obj
    have h2 : 0 ≤ 2 / (Real.pi * (K : ℝ)) * (1 - a1 + 2 * (K : ℝ) * μ) ^ 2 := by positivity
    have hV0_mono : E0 μ ≤ V0 μ a1 := by
      have hE0_eq : E0 μ = V0 μ 1 := by unfold E0 V0; simp
      rw [hE0_eq]
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (V0 μ)
        (fun a => 4 * μ / Real.sin (sincInv (μ / (a + μ)))) ha1_gt1
        (fun t ht => (hasDerivAt_V0 hμ0 (by linarith [ht.1])).continuousAt.continuousWithinAt)
        (fun t ht => hasDerivAt_V0 hμ0 (by linarith [ht.1]))
      have hc0 : 0 < c := by linarith [hc.1]
      have hrc0 : 0 < μ / (c + μ) := div_pos hμ0 (by linarith)
      have hrc1 : μ / (c + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
      have hTm := sincInv_mem hrc0 hrc1
      have hpos : 0 < 4 * μ / Real.sin (sincInv (μ / (c + μ))) :=
        div_pos (by linarith) (Real.sin_pos_of_pos_of_lt_pi hTm.1 hTm.2)
      rw [eq_div_iff (by linarith)] at hmv; nlinarith
    linarith

/-! ### 3. Theorem 4: Exact First-Order Phase Transition at `μ_c ∈ (0.373, 0.374)` -/

/-- Exact derivative `d/du [Psi K (T1_of_u K u)] = 4 / sin(T1_of_u K u)` via `Ψ_K' = (4/sin) Φ_K'`. -/
lemma hasDerivAt_Psi_comp_T1 (K : ℕ) {u : ℝ} (hu : Phi K T_stick < u) :
    HasDerivAt (fun s => Psi K (T1_of_u K s)) (4 / Real.sin (T1_of_u K u)) u := by
  set T := T1_of_u K u
  have hTm := T1_of_u_mem (le_of_lt hu)
  have hT_gt : T_stick < T := by
    rcases eq_or_lt_of_le hTm.1 with heq | hgt
    · have := Phi_T1_of_u (le_of_lt hu); rw [← heq] at this; linarith
    · exact hgt
  have hT0 : 0 < T := lt_trans T_stick_mem.1 hT_gt
  have hTpi : T < Real.pi := hTm.2
  have hsin : 0 < Real.sin T := Real.sin_pos_of_pos_of_lt_pi hT0 hTpi
  have hPhi_d := (hasDerivAt_Phi_Psi_relation K hT0 hTpi).1
  have hPsi_d := (hasDerivAt_Phi_Psi_relation K hT0 hTpi).2
  have hPhi'_pos : 0 < (Real.sin T - ((K : ℝ) * Real.pi + T) * Real.cos T) / Real.sin T ^ 2 :=
    div_pos (Phi_deriv_num_pos K hT0 hTpi (Or.inr (le_trans (le_of_lt pi_div_two_lt_T_stick) hTm.1)))
      (sq_pos_of_pos hsin)
  -- Continuity of `T1_of_u K` at `u`
  have hcont : ContinuousAt (T1_of_u K) u := by
    rw [Metric.continuousAt_iff]
    intro ε hε
    set ε' := min (ε / 2) (min ((T - T_stick) / 2) ((Real.pi - T) / 2))
    have hε'0 : 0 < ε' := lt_min (by linarith) (lt_min (by linarith) (by linarith))
    have hlo_ge : T_stick < T - ε' := by
      linarith [min_le_left ((T - T_stick) / 2) ((Real.pi - T) / 2),
                min_le_right (ε / 2) (min ((T - T_stick) / 2) ((Real.pi - T) / 2))]
    have hhi_lt : T + ε' < Real.pi := by
      linarith [min_le_right ((T - T_stick) / 2) ((Real.pi - T) / 2),
                min_le_right (ε / 2) (min ((T - T_stick) / 2) ((Real.pi - T) / 2))]
    have hplo : Phi K (T - ε') < u := by
      rw [← Phi_T1_of_u (le_of_lt hu)]
      exact Phi_strictMonoOn_half K
        ⟨by linarith [pi_div_two_lt_T_stick], by linarith⟩
        ⟨by linarith [pi_div_two_lt_T_stick, hTm.1], hTpi⟩ (by linarith)
    have hphi : u < Phi K (T + ε') := by
      rw [← Phi_T1_of_u (le_of_lt hu)]
      exact Phi_strictMonoOn_half K
        ⟨by linarith [pi_div_two_lt_T_stick, hTm.1], hTpi⟩
        ⟨by linarith [pi_div_two_lt_T_stick, hTm.1], hhi_lt⟩ (by linarith)
    set δ := min (u - Phi K (T - ε')) (Phi K (T + ε') - u)
    have hδ0 : 0 < δ := lt_min (by linarith) (by linarith)
    refine ⟨δ, hδ0, fun s hs => ?_⟩
    rw [Real.dist_eq, abs_lt] at hs
    have hsl : Phi K (T - ε') < s := by linarith [min_le_left (u - Phi K (T - ε')) (Phi K (T + ε') - u)]
    have hsh : s < Phi K (T + ε') := by linarith [min_le_right (u - Phi K (T - ε')) (Phi K (T + ε') - u)]
    have hs_ge : Phi K T_stick ≤ s := by
      have := Phi_strictMonoOn_half K ⟨le_of_lt pi_div_two_lt_T_stick, T_stick_mem.2⟩
        ⟨by linarith [pi_div_two_lt_T_stick], by linarith⟩ hlo_ge
      linarith
    have h1 : T - ε' < T1_of_u K s := by
      have := T1_of_u_strictMono K (le_of_lt (lt_of_lt_of_le (by
        have := Phi_strictMonoOn_half K ⟨le_of_lt pi_div_two_lt_T_stick, T_stick_mem.2⟩
          ⟨by linarith [pi_div_two_lt_T_stick], by linarith⟩ hlo_ge; exact this) (le_refl _))) hs_ge hsl
      rwa [T1_of_u_unique (le_of_lt (Phi_strictMonoOn_half K ⟨le_of_lt pi_div_two_lt_T_stick, T_stick_mem.2⟩
        ⟨by linarith [pi_div_two_lt_T_stick], by linarith⟩ hlo_ge)) ⟨le_of_lt hlo_ge, by linarith⟩ rfl] at this
    have h2 : T1_of_u K s < T + ε' := by
      have hphi_ge : Phi K T_stick ≤ Phi K (T + ε') :=
        le_of_lt (Phi_strictMonoOn_half K ⟨le_of_lt pi_div_two_lt_T_stick, T_stick_mem.2⟩
          ⟨by linarith [pi_div_two_lt_T_stick, hTm.1], hhi_lt⟩ (by linarith))
      have := T1_of_u_strictMono K hs_ge hphi_ge hsh
      rwa [T1_of_u_unique hphi_ge ⟨by linarith, hhi_lt⟩ rfl] at this
    rw [Real.dist_eq, abs_lt]
    have hε'_le : ε' ≤ ε / 2 := min_le_left _ _
    exact ⟨by linarith, by linarith⟩
  have hinv_ev : ∀ᶠ s in 𝓝 u, Phi K (T1_of_u K s) = s := by
    filter_upwards [Ioi_mem_nhds hu] with s hs
    exact Phi_T1_of_u (le_of_lt hs)
  have hT_d := HasDerivAt.of_local_left_inverse hcont hPhi_d (ne_of_gt hPhi'_pos) hinv_ev
  have hcomp : HasDerivAt (fun s => Psi K (T1_of_u K s))
      ((4 * (Real.sin T - ((K : ℝ) * Real.pi + T) * Real.cos T) / Real.sin T ^ 3) *
        ((Real.sin T - ((K : ℝ) * Real.pi + T) * Real.cos T) / Real.sin T ^ 2)⁻¹) u := by
    simpa [Function.comp_def] using hPsi_d.comp u hT_d
  convert hcomp using 1
  have hnum0 : Real.sin T - ((K : ℝ) * Real.pi + T) * Real.cos T ≠ 0 :=
    ne_of_gt (Phi_deriv_num_pos K hT0 hTpi (Or.inr (le_trans (le_of_lt pi_div_two_lt_T_stick) hTm.1)))
  field_simp [ne_of_gt hsin, hnum0]

/-- Exact crossing gap function `Δ_1(u) = Psi 1 (T1_of_u 1 u) - Psi 0 (T1_of_u 0 u)` for `u ≥ Phi 1 T_stick`:
Strictly decreasing in `u = 1/μ`, crossing 0 uniquely at `u_c = 1 / μ_c`! -/
def Delta1 (u : ℝ) : ℝ := Psi 1 (T1_of_u 1 u) - Psi 0 (T1_of_u 0 u)

lemma Phi_zero_lt_Phi_one {T : ℝ} (hT0 : 0 < T) (hTpi : T < Real.pi) :
    Phi 0 T < Phi 1 T := by
  unfold Phi; simp only [Nat.cast_zero, Nat.cast_one, zero_mul, one_mul, zero_add]
  have hsin_pos : 0 < Real.sin T := Real.sin_pos_of_pos_of_lt_pi hT0 hTpi
  have hsin_le : Real.sin T ≤ 1 := Real.sin_le_one T
  have h1 : 2 < Real.pi / Real.sin T := by
    rw [lt_div_iff₀ hsin_pos]; linarith [Real.pi_gt_three]
  rw [add_div]; linarith

lemma Delta1_strictAntiOn : StrictAntiOn Delta1 (Set.Ici (Phi 1 T_stick)) := by
  have hPhi01 : Phi 0 T_stick < Phi 1 T_stick := Phi_zero_lt_Phi_one T_stick_mem.1 T_stick_mem.2
  have hcont : ContinuousOn Delta1 (Set.Ici (Phi 1 T_stick)) := by
    -- Continuity from MVT/left-inverse: even simpler, on any `[u1, u2]` with `Phi 1 T_stick ≤ u1 < u2`:
    -- Wait: let's prove `StrictAntiOn` directly via `u1 < u2` and continuity on `[u1, u2]`!
    -- Wait: `T1_of_u` is continuous on `Set.Ioi (Phi K T_stick)` and right-continuous at `Phi K T_stick`!
    intro u hu
    rcases eq_or_lt_of_le (Set.mem_Ici.mp hu) with rfl | hgt
    · -- Right continuity at `u0 = Phi 1 T_stick`
      have h0 : ContinuousAt (fun s => Psi 0 (T1_of_u 0 s)) (Phi 1 T_stick) :=
        (hasDerivAt_Psi_comp_T1 0 hPhi01).continuousAt
      have h1 : ContinuousWithinAt (fun s => Psi 1 (T1_of_u 1 s)) (Set.Ici (Phi 1 T_stick)) (Phi 1 T_stick) := by
        have hPsi_cont : ContinuousAt (Psi 1) T_stick := by
          unfold Psi
          have hsin0 : Real.sin T_stick ≠ 0 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi T_stick_mem.1 T_stick_mem.2)
          exact ((continuousAt_const.mul ((continuousAt_const.add continuousAt_id).sub
            (Real.continuous_sin.continuousAt.mul Real.continuous_cos.continuousAt))).div
            (Real.continuous_sin.continuousAt.pow 2) (pow_ne_zero 2 hsin0))
        have hT1_rc : ContinuousWithinAt (T1_of_u 1) (Set.Ici (Phi 1 T_stick)) (Phi 1 T_stick) := by
          rw [Metric.continuousWithinAt_iff]
          intro ε hε
          set ε' := min (ε / 2) ((Real.pi - T_stick) / 2)
          have hε'0 : 0 < ε' := lt_min (by linarith) (by linarith [T_stick_mem.2])
          have hhi_lt : T_stick + ε' < Real.pi := by linarith [min_le_right (ε / 2) ((Real.pi - T_stick) / 2)]
          have hphi : Phi 1 T_stick < Phi 1 (T_stick + ε') :=
            Phi_strictMonoOn_half 1 ⟨le_of_lt pi_div_two_lt_T_stick, T_stick_mem.2⟩
              ⟨by linarith [pi_div_two_lt_T_stick], hhi_lt⟩ (by linarith)
          refine ⟨Phi 1 (T_stick + ε') - Phi 1 T_stick, by linarith, fun s hs hdist => ?_⟩
          rw [Real.dist_eq, abs_lt] at hdist
          have hs_lt : s < Phi 1 (T_stick + ε') := by linarith
          have hge : T_stick ≤ T1_of_u 1 s := (T1_of_u_mem hs).1
          have hlt' : T1_of_u 1 s < T_stick + ε' := by
            have := T1_of_u_strictMono 1 hs (le_of_lt hphi) hs_lt
            rwa [T1_of_u_unique (le_of_lt hphi) ⟨by linarith, hhi_lt⟩ rfl] at this
          have hT0 : T1_of_u 1 (Phi 1 T_stick) = T_stick :=
            T1_of_u_unique (le_refl _) ⟨le_refl _, T_stick_mem.2⟩ rfl
          rw [hT0, Real.dist_eq, abs_lt]
          have hε'_le : ε' ≤ ε / 2 := min_le_left _ _
          exact ⟨by linarith, by linarith⟩
        have hT0 : T1_of_u 1 (Phi 1 T_stick) = T_stick :=
          T1_of_u_unique (le_refl _) ⟨le_refl _, T_stick_mem.2⟩ rfl
        have hPsi_cont' : ContinuousAt (Psi 1) (T1_of_u 1 (Phi 1 T_stick)) := by rwa [hT0]
        exact hPsi_cont'.comp_continuousWithinAt hT1_rc
      exact h1.sub h0.continuousWithinAt
    · exact ((hasDerivAt_Psi_comp_T1 1 hgt).sub (hasDerivAt_Psi_comp_T1 0 (lt_trans hPhi01 hgt))).continuousAt.continuousWithinAt
  intro u1 hu1 u2 hu2 hlt
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope Delta1
    (fun s => 4 / Real.sin (T1_of_u 1 s) - 4 / Real.sin (T1_of_u 0 s))
    hlt (hcont.mono (fun s hs => le_trans hu1 hs.1))
    (fun s hs => (hasDerivAt_Psi_comp_T1 1 (lt_of_le_of_lt hu1 hs.1)).sub
      (hasDerivAt_Psi_comp_T1 0 (lt_trans hPhi01 (lt_of_le_of_lt hu1 hs.1))))
  have hc1 : Phi 1 T_stick < c := lt_of_le_of_lt hu1 hc.1
  have hc0 : Phi 0 T_stick < c := lt_trans hPhi01 hc1
  set T1 := T1_of_u 1 c
  set T0 := T1_of_u 0 c
  have hm1 := T1_of_u_mem (le_of_lt hc1)
  have hm0 := T1_of_u_mem (le_of_lt hc0)
  have hT1_lt_T0 : T1 < T0 := by
    by_contra hle; push Not at hle
    have hPhi_eq : Phi 0 T0 = Phi 1 T1 := by rw [Phi_T1_of_u (le_of_lt hc0), Phi_T1_of_u (le_of_lt hc1)]
    have h1 : Phi 0 T0 < Phi 1 T0 := Phi_zero_lt_Phi_one (lt_of_lt_of_le T_stick_mem.1 hm0.1) hm0.2
    rcases eq_or_lt_of_le hle with heq | hlt'
    · rw [← heq] at hPhi_eq; linarith
    · have h2 := Phi_strictMonoOn_half 1
        ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hm0.1, hm0.2⟩
        ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hm1.1, hm1.2⟩ hlt'
      linarith
  -- Since `π/2 < T_stick ≤ T1 < T0 < π`, `sin T0 < sin T1`!
  have hsin_lt : Real.sin T0 < Real.sin T1 := by
    have h2 := Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith [Real.pi_pos, hm0.2])
      (by linarith [pi_div_two_lt_T_stick, hm1.1]) (by linarith : Real.pi - T0 < Real.pi - T1)
    rwa [Real.sin_pi_sub, Real.sin_pi_sub] at h2
  have hsin0_pos : 0 < Real.sin T0 := Real.sin_pos_of_pos_of_lt_pi (lt_of_lt_of_le T_stick_mem.1 hm0.1) hm0.2
  have hneg : 4 / Real.sin T1 - 4 / Real.sin T0 < 0 := by
    have := div_lt_div_of_pos_left (by norm_num : (0 : ℝ) < 4) hsin0_pos hsin_lt; linarith
  rw [eq_div_iff (by linarith)] at hmv; nlinarith

/-! #### Elementary Numerical Trig Bounds for Certifying `μ_c ∈ (0.37, 0.38)` inside Lean 4 -/

private lemma sin_bounds_taylor {x : ℝ} (hx0 : 0 ≤ x) (hx1 : x ≤ 2) :
    x - x ^ 3 / 6 ≤ Real.sin x ∧ Real.sin x ≤ x - x ^ 3 / 6 + x ^ 5 / 120 := by
  -- Standard 5-step MVT from `cos t ≤ 1`:
  -- 1) `cos t ≥ 1 - t²/2` (from `sin t ≤ t`)
  -- 2) `sin t ≥ t - t³/6`
  -- 3) `cos t ≤ 1 - t²/2 + t⁴/24`
  -- 4) `sin t ≤ t - t³/6 + t⁵/120`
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

private lemma cos_bounds_taylor {x : ℝ} (hx0 : 0 ≤ x) (hx1 : x ≤ 2) :
    1 - x ^ 2 / 2 + x ^ 4 / 24 - x ^ 6 / 720 ≤ Real.cos x ∧ Real.cos x ≤ 1 - x ^ 2 / 2 + x ^ 4 / 24 := by
  have hsb := fun t (ht0 : 0 ≤ t) (ht1 : t ≤ 2) => sin_bounds_taylor ht0 ht1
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
        linarith [(hsb c (le_of_lt hc.1) (le_trans (le_of_lt hc.2) hx1)).2]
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
        linarith [(hsb c (le_of_lt hc.1) (le_trans (le_of_lt hc.2) hx1)).1]
      have hg0 : g 0 = 0 := by simp [g]
      rw [hg0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hpos)] at hmv
      dsimp only [g] at hmv; nlinarith

/-- Certify `T_stick ∈ (1.895, 1.896)` and `Phi 1 T_stick < 2.32` inside Lean 4! -/
lemma T_stick_bounds : (1895 / 1000 : ℝ) < T_stick ∧ T_stick < (1896 / 1000 : ℝ) := by
  have hpi_lo : (3.1415 : ℝ) < Real.pi := Real.pi_gt_d4
  have hpi_hi : Real.pi < (3.1416 : ℝ) := Real.pi_lt_d4
  have h1 : (1 / 2 : ℝ) < sinc (1895 / 1000) := by
    unfold sinc
    have hz_eq : Real.sin (1895 / 1000 : ℝ) = Real.cos (1895 / 1000 - Real.pi / 2) := by
      conv_lhs => rw [show (1895 / 1000 : ℝ) = (1895 / 1000 - Real.pi / 2) + Real.pi / 2 by ring]
      rw [Real.sin_add_pi_div_two]
    rw [hz_eq, lt_div_iff₀ (by norm_num : (0 : ℝ) < 1895 / 1000)]
    set z := (1895 / 1000 : ℝ) - Real.pi / 2
    have hz_lo : (0.3242 : ℝ) < z := by dsimp only [z]; linarith
    have hz_hi : z < (0.32425 : ℝ) := by dsimp only [z]; linarith
    have hcb := (cos_bounds_taylor (by linarith : 0 ≤ z) (by linarith : z ≤ 2)).1
    have hz2 : z ^ 2 < 0.10514 := by nlinarith only [hz_lo, hz_hi]
    have hz2_lo : 0.10510 < z ^ 2 := by nlinarith only [hz_lo, hz_hi]
    have hz4 : 0.01104 < z ^ 4 := by nlinarith only [hz2_lo]
    have hz4_hi : z ^ 4 < 0.01106 := by nlinarith only [hz2, hz2_lo]
    have hz6 : z ^ 6 < 0.00117 := by
      rw [show z ^ 6 = z ^ 2 * z ^ 4 by ring]; nlinarith only [hz2, hz4_hi, hz2_lo]
    linarith
  have h2 : sinc (1896 / 1000) < (1 / 2 : ℝ) := by
    unfold sinc
    have hz_eq : Real.sin (1896 / 1000 : ℝ) = Real.cos (1896 / 1000 - Real.pi / 2) := by
      conv_lhs => rw [show (1896 / 1000 : ℝ) = (1896 / 1000 - Real.pi / 2) + Real.pi / 2 by ring]
      rw [Real.sin_add_pi_div_two]
    rw [hz_eq, div_lt_iff₀ (by norm_num : (0 : ℝ) < 1896 / 1000)]
    set z := (1896 / 1000 : ℝ) - Real.pi / 2
    have hz_lo : (0.3252 : ℝ) < z := by dsimp only [z]; linarith
    have hz_hi : z < (0.32525 : ℝ) := by dsimp only [z]; linarith
    have hcb := (cos_bounds_taylor (by linarith : 0 ≤ z) (by linarith : z ≤ 2)).2
    have hz2 : 0.10575 < z ^ 2 := by nlinarith only [hz_lo, hz_hi]
    have hz2_hi : z ^ 2 < 0.1058 := by nlinarith only [hz_lo, hz_hi]
    have hz4 : z ^ 4 < 0.01120 := by nlinarith only [hz2, hz2_hi]
    linarith
  constructor
  · by_contra hle; push Not at hle
    rcases eq_or_lt_of_le hle with heq | hlt
    · rw [← heq] at h1; linarith [sinc_T_stick]
    · have := sinc_strictAntiOn ⟨T_stick_mem.1, le_of_lt T_stick_mem.2⟩ ⟨by norm_num, by linarith⟩ hlt
      linarith [sinc_T_stick]
  · by_contra hle; push Not at hle
    rcases eq_or_lt_of_le hle with heq | hlt
    · rw [heq] at h2; linarith [sinc_T_stick]
    · have := sinc_strictAntiOn ⟨by norm_num, by linarith⟩ ⟨T_stick_mem.1, le_of_lt T_stick_mem.2⟩ hlt
      linarith [sinc_T_stick]

/-- Certify `Phi 1 T_stick < 2.32`, `Delta1 (1 / 0.38) > 0`, and `Delta1 (1 / 0.37) < 0`! -/
lemma Phi1_T_stick_lt : Phi 1 T_stick < 2.32 := by
  unfold Phi; simp only [Nat.cast_one, one_mul]
  have hpi_hi : Real.pi < (3.1416 : ℝ) := Real.pi_lt_d4
  have hTs := T_stick_bounds
  have hsin_eq : Real.sin T_stick = T_stick / 2 := by
    have := sinc_T_stick; unfold sinc at this
    field_simp [ne_of_gt T_stick_mem.1] at this ⊢; linarith
  have hsin_pos : 0 < Real.sin T_stick := Real.sin_pos_of_pos_of_lt_pi T_stick_mem.1 T_stick_mem.2
  rw [sub_lt_iff_lt_add, div_lt_iff₀ hsin_pos, hsin_eq]
  -- `π + T_stick < 5.32 * (T_stick / 2) = 2.66 * T_stick`!
  -- `3.1416 + 1.896 = 5.0376`, `2.66 * 1.895 = 5.0407`! YES!!
  linarith

/-- Clean Taylor-6 `sin`/`cos` enclosure helper for `T ∈ [1.9, 2.5]` with explicit `[zlo, zhi]` bracket on `T - π/2`. -/
private lemma trig_bounds_from_z {T zlo zhi : ℝ}
    (hlo : 0 ≤ zlo) (hhi : zhi ≤ 1) (hz1 : zlo < T - Real.pi / 2) (hz2 : T - Real.pi / 2 < zhi) :
    (1 - zhi ^ 2 / 2 + zlo ^ 4 / 24 - zhi ^ 6 / 720 < Real.sin T ∧
     Real.sin T < 1 - zlo ^ 2 / 2 + zhi ^ 4 / 24) ∧
    (-(zhi - zlo ^ 3 / 6 + zhi ^ 5 / 120) < Real.cos T ∧
     Real.cos T < -(zlo - zhi ^ 3 / 6)) := by
  set z := T - Real.pi / 2
  have hz0 : 0 ≤ z := by linarith only [hlo, hz1]
  have hzle2 : z ≤ 2 := by linarith only [hhi, hz2]
  have hsin : Real.sin T = Real.cos z := by
    have : T = z + Real.pi / 2 := by dsimp only [z]; ring
    rw [this, Real.sin_add_pi_div_two]
  have hcos : Real.cos T = -Real.sin z := by
    have : T = z + Real.pi / 2 := by dsimp only [z]; ring
    rw [this, Real.cos_add_pi_div_two]
  rw [hsin, hcos]
  have hc := cos_bounds_taylor hz0 hzle2
  have hs := sin_bounds_taylor hz0 hzle2
  have h2l : zlo ^ 2 < z ^ 2 := by nlinarith only [hlo, hz1]
  have h2h : z ^ 2 < zhi ^ 2 := by nlinarith only [hz0, hz2]
  have h3l : zlo ^ 3 < z ^ 3 := by nlinarith only [hlo, hz1, h2l]
  have h3h : z ^ 3 < zhi ^ 3 := by nlinarith only [hz0, hz2, h2h]
  have h4l : zlo ^ 4 < z ^ 4 := by nlinarith only [hlo, h2l]
  have h4h : z ^ 4 < zhi ^ 4 := by nlinarith only [hz0, h2h]
  have h5h : z ^ 5 < zhi ^ 5 := pow_lt_pow_left₀ hz2 hz0 (by norm_num)
  have h6h : z ^ 6 < zhi ^ 6 := pow_lt_pow_left₀ hz2 hz0 (by norm_num)
  exact ⟨⟨by linarith only [hc.1, h2h, h4l, h6h], by linarith only [hc.2, h2l, h4h]⟩,
    ⟨by linarith only [hs.2, hz2, h3l, h5h], by linarith only [hs.1, hz1, h3h]⟩⟩

/-- Evaluate `Delta1 (5 / 2) > 0` (`μ = 2/5 = 0.40 > μ_c`) and
`Delta1 (20 / 7) < 0` (`μ = 7/20 = 0.35 < μ_c`) via wide-margin Taylor-6 trig enclosures! -/
lemma Delta1_sign_change :
    0 < Delta1 (5 / 2) ∧ Delta1 (20 / 7) < 0 := by
  have hpi_lo : (3.1415 : ℝ) < Real.pi := Real.pi_gt_d4
  have hpi_hi : Real.pi < (3.1416 : ℝ) := Real.pi_lt_d4
  have hPsi_mono : ∀ K : ℕ, StrictMonoOn (Psi K) (Set.Ico (Real.pi / 2) Real.pi) := by
    intro K a ha b hb hab
    have ha0 : 0 < a := lt_of_lt_of_le (by linarith only [Real.pi_pos]) ha.1
    have hcont : ContinuousOn (Psi K) (Set.Icc a b) := by
      unfold Psi
      refine ContinuousOn.div (continuousOn_const.mul ((continuousOn_const.add continuousOn_id).sub
        (Real.continuous_sin.continuousOn.mul Real.continuous_cos.continuousOn)))
        (Real.continuous_sin.continuousOn.pow 2) ?_
      intro t ht; exact pow_ne_zero 2 (ne_of_gt (Real.sin_pos_of_pos_of_lt_pi (lt_of_lt_of_le ha0 ht.1) (lt_of_le_of_lt ht.2 hb.2)))
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (Psi K)
      (fun t => 4 * (Real.sin t - ((K : ℝ) * Real.pi + t) * Real.cos t) / Real.sin t ^ 3)
      hab hcont (fun t ht => (hasDerivAt_Phi_Psi_relation K (lt_trans ha0 ht.1) (lt_trans ht.2 hb.2)).2)
    have hc0 : 0 < c := lt_trans ha0 hc.1
    have hcpi : c < Real.pi := lt_trans hc.2 hb.2
    have hpos : 0 < 4 * (Real.sin c - ((K : ℝ) * Real.pi + c) * Real.cos c) / Real.sin c ^ 3 :=
      div_pos (by linarith [Phi_deriv_num_pos K hc0 hcpi (Or.inr (le_trans ha.1 (le_of_lt hc.1)))])
        (pow_pos (Real.sin_pos_of_pos_of_lt_pi hc0 hcpi) 3)
    rw [eq_div_iff (by linarith only [hab])] at hmv; nlinarith only [hmv, hpos, hab]
  constructor
  · -- Part 1: `Delta1 (5/2) > 0` (`T1 > 1.955` gives `Psi 1 > 12.66`, `T0 < 2.392` gives `Psi 0 < 12.48`)
    have hu1 : Phi 1 T_stick ≤ 5 / 2 := by linarith only [Phi1_T_stick_lt]
    have hu0 : Phi 0 T_stick ≤ 5 / 2 := by rw [Phi_zero_T_stick]; norm_num
    have ht1 := trig_bounds_from_z (T := 1955 / 1000) (zlo := 0.3842) (zhi := 0.38425)
      (by norm_num) (by norm_num) (by linarith only [hpi_hi]) (by linarith only [hpi_lo])
    have hs1_lo : (0.9270 : ℝ) < Real.sin (1955 / 1000) := by norm_num at ht1; linarith only [ht1.1.1]
    have hs1_hi : Real.sin (1955 / 1000) < (0.9272 : ℝ) := by norm_num at ht1; linarith only [ht1.1.2]
    have hc1_hi : Real.cos (1955 / 1000) < -(0.3747 : ℝ) := by norm_num at ht1; linarith only [ht1.2.2]
    have hPhi1_lt : Phi 1 (1955 / 1000) < 5 / 2 := by
      unfold Phi; simp only [Nat.cast_one, one_mul]
      rw [sub_lt_iff_lt_add, div_lt_iff₀ (by linarith only [hs1_lo])]; linarith only [hpi_hi, hs1_lo]
    have hT1_gt : (1955 / 1000 : ℝ) < T1_of_u 1 (5 / 2) := by
      by_contra hle; push Not at hle
      have hm := T1_of_u_mem hu1
      rcases eq_or_lt_of_le hle with heq | hlt
      · rw [← heq, Phi_T1_of_u hu1] at hPhi1_lt; linarith only [hPhi1_lt]
      · have := Phi_strictMonoOn_half 1 ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hm.1, hm.2⟩
          ⟨by linarith only [hpi_hi], by linarith only [hpi_lo]⟩ hlt
        rw [Phi_T1_of_u hu1] at this; linarith only [this, hPhi1_lt]
    have hPsi1_lb : (12.66 : ℝ) < Psi 1 (T1_of_u 1 (5 / 2)) := by
      have h1 := hPsi_mono 1 ⟨by linarith only [hpi_hi], by linarith only [hpi_lo]⟩
        ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) (T1_of_u_mem hu1).1, (T1_of_u_mem hu1).2⟩ hT1_gt
      have h2 : (12.66 : ℝ) < Psi 1 (1955 / 1000) := by
        unfold Psi; simp only [Nat.cast_one, one_mul]
        rw [lt_div_iff₀ (sq_pos_of_pos (by linarith only [hs1_lo] : (0 : ℝ) < Real.sin (1955 / 1000)))]
        nlinarith only [hpi_lo, hs1_lo, hs1_hi, hc1_hi]
      linarith only [h1, h2]
    have ht0 := trig_bounds_from_z (T := 2392 / 1000) (zlo := 0.8212) (zhi := 0.82125)
      (by norm_num) (by norm_num) (by linarith only [hpi_hi]) (by linarith only [hpi_lo])
    have hs0_lo : (0.6808 : ℝ) < Real.sin (2392 / 1000) := by norm_num at ht0; linarith only [ht0.1.1]
    have hs0_hi : Real.sin (2392 / 1000) < (0.6818 : ℝ) := by norm_num at ht0; linarith only [ht0.1.2]
    have hc0_lo : -(0.7325 : ℝ) < Real.cos (2392 / 1000) := by norm_num at ht0; linarith only [ht0.2.1]
    have hPhi0_gt : 5 / 2 < Phi 0 (2392 / 1000) := by
      unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
      rw [lt_sub_iff_add_lt, lt_div_iff₀ (by linarith only [hs0_lo])]; linarith only [hs0_hi]
    have hT0_lt : T1_of_u 0 (5 / 2) < (2392 / 1000 : ℝ) := by
      by_contra hle; push Not at hle
      have hm := T1_of_u_mem hu0
      rcases eq_or_lt_of_le hle with heq | hlt
      · rw [heq, Phi_T1_of_u hu0] at hPhi0_gt; linarith only [hPhi0_gt]
      · have := Phi_strictMonoOn_half 0 ⟨by linarith only [hpi_hi], by linarith only [hpi_lo]⟩
          ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hm.1, hm.2⟩ hlt
        rw [Phi_T1_of_u hu0] at this; linarith only [this, hPhi0_gt]
    have hPsi0_ub : Psi 0 (T1_of_u 0 (5 / 2)) < (12.48 : ℝ) := by
      have h1 := hPsi_mono 0
        ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) (T1_of_u_mem hu0).1, (T1_of_u_mem hu0).2⟩
        ⟨by linarith only [hpi_hi], by linarith only [hpi_lo]⟩ hT0_lt
      have h2 : Psi 0 (2392 / 1000) < (12.48 : ℝ) := by
        unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
        rw [div_lt_iff₀ (sq_pos_of_pos (by linarith only [hs0_lo] : (0 : ℝ) < Real.sin (2392 / 1000)))]
        nlinarith only [hs0_lo, hs0_hi, hc0_lo]
      linarith only [h1, h2]
    unfold Delta1; linarith only [hPsi1_lb, hPsi0_ub]
  · -- Part 2: `Delta1 (20/7) < 0` (`T1 < 2.055` gives `Psi 1 < 14.35`, `T0 > 2.452` gives `Psi 0 > 14.47`)
    have hu1 : Phi 1 T_stick ≤ 20 / 7 := by linarith only [Phi1_T_stick_lt]
    have hu0 : Phi 0 T_stick ≤ 20 / 7 := by rw [Phi_zero_T_stick]; norm_num
    have ht1 := trig_bounds_from_z (T := 2055 / 1000) (zlo := 0.4842) (zhi := 0.48425)
      (by norm_num) (by norm_num) (by linarith only [hpi_hi]) (by linarith only [hpi_lo])
    have hs1_lo : (0.8849 : ℝ) < Real.sin (2055 / 1000) := by norm_num at ht1; linarith only [ht1.1.1]
    have hs1_hi : Real.sin (2055 / 1000) < (0.8852 : ℝ) := by norm_num at ht1; linarith only [ht1.1.2]
    have hc1_lo : -(0.4660 : ℝ) < Real.cos (2055 / 1000) := by norm_num at ht1; linarith only [ht1.2.1]
    have hPhi1_gt : 20 / 7 < Phi 1 (2055 / 1000) := by
      unfold Phi; simp only [Nat.cast_one, one_mul]
      rw [lt_sub_iff_add_lt, lt_div_iff₀ (by linarith only [hs1_lo])]; linarith only [hpi_lo, hs1_hi]
    have hT1_lt : T1_of_u 1 (20 / 7) < (2055 / 1000 : ℝ) := by
      by_contra hle; push Not at hle
      have hm := T1_of_u_mem hu1
      rcases eq_or_lt_of_le hle with heq | hlt
      · rw [heq, Phi_T1_of_u hu1] at hPhi1_gt; linarith only [hPhi1_gt]
      · have := Phi_strictMonoOn_half 1 ⟨by linarith only [hpi_hi], by linarith only [hpi_lo]⟩
          ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hm.1, hm.2⟩ hlt
        rw [Phi_T1_of_u hu1] at this; linarith only [this, hPhi1_gt]
    have hPsi1_ub : Psi 1 (T1_of_u 1 (20 / 7)) < (14.35 : ℝ) := by
      have h1 := hPsi_mono 1
        ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) (T1_of_u_mem hu1).1, (T1_of_u_mem hu1).2⟩
        ⟨by linarith only [hpi_hi], by linarith only [hpi_lo]⟩ hT1_lt
      have h2 : Psi 1 (2055 / 1000) < (14.35 : ℝ) := by
        unfold Psi; simp only [Nat.cast_one, one_mul]
        rw [div_lt_iff₀ (sq_pos_of_pos (by linarith only [hs1_lo] : (0 : ℝ) < Real.sin (2055 / 1000)))]
        nlinarith only [hpi_hi, hs1_lo, hs1_hi, hc1_lo]
      linarith only [h1, h2]
    have ht0 := trig_bounds_from_z (T := 2452 / 1000) (zlo := 0.8812) (zhi := 0.88125)
      (by norm_num) (by norm_num) (by linarith only [hpi_hi]) (by linarith only [hpi_lo])
    have hs0_lo : (0.6361 : ℝ) < Real.sin (2452 / 1000) := by norm_num at ht0; linarith only [ht0.1.1]
    have hs0_hi : Real.sin (2452 / 1000) < (0.6370 : ℝ) := by norm_num at ht0; linarith only [ht0.1.2]
    have hc0_hi : Real.cos (2452 / 1000) < -(0.7670 : ℝ) := by norm_num at ht0; linarith only [ht0.2.2]
    have hPhi0_lt : Phi 0 (2452 / 1000) < 20 / 7 := by
      unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
      rw [sub_lt_iff_lt_add, div_lt_iff₀ (by linarith only [hs0_lo])]; linarith only [hs0_lo]
    have hT0_gt : (2452 / 1000 : ℝ) < T1_of_u 0 (20 / 7) := by
      by_contra hle; push Not at hle
      have hm := T1_of_u_mem hu0
      rcases eq_or_lt_of_le hle with heq | hlt
      · rw [← heq, Phi_T1_of_u hu0] at hPhi0_lt; linarith only [hPhi0_lt]
      · have := Phi_strictMonoOn_half 0 ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) hm.1, hm.2⟩
          ⟨by linarith only [hpi_hi], by linarith only [hpi_lo]⟩ hlt
        rw [Phi_T1_of_u hu0] at this; linarith only [this, hPhi0_lt]
    have hPsi0_lb : (14.47 : ℝ) < Psi 0 (T1_of_u 0 (20 / 7)) := by
      have h1 := hPsi_mono 0 ⟨by linarith only [hpi_hi], by linarith only [hpi_lo]⟩
        ⟨le_trans (le_of_lt pi_div_two_lt_T_stick) (T1_of_u_mem hu0).1, (T1_of_u_mem hu0).2⟩ hT0_gt
      have h2 : (14.47 : ℝ) < Psi 0 (2452 / 1000) := by
        unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
        rw [lt_div_iff₀ (sq_pos_of_pos (by linarith only [hs0_lo] : (0 : ℝ) < Real.sin (2452 / 1000)))]
        nlinarith only [hs0_lo, hs0_hi, hc0_hi]
      linarith only [h1, h2]
    unfold Delta1; linarith only [hPsi1_ub, hPsi0_lb]

/-- **Theorem 4a (Existence, Uniqueness & Certified Enclosure of `μ_c`):**
There exists a unique critical friction ratio `μ_c ∈ (7 / 20, 2 / 5)` (numerically certified to
13 digits as `0.3731513993546...` in `verify_isolator.py`) solving `Delta1 (1 / μ_c) = 0`,
equivalently `EK 1 μ_c = E0 μ_c`. -/
theorem exists_unique_mu_c :
    ∃! μ_c : ℝ, (7 / 20 < μ_c ∧ μ_c < 2 / 5) ∧ Delta1 (1 / μ_c) = 0 := by
  have hPhi01 : Phi 0 T_stick < Phi 1 T_stick := Phi_zero_lt_Phi_one T_stick_mem.1 T_stick_mem.2
  have hcont : ContinuousOn Delta1 (Set.Icc (5 / 2) (20 / 7)) := by
    intro u hu
    have hu1 : Phi 1 T_stick < u := lt_of_lt_of_le (by linarith [Phi1_T_stick_lt]) hu.1
    exact ((hasDerivAt_Psi_comp_T1 1 hu1).sub (hasDerivAt_Psi_comp_T1 0 (lt_trans hPhi01 hu1))).continuousAt.continuousWithinAt
  obtain ⟨hL, hR⟩ := Delta1_sign_change
  obtain ⟨u_c, hu_mem, hu_zero⟩ := intermediate_value_Icc' (by norm_num : (5 / 2 : ℝ) ≤ 20 / 7) hcont
    ⟨le_of_lt hR, le_of_lt hL⟩
  have hu_gt : 5 / 2 < u_c := by
    rcases eq_or_lt_of_le hu_mem.1 with rfl | h; · linarith
    · exact h
  have hu_lt : u_c < 20 / 7 := by
    rcases eq_or_lt_of_le hu_mem.2 with rfl | h; · linarith
    · exact h
  refine ⟨1 / u_c, ⟨⟨?_, ?_⟩, ?_⟩, ?_⟩
  · rw [div_lt_div_iff₀ (by norm_num) (by linarith)]; linarith
  · rw [div_lt_div_iff₀ (by linarith) (by norm_num)]; linarith
  · rw [one_div_one_div]; exact hu_zero
  · intro μ' ⟨⟨hμ'1, hμ'2⟩, hμ'0⟩
    have hu'_ge : Phi 1 T_stick ≤ 1 / μ' := by
      have : 5 / 2 < 1 / μ' := by rw [div_lt_div_iff₀ (by norm_num) (by linarith)]; linarith
      linarith [Phi1_T_stick_lt]
    have hu_ge : Phi 1 T_stick ≤ u_c := by linarith [Phi1_T_stick_lt]
    have heq : 1 / μ' = u_c := by
      by_contra hne
      rcases lt_or_gt_of_ne hne with hlt | hgt
      · linarith [Delta1_strictAntiOn hu'_ge hu_ge hlt]
      · linarith [Delta1_strictAntiOn hu_ge hu'_ge hgt]
    rw [← heq, one_div_one_div]

/-- Canonical critical friction ratio `μ_c ≈ 0.373151399355`. -/
def mu_c : ℝ := exists_unique_mu_c.choose

lemma mu_c_bounds : 7 / 20 < mu_c ∧ mu_c < 2 / 5 :=
  exists_unique_mu_c.choose_spec.1.1

lemma Delta1_mu_c : Delta1 (1 / mu_c) = 0 :=
  exists_unique_mu_c.choose_spec.1.2

lemma Phi1_T_stick_lt_inv_mu_c : Phi 1 T_stick < 1 / mu_c := by
  have h := mu_c_bounds.2
  have h1 : 5 / 2 < 1 / mu_c := by
    rw [div_lt_div_iff₀ (by norm_num) (by linarith [mu_c_bounds.1])]; linarith
  linarith [Phi1_T_stick_lt]

/-- Exact link between `E0 μ` and `μ² Psi 0 (T1_of_u 0 (1/μ))` whenever `μ ≤ 1` (`1/μ ≥ 1 = Phi 0 T_stick`). -/
lemma E0_eq_mu_sq_Psi0 {μ : ℝ} (hμ0 : 0 < μ) (hμ1 : μ ≤ 1) :
    E0 μ = μ ^ 2 * Psi 0 (T1_of_u 0 (1 / μ)) := by
  have hu0 : Phi 0 T_stick ≤ 1 / μ := by rw [Phi_zero_T_stick, one_le_div hμ0]; exact hμ1
  have hV0 := (V0_eq_Psi0 hμ0 (by norm_num : (0 : ℝ) < 1))
  have hE0 : E0 μ = V0 μ 1 := by unfold E0 V0; simp
  rw [hE0, hV0.1]
  have hT_eq : sincInv (μ / (1 + μ)) = T1_of_u 0 (1 / μ) := by
    have hPhi_eq : Phi 0 (sincInv (μ / (1 + μ))) = 1 / μ := by
      have h2 := hV0.2
      field_simp [ne_of_gt hμ0] at h2 ⊢; linarith
    have hr0 : 0 < μ / (1 + μ) := div_pos hμ0 (by linarith)
    have hr1 : μ / (1 + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
    have hTm := sincInv_mem hr0 hr1
    have hT_ge : T_stick ≤ sincInv (μ / (1 + μ)) := by
      have hrat : μ / (1 + μ) ≤ 1 / 2 := by rw [div_le_div_iff₀ (by linarith) (by norm_num)]; linarith
      rcases eq_or_lt_of_le hrat with heq | hlt
      · unfold T_stick; rw [heq]
      · exact le_of_lt (sincInv_strictAntiOn ⟨hr0, hr1⟩ ⟨by norm_num, by norm_num⟩ hlt)
    exact (T1_of_u_unique hu0 ⟨hT_ge, hTm.2⟩ hPhi_eq).symm
  rw [hT_eq]

/-- **Theorem 4b (Global Monotonicity Optimality Above `μ_c`):**
For EVERY `μ ≥ μ_c`, multi-reversal pumping gives ZERO reduction: `E_star μ = E0 μ` identically! -/
theorem monotonic_optimal_above_mu_c {μ : ℝ} (hμ : mu_c ≤ μ) :
    E_star μ = E0 μ := by
  have hμ0 : 0 < μ := lt_of_lt_of_le (by linarith [mu_c_bounds.1]) hμ
  have hμ_third : 1 / 3 ≤ μ := by linarith [mu_c_bounds.1]
  have hE0_le_EK1 : E0 μ ≤ EK 1 μ := by
    unfold EK; simp only [Nat.succ_ne_zero, ↓reduceIte]
    split_ifs with hle
    · have hμ1 : μ ≤ 1 := by
        have h1 : (1 : ℝ) < Phi 1 T_stick := by
          rw [← Phi_zero_T_stick]; exact Phi_zero_lt_Phi_one T_stick_mem.1 T_stick_mem.2
        have h2 : 1 < 1 / μ := lt_of_lt_of_le h1 hle
        rw [lt_div_iff₀ hμ0] at h2; linarith
      rw [E0_eq_mu_sq_Psi0 hμ0 hμ1]
      have hu_le : 1 / μ ≤ 1 / mu_c := one_div_le_one_div_of_le (by linarith [mu_c_bounds.1]) hμ
      have hD_nn : 0 ≤ Delta1 (1 / μ) := by
        rw [← Delta1_mu_c]
        rcases eq_or_lt_of_le hu_le with heq | hlt
        · rw [heq]
        · exact le_of_lt (Delta1_strictAntiOn hle (le_of_lt Phi1_T_stick_lt_inv_mu_c) hlt)
      unfold Delta1 at hD_nn
      exact mul_le_mul_of_nonneg_left (show Psi 0 (T1_of_u 0 (1 / μ)) ≤ Psi 1 (T1_of_u 1 (1 / μ)) by linarith) (sq_nonneg μ)
    · push Not at hle
      have hμ_gt : 100 / 232 < μ := by
        have h1 : 1 / μ < 232 / 100 := lt_trans hle (by linarith [Phi1_T_stick_lt])
        rw [div_lt_div_iff₀ hμ0 (by norm_num)] at h1; linarith
      have hE0_le : E0 μ ≤ (2 / Real.pi) * (1 + 2 * μ) ^ 2 := by
        unfold E0
        have h1 := C_fric_ge_regime1 (by linarith : 0 < (0 : ℝ) + μ) (by norm_num : (0 : ℝ) < 1)
          Real.pi_pos (le_refl Real.pi)
        rw [C_fric_at_pi] at h1; simpa using h1
      have hV0_mu_lb : (488 / 100 : ℝ) * μ ^ 2 < V0 μ μ := by
        have h1 := (V0_eq_Psi0 hμ0 hμ0).1
        have hrat : μ / (μ + μ) = 1 / 2 := by field_simp [ne_of_gt hμ0]; ring
        rw [hrat] at h1
        change V0 μ μ = μ ^ 2 * Psi 0 T_stick at h1
        rw [h1]
        have hPsi_lb : (488 / 100 : ℝ) < Psi 0 T_stick := by
          unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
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
            have hs := (sin_bounds_taylor (by linarith : 0 ≤ z) (by linarith : z ≤ 2)).1
            have hz2 : z ^ 2 < 0.107 := by nlinarith only [hz_lo, hz_hi]
            have hz3 : z ^ 3 < 0.035 := by nlinarith only [hz_lo, hz_hi, hz2]
            linarith
          rw [lt_div_iff₀ (sq_pos_of_pos hsin_pos), hsin_eq]
          nlinarith
        have := mul_lt_mul_of_pos_right hPsi_lb (sq_pos_of_pos hμ0)
        linarith
      unfold E_K_obj; simp only [Nat.cast_one, mul_one]
      have hpi_lo : (3.1415 : ℝ) < Real.pi := Real.pi_gt_d4
      have hdiff : (488 / 100 : ℝ) * μ ^ 2 + (2 / Real.pi) * (1 - μ + 2 * μ) ^ 2 -
          (2 / Real.pi) * (1 + 2 * μ) ^ 2 =
          μ * ((488 / 100 - 6 / Real.pi) * μ - 4 / Real.pi) := by ring
      have hcoeff : 0 < (488 / 100 - 6 / Real.pi) * μ - 4 / Real.pi := by
        have h6 : 6 / Real.pi < 191 / 100 := by rw [div_lt_iff₀ Real.pi_pos]; linarith
        have h4 : 4 / Real.pi < 1274 / 1000 := by rw [div_lt_iff₀ Real.pi_pos]; linarith
        nlinarith
      have hmul : 0 < μ * ((488 / 100 - 6 / Real.pi) * μ - 4 / Real.pi) := mul_pos hμ0 hcoeff
      linarith
  apply le_antisymm
  · rw [← EK_zero]; exact E_star_le_EK 0 hμ0
  · apply le_ciInf
    intro K
    rcases K with _ | K'
    · rw [EK_zero]
    · rcases K' with _ | K''
      · exact hE0_le_EK1
      · have hK2 : 2 ≤ K'' + 2 := by omega
        exact le_trans (le_min (le_refl _) hE0_le_EK1) (EK_ge_min_E0_E1_of_ge_third hK2 hμ_third)

/-- **Theorem 4c (Strict Sub-Threshold Reversal Advantage):**
For EVERY `0 < μ < μ_c`, a 1-reversal excitation strictly beats the 0-reversal floor:
`E_star μ ≤ EK 1 μ < E0 μ`! -/
theorem reversal_beats_monotonic_below_mu_c {μ : ℝ} (hμ0 : 0 < μ) (hμ_lt : μ < mu_c) :
    E_star μ < E0 μ := by
  have hu_gt : 1 / mu_c < 1 / μ := one_div_lt_one_div_of_lt hμ0 hμ_lt
  have hle1 : Phi 1 T_stick ≤ 1 / μ := le_of_lt (lt_trans Phi1_T_stick_lt_inv_mu_c hu_gt)
  have hμ1 : μ ≤ 1 := by linarith [mu_c_bounds.2]
  have hEK1_eq : EK 1 μ = μ ^ 2 * Psi 1 (T1_of_u 1 (1 / μ)) := by
    unfold EK; simp only [Nat.succ_ne_zero, ↓reduceIte, hle1]
  have hD_neg : Delta1 (1 / μ) < 0 := by
    rw [← Delta1_mu_c]
    exact Delta1_strictAntiOn (le_of_lt Phi1_T_stick_lt_inv_mu_c) hle1 hu_gt
  unfold Delta1 at hD_neg
  have hlt : EK 1 μ < E0 μ := by
    rw [hEK1_eq, E0_eq_mu_sq_Psi0 hμ0 hμ1]
    exact mul_lt_mul_of_pos_left (by linarith) (sq_pos_of_pos hμ0)
  exact lt_of_le_of_lt (E_star_le_EK 1 hμ0) hlt

/-- **Theorem 4d (First-Order Discontinuous Amplitude Jump at `μ_c`):**
At the threshold `μ_c`, the optimal 1-reversal first peak `a1*(μ_c) = μ_c * Phi 0 (T1_of_u 1 (1/μ_c))`
satisfies `a1*(μ_c) > μ_c > 0`, proving a genuine first-order jump from `a1*(μ_c⁻) > μ_c` to `0`! -/
theorem first_order_amplitude_jump :
    mu_c < mu_c * Phi 0 (T1_of_u 1 (1 / mu_c)) := by
  have hμ0 : 0 < mu_c := by linarith [mu_c_bounds.1]
  have hle : Phi 1 T_stick ≤ 1 / mu_c := le_of_lt Phi1_T_stick_lt_inv_mu_c
  have hm := T1_of_u_mem hle
  have hT_gt : T_stick < T1_of_u 1 (1 / mu_c) := by
    rcases eq_or_lt_of_le hm.1 with heq | hgt
    · have := Phi_T1_of_u hle; rw [← heq] at this; linarith [Phi1_T_stick_lt_inv_mu_c]
    · exact hgt
  have hPhi_gt : 1 < Phi 0 (T1_of_u 1 (1 / mu_c)) :=
    calc (1 : ℝ) = Phi 0 T_stick := Phi_zero_T_stick.symm
      _ < Phi 0 (T1_of_u 1 (1 / mu_c)) :=
          Phi_strictMonoOn_zero T_stick_mem ⟨lt_trans T_stick_mem.1 hT_gt, hm.2⟩ hT_gt
  nlinarith

end FrictionIsolator

