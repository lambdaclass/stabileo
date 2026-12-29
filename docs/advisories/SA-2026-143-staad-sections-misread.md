# SA-2026-143: double angles, shear areas and plane structures were misread from STAAD.Pro files

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-28 |
| Issue | [#3151](https://github.com/lambdaclass/stabileo/issues/3151) |
| Fix | PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | stabileo.com from 2026-12-22 ([#3054](https://github.com/lambdaclass/stabileo/pull/3054)) until the fix. No numbered version: 0.6.4 is earlier |
| Re-check registry | [`staad-double-angles`](../../web/src/lib/provenance/result-changes/staad-double-angles.json) |

## Affected features

Projects imported from a STAAD.Pro `.std` file that has pairs of AISC angles (`TABLE LD`, `SD` or
`D`), shear areas (`AY`, `AZ`), a `PRISMATIC` user table, or `STAAD PLANE`, `FLOOR` or `TRUSS` on its
first line. Pairs of European angles were right.

## What was wrong

Each angle of a pair was placed as if its centroid were at the middle of its box. With 3/8 in between
the angles, against the AISC Manual, Table 1-15:

| | Radius read | Manual | Inertia |
|---|---|---|---|
| LD 2L4x4x1/2, axis between the angles | 2.50 in | 1.83 in | 1.87 times |
| LD 2L6x4x1/2, axis between the angles | 2.47 in | 1.64 in | 2.27 times |
| SD 2L6x4x1/2, horizontal axis | 1.91 in | 1.14 in | 2.8 times |

Only the last one came with a notice, that the pair was approximate. The shear areas were dropped, so
shear deformation was left out. Plane and floor structures were read as space frames and trusses with
rigid joints. None of that was said.

## How to tell if your model is affected

The project came from a STAAD.Pro file with any of the above. The re-check notice reaches projects with a pair of AISC angles. A project does not record that its shear areas were dropped or what its first line said: look at the file.

## Fixed in

PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154), and the next release after 0.6.4.

## Workaround

Import the file again in the fixed version. In an earlier one, choose the pair in PRO, Sections, and enter the shear areas and restraints by hand.

## What to do with results you already have

Import the file again: solving the project again does not correct it. Check buckling about the axis between the angles, displacements and drifts.

## Credits and references

Found in an internal review on 2026-12-27 and 28. Results change:
[results-change record](../results-changes/2026-12-staad-double-angles.md).
Regression: `web/src/lib/store/__tests__/silent-results-3d.test.ts` (#3151),
`web/src/lib/interop/__tests__/staad-real-files.test.ts`.
