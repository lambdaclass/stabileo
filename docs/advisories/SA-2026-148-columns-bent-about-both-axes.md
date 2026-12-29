# SA-2026-148: Columns bent about both axes under NBR 6118 and IS 456 given too much capacity

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-29 |
| Issue | — |
| Fix | PR [#PRNUM](https://github.com/lambdaclass/stabileo/pull/PRNUM) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | stabileo.com only, from 2026-12-20 until this fix; no numbered release has these sheets |
| Re-check registry | web/src/lib/provenance/result-changes/`oblique-column-compression-zone`.json |

## Affected features

The column check of the reinforcement sheets in PRO, and of the column tool, when the concrete code is ABNT NBR 6118:2023 or IS 456:2000. The interaction diagrams drawn for those columns read the same capacity. Walls use the same calculation, bent about one axis at a time.

Beams, slabs, footings and every other code are not affected. EN 1992-1-1 checks each plane and combines them by its own expression (5.39). ACI 318, CIRSOC 201 and TS 500 define their rectangular block for a compressed zone of any shape.

## What was wrong

Both codes give the stress in the concrete as a parabola followed by a constant (NBR 6118 8.2.10.1; IS 456 Fig. 21). A rectangular block replaces it with the same force and the same lever arm only where the compressed zone keeps its width, as in a beam. In a column bent about both axes the compressed zone is a corner: it narrows towards the most compressed point, and the block puts too much stress where the curve gives less.

The sheets used the block in that case too. For the same axial force the moment they gave was too large:

- **NBR 6118**: in 490 cases of square and rectangular columns bent about both axes, up to 10 % at C25, 12 % at C50, 29 % at C70 and 19 % at C90. Closer to the greatest axial force, where the moment left is small, the difference is larger. With C55 to C70, columns bent about one axis were also up to 5 % high.
- **IS 456**: up to 3 %.

Example, NBR 6118: a 300 × 600 mm column of C25 with ten Ø20 of CA-50 at 50 mm from each face, under N = 1639 kN, resists Mx = 332.3 and My = 63.1 kN·m together. The reference is an independent program with the stress curve of NBR 6118.

## How to tell if your model is affected

The project's concrete code is NBR 6118 or IS 456, and it has columns with moments about both axes. That is the usual case in a building in space.

## Fixed in

PR [#PRNUM](https://github.com/lambdaclass/stabileo/pull/PRNUM) and the next release after 0.6.4. Each code's stress curve is integrated over the compressed zone, whatever its shape. Over 700 cases the result is never above the independent program's, and at most 5 % below it: the sheets take away the concrete the bars displace, and that program does not.

## Workaround

None is needed once the page is reloaded: design the sheets again.

## What to do with results you already have

Design the columns and walls again, and check the reinforcement of those that were above 80 % of their capacity first.

## Credits and references

Found in an internal comparison with an independent program.
