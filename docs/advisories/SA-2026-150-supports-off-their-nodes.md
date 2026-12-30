# SA-2026-150: Beam anchorage at edge columns read too long, and columns turned on the plans

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-29 |
| Issue | — |
| Fix | PR [#3175](https://github.com/lambdaclass/stabileo/pull/3175) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | the reinforcement sheets and the position of the columns, only on stabileo.com, from 2026-12-05 until the fix; the formwork, setting-out and column plans, v0.4.0 to v0.6.4 and stabileo.com until the fix |
| Re-check registry | web/src/lib/provenance/result-changes/`supports-where-they-stand`.json |

## Affected features

In PRO, buildings with columns, walls or beams that do not stand centered on their nodes, as those flush with the edge of the slab:

- the reinforcement sheets: beams, slabs, core walls and footings there;
- the position of rectangular columns placed flush with an edge or by a fixed point, and so the moments of their eccentricity;
- the exported formwork, setting-out and column plans, for any rectangular column.

## What was wrong

1. **Anchorage of beam bars.** The sheets took each support as centered on its node. A beam that ends in a column with its outer face on the node was given twice the column's width to anchor its bars. Hooks that do not fit were reported as anchored, with no warning.
2. **Footings and slab strips** were measured from the node. The footing left out the moment the reaction makes about the column's middle.
3. **The column's own position.** A rectangular column was moved by half its other side. A 20 × 70 cm column at an edge normal to X moved 0.10 m instead of 0.35 m.
4. **The plans** drew rectangular columns turned a quarter from the ones analyzed, and members at the edge on their nodes.

The use of the end anchorage of a 25 × 50 cm beam, H-25 concrete and 420 MPa bars, with 110 kN·m at the face of an edge column:

| Column, along the beam | Bars | Before | Now |
|---|---|---|---|
| 25 cm | Ø16 | 0.72, verifies | 1.60, does not |
| 30 cm | Ø20 | 0.73, verifies | 1.61, does not |
| 35 cm | Ø25 | 0.77, verifies | 1.67, does not |

The same column standing centered on its node read 1.60, 1.61 and 1.67 before too.

## How to tell if your model is affected

It has concrete columns or walls flush with the edge of the slab, or columns held by a face or a corner. Beams that end in narrow edge columns with bars of 16 mm or more are the most exposed. For the plans, it is enough to have a rectangular column.

## Fixed in

PR [#3175](https://github.com/lambdaclass/stabileo/pull/3175) and the next release after 0.6.4.

## Workaround

Check the hooks at the edge columns by hand with the column's width less the cover. On the plans, take the side of each column from the model.

## What to do with results you already have

Open the project, solve it again and design it again. Look at the beam ends, the slabs and the footings along the edges of the building. Do not build from formwork, setting-out or column plans exported before the fix without checking which way each rectangular column is turned.

## Credits and references

Found in an internal review of the reinforcement sheets. Regression: `web/src/lib/rc-sheets/__tests__/beam-line-flush-end.switch-on.test.ts`, `web/src/lib/rc-sheets/__tests__/supports-off-line.switch-on.test.ts`, `web/src/lib/store/__tests__/work-drawings-edges.switch-on.test.ts`.
