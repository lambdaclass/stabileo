# SA-2026-149: Concrete members that are not rectangles designed as the rectangle round them

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-29 |
| Issue | — |
| Fix | PR [#3182](https://github.com/lambdaclass/stabileo/pull/3182) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | stabileo.com only, from 2026-12-20 until this fix; no numbered release has these sheets |
| Re-check registry | web/src/lib/provenance/result-changes/`sheet-members-by-their-shape`.json |

## Affected features

The reinforcement sheets in PRO, under every concrete code, for:

- columns that are round, tubular, L or T;
- beams of inverted L, box, round, I or any other section that is neither a rectangle nor a T, and T beams turned upside down or on their side;
- footings, pile caps and slab punching at round, T or L columns. The footing design outside the sheets took the same column size.

Rectangular members and upright T beams are not affected.

## What was wrong

The sheets read the width and the depth of a section and not its shape. For a round column both are its diameter, so it was designed, checked and drawn as a square column of that side, with 27 % more concrete and with bars in corners it does not have.

Over 18 round columns of 400 to 800 mm, f'c of 25 and 40 MPa and 1 to 4 % of steel, under CIRSOC 201, the square has 16 to 25 % more axial capacity than the circle, and 13 to 75 % more moment at the same axial force. A tube was given its hole as concrete too.

Example, CIRSOC 201-2025: a round column of 500 mm, f'c = 30 MPa, 8Ø20, under Pu = 3200 kN. The sheet showed 0.84 and passed it. The greatest axial force it may take with ties is 3119 kN.

An inverted L beam was checked in shear and flexure with the width of its flange for its web: with a flange of 800 mm on a web of 250 mm, 3.2 times the concrete it has in shear.

Under a round column the critical perimeter of punching was that of the square: at d/2 from a 500 mm column with d = 200 mm, 2.80 m against 2.20 m.

## How to tell if your model is affected

The project has concrete columns or beams of the sections listed above. The sheets now name those they leave out in the notice over the rows.

## Fixed in

PR [#3182](https://github.com/lambdaclass/stabileo/pull/3182) and the next release after 0.6.4. The sheets design rectangular columns, and rectangular, T and inverted L beams. An inverted L is designed with its web, and so is a T turned upside down, with no flange in compression. Any other member is left out and listed with the reason. Footings and slabs take a round, T or L column as a rectangle of the same girth, never longer than the real one, and bearing and dowels take its real area.

## Workaround

None is needed once the page is reloaded. A round, tubular, L or T column has to be designed by other means until the sheets cover it.

## What to do with results you already have

Do not use the reinforcement the sheets gave for those members. Design them again, and design again the footings and the punching of the slabs at round columns.

## Credits and references

Found in an internal review.
