# SA-2026-144: A slab at z = 0 was solved as a wall after a change of mode

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-28 |
| Issue | [#3152](https://github.com/lambdaclass/stabileo/issues/3152) |
| Fix | PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | From v0.4.0 through 0.6.4, and stabileo.com until the fix |
| Re-check registry | [`slab-stood-up-by-mode-change`](../../web/src/lib/provenance/result-changes/slab-stood-up-by-mode-change.json) |

## Affected features

PRO: a slab or raft drawn at z = 0, not meshed and with no support yet, in a model with every node at
z = 0, when the project went to Basic 3D and back before the slab was supported. Not affected: a slab
with a mesh or a support before the change, or a model with any node off z = 0. Opening a file,
changing tab and recovering the session did not cause it.

## What was wrong

The model was taken for a plane frame, and the next support stood the slab up in the X–Z plane. It was
meshed and solved as a wall: the reactions add up and there is no bending.

A 6 × 4 m slab, 0.20 m thick, fixed on its four sides under 5 kN/m² gave the same 120 kN of reactions
and 0.0002 mm of deflection where the slab lying flat gives 0.0194 mm. The 3D view showed it standing;
nothing else said so.

## How to tell if your model is affected

The 3D view shows a slab standing. The app says so when such a project is opened.

## Fixed in

PR [#3154](https://github.com/lambdaclass/stabileo/pull/3154), and the next release after 0.6.4.

## Workaround

Support or mesh the slab before changing mode.

## What to do with results you already have

Draw the slab again and solve: a project saved with it standing keeps it that way. Design the slab and its supports again.

## Credits and references

Found in an internal review on 2026-12-27 and 28. Results change:
[results-change record](../results-changes/2026-12-slab-stood-up-by-mode-change.md).
Regression: `web/src/lib/store/__tests__/silent-results-3d.test.ts` (#3152),
`web/src/lib/store/__tests__/slab-lies-flat-on-mode-change.test.ts`.
