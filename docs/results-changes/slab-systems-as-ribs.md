# Joist, waffle, hollow-core and composite slabs are analysed with their ribs (2026-12-02)

Results-change entry `slab-systems-as-ribs`.

A slab declared of a ribbed or one-way typology was analysed as an isotropic plate whose thickness
gave the system's stiffness per metre (`hEq = ∛(12·I/s)`; for hollow-core `h·∛0.8`; for a deck the
equivalent concrete), with the rest of its weight as an area load. The plate is the same in every
direction, so the direction of the joists or planks did not reach the analysis: a 6 × 4 m panel
of joists sagged 2.73 mm whichever way they ran, and its four beams shared the floor as a solid
slab's do.

The slab's plate is now only its topping, and its ribs are frame members under it
(`web/src/lib/model/building/slab-ribs.ts`), placed again before every analysis:

| typology | plate | members |
|---|---|---|
| joist | topping c | one way at the spacing, web b × (h − c) |
| waffle | topping c; drop panels at full depth | both ways, meeting at nodes, none in the drop panels |
| hollow-core | 0.05 m diaphragm | one per plank, 0.8·width × depth, pinned where it bears |
| composite deck | concrete above the deck | the deck's ribs, lumped every ~0.6 m |

Each member hangs from the plate by a vertical offset to its depth below the topping's middle
surface, so the topping and the rib work as a T; a plank's axis is at the diaphragm, its section
being whole. The plate's mesh follows the members, also for slabs meshed at the first solve. The
area load is now the real weight less the topping and the members.

The same panel (0.25 m deep, beams 0.20 × 0.50, self weight + 5 kN/m²):

| | sag | 6 m beams | 4 m beams |
|---|---|---|---|
| solid | 2.90 mm | 61 % | 39 % |
| joists spanning 4 m | 4.03 mm | 76 % | 24 % |
| joists spanning 6 m | 6.25 mm | 44 % | 56 % |
| waffle | 3.30 mm | 61 % | 39 % |
| hollow-core spanning 4 m | 3.35 mm | 81 % | 19 % |

The floor designs (`slab-panel-reading.ts`) read each row's moment as the topping's plus each rib's
T moment (its own plus its axial force at its lever) over the spacing, the most loaded rib, and its
shear; they no longer count the system's own weight among the loads on it, which they add
themselves. The deck check takes the slab's depth. Rib members are not designed as members.

**What to re-check:** projects with slabs of joist, waffle, hollow-core or composite typology:
every result of the floor and of what carries it.
