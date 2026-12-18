# A catalogue tube's wall is its tw and tf (2026-12-18)

Split out of PR #2931 (from 19d2c3cc72) for its own review: `engine/a2-tube-walls`.

`profileToSectionFull` gave a catalogue tube (RHS, SHS, CHS families) its wall only as `t`,
leaving `tw` and `tf` undefined. It now gives the wall as `tw` and `tf` too, as a lipped
cold-formed section already had it.

## What reads tw and tf, and what changes

| Reader | Before | After |
|---|---|---|
| CIRSOC 301 member check (`checkSteelMember`) | `tw ?? tubeWall(section)`: the wall | the wall: **no change** |
| Missing-data screen (`missingSteelInputs`) | `tw ?? wall`: present | present: **no change** |
| Torsion flow (`torsion-flow.ts`, RHS) | `tw \|\| t`, `tf \|\| t` | `tw`, `tf` = `t`: no change |
| Gusset typology (`connection/typology/gusset.ts`) | `tf ?? tw ?? t` = `t` | `tf` = `t`: no change |
| Section outline (`section/outline.ts`) | `tw ?? 0`, but the tube's path is drawn from `t` | the same path: **no change** (checked on SHS 200x200x5) |
| Section choice (`section/section-choice.ts`) | carries `tw`, `tf` through | carries the wall through |

## Corpus

Every catalogue tube with a wall and no tabulated `tw` (3541 profiles, every family) was
checked under CIRSOC 301 for a fixed member (L = 3 m, 25 % of Ag·Fy in compression, both
bending axes and shear) with and without `tw`/`tf`, and through the missing-data screen:
**0 profiles change** in either. The unit test runs every seventh profile, every family
represented (506 profiles).

## An existing structure

The PRO example shed (`pro-simple-shed`) with its columns given SHS 200x200x5 and its truss
members CHS 88.9x4, solved and checked by the steel sheet with and without tw/tf: all 243
members keep the same verdict and the same ratio (`tube-walls-structure.test.ts`). The drawn
outline of the tube is the same path with and without.
