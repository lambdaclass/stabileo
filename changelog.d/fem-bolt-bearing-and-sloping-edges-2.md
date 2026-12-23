### Fixed
#### A plate with sloping edges is meshed (2026-12-07)

The plate mesher refused every outline with an edge that was not parallel to an axis: the points it sets along such an edge are not exactly in line, and the triangulation made a triangle of no area out of three of them, which no quadrilateral could come from. Those triangles are now left out, so a gusset cut by the faces of a column and a beam is meshed like any other plate.
