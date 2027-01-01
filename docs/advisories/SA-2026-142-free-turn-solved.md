# SA-2026-142: A 3D structure free to turn as a whole was solved with no warning

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-28 |
| Issue | [#3150](https://github.com/lambdaclass/stabileo/issues/3150) |
| Fix | PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | From v0.2.0 through 0.6.4, and stabileo.com until the fix |
| Re-check registry | [`whole-body-rotation-3d-refused`](../../web/src/lib/provenance/result-changes/whole-body-rotation-3d-refused.json) |

## Affected features

3D and PRO analysis of a structure that lacks a restraint against turning as a whole and whose
members release one moment at the node it would turn about. Not affected: stable structures, which
give the same results, and the same structure with no release, which was already refused.

## What was wrong

A node with a released moment got a vanishing rotational spring about its three axes, also about those
the member still resists. The structure was solved on that spring instead of being refused.

A 5 m beam holds the three translations and the rotation about X at its start, where it releases My,
and only Z at its end. Nothing stops it from turning about the vertical through its start. Under
10 kN/m vertical it gave normal results and no warning. With 1 kN across it at the end, 625 km.

## How to tell if your model is affected

A 3D model has released member ends and few supports. Solving it in the fixed version refuses it as a mechanism if it is affected.

## Fixed in

PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154), and the next release after 0.6.4.

## Workaround

Solve again in the fixed version. In an earlier one, add a small force across the structure: a displacement out of all proportion tells it is free.

## What to do with results you already have

Solve again. If the model is refused, add the restraint the real structure has, or change the structure if it has none, and design it again.

## Credits and references

Found in an internal review on 2026-12-27 and 28. Results change:
[results-change record](../results-changes/2026-12-whole-body-rotation-3d-refused.md).
Regression: `web/src/lib/store/__tests__/silent-results-3d.test.ts` (#3150),
`web/src/lib/engine/__tests__/whole-body-rotation-3d.test.ts`,
`web/src/lib/engine/__tests__/orphan-rotations-3d.test.ts`.
