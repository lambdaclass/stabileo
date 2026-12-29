# SA-2026-140: the deflection of a member with a reduced inertia was read with the full one

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-28 |
| Issue | [#3148](https://github.com/lambdaclass/stabileo/issues/3148) |
| Fix | PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | From v0.2.0 through 0.6.4, and stabileo.com until the fix |
| Re-check registry | [`deflection-on-solved-inertia`](../../web/src/lib/provenance/result-changes/deflection-on-solved-inertia.json) |

## Affected features

3D and PRO: the deflection between the nodes of a member with an inertia factor other than 1
(Specifications, Members), or with a composite drawn section whose reference material is not the
member's. It is read by the deflection table, the L/δ checks, the workbook and report, the deformed
shape, its figures and the DXF. Not affected: forces, reactions, node displacements, drifts and the
reinforced concrete sheets.

## What was wrong

The analysis multiplies the member's inertia by its factor. The curve between its nodes was drawn
with the section's own inertia, so the deflection came out too small. The size depends on the supports
and on how the member is divided. For a 6 m beam of E·I = 126 900 kN·m² under 25 kN/m, shown over the
closed form with E·I·k:

| One undivided member | k = 0.70 | k = 0.35 |
|---|---|---|
| Fixed at both ends | 0.700 | 0.350 |
| Pinned and fixed | 0.864 | 0.711 |
| Simply supported | 0.940 | 0.870 |
| Cantilever, at its tip | 1.000 | 1.000 |

Divided in two or more pieces, it was within 0.5 %. A steel member with a composite section referred
to a concrete of 25 000 MPa, fixed at both ends, showed 0.125 of its deflection.

The L/δ check of a rectangular concrete beam with bars applied the factor twice and gave up to 1/k
too much, on the safe side.

## How to tell if your model is affected

A member has an Iy or Iz factor other than 1, or a composite section referred to a material other than its own.

## Fixed in

PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154), and the next release after 0.6.4.

## Workaround

Solve again in the fixed version. In an earlier one, divide the member in two or more pieces.

## What to do with results you already have

Solve again and check the deflections and L/δ of those members, and the reports that show them.

## Credits and references

Found in an internal review on 2026-12-27 and 28. Results change:
[results-change record](../results-changes/2026-12-deflection-on-solved-inertia.md).
Regression: `web/src/lib/store/__tests__/silent-results-3d.test.ts` (#3148),
`web/src/lib/store/__tests__/service-deflection-solved-inertia.test.ts`.
