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
| 6 × 3 m | 2.00 (−29 %) | 2.60 (−32 %) | 2.50 |
| 6 × 4.2 m | 2.23 (−20 %) | 2.94 (−23 %) | 2.50 |
| 6 × 5.4 m | 2.36 (−16 %) | 3.13 (−18 %) | 2.50 |
| 6 × 5.41 m | 3.24 (+16 %) | 4.45 (+17 %) | 2.50 |

The error grows as the panel narrows: at its worst about 0.95/width with planks 0.30 m and 0.86/width with
planks 0.20 m, the width in metres, on either side. The joists and the waffles stay within 3 % in panels 3 m
wide or more.

Before each analysis the area load now takes the difference with the members the slab has in the model
(`web/src/lib/model/building/slab-rib-weight.ts`), and every panel of the table weighs what its sheet
says. A project saved before is put right the next time it is solved. If the engineer gives that load
another value afterwards, or removes it, it is left as they want it.

The stiffness of the floor, which follows the members placed, does not change.

## Copies, and ribs changed after an analysis

An analysis puts the ribs in the model and meshes the slab along them. What was done to the slab
afterwards did not carry both over. A bay of 6 × 4.8 m solved, then repeated beside itself, in the
second analysis:

| | Before | Now |
|---|---|---|
| Planks 0.30 m, 0.20 m and joists 0.30 m: ribs in the first slab | twice what it holds | what it holds |
| Planks 0.20 m, reactions of the two bays | 413.0 kN | 297.8 kN |
| Planks 0.20 m, sag of the copy | 4.31 mm | 2.54 mm |
| Joists 0.30 m, reactions of the two bays | 316.5 kN | 280.5 kN |
| Joists 0.30 m, ribs made 0.15 m wide after an analysis: sag | 6.49 mm | 2.33 mm |
| Planks 0.20 m, copied to the level above without an analysis: reactions | 393.8 kN | 323.3 kN |

In every one of them the slab weighed or sagged more than it should. Copied before any analysis, or
changed before it, the slab gives today's figures: both orders now agree.

A copy gets ribs of its own, its weight loads under its own name and its drop panels where it is. A
mesh its ribs do not meet is made again before the analysis. A project that holds such a copy is put
right the next time it is solved.
