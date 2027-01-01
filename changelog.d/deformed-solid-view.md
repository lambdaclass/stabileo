### Fixed

#### The deformed shape of a 3D building moves as one (2026-12-28)

In the sections view, stairs now deform with their steps and landings instead of leaving a copy at rest beside the slabs that moved. Composite, ribbed, waffle and hollow-core slabs deform as they are built, and so do the stairs and walls that are only loads. Loads, supports, footings and labels go with the structure and return to their place when the deformed shape is turned off.

Slabs cut by beams or columns no longer open hairline gaps between their pieces, a slab's ribs no longer show through it at large scales, stair steps take the colour of their flight, and the names of the grid's axes are hidden by what stands in front of them.

Each flight of a stair kept as several slabs moves with its own slab and is drawn once, at rest too. Leaving the plan view no longer brings back, over the deformed shape, the storeys it had cut away. A wall that is only a load and has nothing above goes with the floor it stands on.
