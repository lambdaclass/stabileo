# SA-2027-001: The self weight of a hollow-core floor followed how many planks fitted in the panel

| | |
|---|---|
| Severity | High |
| Status | Published 2027-01-01 |
| Issue | — |
| Fix | PR [#3237](https://github.com/lambdaclass/stabileo/pull/3237) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | only stabileo.com, from 2026-12-08 ([#2699](https://github.com/lambdaclass/stabileo/pull/2699)) until 2027-01-01 08:53 UTC |
| Re-check registry | web/src/lib/provenance/result-changes/`slab-weight-by-placed-ribs`.json |

## Affected features

In PRO, slabs of hollow-core planks whose width across the planks is not a whole number of them, and, much less, joist, waffle and composite slabs. The weight of the slab reaches its own bending and deflection, the beams, columns and walls that carry it, and the footings.

Solid slabs are not affected.

## What was wrong

These slabs are analysed as a topping with their planks or ribs as members under it, and an area load makes the whole weigh what the slab's sheet says. That load was worked out with the planks' nominal weight per square metre, while the planks are placed every 1.20 m from the slab's edge. Where the last one did not fit, its weight was missing. Where it fitted by a little, the slab weighed too much.

The error is larger in narrower panels. From the reactions of a panel on four beams, less those of the same frame without the slab, with planks 1.20 m wide:

| Width across the planks | Planks 0.20 m, 2.80 kN/m² by their sheet | Planks 0.30 m, 3.80 kN/m² by their sheet |
|---|---|---|
| 3.00 m | 2.00 (−29 %) | 2.60 (−32 %) |
| 3.60 m, three planks | 2.80 | 3.80 |
| 4.20 m | 2.23 (−20 %) | 2.94 (−23 %) |
| 5.40 m | 2.36 (−16 %) | 3.13 (−18 %) |
| 5.41 m | 3.24 (+16 %) | 4.45 (+17 %) |
| 6.60 m | 2.44 (−13 %) | 3.26 (−14 %) |
| 7.80 m | 2.49 (−11 %) | 3.34 (−12 %) |
| 10.20 m | 2.56 (−8 %) | 3.45 (−9 %) |

On the whole load of a floor of 0.30 m planks with 2 kN/m² of finishes and 2 kN/m² of live load, that is 15 % less at 3.00 m and 9 % less at 5.40 m. Panels under 3 m go further: one of 1.79 m weighed about half.

With joists, waffles and composite decks the difference stayed within 3 % in panels 3 m wide or more.

Two more faults of these slabs, both on the heavy side, are fixed with it. A slab copied after an analysis kept its ribs twice: two bays of 6 × 4.8 m brought down 413.0 kN instead of 297.8 kN. One whose ribs were widened after an analysis deflected more than it should.

## How to tell if your model is affected

It has a slab of hollow-core planks, and its width across the planks is not a multiple of 1.20 m, or of the plank width you chose. Widths up to half a plank over a whole number of them weigh less than they should; the others weigh more. The program tells the projects that have slabs of these types when they are opened.

## Fixed in

PR [#3237](https://github.com/lambdaclass/stabileo/pull/3237) and the next release after 0.6.4. Before each analysis the area load takes the difference with the planks or ribs the slab has in the model, and every panel weighs what its sheet says.

## Workaround

Reload stabileo.com: the fix is live.

## What to do with results you already have

Open the project and solve it again. Then check those floors, and the beams, columns and footings that carry them.

## Credits and references

Found in an internal review. The values of the table also come from a hand count of the planks placed. Regression: `web/src/lib/model/building/__tests__/slab-rib-weight.test.ts`.
