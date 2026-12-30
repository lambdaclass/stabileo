# SA-2026-153: Members reversed in PRO had their flanges exchanged, and turned sections turned the other way

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-30 |
| Issue | — |
| Fix | PR [#PRNUM](https://github.com/lambdaclass/stabileo/pull/PRNUM) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | v0.2.0 to v0.6.4 and stabileo.com until the fix; the holds of each flange, only on stabileo.com, from 2026-12-04 until the fix |
| Re-check registry | web/src/lib/provenance/result-changes/`members-told-from-their-other-end`.json |

## Affected features

Reversing members (I ↔ J) in PRO, from the model tools or through Stabileo AI. In Basic only the last two points below apply, the third for channels and other sections open to one side.

## What was wrong

Reversing a member only changes which end is called I. The structure has to stay the same, and it did not:

1. **Holds.** The member was left upside down in its own axes with its holds where they were stated, so the ones on the upper flange were read on the lower one. An IPE 300 of 6 m clamped at both ends, with 12 kN/m and its upper flange held every 1.5 m, reads 1.18 by EN 1993-1-1. After reversing it, it read 0.59 and verified.
2. **Turned sections.** A section turned 20° ended up turned 20° the other way. An IPE 300 in that position under 10 kN/m down and 4 kN/m sideways went from 0.40 to 1.33 by AISC 360-22.
3. **Sections that are not symmetric.** A tee ended up upside down, and a channel open to the other side.
4. **Offsets along the member.** Loads over part of the member, or at a point, are measured from the end of its rigid length. With 0.6 m of it at I and 30 kN/m from 1 to 2.5 m, the reactions went from 33.6 and 11.4 kN to 39.3 and 5.8 kN.

Each one changes the result with no warning.

## How to tell if your model is affected

You reversed members in PRO, and any of them has holds stated on its flanges, a turned section, a section that is not symmetric, or an offset along its axis. The program tells the projects that seem to have them when they are opened.

## Fixed in

PR [#PRNUM](https://github.com/lambdaclass/stabileo/pull/PRNUM) and the next release after 0.6.4. A member reversed from then on keeps its section, its flanges and its loads where they were. Members reversed before stay as they were saved.

## Workaround

Do not reverse members in PRO that have holds, turned or asymmetric sections, or offsets along their axis.

## What to do with results you already have

For each member you reversed, compare its section in the 3D view, the position of its holds and that of its partial loads with the structure you meant, correct what differs, and solve again.

## Credits and references

Found in an internal review of the local axes. Regression: `web/src/lib/axes/__tests__/turned-structures.test.ts`, `web/src/lib/axes/__tests__/upper-side.test.ts`.
