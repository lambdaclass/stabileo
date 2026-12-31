# Second order along the members

Two defects of the same kind: with compression, the moment along a member was the one of a straight member between two nodes. One is in the steel check and the other in the diagrams of a P-Delta analysis.

## The moment a compressed steel member adds with its own deflection

P-Delta puts equilibrium on the displaced nodes. Between two nodes the member is drawn straight, so the moment the compression adds on the member's own deflection (P-δ) is not in the diagram. AISC 360 asks for it (C2.1, and B1 in Appendix 8), and so do the codes that follow it. The sheet read the straight moment and stated that the second order was accounted for. Drawn with four elements, the same member failed.

SHS 200 × 200 × 10, fy = 355 MPa, 8 m, pinned at both ends, N = 450 kN (33 % of its Euler load) and a first-order moment of 95.1 kN·m, from a uniform load or from equal end moments. Combinations solved by P-Delta, one element.

| Code | Before | Now, uniform load | Now, end moments |
|---|---|---|---|
| AISC 360-22, NSR-10, NCh 427, BNBC 2020, NEC-15, ÇYTHYE 2018 | verifies, 0.920 | fails, 1.169 | fails, 1.221 |
| CIRSOC 301-2018, E.090 | verifies, 0.945 | fails, 1.193 | fails, 1.246 |
| SNI 1729:2020 | verifies, 0.989 | fails, 1.257 | fails, 1.313 |
| NBR 8800:2024 | verifies, 0.911 | fails, 1.157 | fails, 1.209 |
| NBR 8800:2008 | verifies, 0.920 | fails, 1.169 | fails, 1.221 |
| NTC-Acero 2023 | fails, 1.837 | fails, 3.24 | fails, 3.56 |
| EN 1993-1-1, IS 800, Código Estructural, NTC 2018 | fails, 1.180 to 1.327 | the same | the same |

The new values are the same with one, two, four and eight elements.

The check now solves the deflection of each member under each combination, from its moments, its compression and its stiffness: M₂ = M₁ + N·y, with y = 0 at its ends and wherever the model holds it. A declared bracing length says how far apart the supports are and not where. If it divides the member, the parts are equal; if it does not, the whole length is tried along the member and the worst position governs. The result enters bending and the interaction, and the row states N/Ne and both moments. The stiffness is the one the analysis used, reduced where the direct analysis method reduces it: 0.8·τb in AISC 360, 0.8 in NBR 8800 for medium and large sway. The codes read by the EN 1993-1-1 checker keep their own factors, which carry the same effect.

Where the compression reaches the member's Euler load between its supports the moment has no bound, and the interaction is left unchecked, with that reason.

It also reaches:

- cold-formed members by AISI S100, CIRSOC 303 and NBR 14762, and the sizing that proposes their profiles;
- composite columns;
- AISC 360 and AISI S100 in the panel of other codes;
- the profiles the optimiser proposes, each on its own stiffness.

Members of variable section are solved in pieces, so the analysis already gives them this moment and the check adds nothing visible. Members without compression give the same results.

What is not covered: the effect of the member's deflection on the end moments of a continuous frame, up to about 5 % of the moment at N/Ne = 0.33 against a subdivided model. In a member split into several elements, the codes read by the EN 1993-1-1 checker add their factor to a moment that already contains part of the effect, which is conservative.

## The moment diagram reaches the end moment of a P-Delta analysis

The diagram of a member starts at the moment of its first node and adds the shear and the loads. Under compression, when one end moves relative to the other, N times that displacement is also part of the moment. It was missing, so the diagram left the first node correctly and did not reach the moment the analysis gives at the second one.

HEB 200 cantilever of 5 m, 12 kN across its top and 300 kN of compression, P-Delta.

| | Drawn from the base up | Drawn from the top down |
|---|---|---|
| Moment at the base in the analysis | 77.9 kN·m | 77.9 kN·m |
| Moment at the base in the diagram, before | 77.9 kN·m | 60.0 kN·m |
| Moment at the free top in the diagram, before | 17.9 kN·m | 0 |
| Both, now | 77.9 and 0 kN·m | 77.9 and 0 kN·m |
| AISC 360-22, before | 1.637 | 1.482 |
| AISC 360-22, now | 1.637 | 1.637 |

It affected the moment diagrams in 2D and 3D, the design stations of every material and the stresses along the member, in any analysis where compression acts on a relative displacement of the ends. Forces at the nodes, reactions and displacements do not change.

In the library, 52 examples and one validation model solved by P-Delta show other extreme moments, and nothing else in their results moves. Most change by less than 1 %. The largest are in slender members under high axial force: 652.5 to 805.9 kN·m at one end of a roof member of the grandstand with truss roof (N = 1495 kN), and 2.15 to 0.03 kN·m in the pin-ended struts of the tensegrity tower, whose end moments are zero. Member by member, the difference is the axial force times the relative displacement of the ends, within 1 %.

The diagram now ends at the moment of the analysis: the difference is spread linearly along the member, as N times the straight line between its displaced ends. Where the difference is below one millionth of the moments involved, or there is no axial force, the diagram is left as it was, and linear results do not change in any digit.

What the diagram still leaves out is the moment of the compression on the member's own deflection between its ends (P-δ). In a member of one element the drawn moment is short of the exact one between the nodes, and right at them:

| One element, P-Delta | N/Ne | Exact, mid-height | Diagram, mid-height |
|---|---|---|---|
| Cantilever, 4 m, SHS 200 × 200 × 10, 12 kN across the top and 300 kN | 0.054 | 31.6 kN·m | 29.5 kN·m |
| Cantilever, 4 m, concrete 40 × 40 cm, 40 kN across the top and 1800 kN | 0.055 | 105.6 kN·m | 98.5 kN·m |
| Pinned strut, 4 m, the same tube, 60 kN·m at both ends and 300 kN | 0.054 | 64.3 kN·m | 60.0 kN·m |

The steel, cold-formed and composite checks add that moment themselves, and the concrete column sheets do it with the slenderness magnifier of each code. The diagrams and the stresses read along the member do not. Dividing the member into elements brings it into them.
