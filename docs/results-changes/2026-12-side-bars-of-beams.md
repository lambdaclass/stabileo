# Side bars of twisted and deep beams on the drawings and the bar schedule

The longitudinal bars of torsion and the skin bars of deep beams were in the table of spans and in the calculation report. The line of beams did not carry them, so the elevations, sections, 3D model, cutting plan and bending schedule had none. They now go with the line, under the fifteen codes.

What changes in the design:

- **The sides.** One group of bars on each side serves torsion and skin together: as many as the spacing of the code asks, and more where that keeps them at 12 mm or less.
- **The faces.** Each top and bottom face holds the length of the stirrup the side bars leave, and that steel is not counted for bending. Before, the same bars were counted for both. The share is added to what the moment asks; the code's minimum is compared with all the steel of the face.
- **Along the span.** Each section holds the torsion steel that the torsion near it asks: none where the code neglects it, and in proportion to it under EN 1992-1-1, NBR 6118 and TS 500.
- **The ends.** Side bars that torsion asks are anchored in the supports for the stress they carry, straight or with a hook that lies flat. ACI 318 and the codes on it shorten that hook by 0.7 for the concrete round it. It turns 180° where a 90° tail does not fit across the column. A span whose bars cannot be anchored fails a check of its own. Those of neighbouring spans run beside each other over the support.
- **The pieces.** They have marks, bent shapes, laps where they are longer than a stock bar, and weight, like the rest.

Steel of the beam lines in the seven-storey example, 126 spans:

| Code | Top and bottom steel | Side bars |
|---|---|---|
| CIRSOC 201-25, ACI 318-19 | +7 % | 2.1 t |
| NSR-10, DS 60, BNBC, SNI 2847 | +8 % | 2.2 t |
| NTC (concrete) | +9 % | 2.2 t |
| E.060 | +13 % | 2.0 t |
| EN 1992-1-1 | +14 % | 1.4 t |
| Código Estructural | +11 % | 1.1 t |
| NTC 2018 | +11 % | 1.5 t |
| BS EN 1992-1-1 | +6 % | 1.1 t |
| TS 500 | +5 % | 1.7 t |
| NBR 6118 | +1 % | 2.9 t |
| IS 456 | 0 % | 1.3 t |

IS 456 turns torsion into an equivalent bending moment (41.4), which its top and bottom bars already held. Beams with neither torsion nor skin bars keep their steel, except where one of the next points applies.

Some lines change for reasons besides torsion:

- The bars of two spans run as one through a support where their sagging is largest, as in the ribs of a mat. Before, the bottom run along the whole line had to grow, or the line failed: in the mat example, 12 ribs failed under EN 1992-1-1 and none does now, and under CIRSOC 201-25 its beams go from 6.2 to 5.6 t with the side bars.
- A run keeps the bars that a wide web needs for its cracks and its stirrups' legs.
- Stirrups are spaced for the diameter all of the line's end up with, and the line is laid out again if they break a check.
- A combination that bends a span a little less than the governing one, but pulls it more, is carried with one bar more. Before, the beam was said to have no possible reinforcement.
- No span bar is cut inside a support.
- With seismic detailing, the lap of a bar longer than 12 m starts from the length its own section asks. Before, it started from a longer one that did not look at the bars' spacing, and where that did not fit away from the supports the beam failed.

With seismic detailing, heavier beams ask more of the columns at their joints. The strong-column rule is of the joint's sum: a column that cannot hold the shear of an equal share of it is now asked only for what the others there leave, and it may take lighter bars than the storey below. Before, that column failed.

The torsion bars an adopted span already had are read again: two on each face and the rest on the sides.

The re-check notice is shown for PRO projects with concrete members.
