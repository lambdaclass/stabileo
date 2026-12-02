### Fixed
#### Slabs side by side meshed in one pass before an analysis, node to node (2026-12-01)

A building with several slabs, drawn on the plan or by Stabileo AI, often did not reach the analysis.
The slabs were meshed before it, but meshing one left a neighbour meshed earlier out of date, so the
analysis stopped and named them: a free mesh of quads split the side it was given at the
neighbour's nodes, a neighbour's corner on a slab's edge was missed until that neighbour was meshed,
a stretch between two bare corners was left one long edge, and a beam cut by a mesh, or one touching
a slab only at a corner, changed what the slab met. A side given a neighbour's nodes now keeps them,
a neighbour's corners count before it is meshed, the pieces of a cut member are read as the member,
and a neighbour left out of date is meshed again before the analysis gives up. Of ten real buildings
modelled on their plans, six now reach results where none did. A slab laid over another at the
same level is refused when it is placed, naming the other, instead of at the analysis.

A plate asked in quads that no grid fits (an L, a polygon, a rectangle whose neighbours give its
opposite sides different stations) is meshed in triangles: the quads a free mesh makes are distorted,
and the analysis withheld its results for them (#798). Rectangles keep their grid of quads.
