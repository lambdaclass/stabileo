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
