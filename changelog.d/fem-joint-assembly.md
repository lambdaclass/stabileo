### Added
#### A joint of a frame assembles itself into a connection model (2026-12-07)

`analyze_joint` takes the members that meet at a node (section, axes, where each stub begins and how it is cut), the connection's own plates and bolts, and the members' end forces in each combination as the frame analysis reports them. The engine turns each member into a stub of plates, finds what is welded to what from the edges that lie on another plate, finds the plates each bolt clamps from the ones its axis crosses, holds the far end of the bearing member, loads the others with the forces carried out to where each stub is cut, and analyses every combination. It returns the checks of plates, welds and bolts against the capacities given, and what the forces given leave out of balance at the node. `preview_joint` returns the assembled geometry alone, for drawing it.

Four-sided plates with nothing inside them (every wall of a member) are now meshed as a grid mapped between their corners, which is symmetric and more accurate than the unstructured mesh on a strip a few elements wide.

A member may run on past the node (a negative `offset`), as a column does up to the top of the beam it carries, so the bolts above the beam's axis find its flange. `options.meshFactor` scales the mesh size of the plates that state none, for a coarser and quicker model or a finer one.

Each check now says whether it decides. The stress of a weld does not: it stays at the strength once the weld yields, so the joint's utilization read 1.00 from the first yielded point of a weld onwards. A weld is judged by its plastic strain, as a plate is, and its stress is reported as the level reached.

### Fixed
#### A bolt no longer comes loose in its hole or along its axis (2026-12-07)

The bearing of a shank on the edge of its hole was a set of springs between the shank and each point of the edge. Where a plate is stretched round a hole (the row of an end plate next to the tension flange), the hole widens by microns, every spring of that bolt opens at once and the shank is left loose: two end plates bolted face to face were refused as a mechanism at the first iteration. The bearing is now one element per hole that measures each point of the edge against the edge's mean, so widening alone opens nothing. A bolt whose plates are pressed together loses its head and its nut too; a spring a thousand times softer than the head's contact now holds the shank midway between the two plates, acting between the shank and the mean of both, so it passes nothing from one plate to the other.

When the tangent is singular, the failure now names the plate and the point where it gives way and the motion that is free there.

#### A plate with sloping edges is meshed (2026-12-07)

The plate mesher refused every outline with an edge that was not parallel to an axis: the points it sets along such an edge are not exactly in line, and the triangulation made a triangle of no area out of three of them, which no quadrilateral could come from. Those triangles are now left out, so a gusset cut by the faces of a column and a beam is meshed like any other plate.

### Added
#### A member of a joint may keep its direction at its far end (2026-12-07)

`rotationsHeld` on a member of `analyze_joint` holds the rotations of the far end of its stub and applies its forces only. It is for a member that brings no moment to the joint, a truss bar or an end released in the frame: the member goes on beyond the stub and its other end holds it, while a stub free to turn leaned on the connection and a single angle on a gusset did not converge. The moment that end takes is the member's own and is left out of what the given forces leave out of balance at the node.

### Fixed
#### An anchor is held sideways by the concrete, and member walls are meshed finely enough for their welds (2026-12-07)

The embedded length of an anchor had nothing beside it and bent as a free cantilever under the shear of the base: the head tilted on the plate and each anchor came out pulled by 31 kN under 20 kN of shear and a column in compression. A spring across the anchor at the concrete's surface now holds it there; its length below still stretches. The anchors carry the shear and their tension is the one the plate's uplift gives.

Each wall of a member now has at least six elements across it. The plastic strain of the weld at the end of a wall is read at its edge nodes, and with four of them across a flange it came out more than twice the value of a fine mesh.

A connection that stops because its tangent is singular reports where as data too (`gaveWay`: the plate, the point, the motion), so an interface can say it in the reader's language and mark the place.

### Changed
#### A yielding weld no longer costs an unsymmetric factorization (2026-12-07)

A weld scaled back along its own force has a symmetric tangent when its stiffness times its yield shape is the same on every axis. The welds with the elliptical criterion now take their stiffness that way (the shear along the weld as stiff as the normal over the square of the transverse factor), so a connection whose welds yield stays on Cholesky: an end plate of 12 670 equations went from 39.5 s to 8.2 s in WASM with the same result. The directional criterion couples two axes and keeps the general factorization.

### Added
#### The multiple of its forces at which a joint reaches its limit (2026-12-07)

`limitUpTo` on `analyze_joint` goes on, after the state under each combination's forces, with the same forces growing, and reports the multiple at which the first check that decides reaches its limit or the joint stops carrying them (`limit` on each case; `reached: false` when the joint carried the most that was looked for). The plastic strain of a plate or a weld rises steeply once it yields, so its share of the strain limit says little of the load that is left and moves with the mesh; the multiple does not. The state reported is still the one under the forces given. `fem::connection::analyze_to_limit` does the same for a connection with any measure of how much of its limit a state has used, and `fem::solve::solve_while` lets a caller watching the steps stop the solution.
