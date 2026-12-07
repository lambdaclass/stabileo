import Mathlib

/-!
# CIRSOC 301-2018: contradictions inside chapter F

Each definition transcribes one printed clause. Stresses in MPa, lengths in cm.
Transcription source: `research/papers/building-codes/docs/CIRSOC/markdown/cirsoc-301-2018/capitulo-f-...md`,
checked against the rendered p. 140 of the official PDF (`research/papers/docs/errata/INTI-CIRSOC-erratas-verificadas-es.md`).

* E-02: the printed F.5.3 and F.5.4 do not meet at `Lb = Lr`.
* E-02 fix: the continuous form still leaves a gap, because `1 970 000 ≠ π² E`.
* E-03: Table B.4.1b and F.2 define `FL` differently; they agree only at `Fy = 230 MPa`.
-/

namespace CodeContradictions.Cirsoc301

open Real

/-- A.3: modulus of elasticity of steel. -/
def E : ℝ := 200000

/-- F.5.5b: `Lr = π rt √(E / (Fyf − Fr))`. -/
noncomputable def Lr (rt Fyf Fr : ℝ) : ℝ := π * rt * √(E / (Fyf - Fr))

/-- F.5.3 as printed, before the `≤ Fyf` cap: `Cb [Fyf − (Fyf − Fr)(Lb − Lp)/(Lr − Lp)]`. -/
noncomputable def fcrF53 (Cb Fyf Fr Lb Lp Lr : ℝ) : ℝ :=
  Cb * (Fyf - (Fyf - Fr) * ((Lb - Lp) / (Lr - Lp)))

/-- The continuous form, as in AISC 360 (F5-3): `Cb [Fyf − Fr (Lb − Lp)/(Lr − Lp)]`. -/
noncomputable def fcrF53cont (Cb Fyf Fr Lb Lp Lr : ℝ) : ℝ :=
  Cb * (Fyf - Fr * ((Lb - Lp) / (Lr - Lp)))

/-- F.5.4 before the `≤ Fyf` cap: `1 970 000 Cb / (Lb / rt)²`. -/
noncomputable def fcrF54 (Cb Lb rt : ℝ) : ℝ := 1970000 * Cb / (Lb / rt) ^ 2

/-- At `Lb = Lr` the printed F.5.3 gives `Cb · Fr`. -/
theorem fcrF53_at_Lr (Cb Fyf Fr Lp L : ℝ) (h : Lp ≠ L) :
    fcrF53 Cb Fyf Fr L Lp L = Cb * Fr := by
  have : L - Lp ≠ 0 := sub_ne_zero.mpr (Ne.symm h)
  simp only [fcrF53, div_self this]; ring

/-- At `Lb = Lr` the continuous form gives `Cb (Fyf − Fr)`. -/
theorem fcrF53cont_at_Lr (Cb Fyf Fr Lp L : ℝ) (h : Lp ≠ L) :
    fcrF53cont Cb Fyf Fr L Lp L = Cb * (Fyf - Fr) := by
  have : L - Lp ≠ 0 := sub_ne_zero.mpr (Ne.symm h)
  simp only [fcrF53cont, div_self this]; ring

/-- At `Lb = Lr`, F.5.4 gives `1 970 000 Cb (Fyf − Fr) / (π² E)`. -/
theorem fcrF54_at_Lr (Cb Fyf Fr rt : ℝ) (hrt : 0 < rt) (hF : Fr < Fyf) :
    fcrF54 Cb (Lr rt Fyf Fr) rt = 1970000 * Cb * (Fyf - Fr) / (π ^ 2 * E) := by
  have hd : 0 < Fyf - Fr := sub_pos.mpr hF
  have hq : 0 ≤ E / (Fyf - Fr) := div_nonneg (by norm_num [E]) hd.le
  have hs : (Lr rt Fyf Fr / rt) ^ 2 = π ^ 2 * (E / (Fyf - Fr)) := by
    rw [Lr, show π * rt * √(E / (Fyf - Fr)) / rt = π * √(E / (Fyf - Fr)) by
      field_simp, mul_pow, sq_sqrt hq]
  rw [fcrF54, hs]
  have : (0 : ℝ) < π := pi_pos
  field_simp

