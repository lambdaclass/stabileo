# SA-2026-154: side bars of twisted and deep beams missing from the drawings and the bar schedule

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-30 |
| Issue | [#2733](https://github.com/lambdaclass/stabileo/issues/2733), for the skin bars |
| Fix | PR [#3200](https://github.com/lambdaclass/stabileo/pull/3200) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | stabileo.com only, from 2026-11-08 until this fix; no numbered release has these sheets |
| Re-check registry | web/src/lib/provenance/result-changes/`side-bars-of-beams`.json |

## Affected features

The beams of the reinforcement sheets in PRO, under every code: their elevations, sections, 3D model, cutting plan, bending schedule, DXF and steel weights.

## What was wrong

A beam in torsion needs closed stirrups and longitudinal bars all round them. The sheets worked out both, and gave the longitudinal bars in the table of spans and in the calculation report. Nothing carried those bars to the line of beams, which is what the drawings and the schedule are made from:

- the bars along the two sides were in no elevation, section, 3D view, cutting plan or bending schedule;
- the share of torsion that the top and bottom bars must hold was not added to what bending asks of them, so those bars were chosen for bending alone.

The skin bars of deep beams were missing from the same outputs. Under EN 1992-1-1, TS 500, IS 456 and NBR 6118 most of those beams failed a check, which said so. Under the ACI 318 family the span passed.

How many spans needed torsion bars that no drawing showed, in two example buildings:

| Code | Seven storeys, 126 spans | Frame building, 248 spans |
|---|---|---|
| CIRSOC 201-25, ACI 318-19 | 82 | 0 |
| NSR-10, DS 60, NTC, BNBC, SNI 2847 | 82 | 0 |
| E.060 | 76 | 0 |
| EN 1992-1-1 and its national annexes | 103 to 116 | 248 |
| IS 456 | 123 | 248 |
| NBR 6118 | 126 | 248 |

In the first one under CIRSOC 201-25, the top and bottom steel of the beams goes from 7.7 to 8.2 t, and the side bars add 2.3 t.

## How to tell if your model is affected

The project has concrete beams designed in the reinforcement sheets. Its beams are affected where the table of spans gives torsion bars or skin bars.

## Fixed in

PR [#3200](https://github.com/lambdaclass/stabileo/pull/3200) and the next release after 0.6.4.

## Workaround

Until then, add by hand the torsion and skin bars of the table of spans to the drawings and the schedule, and check that the top and bottom bars hold their share of the torsion besides the bending.

## What to do with results you already have

Do not build beams with torsion or skin bars from drawings or schedules the sheets gave before this fix. Open the project, design the beams again and print them. Bars you adopted by hand are kept and checked again: their top and bottom steel may now fail.

## Credits and references

Found in an internal review of the sheets.
