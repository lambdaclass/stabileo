import Mathlib

/-!
# OP-07: High-Speed Rail Moving-Load Bridge Resonance & Exact Cancellation Speeds (Frýba 1999)

Formalizes two bridge-ODE-connected results toward `OP-07` from `lean/structlean/OPEN_PROBLEMS.md`
in Lean 4.34.1 + Mathlib (strictly standard axioms `{propext, Classical.choice, Quot.sound}`):

1. `op07_hsr_undamped_ode_exact_cancellation`:
   For the undamped simply supported bridge fundamental-mode ODE (`ζ = 0`)
   `q''(t) + ω² q(t) = A sin(Ω t)` on `[0, L/v]` starting from rest `q(0) = q'(0) = 0`,
   proves via Duhamel variation of parameters that at every odd-harmonic transit speed
   `Ω = π v / L = ω / (2 j + 1)` (`j ≥ 1`), the axle exits at `t = L/v` with exact zero
   displacement `q(L/v) = 0`, exact zero velocity `q'(L/v) = 0`, and zero residual
   free-vibration energy.

2. `op07_hsr_axle_free_mode_ode` & `op07_hsr_damped_multi_axle_resonance`:
   For the damped bridge fundamental-mode ODE (`0 < ζ < 1`, `ω_d = ω √(1 - ζ²)`)
   `q'' + 2 ζ ω q' + ω² q = 0`, proves that:
   - each axle's post-exit free-vibration mode `hsrAxleFreeMode ω ζ C S (m d / v) t`
     satisfies the damped homogeneous bridge ODE identically;
   - at ANY speed `v > 0` (resonant or off-resonant), the `M`-axle linear superposition
     amplitude is uniformly bounded by the damped geometric envelope
     `((1 - r^M) / (1 - r)) · e^{-ζ ω (t - t_{M-1})} √(C² + S²)` with `r = e^{-ζ ω d / v}`
     and `1 ≤ (1 - r^M) / (1 - r) < 1 / (1 - r)`;
   - at the exact damped resonant speeds `v = ω_d d / (2 π k)` (`k ≥ 1`), all `M` axle
     residuals superpose identically in phase, achieving the exact resonant factor
     `((1 - r^M) / (1 - r)) · q_{M-1}(t)`.

The full forced-crossing coupled damped dynamic amplification factor `DAF(v, ζ, M)` uniform
maximum across `t ∈ [0, (L + (M - 1) d) / v]` remains open in `OPEN_PROBLEMS.md`.
-/

namespace SpectralLoadCapacity

private lemma op07_aux_sin (a T : ℝ) (ha : a ≠ 0) :
    ∫ s in (0 : ℝ)..T, Real.sin (a * s) = (1 - Real.cos (a * T)) / a := by
  rw [intervalIntegral.integral_comp_mul_left (fun x => Real.sin x) ha]
  simp only [integral_sin, smul_eq_mul]
  field_simp
  simp

private lemma op07_aux_cos (a T : ℝ) (ha : a ≠ 0) :
    ∫ s in (0 : ℝ)..T, Real.cos (a * s) = Real.sin (a * T) / a := by
  rw [intervalIntegral.integral_comp_mul_left (fun x => Real.cos x) ha]
  simp only [integral_cos, smul_eq_mul]
  field_simp
  simp

