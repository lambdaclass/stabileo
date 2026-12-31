# SA-2026-158: Concrete beams pulled along their axis given too much bending strength, under CIRSOC 201 and ACI 318-19

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-31 |
| Issue | — |
| Fix | PR [#3223](https://github.com/lambdaclass/stabileo/pull/3223) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | 0.3.0 to 0.6.4, and stabileo.com from 2026-10-18 until the fix |
| Re-check registry | web/src/lib/provenance/result-changes/`concrete-beams-pulled`.json |

## Affected features

The bending check and the design of the bars of concrete beams that carry an axial tension, under CIRSOC 201 and ACI 318-19: the reinforcement sheets and the concrete design of members in PRO, the certificates of that check, and the engine's API.

Beams without axial force or in compression, columns, walls, slabs without tension and the other concrete codes are not affected.

## What was wrong

The design strength has to reach the factored actions with one state of the section: φ·Pn ≥ Pu and φ·Mn ≥ Mu (9.5.1.1). With a tension Pu the nominal section must balance Pu/φ, 1.11 times the tension for φ = 0.90. The engine balanced Pu, without φ, and then took φ of the moment. The bars had more left for bending than they have.

The error grows with the tension. For a 30 × 50 cm beam in H-30 concrete with 4Ø20 in the tension face and 2Ø12 in the other:

| Tension, as a share of what the tension bars carry (φ·As·fy) | φ·Mn before | φ·Mn now | Excess |
|---|---|---|---|
| 10 % (48 kN) | 191.1 kN·m | 190.1 kN·m | 0.5 % |
| 30 % (143 kN) | 174.0 kN·m | 171.1 kN·m | 1.7 % |
| 50 % (238 kN) | 156.3 kN·m | 151.2 kN·m | 3.4 % |
| 80 % (380 kN) | 127.9 kN·m | 119.0 kN·m | 7.5 % |

## How to tell if your model is affected

Its concrete code is CIRSOC 201 or ACI 318-19 and some beam has an axial tension in the combination that governs its bending: ties of inclined columns, chords of deep frames, beams that brace a building against wind or earthquake, beams of a floor that works as a diaphragm.

## Fixed in

PR [#3223](https://github.com/lambdaclass/stabileo/pull/3223) and the next release after 0.6.4.

## Workaround

Enter the tension of those beams divided by 0.90, or keep their bending ratio under 0.92.

## What to do with results you already have

Open the project and calculate and design it again. Look first at beams with a tension over a third of what their bars carry and a bending ratio over 0.95.

## Credits and references

Found by comparing the sheets of every concrete code with an independent calculation of pulled beams. The other thirteen codes agreed with it. Regression: `engine/src/postprocess/cirsoc201_check.rs` and `web/src/lib/rc-sheets/__tests__/beam-pull-over-phi.switch-on.test.ts`.
