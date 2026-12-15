/-!
# Defects as advisories on the lineage graph

A derived code pinned to an edition of its mother behaves like a software package pinned to a version. A change in
the mother is an advisory with the edition that introduced or fixed it; the pins below come from
`docs/README.md` and the regional pages (their statuses stay there). The kernel decides who is exposed.
-/

namespace Inheritance

inductive Mother where
  | ACI | ACIMetric | AISC
  deriving DecidableEq, Repr

inductive Code where
  | CIRSOC201_2025 | CIRSOC201_2005 | NSR10C | DS60 | E060 | SNI2847 | NSCP2015 | SBC304_2018 | CSCR2010
  | TaiwanRC2017 | ThaiMR2566 | MNBC | DPT1301 | PRBC2018 | NEC15 | BCP2021 | REP2021 | DBC2021 | NSE2024
  | CIRSOC301_2018
  deriving DecidableEq, Repr

/-- (code, mother, edition year followed). `ACIMetric` marks codes built on the SI editions (318M, 318S); codes
that keep the ACI 318-99 load and resistance factors are pinned at 1999 whatever the layout they follow. -/
def pins : List (Code × Mother × Nat) := [
  (.CIRSOC201_2025, .ACIMetric, 2019), (.CIRSOC201_2005, .ACI, 2005), (.NSR10C, .ACIMetric, 2008),
  (.DS60, .ACIMetric, 2008), (.E060, .ACI, 1999), (.SNI2847, .ACIMetric, 2014), (.NSCP2015, .ACI, 2014),
  (.SBC304_2018, .ACI, 2014), (.CSCR2010, .ACI, 2008), (.TaiwanRC2017, .ACI, 2005), (.ThaiMR2566, .ACI, 1999),
  (.MNBC, .ACI, 2008), (.DPT1301, .ACI, 2014), (.PRBC2018, .ACI, 2014), (.NEC15, .ACI, 2008),
  (.BCP2021, .ACI, 2019), (.REP2021, .ACI, 2019), (.DBC2021, .ACI, 2019), (.NSE2024, .ACIMetric, 2019),
  (.CIRSOC301_2018, .AISC, 2010)]

/-- `fixedIn n`: editions before n carry the defect. `introducedIn n`: editions from n on carry it. -/
inductive Window where
  | fixedIn (year : Nat)
  | introducedIn (year : Nat)
  | between (introduced fixed : Nat)
  deriving DecidableEq, Repr

structure Advisory where
  mothers : List Mother
  window : Window

def exposed (a : Advisory) (p : Code × Mother × Nat) : Bool :=
  a.mothers.contains p.2.1 &&
    match a.window with
    | .fixedIn y => decide (p.2.2 < y)
    | .introducedIn y => decide (y ≤ p.2.2)
    | .between a b => decide (a ≤ p.2.2 ∧ p.2.2 < b)

def exposure (a : Advisory) : List Code := (pins.filter (exposed a)).map (·.1)

/-- One-way shear without stirrups: no size effect before ACI 318-19 (safety; section 4.1 of the paper). -/
def sizeEffect : Advisory := ⟨[.ACI, .ACIMetric], .fixedIn 2019⟩
/-- φ follows εt from ACI 318-02, and beams could sit in the transition band down to εt = 0.004: the same area in a
stronger grade can lower φMn (AX5, −2.2 % under 318-14). ACI 318-19 requires beams and slabs to be tension-controlled,
which closes it. -/
def strainPhi : Advisory := ⟨[.ACI, .ACIMetric], .between 2002 2019⟩
/-- The metric 318M-19 prints 0.04·φ·αc in the in-plane wall shear threshold (E-01, probable); 318S-19 is to check. -/
def metricWallThreshold : Advisory := ⟨[.ACIMetric], .introducedIn 2019⟩
/-- AISC raised φc from 0.85 to 0.90 in 2005 on the same column curve (efficiency). -/
def phiC : Advisory := ⟨[.AISC], .fixedIn 2005⟩

theorem size_effect_exposure : exposure sizeEffect =
    [.CIRSOC201_2005, .NSR10C, .DS60, .E060, .SNI2847, .NSCP2015, .SBC304_2018, .CSCR2010, .TaiwanRC2017,
     .ThaiMR2566, .MNBC, .DPT1301, .PRBC2018, .NEC15] := by decide

theorem strain_phi_exposure : exposure strainPhi =
    [.CIRSOC201_2005, .NSR10C, .DS60, .SNI2847, .NSCP2015, .SBC304_2018, .CSCR2010, .TaiwanRC2017, .MNBC,
     .DPT1301, .PRBC2018, .NEC15] := by decide

/-- The codes pinned between 2002 and 2018 carry both defects that ACI 318-19 fixed: no size effect, and the
non-monotone φ in beams. -/
theorem both_defects :
    (pins.filter (fun p => exposed sizeEffect p && exposed strainPhi p)).map (·.1) = exposure strainPhi := by decide

/-- The codes on ACI 318-19 carry neither. -/
theorem aci19_codes_clear :
    (pins.filter (fun p => p.2.2 ≥ 2019)).all (fun p => !exposed sizeEffect p && !exposed strainPhi p) = true := by
  decide

theorem metric_threshold_exposure : exposure metricWallThreshold = [.CIRSOC201_2025, .NSE2024] := by decide

/-- CIRSOC 301-2018 follows AISC 360-10 but kept φc = 0.85: a parameter pinned older than the code it sits in,
which a window on the edition cannot see. -/
theorem phiC_window_misses_cirsoc : exposure phiC = [] := by decide

end Inheritance
