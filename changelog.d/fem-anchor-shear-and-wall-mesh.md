### Fixed
#### An anchor is held sideways by the concrete, and member walls are meshed finely enough for their welds (2026-12-07)

The embedded length of an anchor had nothing beside it and bent as a free cantilever under the shear of the base: the head tilted on the plate and each anchor came out pulled by 31 kN under 20 kN of shear and a column in compression. A spring across the anchor at the concrete's surface now holds it there; its length below still stretches. The anchors carry the shear and their tension is the one the plate's uplift gives.

Each wall of a member now has at least six elements across it. The plastic strain of the weld at the end of a wall is read at its edge nodes, and with four of them across a flange it came out more than twice the value of a fine mesh.

A connection that stops because its tangent is singular reports where as data too (`gaveWay`: the plate, the point, the motion), so an interface can say it in the reader's language and mark the place.
