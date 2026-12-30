# Side bars of twisted and deep beams on the drawings and the bar schedule

The longitudinal bars of torsion and the skin bars of deep beams were in the table of spans and in the calculation report. The line of beams did not carry them, so the elevations, sections, 3D model, cutting plan and bending schedule had none. They now go with the line, under the fifteen codes.

What changes in the design:

- **The sides.** One group of bars on each side serves torsion and skin together: as many as the spacing of the code asks, and more where that keeps them at 12 mm or less.
- **The faces.** Each top and bottom face holds the length of the stirrup the side bars leave, and that steel is not counted for bending. Before, the same bars were counted for both. The share is added to what the moment asks; the code's minimum is compared with all the steel of the face.
- **The ends.** Side bars that torsion asks are anchored in the supports for the stress they carry, straight or with a hook, and a span whose bars cannot be anchored fails a check of its own. Those of neighbouring spans run beside each other over the support.
- **The pieces.** They have marks, bent shapes, laps where they are longer than a stock bar, and weight, like the rest.

Steel of the beam lines in the seven-storey example, 126 spans:

| Code | Top and bottom steel | Side bars |
|---|---|---|
| CIRSOC 201-25 | +23 % | 2.3 t |
| ACI 318-19 | +24 % | 2.3 t |
| NSR-10, DS 60, NTC, BNBC, SNI 2847 | +30 % | 2.2 t |
| E.060 | +32 % | 2.0 t |
| EN 1992-1-1 | +49 % | 1.4 t |
| BS EN 1992-1-1 | +34 % | 1.1 t |
| NBR 6118 | +27 % | 3.1 t |
| TS 500 | +5 % | 1.7 t |
| IS 456 | 0 % | 1.3 t |

IS 456 turns torsion into an equivalent bending moment (41.4), which its top and bottom bars already held. Beams with neither torsion nor skin bars keep their steel.

With seismic detailing, heavier beams ask more of the columns at their joints. The strong-column rule is of the joint's sum: a column that cannot hold the shear of an equal share of it is now asked only for what the others there leave, and it may take lighter bars than the storey below. Before, that column failed.

The torsion bars an adopted span already had are read again: two on each face and the rest on the sides.

The re-check notice is shown for PRO projects with concrete members.
