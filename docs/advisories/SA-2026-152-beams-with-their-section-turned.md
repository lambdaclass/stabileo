# SA-2026-152: Top and bottom steel exchanged in concrete beams with their section turned or reversed in PRO

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-30 |
| Issue | — |
| Fix | PR [#PRNUM](https://github.com/lambdaclass/stabileo/pull/PRNUM) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | the Design stage of PRO, v0.2.0 to v0.6.4 and stabileo.com until the fix; the reinforcement sheets, only on stabileo.com, from 2026-11-08 until the fix; the flanges of steel beams, only on stabileo.com, from 2026-12-04 until the fix |
| Re-check registry | web/src/lib/provenance/result-changes/`beams-with-their-section-turned`.json |

## Affected features

In PRO, beams whose local z axis does not point up. A beam is in that position when:

- it, or its section, is rolled about 90°, 180° or 270°;
- it was reversed (I ↔ J) in PRO, which stated its local y axis;
- its local y axis was stated by hand or came in an imported file, pointing anywhere other than where the program puts it.

A beam drawn as usual is not affected, and neither is one reversed in Basic. The analysis is right in every case: its forces, reactions and displacements are the same however the axes are stated.

## What was wrong

The solver gives each moment about the member's own axes. The design took a positive moment as pulling the underside, which is true only when local z points up.

1. **Concrete beams, reinforcement sheets.** Rolled 90° or 270°, reversed in PRO, or with their local y stated the other way, the moments over the supports were read as pulling the underside and the ones in the span as pulling the top. With the local y stated vertical, the beam was designed lying on its side and with no moment at all. Rolled 180° its steel was right, but the 3D view drew its bars upside down.
2. **Concrete beams, Design stage.** Beams of one element rolled 90° or 180°, reversed in PRO or with their local y stated the other way had the same exchange, for the CIRSOC 201 design and for the other codes. In any beam rolled 90° or 270° the section's width was also taken as its depth to anchor and arrange the bars and to place the critical section for shear.
3. **Steel beams with one flange held.** The bending check read the holds stated on the upper flange as if they were on the lower one.
4. **Columns with their local y stated by hand or by an import.** The centre of rigidity of their level, their alignment with the edge of the slab, the columns taken as equal to them and, in the Design stage, the bars of T and L columns read the column as if its local y were not stated.

None of this raised a warning.

A portal beam of 25 × 50 cm and 6 m, H-25 concrete and 420 MPa bars, with 87 kN·m over a support and 55 kN·m in the span, in its sheet:

| How the beam is told | Moment on top at the support, before | Steel on top, before | Now |
|---|---|---|---|
| As drawn | 87 kN·m | 5.6 cm² | the same |
| Rolled 90° or 270°, reversed in PRO, or local y the other way | 0 | the minimum, 3.9 cm², which resists 66 kN·m | 87 kN·m, 5.6 cm² |
| Local y stated vertical | 0, section taken as 50 × 25 cm | the minimum | 87 kN·m, 5.6 cm² |

An IPE 300 of 7 m clamped at both ends, held on its upper flange every 1.5 m, under 6 kN/m down and 0.2 kN/m sideways before load factors, upside down:

| Code | Before | Now |
|---|---|---|
| EN 1993-1-1 | 0.48 | 0.96 |
| IS 800:2007 | 0.53, verifies | 1.05, does not |
| AISC 360-22 | 0.28 | 0.36 |
| ABNT NBR 8800:2024 | 0.28 | 0.39 |

## How to tell if your model is affected

Turn on the local axes in the 3D view and look at the beams: the ones whose z axis does not point up are affected. The program tells the projects that have such beams when they are opened. Columns with a stated local y are not in that notice, so look at them too.

## Fixed in

PR [#PRNUM](https://github.com/lambdaclass/stabileo/pull/PRNUM) and the next release after 0.6.4. Every beam is designed as it stands, whichever way its axes point.

## Workaround

Remove the roll and the stated local y of the beam, with b and h as they stand, and solve again.

## What to do with results you already have

Open the project, solve it again and design it again. Do not build from bars designed before without checking which face they are on. If you reversed members in PRO, read [SA-2026-153](SA-2026-153-members-reversed.md) too: some of what the reversal changed has to be corrected by hand.

## Credits and references

Found in an internal review of the local axes. Regression: `web/src/lib/axes/__tests__/upper-side.test.ts`, `web/src/lib/axes/__tests__/turned-by-other-words.test.ts`, `web/src/lib/engine/design/__tests__/standing-beams.test.ts`, `web/src/lib/rc-sheets/__tests__/section-rotation-roll-2670.switch-on.test.ts`.
