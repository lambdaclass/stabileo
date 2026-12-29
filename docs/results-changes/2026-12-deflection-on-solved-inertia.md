# Deflection between nodes on the inertia of the solve

The solver returns displacements at nodes. Between them, the app rebuilds each member's curve from its end displacements and end forces plus the bending of the member under its own loads with both ends held. That last part divides by E·I.

The solve multiplies the I of a member by two numbers: the inertia factor set in Specifications, Members (0.70 for a column, 0.35 for a cracked beam or wall, and so on), and, for a drawn section of two materials, the ratio between the E of the section's reference material and the E of the member's own. The curve used the section's I alone.

## What was wrong

The part that was wrong is the bending between nodes, so the error depends on the supports and on how the member is divided. For a 6 m, 0.30 × 0.60 m beam of E = 23 500 MPa under 25 kN/m, shown over correct (closed forms with E·I·k, bending only):

| One undivided member | k = 1 | k = 0.70 | k = 0.35 |
|---|---|---|---|
| Fixed at both ends | 1.000 | 0.700 | 0.350 |
| Pinned and fixed | 1.000 | 0.864 | 0.711 |
| Simply supported | 1.000 | 0.940 | 0.870 |
| Cantilever, at its tip | 1.000 | 1.000 | 1.000 |

Divided in two, the same beams showed at least 0.995 of the deflection, because the middle node carries it. For a composite section on an undivided fixed-ended member the ratio is the E of the section's reference material over the E of the member's: 0.125 for a steel member (200 000 MPa) with a section referred to a concrete of 25 000 MPa, and 8 the other way round.

The L/δ check of a rectangular concrete beam with bars takes that deflection and scales it to the effective inertia Ie of the code. It divided by Ie and multiplied by the full section's I, although the deflection already came from the reduced one. The factor entered twice: 1/k too large where the nodes carry the deflection (2.86 at 0.35, 1.43 at 0.70), and by coincidence exactly right in an undivided fixed-ended member.

## What it is now

`memberLocalCurve` receives the E·I of the solve everywhere it is called: the deflection table, the L/δ checks, the workbook and report that read them, the deformed shape and solids, the figures, the DXF and the members of variable section. The scaling to Ie starts from the inertia the analysis used, so the factor of the analysis does not enter the deflection of a reinforced concrete beam: δ = k·q·L⁴/(E·Ie) for each support condition, with the factor at 1 or 0.35 and in one or two pieces.

Internal forces, reactions, node displacements, drifts and the reinforced concrete sheets, which integrate their own curvatures, give the same numbers as before.

The re-check notice is shown for a project with a member whose Iy or Iz factor is not 1, or with a composite section whose reference material is not the member's.
