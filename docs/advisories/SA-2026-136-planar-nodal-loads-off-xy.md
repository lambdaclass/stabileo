# SA-2026-136: Basic 2D in the XZ or YZ plane solved without part of the planar nodal loads

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-28 |
| Issue | [#3109](https://github.com/lambdaclass/stabileo/issues/3109) |
| Fix | PR [#3089](https://github.com/lambdaclass/stabileo/pull/3089), live on stabileo.com since 2026-12-28 |
| Fixed release | the next release after 0.6.4 |
| Affected versions | From at least 0.2.0 (`f0761838f`, 2026-03-29) through 0.6.4; not bisected further. Reached from Stabileo AI's new 2D models since 2026-11-26 (#2588), when a model without a stored plane began to ask for one. |
| Re-check registry | [`planar-nodal-load-off-drawing-plane`](../../web/src/lib/provenance/result-changes/planar-nodal-load-off-drawing-plane.json) |

## Affected features

Basic 2D linear analysis, the worker solve, combinations and P-Delta input, for a project whose
drawing plane is XZ or YZ and that holds a planar nodal load (a point force or moment at a node
placed with the 2D tools, written by Stabileo AI, or read from an older file). Spatial nodal
loads were already refused by the load accounting. Member loads are not affected.

## What was wrong

In XZ the vertical force and the moment of a planar nodal load were dropped before the solve. In
YZ its horizontal force and its moment were dropped, and its vertical force acted across the
plane. The analysis ran and showed results that way, and the
load stayed drawn on the canvas and listed in the loads table. A 3 m cantilever along X with 5 kN
at its tip and 2 kN/m, solved in XZ, returned a reaction of 6 kN and a fixed-end moment of 9 kN·m;
with the tip load they are 11 kN and 24 kN·m (reaction 45 % low, moment 62.5 % low).

Stabileo AI made this easy to reach from 2026-11-26: its new 2D models did not store a drawing
plane, so a beam or cantilever on a horizontal line with a point load asked for a plane, the
canvas showed Z up, and choosing XZ gave the result above.

## How to tell if your model is affected

The project is in Basic 2D; its drawing plane is XZ or YZ (or it was asked for on opening and XZ
or YZ was chosen); and it has a nodal load with a vertical force or a moment (in YZ, any force or
a moment). The registry entry tells such projects on opening. Check the full equilibrium of
each load case, with the reactions of the results you have: the sum of the vertical reactions,
the sum of the horizontal ones and the moments about a point, against the loads of that case. A
moment that was left out does not show in either sum of forces, and in YZ neither a horizontal
force nor a vertical one that acted across the plane is carried as drawn.

## Fixed in

PR [#3089](https://github.com/lambdaclass/stabileo/pull/3089), live on stabileo.com since 2026-12-28 and in the next release after 0.6.4. A planar nodal load now acts in the drawing plane, as the canvas
draws it, and the load stays as entered. New 2D models from Stabileo AI store XY.

## Workaround

Solve such projects in the XY plane, or in the 3D workspace with the load entered as a spatial
nodal load.

## What to do with results you already have

Open the project, choose the intended plane, solve again and compare the reactions with the
loads. Redo combinations, envelopes, design checks and reports that used the earlier results.

## Credits and references

Found by the audit of Stabileo AI of 2026-12-26 (browser, production build) and reproduced
without the assistant on a hand-drawn model. Results change:
[results-change record](../results-changes/2026-12-planar-nodal-load-off-drawing-plane.md). Regression:
`web/src/lib/store/__tests__/model-load-projection.test.ts`, `web/e2e/ai-plane-statics.spec.ts`.
AI failures register: AI-2026-019. Related: SA-2026-132 (#2588).
