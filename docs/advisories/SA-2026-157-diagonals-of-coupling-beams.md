# SA-2026-157: Diagonal bars of coupling beams anchored for less than the code asks, under CIRSOC 201

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-31 |
| Issue | — |
| Fix | PR [#3223](https://github.com/lambdaclass/stabileo/pull/3223) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | the wall sheets, only on stabileo.com, from 2026-12-05 until the fix |
| Re-check registry | web/src/lib/provenance/result-changes/`coupling-beam-diagonals`.json |

## Affected features

In PRO, the reinforcement sheets under CIRSOC 201-2025 with seismic design on: walls with doors or windows whose lintels need diagonal bars because of their shear.

## What was wrong

For these lintels CIRSOC 201-2025 §18.1 sends to INPRES-CIRSOC 103 Part II. The sheets sized the area of the diagonals by its article 3.8.1.4, and gave them the anchorage of ACI 318: 1.25 times the development length inside each wall. Article 3.8.1.5 of the same code asks for 1.50 times. The drawings, the 3D model and the bar schedule carried the short bars.

| Diagonal bar, H-30 concrete, fy = 420 MPa | Before | Now |
|---|---|---|
| Ø16 | 0.73 m into each wall | 0.88 m |
| Ø20 | 0.91 m | 1.10 m |
| Ø25 | 1.41 m | 1.69 m |

The area of the bars and the shear they carry do not change.

## How to tell if your model is affected

Its concrete code is CIRSOC 201, seismic design is on, and the sheet of a wall lists diagonal bars over a door or a window. The program tells the projects that seem to have them when they are opened.

## Fixed in

PR [#3223](https://github.com/lambdaclass/stabileo/pull/3223) and the next release after 0.6.4.

## Workaround

Lengthen each diagonal bar by half a development length, a quarter at each end.

## What to do with results you already have

Open the project, design the walls again and issue the drawings and the bar schedule again. If the walls are built with the short bars, give the lintel's shear and the length to the engineer who signs the project: the anchorage reaches 83 % of what the article asks.

## Credits and references

Found while the sheets were being extended to INPRES-CIRSOC 103 Part II. Regression: `web/src/lib/rc-sheets/__tests__/lintels-and-piers.test.ts`.
