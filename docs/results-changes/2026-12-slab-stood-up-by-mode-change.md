# Slabs stood up on a change of mode

A model with every node at z = 0 and nothing spatial in it is read as a plane one, whose y is a height, when a project enters a space mode. Meshed shells counted as spatial. A plate drawn and not meshed yet did not.

So a slab or raft drawn at z = 0 in PRO, not meshed, with no support and no other node off the plane, was taken for a plane frame when the project went to Basic 3D and back. The next support rewrote its corners from (x, y, 0) to (x, 0, y), and the slab was meshed and solved as a wall.

A 6 × 4 m slab, 0.20 m thick, its four sides fixed, under 5 kN/m²:

| | Reactions, sum of Fz (kN) | Largest displacement (mm) |
|---|---|---|
| Lying, as drawn | 120 | 0.0194 |
| Stood up | 120 | 0.0002 |

The load still acts downwards, now along the plate, so the reactions add up and there is no bending. No notice was given; the 3D view does show the plate standing.

The same slab was right when it was solved without changing mode, when it had a support or a mesh before the change, when a column or any other node was off z = 0, and when it was drawn at another level. Opening a file, going to another tab and recovering the session did not stand it up.

A model with a plate defined, meshed or not, is now never read as a plane one.

A project saved with the slab standing keeps those coordinates, and solving again does not lay it down. The re-check notice is shown to projects with a plate declared as a slab that stands in the plane y = 0.
