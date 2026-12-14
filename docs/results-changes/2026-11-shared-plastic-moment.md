# One plastic moment for the solver and its certificate

PR **#1927**, issue **#2658**. The 2D and 3D plastic solvers rounded the plastic moment fy·b·h²/4 of a rectangular section, and the 1.15·I/(h/2) estimate of other sections, to the nearest f64. Their certificates enclosed the exact rational value of the same inputs. When the nearest f64 lay above the exact value, the solver's collapse factor lay one rounding step above the certified lower bound. The 2D release rule requires the published factor to equal that bound, so it withheld a correct factor. On the issue 2658 cantilevers the solver gave 21.09375 and the certificate's lower bound was 21.093749999999996.

Both now take each member's plastic moment from one function, `solver::plastic_capacity`. It returns the largest f64 not above the exact moment of the section's inputs. The certificate uses that value as its exact capacity, so the factor the solver proposes and the factor the certificate proves are computed from the same moment. Collapse factors can only go down, by at most a rounding step of the plastic moment, and 2D factors that were withheld for that step are released.

**What to re-check:** nothing beyond the last digit of plastic collapse factors; 2D plastic models previously withheld with PL-2D-INVARIANCE may now be released.
