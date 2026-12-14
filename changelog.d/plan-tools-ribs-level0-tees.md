### Fixed
#### Drawing on the plan after an analysis, at the foundation level, and across a beam's free end (2026-12-02)

- **After an analysis of a ribbed slab:** the plan read its ribs as beams. A click in the panel
  took the 0.6 m strip between two ribs, and new beams framed into ribs. Ribs are left out of
  what frames a level.
- **Ribs changed on a slab meshed at the solve:** a slab placed to be meshed at the solve kept its
  first mesh when its joists were turned or spaced again, so the new ribs hung off it. It is now
  meshed again along them.
- **At the foundation level:** the plan tools did not see a level's beams, walls or stairs at
  height 0, so beams drawn there did not split or join one another.
- **Across a free end:** a beam drawn across the free end of one drawn earlier, the end on its
  axis, at its face or short of it by 30 cm at most, now takes it in, as when they are drawn in the
  other order.
- **A storey's loads:** a dead or live load stated in the storeys' table before the storey's slabs
  were drawn went two-way onto its beams for good, so the slabs drawn later carried none of it and
  were designed for their own weight. It now goes onto the level's slabs as they are at the solve,
  and onto its beams only where there is none; a slab's ribs never take it as beams.
- **Distorted meshes:** a slab whose grid or structured mesh came out with skewed quadrilaterals,
  which the analysis withholds (#798), is meshed in triangles.

#### Loads no longer show through the structure in a solid view (2026-12-02)

In the solid and sections views, a load's arrows and labels are hidden by what stands in front of
them; in wireframe they are still drawn over everything.
