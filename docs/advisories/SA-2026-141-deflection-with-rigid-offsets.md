# SA-2026-141: the deflection of a member with rigid offsets was drawn from node to node

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-28 |
| Issue | [#3149](https://github.com/lambdaclass/stabileo/issues/3149) |
| Fix | PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | From v0.2.0 through 0.6.4, and stabileo.com until the fix |
| Re-check registry | [`deflection-with-rigid-offsets`](../../web/src/lib/provenance/result-changes/deflection-with-rigid-offsets.json) |

## Affected features

3D and PRO: the deflection of members with rigid offsets along their axis, read by the deflection
table, the L/δ checks, the deformed shape, its figures and the DXF. Not affected: forces, reactions,
node displacements, and offsets across the member, as in a beam hung under its joints.

## What was wrong

The analysis puts the member between its own ends. Its deflection was drawn from node to node with the
forces of that other length.

- **Offsets that lengthen the member:** too small. A 5 m beam fixed at both ends under 60 kN at its
  middle showed 0.53 of its deflection, P·Lc³/(192·E·I), with 0.50 m more at each end, and 0.25 with
  1.00 m more. Under a distributed load, reading it gave an error.
- **Offsets that shorten it,** the usual ones: too large, on the safe side. A 6 m beam fixed at both
  ends showed 2.32 times its deflection with 0.60 m less at each end.

## How to tell if your model is affected

A frame member has a rigid offset with a component along its axis.

## Fixed in

PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154), and the next release after 0.6.4.

## Workaround

Solve again in the fixed version. In an earlier one, model the offsets with nodes of their own and eccentric connections.

## What to do with results you already have

Solve again and check the deflections and L/δ of those members, first where the offsets lengthen them.

## Credits and references

Found in an internal review on 2026-12-27 and 28. Results change:
[results-change record](../results-changes/2026-12-deflection-with-rigid-offsets.md).
Regression: `web/src/lib/store/__tests__/silent-results-3d.test.ts` (#3149),
`web/src/lib/store/__tests__/service-deflection-rigid-offsets.test.ts`,
`web/src/lib/three/__tests__/deformed-truss.test.ts`.
