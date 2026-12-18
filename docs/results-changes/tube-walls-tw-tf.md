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
| Section outline (`section/outline.ts`) | `tw ?? 0` | the wall: the drawn outline of a catalogue tube read from a section gets its wall |
| Section choice (`section/section-choice.ts`) | carries `tw`, `tf` through | carries the wall through |

## Corpus

Every catalogue tube with a wall and no tabulated `tw` (3541 profiles, every family) was
checked under CIRSOC 301 for a fixed member (L = 3 m, 25 % of Ag·Fy in compression, both
bending axes and shear) with and without `tw`/`tf`, and through the missing-data screen:
**0 profiles change** in either. The unit test runs every seventh profile, every family
represented (506 profiles).

## Not yet compared

A before/after on real structures through the steel sheet and the drawings (models whose
members are assigned catalogue tubes) is pending; no CIRSOC 301 number is expected to move,
since the check already read the wall.
