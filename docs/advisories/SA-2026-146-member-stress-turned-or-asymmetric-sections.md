# SA-2026-146: Member stresses shown wrong, most often too small, in turned or asymmetric sections

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-29 |
| Issue | — |
| Fix | PR [#3170](https://github.com/lambdaclass/stabileo/pull/3170) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | from v0.3.0 (2026-10-21) to v0.6.4 and stabileo.com until this fix; earlier deployments not bisected feature by feature |
| Re-check registry | web/src/lib/provenance/result-changes/`member-stress-on-section-outline`.json |

## Affected features

The normal stresses worked out from a solved model, in Basic and PRO:

- the member stress table (Results, Member stresses), its CSV and the workbook's Stresses sheet, in PRO;
- the section stress panel, in 3D and PRO;
- the stress colour maps (σ, Von Mises, utilisation), their legend and the values written beside each member, in 2D, 3D and PRO;
- the stresses of the member panel, in 2D.

Internal forces, reactions, displacements and the steel, concrete and connection checks are not affected: none of them reads these stresses.

## What was wrong

Most often the largest stress was shown smaller than it is. In some cases it was shown larger: a turned section bent the other way, and some pairs under three forces at once, by up to 12 %.

1. **A section with a rotation, in 3D and PRO.** The table and the panel turned the moments by the section's rotation although the solver's forces already include it. A 2 m cantilever of IPE 200 turned 90° with 5 kN at its tip is at 10 kN·m / 28.47 cm³ = 351 MPa. The table and the panel gave 51.5 MPa, seven times less, with no warning. The 2D map and the 2D member panel ignored the rotation, with the same result. The 3D map was right in this case.
2. **A section that is not symmetric, in 3D and PRO.** My and Mz were taken with the opposite sign, so tension and compression changed places. With an axial force the largest one changes too: a single L 102×102×12.7 (AISC L4×4×1/2) under N = 100 kN and My = 10 kN·m is at 436.7 MPa and was given at 354.6, 19 % low, with no warning.
3. **A section of two profiles.** It was read over its bounding rectangle. 2L 102×102×12.7 back to back at 10 mm under the same forces is at 178.2 MPa and was given at 131.9, 26 % low; crossed, 81.1 and 43.4, 47 % low. The table marked it with an asterisk that said "read over its bounding rectangle", not that the stress could be higher. The map said nothing.
4. **Any angle, tee or channel in the colour maps.** Read at half its depth and width: 223 MPa for 396 in a single L 102×102×12.7 under My = 10 kN·m, 44 % low, with no warning.

The correct values come from the outline of the section worked out apart from the app (area, centroid, inertias and product of inertia of the polygon; stress at each point of the outline) and agree with the AISC Manual, EN 10056-1 and EN 10365 for the properties.

## How to tell if your model is affected

A frame member that takes bending and whose section is any of these:

- turned by an angle other than 180°;
- an angle, a channel, a tee or a zee;
- two or more profiles;
- drawn.

I, H, tube and rectangular sections that are not turned gave the right stress. So did truss bars, which only take axial force.

## Fixed in

PR [#3170](https://github.com/lambdaclass/stabileo/pull/3170) and the next release after 0.6.4.

Not covered: in a member of variable section, the colour map and the exported workbook still read the stress over the section at its start only.

## Workaround

Work out the stress by hand from N, My and Mz, which are right. In 3D, turning the member itself (its roll angle) instead of its section gives the right stress in a symmetric section.

## What to do with results you already have

Check again any decision taken from the member stress table, the stress maps or the section stress panel in the sections above, and the utilisation read from the map in particular. Steel, concrete and connection sheets do not need to be run again for this.

## Credits and references

Found in an internal review of the stresses of pairs of angles.
