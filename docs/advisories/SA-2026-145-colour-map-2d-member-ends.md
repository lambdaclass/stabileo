# SA-2026-145: The 2D colour map read each member at its two ends only

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-29 |
| Issue | — |
| Fix | PR [#3164](https://github.com/lambdaclass/stabileo/pull/3164) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | From at least 0.2.0 through 0.6.4; not bisected further |
| Re-check registry | None: a saved project holds no value of a colour map |

## Affected features

"Colour map" in 2D, for moment, shear, axial force, stresses and σ/fy: the colour of each member, the
value written beside it, the value under the pointer and the top of the scale. In 3D, the same map of
moment, shear, axial force or torsion while an envelope is on screen. Not affected: the
solve, the reactions, the M, V and N diagrams, the design checks and sheets, the reports, and the
colour map of a single case or combination in 3D.

## What was wrong

The map took the larger of the values at the two ends of the member. Where the largest value falls
along the span, it was missed. A simply supported beam under a distributed load was painted with no
moment, and its σ/fy left the bending out.

For a 6 m beam, simply supported, under 10 kN/m, the largest moment is qL²/8 = 45 kN·m. The map gave 0.

## How to tell if your model is affected

You read moment, shear, stress or σ/fy from a 2D colour map, on members with loads along their span.
Members loaded only at their ends were read correctly.

## Fixed in

PR [#3164](https://github.com/lambdaclass/stabileo/pull/3164) and the next release after 0.6.4.

## Workaround

Read the moment, shear and axial force from their diagrams, which were always right.

## What to do with results you already have

The solved results do not change. Open the colour map again and review any decision taken from it.

## Credits and references

Found while adding the values of the colour map to the 3D view.
