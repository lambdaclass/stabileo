### Fixed

#### Replacing a plate's mesh no longer scans the whole model once per removed node and cell (2026-12-01)

Removing a plate's old mesh now takes out all its cells, and then all its nodes, in one pass over the groups, loads, members, supports, connectors, footings and constraints, instead of one pass per cell and per node. The loads that floor-load definitions write are rewritten once at the end of a background remesh, or when another edit interrupts it, instead of after every slice. On the seven-storey PRO building, curving a slab edge remeshed 42 plates in 15 to 19 seconds; the meshes and the model are the same as before.