/-- `1 970 000 / (π² E)` lies strictly between 0.99 and 1. -/
theorem k_bounds : 0.99 < 1970000 / (π ^ 2 * E) ∧ 1970000 / (π ^ 2 * E) < 1 := by
  have h1 := pi_gt_d2
  have h2 := pi_lt_d2
  have hp : 0 < π ^ 2 * E := by unfold E; positivity
  constructor
  · rw [lt_div_iff₀ hp]; unfold E; nlinarith
  · rw [div_lt_one hp]; unfold E; nlinarith

/-- **E-02.** For a welded F-36 girder (`Fyf = 355`, `Fr = 114`) and any `Cb > 0`, F.5.4 at `Lb = Lr`
is more than twice the printed F.5.3 at the same length: the curve jumps. -/
theorem e02_jump (Cb rt Lp : ℝ) (hCb : 0 < Cb) (hrt : 0 < rt) (hLp : Lp ≠ Lr rt 355 114) :
    2 * fcrF53 Cb 355 114 (Lr rt 355 114) Lp (Lr rt 355 114) <
      fcrF54 Cb (Lr rt 355 114) rt := by
  rw [fcrF53_at_Lr _ _ _ _ _ hLp, fcrF54_at_Lr _ _ _ _ hrt (by norm_num)]
  have hk := k_bounds.1
  have hp : 0 < π ^ 2 * E := by unfold E; positivity
  rw [show 1970000 * Cb * (355 - 114) / (π ^ 2 * E) = 1970000 / (π ^ 2 * E) * (Cb * 241) by
    field_simp; ring]
  nlinarith

/-- **E-02, fix.** With the continuous form, F.5.3 and F.5.4 still differ at `Lb = Lr` for every
`Fyf > Fr` and `Cb > 0`, because the printed `1 970 000` is not `π² E`; the gap is below 1 %. -/
theorem e02_fix_residual (Cb Fyf Fr rt Lp : ℝ) (hCb : 0 < Cb) (hrt : 0 < rt) (hF : Fr < Fyf)
    (hLp : Lp ≠ Lr rt Fyf Fr) :
    fcrF54 Cb (Lr rt Fyf Fr) rt < fcrF53cont Cb Fyf Fr (Lr rt Fyf Fr) Lp (Lr rt Fyf Fr) ∧
      0.99 * fcrF53cont Cb Fyf Fr (Lr rt Fyf Fr) Lp (Lr rt Fyf Fr) <
        fcrF54 Cb (Lr rt Fyf Fr) rt := by
  rw [fcrF53cont_at_Lr _ _ _ _ _ hLp, fcrF54_at_Lr _ _ _ _ hrt hF]
  obtain ⟨hlo, hhi⟩ := k_bounds
  have hp : 0 < π ^ 2 * E := by unfold E; positivity
  have hx : 0 < Cb * (Fyf - Fr) := mul_pos hCb (sub_pos.mpr hF)
  rw [show 1970000 * Cb * (Fyf - Fr) / (π ^ 2 * E) = 1970000 / (π ^ 2 * E) * (Cb * (Fyf - Fr)) by
    field_simp]
  constructor <;> nlinarith

/-- Table B.4.1b, note (b): `FL = 0.7 Fy` for rolled sections. -/
def flB41 (Fy : ℝ) : ℝ := 0.7 * Fy

/-- F.2 and F.3: `FL = min (Fyf − Fr) Fyw`, `Fr = 69` for rolled sections. -/
def flF2 (Fyf Fyw : ℝ) : ℝ := min (Fyf - 69) Fyw

/-- **E-03.** For a homogeneous rolled section the two definitions of `FL` agree only at
`Fy = 230 MPa`, which is not a CIRSOC steel grade. -/
theorem e03_agree_iff (Fy : ℝ) : flB41 Fy = flF2 Fy Fy ↔ Fy = 230 := by
  have : min (Fy - 69) Fy = Fy - 69 := min_eq_left (by linarith)
  simp only [flB41, flF2, this]
  constructor <;> intro hh <;> linarith

/-- **E-03, direction.** Above 230 MPa, F.2 gives the larger `FL`, the less conservative one. -/
theorem e03_F2_higher (Fy : ℝ) (h : 230 < Fy) : flB41 Fy < flF2 Fy Fy := by
  have : min (Fy - 69) Fy = Fy - 69 := min_eq_left (by linarith)
  simp only [flB41, flF2, this]; linarith

/-- **E-03, F-36.** At `Fy = 355`, F.2 exceeds B.4.1b by more than 15 %. -/
theorem e03_F36 : 1.15 * flB41 355 < flF2 355 355 := by
  norm_num [flB41, flF2]

end CodeContradictions.Cirsoc301
