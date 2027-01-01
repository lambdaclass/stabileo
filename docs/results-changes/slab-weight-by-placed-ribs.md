# The self weight of a floor of planks or ribs no longer depends on how many fit in the panel (2027-01-01)

Results-change entry `slab-weight-by-placed-ribs`.

A hollow-core, joist, waffle or composite slab is analysed as its topping with its ribs or planks as
members under it, and an area load makes the whole weigh what the slab does. That load was worked out
with the ribs' nominal weight per square metre, while the members are placed every so many metres from
the slab's edge. In a panel that is not a whole number of them wide, the model held more or fewer.

Hollow-core planks 1.20 m wide and joists every 0.60 m, from the reactions of a panel on four beams
less those of the same frame without the slab, in kN/m²:

| Panel | Planks 0.20 m, 2.80 by their sheet | Planks 0.30 m, 3.80 by their sheet | Joists 0.30 m, 2.50 |
|---|---|---|---|
| 6 × 4 m | 2.40 (−14 %) | 3.20 (−16 %) | 2.56 (+3 %) |
| 6 × 4.8 m, four planks | 2.80 | 3.80 | 2.50 |
| 6 × 5 m | 2.64 (−6 %) | 3.56 (−6 %) | 2.45 (−2 %) |
| 6 × 5.5 m | 3.16 (+13 %) | 4.35 (+14 %) | 2.48 (−1 %) |
| 8 × 8 m | 3.00 (+7 %) | 4.10 (+8 %) | 2.47 (−1 %) |
| 12 × 10 m | 2.64 (−6 %) | 3.56 (−6 %) | 2.53 (+1 %) |

Before each analysis the area load now takes the difference with the members the slab has in the model
(`web/src/lib/model/building/slab-rib-weight.ts`), and every panel of the table weighs what its sheet
says. A project saved before is put right the next time it is solved. If the engineer gives that load
another value afterwards, or removes it, it is left as they want it.

The stiffness of the floor, which follows the members placed, does not change.
