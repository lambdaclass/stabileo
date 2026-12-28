# SA-2026-135: Stabileo AI reversed distributed loads on 2D members drawn right to left

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-28 |
| Issue | [#3108](https://github.com/lambdaclass/stabileo/issues/3108) |
| Fix | PR [#3089](https://github.com/lambdaclass/stabileo/pull/3089), live on stabileo.com since 2026-12-28 |
| Fixed release | the next release after 0.6.4 |
| Affected versions | From 0.5.0 (`dec5a98d2c`, 2026-11-02) through 0.6.4. The engine has read plane loads in the drawn axes since 0.2.0 (`441c5b1450`), so earlier versions are not affected. |
| Re-check registry | none: the stored load is what is wrong, and solving again repeats it. The app cannot tell such a load from an intended uplift, so it shows no notice on opening |

## Affected features

Stabileo AI in Basic 2D, with a provider key of your own or the managed service: the edit tools
`set_all_beam_loads` and `add_distributed_load`. Not affected: models built by the assistant's
generators (their members run left to right), `create_model`, `edit_model`, loads entered by hand,
Basic 3D and PRO (loads along global Z).

## What was wrong

A distributed load the assistant added to a 2D member whose second node lies left of its first was
stored with the opposite sign. Asked for 10 kN/m downward on a simply supported 6 m beam drawn
right to left, the model held `qI = qJ = +10` and solved with −30 kN at each support instead of
+30 kN; shears, moments and deflections of that member had the opposite sign. The chat said the
model was applied and solved, and the summary showed the value asked for (−10). The largest
absolute moment is the same (45 kN·m), so a check of magnitudes alone does not show it.

The error is 200 % of the load on that member, in a default workflow, with no warning.

## How to tell if your model is affected

A 2D project may be affected if all of these hold: it was edited with Stabileo AI between
2026-11-02 and the fix; the assistant added or set a distributed load ("Beam loads set to … kN/m",
"Added … kN/m on element …"); and the loaded member was drawn with its first click on the right
(node I to the right of node J), or the assistant wrote it in that order.

Check each such load in the loads table: a load meant downward must be negative. Then check the
reactions of its load case: a downward load gives upward (positive) vertical reactions that add
up to the load. This is a possible exposure, not a certain one: a positive load can be intended
(uplift), and the app cannot tell which.

## Fixed in

PR [#3089](https://github.com/lambdaclass/stabileo/pull/3089) stores the load as asked. It is live on stabileo.com since 2026-12-28 and will be in the next release after 0.6.4. New loads are right; loads stored before keep their sign.

## Workaround

On a 2D member drawn right to left, enter distributed loads by hand, or check the sign in the
loads table after the assistant adds one.

## What to do with results you already have

Solving again does not correct an affected project: the stored load keeps the wrong sign. Open the
project, correct the sign of each affected load, solve, and redo whatever was derived from that
member's forces and from the reactions (sizing, checks, foundations, reports).

## Credits and references

Found by the audit of Stabileo AI of 2026-12-26 with a property test (a 2 m beam with node I on
the right, q = 1 kN/m) and reproduced in the browser on a beam drawn by hand. Regression:
`web/src/lib/ai/__tests__/plane-statics.test.ts`, `web/e2e/ai-plane-statics.spec.ts`.
AI failures register: AI-2026-018.