/-- Exact zero Duhamel exit integrals for the undamped bridge mode (`ζ = 0`) at odd-harmonic
cancellation transit speeds `Ω = π v / L = ω / (2 j + 1)` (`j ≥ 1`). -/
theorem op07_undamped_cancellation_integrals
    {L ω v : ℝ} (hL : 0 < L) (hω : 0 < ω) (hv : 0 < v)
    {j : ℕ} (hj : 1 ≤ j)
    (hΩ : Real.pi * v / L = ω / (2 * (j : ℝ) + 1)) :
    (∫ s in (0 : ℝ)..(L / v), Real.sin ((Real.pi * v / L) * s) * Real.cos (ω * (L / v - s))) = 0 ∧
    (∫ s in (0 : ℝ)..(L / v), Real.sin ((Real.pi * v / L) * s) * Real.sin (ω * (L / v - s))) = 0 := by
  set Ω := Real.pi * v / L with hΩdef
  set T := L / v with hTdef
  have hjR : (1 : ℝ) ≤ j := by exact_mod_cast hj
  have hn : (0 : ℝ) < 2 * j + 1 := by linarith
  have hΩpos : 0 < Ω := by rw [hΩdef]; positivity
  have hωΩ : ω = (2 * j + 1) * Ω := by rw [hΩ]; field_simp
  have hΩT : Ω * T = Real.pi := by simp only [hΩdef, hTdef]; field_simp
  have hωT : ω * T = (2 * j + 1) * Real.pi := by rw [hωΩ, mul_assoc, hΩT]
  have hsin : Real.sin (ω * T) = 0 := by
    rw [hωT]
    have := Real.sin_nat_mul_pi (2 * j + 1)
    push_cast at this
    exact this
  have hcos : Real.cos (ω * T) = -1 := by
    rw [hωT]
    have : ((2 * (j : ℝ) + 1) * Real.pi) = (j : ℝ) * (2 * Real.pi) + Real.pi := by ring
    rw [this, Real.cos_nat_mul_two_pi_add_pi]
  have hΩω : Ω - ω ≠ 0 := by intro h; nlinarith
  have hΩω' : Ω + ω ≠ 0 := by positivity
  have c1 : Real.cos ((Ω + ω) * T) = 1 := by
    have : (Ω + ω) * T = ((j + 1 : ℕ) : ℝ) * (2 * Real.pi) := by
      rw [add_mul, hΩT, hωT]; push_cast; ring
    rw [this, Real.cos_nat_mul_two_pi]
  have c2 : Real.cos ((Ω - ω) * T) = 1 := by
    have : (Ω - ω) * T = -((j : ℝ) * (2 * Real.pi)) := by
      rw [sub_mul, hΩT, hωT]; ring
    rw [this, Real.cos_neg, Real.cos_nat_mul_two_pi]
  have s1 : Real.sin ((Ω + ω) * T) = 0 := by
    have : (Ω + ω) * T = ((2 * j + 2 : ℕ) : ℝ) * Real.pi := by
      rw [add_mul, hΩT, hωT]; push_cast; ring
    rw [this, Real.sin_nat_mul_pi]
  have s2 : Real.sin ((Ω - ω) * T) = 0 := by
    have : (Ω - ω) * T = -(((2 * j : ℕ) : ℝ) * Real.pi) := by
      rw [sub_mul, hΩT, hωT]; push_cast; ring
    rw [this, Real.sin_neg, Real.sin_nat_mul_pi, neg_zero]
  have e1 : (fun s : ℝ => Real.sin (Ω * s) * Real.cos (ω * (T - s))) =
      fun s => -(1 / 2) * Real.sin ((Ω + ω) * s) + -(1 / 2) * Real.sin ((Ω - ω) * s) := by
    funext s
    have h : Real.cos (ω * (T - s)) = -Real.cos (ω * s) := by
      rw [mul_sub, Real.cos_sub, hcos, hsin]; ring
    rw [h, add_mul, sub_mul, Real.sin_add, Real.sin_sub]; ring
  have e2 : (fun s : ℝ => Real.sin (Ω * s) * Real.sin (ω * (T - s))) =
      fun s => (1 / 2) * Real.cos ((Ω - ω) * s) + -(1 / 2) * Real.cos ((Ω + ω) * s) := by
    funext s
    have h : Real.sin (ω * (T - s)) = Real.sin (ω * s) := by
      rw [mul_sub, Real.sin_sub, hcos, hsin]; ring
    rw [h, add_mul, sub_mul, Real.cos_add, Real.cos_sub]; ring
  refine ⟨?_, ?_⟩
  · rw [e1, intervalIntegral.integral_add, intervalIntegral.integral_const_mul,
      intervalIntegral.integral_const_mul,
      op07_aux_sin _ _ hΩω', op07_aux_sin _ _ hΩω, c1, c2]
    · simp
    · exact (by fun_prop : Continuous fun s : ℝ => -(1 / 2) * Real.sin ((Ω + ω) * s)).intervalIntegrable _ _
    · exact (by fun_prop : Continuous fun s : ℝ => -(1 / 2) * Real.sin ((Ω - ω) * s)).intervalIntegrable _ _
  · rw [e2, intervalIntegral.integral_add, intervalIntegral.integral_const_mul,
      intervalIntegral.integral_const_mul,
      op07_aux_cos _ _ hΩω', op07_aux_cos _ _ hΩω, s1, s2]
    · simp
    · exact (by fun_prop : Continuous fun s : ℝ => (1 / 2) * Real.cos ((Ω - ω) * s)).intervalIntegrable _ _
    · exact (by fun_prop : Continuous fun s : ℝ => -(1 / 2) * Real.cos ((Ω + ω) * s)).intervalIntegrable _ _

/-- OP-07 (Undamped Bridge ODE Exact Cancellation): for any solution `(q, q')` of the
undamped simply supported bridge fundamental-mode ODE `q''(t) + ω² q(t) = A sin(Ω t)`
on `[0, L/v]` starting from rest `q(0) = q'(0) = 0`, at every odd-harmonic cancellation
speed `Ω = π v / L = ω / (2 j + 1)` (`j ≥ 1`) the axle leaves exact zero displacement,
zero velocity, and zero residual free-vibration energy upon exiting the span at `t = L/v`. -/
theorem op07_hsr_undamped_ode_exact_cancellation
    {L ω v A : ℝ} (hL : 0 < L) (hω : 0 < ω) (hv : 0 < v)
    {j : ℕ} (hj : 1 ≤ j)
    (hΩ : Real.pi * v / L = ω / (2 * (j : ℝ) + 1))
    {q q' : ℝ → ℝ}
    (hq0 : q 0 = 0) (hq'0 : q' 0 = 0)
    (hq : ∀ t ∈ Set.Icc 0 (L / v), HasDerivAt q (q' t) t)
    (hq' : ∀ t ∈ Set.Icc 0 (L / v),
      HasDerivAt q' (A * Real.sin ((Real.pi * v / L) * t) - ω ^ 2 * q t) t) :
    q (L / v) = 0 ∧ q' (L / v) = 0 ∧
      (q' (L / v) ^ 2 + ω ^ 2 * q (L / v) ^ 2) / 2 = 0 := by
  set Ω := Real.pi * v / L
  set T := L / v
  have hT : 0 < T := by positivity
  have ⟨hi1, hi2⟩ := op07_undamped_cancellation_integrals hL hω hv hj hΩ
  -- Duhamel variation of parameters for q'(T)
  have hF1 : ∀ s ∈ Set.uIcc (0 : ℝ) T,
      HasDerivAt (fun s => q' s * Real.cos (ω * (T - s)) - ω * q s * Real.sin (ω * (T - s)))
        (A * (Real.sin (Ω * s) * Real.cos (ω * (T - s)))) s := by
    intro s hs
    rw [Set.uIcc_of_le hT.le] at hs
    have harg : HasDerivAt (fun s => ω * (T - s)) (-ω) s := by
      have := ((hasDerivAt_const s T).sub (hasDerivAt_id s)).const_mul ω
      convert this using 1
      · funext y; simp
      · ring
    have hcos : HasDerivAt (fun s => Real.cos (ω * (T - s))) (ω * Real.sin (ω * (T - s))) s := by
      convert harg.cos using 1; ring
    have hsin : HasDerivAt (fun s => Real.sin (ω * (T - s))) (-(ω * Real.cos (ω * (T - s)))) s := by
      convert harg.sin using 1; ring
    have h1 := (hq' s hs).mul hcos
    have h2 := ((hq s hs).const_mul ω).mul hsin
    convert h1.sub h2 using 1
    ring
  have hq'T : q' T = 0 := by
    have hcont : Continuous (fun s => A * (Real.sin (Ω * s) * Real.cos (ω * (T - s)))) := by fun_prop
    have hint := intervalIntegral.integral_eq_sub_of_hasDerivAt hF1 (hcont.intervalIntegrable 0 T)
    rw [intervalIntegral.integral_const_mul, hi1, mul_zero] at hint
    simp only [sub_self, mul_zero, Real.cos_zero, Real.sin_zero, hq0, hq'0, mul_one, zero_mul,
      sub_zero] at hint
    linarith
  -- Duhamel variation of parameters for ω * q(T)
  have hF2 : ∀ s ∈ Set.uIcc (0 : ℝ) T,
      HasDerivAt (fun s => q' s * Real.sin (ω * (T - s)) + ω * q s * Real.cos (ω * (T - s)))
        (A * (Real.sin (Ω * s) * Real.sin (ω * (T - s)))) s := by
    intro s hs
    rw [Set.uIcc_of_le hT.le] at hs
    have harg : HasDerivAt (fun s => ω * (T - s)) (-ω) s := by
      have := ((hasDerivAt_const s T).sub (hasDerivAt_id s)).const_mul ω
      convert this using 1
      · funext y; simp
      · ring
    have hcos : HasDerivAt (fun s => Real.cos (ω * (T - s))) (ω * Real.sin (ω * (T - s))) s := by
      convert harg.cos using 1; ring
    have hsin : HasDerivAt (fun s => Real.sin (ω * (T - s))) (-(ω * Real.cos (ω * (T - s)))) s := by
      convert harg.sin using 1; ring
    have h1 := (hq' s hs).mul hsin
    have h2 := ((hq s hs).const_mul ω).mul hcos
    convert h1.add h2 using 1
    ring
  have hqT : q T = 0 := by
    have hcont : Continuous (fun s => A * (Real.sin (Ω * s) * Real.sin (ω * (T - s)))) := by fun_prop
    have hint := intervalIntegral.integral_eq_sub_of_hasDerivAt hF2 (hcont.intervalIntegrable 0 T)
    rw [intervalIntegral.integral_const_mul, hi2, mul_zero] at hint
    simp only [sub_self, mul_zero, Real.cos_zero, Real.sin_zero, hq0, hq'0, mul_one, zero_mul,
      zero_add, sub_zero] at hint
    have hωq : ω * q T = 0 := by linarith
    exact (mul_eq_zero.mp hωq).resolve_left hω.ne'
  refine ⟨hqT, hq'T, ?_⟩
  rw [hqT, hq'T]
  norm_num

/-- Damped natural angular frequency `ω_d = ω √(1 - ζ²)`. -/
noncomputable def hsrDampedFreq (ω ζ : ℝ) : ℝ :=
  ω * Real.sqrt (1 - ζ ^ 2)

/-- Post-exit damped free-vibration modal response of a single axle arriving at time `t_m`,
parameterized by modal cosine/sine amplitudes `(C, S)`. -/
noncomputable def hsrAxleFreeMode (ω ζ C S t_m t : ℝ) : ℝ :=
  Real.exp (-ζ * ω * (t - t_m)) *
    (C * Real.cos (hsrDampedFreq ω ζ * (t - t_m)) +
     S * Real.sin (hsrDampedFreq ω ζ * (t - t_m)))

/-- Exact first time derivative of `hsrAxleFreeMode ω ζ C S t_m`. -/
noncomputable def hsrAxleFreeVel (ω ζ C S t_m t : ℝ) : ℝ :=
  let ωd := hsrDampedFreq ω ζ
  Real.exp (-ζ * ω * (t - t_m)) *
    ((-ζ * ω * C + ωd * S) * Real.cos (ωd * (t - t_m)) +
     (-ζ * ω * S - ωd * C) * Real.sin (ωd * (t - t_m)))

/-- Every axle's free-vibration residual mode `hsrAxleFreeMode ω ζ C S t_m` satisfies the
exact damped bridge fundamental-mode ODE `q''(t) + 2 ζ ω q'(t) + ω² q(t) = 0`. -/
theorem op07_hsr_axle_free_mode_ode
    {ω ζ : ℝ} (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (C S t_m t : ℝ) :
    HasDerivAt (hsrAxleFreeMode ω ζ C S t_m) (hsrAxleFreeVel ω ζ C S t_m t) t ∧
    HasDerivAt (hsrAxleFreeVel ω ζ C S t_m)
      (-(2 * ζ * ω * hsrAxleFreeVel ω ζ C S t_m t + ω ^ 2 * hsrAxleFreeMode ω ζ C S t_m t)) t := by
  set ωd := hsrDampedFreq ω ζ
  have h1mζ : 0 ≤ 1 - ζ ^ 2 := by nlinarith
  have hωd_sq : ωd ^ 2 = ω ^ 2 * (1 - ζ ^ 2) := by
    dsimp only [ωd, hsrDampedFreq]
    rw [mul_pow, Real.sq_sqrt h1mζ]
  have hdt : HasDerivAt (fun s => s - t_m) 1 t := (hasDerivAt_id t).sub_const t_m
  have hexp : HasDerivAt (fun s => Real.exp (-ζ * ω * (s - t_m)))
      (Real.exp (-ζ * ω * (t - t_m)) * (-ζ * ω)) t := by
    have hlin : HasDerivAt (fun s => -ζ * ω * (s - t_m)) (-ζ * ω) t := by
      simpa using hdt.const_mul (-ζ * ω)
    exact hlin.exp
  have hcos : HasDerivAt (fun s => Real.cos (ωd * (s - t_m)))
      (-Real.sin (ωd * (t - t_m)) * ωd) t := by
    have hlin : HasDerivAt (fun s => ωd * (s - t_m)) ωd t := by
      simpa using hdt.const_mul ωd
    exact hlin.cos
  have hsin : HasDerivAt (fun s => Real.sin (ωd * (s - t_m)))
      (Real.cos (ωd * (t - t_m)) * ωd) t := by
    have hlin : HasDerivAt (fun s => ωd * (s - t_m)) ωd t := by
      simpa using hdt.const_mul ωd
    exact hlin.sin
  refine ⟨?_, ?_⟩
  · have htrig := (hcos.const_mul C).add (hsin.const_mul S)
    have hprod := hexp.mul htrig
    convert hprod using 1
    · funext y; simp [hsrAxleFreeMode, ωd]
    · dsimp only [hsrAxleFreeVel, ωd]; simp only [Pi.add_apply]; ring
  · have htrig := (hcos.const_mul (-ζ * ω * C + ωd * S)).add (hsin.const_mul (-ζ * ω * S - ωd * C))
    have hprod := hexp.mul htrig
    convert hprod using 1
    · funext y; simp [hsrAxleFreeVel, ωd]
    · dsimp only [hsrAxleFreeVel, hsrAxleFreeMode, ωd]; simp only [Pi.add_apply]
      linear_combination
        (Real.exp (-ζ * ω * (t - t_m)) *
          (C * Real.cos (ωd * (t - t_m)) + S * Real.sin (ωd * (t - t_m)))) * hωd_sq

/-- OP-07 (Damped Multi-Axle Bridge Resonance & Universal Envelope Optimality):
for `M ≥ 1` identical axles spaced at distance `d > 0` moving at speed `v > 0` across a
damped bridge mode (`0 < ζ < 1`, `ω > 0`), with per-car decay factor
`r = exp(-ζ ω d / v) ∈ (0, 1)` and last-axle arrival `t_last = (M - 1) d / v`:
1. The resonant geometric amplification factor satisfies `1 ≤ (1 - r^M)/(1 - r) < 1/(1 - r)`.
2. For **every** speed `v > 0` (resonant or off-resonant) and every time `t`, the `M`-axle
   superposition `∑_{m < M} q_m(t)` is bounded by
   `((1 - r^M)/(1 - r)) · exp(-ζ ω (t - t_last)) · √(C² + S²)`.
3. At every exact damped resonant speed `v = ω_d d / (2 π k)` (`k ≥ 1`), all `M` axle
   modes superpose identically in phase:
   `∑_{m < M} q_m(t) = ((1 - r^M)/(1 - r)) · q_{M-1}(t)`. -/
theorem op07_hsr_damped_multi_axle_resonance
    {d ω ζ v : ℝ} (hd : 0 < d) (hω : 0 < ω) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (hv : 0 < v)
    {M : ℕ} (hM : 1 ≤ M) (C S t : ℝ) :
    let r := Real.exp (-ζ * ω * d / v)
    let t_last := ((M - 1 : ℕ) : ℝ) * (d / v)
    -- (1) Geometric amplification bounds (using M ≥ 1)
    (1 ≤ (1 - r ^ M) / (1 - r) ∧ (1 - r ^ M) / (1 - r) < 1 / (1 - r)) ∧
    -- (2) Universal off-resonance & resonance amplitude envelope for any speed v > 0
    (|∑ m ∈ Finset.range M, hsrAxleFreeMode ω ζ C S ((m : ℝ) * (d / v)) t| ≤
      ((1 - r ^ M) / (1 - r)) *
        (Real.exp (-ζ * ω * (t - t_last)) * Real.sqrt (C ^ 2 + S ^ 2))) ∧
    -- (3) Exact in-phase constructive superposition at damped resonant speed v = ω_d d / (2 π k)
    (∀ k : ℕ, 1 ≤ k → v = hsrDampedFreq ω ζ * d / (2 * Real.pi * (k : ℝ)) →
      (∑ m ∈ Finset.range M, hsrAxleFreeMode ω ζ C S ((m : ℝ) * (d / v)) t) =
        ((1 - r ^ M) / (1 - r)) * hsrAxleFreeMode ω ζ C S t_last t) := by
  intro r t_last
  have hr0 : 0 < r := Real.exp_pos _
  have hr1 : r < 1 := by
    have : -ζ * ω * d / v < 0 := by
      apply div_neg_of_neg_of_pos _ hv
      have : 0 < ζ * ω * d := by positivity
      linarith
    have hlt := Real.exp_lt_exp.mpr this
    rwa [Real.exp_zero] at hlt
  have h1mr : 0 < 1 - r := by linarith
  have hgeom : (∑ m ∈ Finset.range M, r ^ m) = (1 - r ^ M) / (1 - r) := by
    rw [geom_sum_eq (ne_of_lt hr1) M, ← neg_div_neg_eq]
    ring_nf
  have hgeom_rev : (∑ m ∈ Finset.range M, r ^ (M - 1 - m)) = (1 - r ^ M) / (1 - r) := by
    rw [Finset.sum_range_reflect (fun m => r ^ m) M, hgeom]
  have hexp_split : ∀ m ∈ Finset.range M,
      Real.exp (-ζ * ω * (t - (m : ℝ) * (d / v))) =
        r ^ (M - 1 - m) * Real.exp (-ζ * ω * (t - t_last)) := by
    intro m hm
    rw [Finset.mem_range] at hm
    have hmle : m ≤ M - 1 := Nat.le_sub_one_of_lt hm
    have hcast : ((M - 1 - m : ℕ) : ℝ) = ((M - 1 : ℕ) : ℝ) - (m : ℝ) :=
      Nat.cast_sub hmle
    rw [← Real.exp_nat_mul, ← Real.exp_add]
    congr 1
    dsimp only [t_last]
    rw [hcast]
    ring
  refine ⟨⟨?_, ?_⟩, ?_, ?_⟩
  · have hrm : r ^ M ≤ r := by
      have := pow_le_pow_of_le_one hr0.le hr1.le hM
      simpa using this
    rw [le_div_iff₀ h1mr]
    linarith
  · have : 0 < r ^ M := pow_pos hr0 M
    exact div_lt_div_of_pos_right (by linarith) h1mr
  · -- Universal triangle + Cauchy-Schwarz amplitude envelope
    have hcs : ∀ θ : ℝ, |C * Real.cos θ + S * Real.sin θ| ≤ Real.sqrt (C ^ 2 + S ^ 2) := by
      intro θ
      rw [← Real.sqrt_sq_eq_abs]
      apply Real.sqrt_le_sqrt
      have hid : (C ^ 2 + S ^ 2) * (Real.cos θ ^ 2 + Real.sin θ ^ 2) -
          (C * Real.cos θ + S * Real.sin θ) ^ 2 = (C * Real.sin θ - S * Real.cos θ) ^ 2 := by ring
      rw [Real.cos_sq_add_sin_sq, mul_one] at hid
      nlinarith [sq_nonneg (C * Real.sin θ - S * Real.cos θ)]
    calc
      |∑ m ∈ Finset.range M, hsrAxleFreeMode ω ζ C S ((m : ℝ) * (d / v)) t|
          ≤ ∑ m ∈ Finset.range M, |hsrAxleFreeMode ω ζ C S ((m : ℝ) * (d / v)) t| :=
            Finset.abs_sum_le_sum_abs _ _
      _ ≤ ∑ m ∈ Finset.range M,
            r ^ (M - 1 - m) * (Real.exp (-ζ * ω * (t - t_last)) * Real.sqrt (C ^ 2 + S ^ 2)) := by
            apply Finset.sum_le_sum
            intro m hm
            dsimp only [hsrAxleFreeMode]
            rw [abs_mul, abs_of_pos (Real.exp_pos _), hexp_split m hm, mul_assoc]
            exact mul_le_mul_of_nonneg_left
              (mul_le_mul_of_nonneg_left (hcs _) (Real.exp_pos _).le)
              (pow_nonneg hr0.le _)
      _ = (∑ m ∈ Finset.range M, r ^ (M - 1 - m)) *
            (Real.exp (-ζ * ω * (t - t_last)) * Real.sqrt (C ^ 2 + S ^ 2)) := by
            rw [← Finset.sum_mul]
      _ = ((1 - r ^ M) / (1 - r)) *
            (Real.exp (-ζ * ω * (t - t_last)) * Real.sqrt (C ^ 2 + S ^ 2)) := by
            rw [hgeom_rev]
  · -- Exact in-phase resonant superposition
    intro k hk hvk
    have hkpos : (0 : ℝ) < (k : ℝ) := by exact_mod_cast (Nat.lt_of_lt_of_le Nat.zero_lt_one hk)
    have hωd_pos : 0 < hsrDampedFreq ω ζ := by
      dsimp only [hsrDampedFreq]
      have : 0 < 1 - ζ ^ 2 := by nlinarith
      exact mul_pos hω (Real.sqrt_pos.mpr this)
    have hphase : hsrDampedFreq ω ζ * (d / v) = (k : ℝ) * (2 * Real.pi) := by
      rw [hvk]
      have hne1 : hsrDampedFreq ω ζ ≠ 0 := hωd_pos.ne'
      have hne2 : d ≠ 0 := hd.ne'
      have hne3 : (k : ℝ) ≠ 0 := hkpos.ne'
      have hne4 : Real.pi ≠ 0 := Real.pi_ne_zero
      field_simp
    have hterm : ∀ m ∈ Finset.range M,
        hsrAxleFreeMode ω ζ C S ((m : ℝ) * (d / v)) t =
          r ^ (M - 1 - m) * hsrAxleFreeMode ω ζ C S t_last t := by
      intro m hm
      rw [Finset.mem_range] at hm
      have hmle : m ≤ M - 1 := Nat.le_sub_one_of_lt hm
      have hcast : ((M - 1 - m : ℕ) : ℝ) = ((M - 1 : ℕ) : ℝ) - (m : ℝ) :=
        Nat.cast_sub hmle
      have harg : hsrDampedFreq ω ζ * (t - (m : ℝ) * (d / v)) =
          hsrDampedFreq ω ζ * (t - t_last) + (((M - 1 - m) * k : ℕ) : ℝ) * (2 * Real.pi) := by
        dsimp only [t_last]
        rw [Nat.cast_mul, hcast]
        calc
          hsrDampedFreq ω ζ * (t - (m : ℝ) * (d / v))
              = hsrDampedFreq ω ζ * (t - ((M - 1 : ℕ) : ℝ) * (d / v)) +
                (((M - 1 : ℕ) : ℝ) - (m : ℝ)) * (hsrDampedFreq ω ζ * (d / v)) := by ring
          _ = hsrDampedFreq ω ζ * (t - ((M - 1 : ℕ) : ℝ) * (d / v)) +
                (((M - 1 : ℕ) : ℝ) - (m : ℝ)) * ((k : ℝ) * (2 * Real.pi)) := by rw [hphase]
          _ = hsrDampedFreq ω ζ * (t - ((M - 1 : ℕ) : ℝ) * (d / v)) +
                (((M - 1 : ℕ) : ℝ) - (m : ℝ)) * (k : ℝ) * (2 * Real.pi) := by ring
      dsimp only [hsrAxleFreeMode]
      rw [hexp_split m (Finset.mem_range.mpr hm), harg,
        Real.cos_add_nat_mul_two_pi, Real.sin_add_nat_mul_two_pi, mul_assoc]
    rw [Finset.sum_congr rfl hterm, ← Finset.sum_mul, hgeom_rev]

end SpectralLoadCapacity
