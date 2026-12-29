# SA-2026-137: Basic 2D off the XY plane read 3D supports by name and held nodes that are free

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-28 |
| Issue | [#3125](https://github.com/lambdaclass/stabileo/issues/3125) |
| Fix | PR [#3096](https://github.com/lambdaclass/stabileo/pull/3096), live on stabileo.com since 2026-12-28 |
| Fixed release | the next release after 0.6.4 |
| Affected versions | From at least 0.2.0 (`9136317bc8` for the solve, `d2c86c66a5` for the projection, 2026-03-29) through 0.6.4; not bisected further |
| Re-check registry | [`space-support-read-by-restraints-in-plane`](../../web/src/lib/provenance/result-changes/space-support-read-by-restraints-in-plane.json), for projects that still hold the 3D support. None for a model already projected from 3D to 2D: it stored plain 2D supports |

## Affected features

Basic 2D analysis of a project whose drawing plane is XZ or YZ and that holds a 3D support, and
taking a 3D model to 2D by projecting it onto a plane or cutting it at one. The support may have
been placed by hand, written by a generator or by Stabileo AI, or read from an older file. Not
affected: Basic 3D and PRO, and 2D projects with 2D supports only.

## What was wrong

A 3D support was read by its name instead of by what it holds. One given by its own restraints
(`custom3d`) was read as a pin, and each of the three 3D rollers as a roller that holds the
vertical direction. Nodes that are free in the plane were held, and the members between them lost
their forces.

A generated roof truss is braced across its plane at every node. A 12 m truss under 72.9 kN of
roof loads was solved in XZ with a reaction under each loaded node and no force in any bar. In
space the same truss carries 36.45 kN on each bearing and up to 69.29 kN in its bars. The same
happened when the 3D truss was projected onto its plane.

A 3D roller that only guides sideways carried vertical load: a 6 m triangle with 10 kN on its
apex, with a pin at one foot and such a roller at the other, was solved with 5 kN on each foot,
where nothing holds the second foot up.

## How to tell if your model is affected

The project is in Basic 2D, its drawing plane is XZ or YZ, and it has a 3D support with its own
restraints or a 3D roller; or the project came from a 3D model by projection or by a cut. The
registry entry tells the first kind on opening. For the second, compare the supports of the 2D
model with those of the 3D one. In both, look for reactions at nodes that have no bearing, and for
bars without force in a loaded truss. The sum of the reactions still agrees with the loads, so the
equilibrium check does not show it.

## Fixed in

PR [#3096](https://github.com/lambdaclass/stabileo/pull/3096), live on stabileo.com since 2026-12-28 and in the next release after
0.6.4. A 3D support is read by what it holds in the plane: a fixed end, a pin, a roller or
nothing. One that no 2D support can say is refused, naming its node.

## Workaround

Solve the model in the 3D workspace, or replace its 3D supports by 2D ones before solving.

## What to do with results you already have

Open the project and solve again. If it was projected or cut from a 3D model, take it to 2D again
from the 3D model: solving the stored 2D one again repeats the result. Redo combinations,
envelopes, design checks and reports that used the earlier results.

## Credits and references

Found while fixing a finding of the audit of Stabileo AI of 2026-12-26. Results change:
[results-change record](../results-changes/2026-12-space-support-read-by-restraints-in-plane.md).
Regression: `web/src/lib/store/__tests__/silent-space-supports-2d.test.ts`,
`web/src/lib/store/__tests__/plane-space-support.test.ts`. AI failures register: AI-2026-025.
Related: SA-2026-132, SA-2026-136.
