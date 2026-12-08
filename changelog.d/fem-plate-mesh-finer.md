### Fixed
#### A plate the mesher cannot fill at its element size is meshed finer (2026-12-08)

A gusset with a narrow corner could leave the plate mesher with no valid quadrilaterals at the element size the joint asked for, and the joint was refused. The connection model now tries the plate again at half and at a quarter of that size before refusing it.
