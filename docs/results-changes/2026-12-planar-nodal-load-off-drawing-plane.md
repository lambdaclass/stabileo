# Nodal loads of a 2D project drawn in the XZ or YZ plane

A Basic 2D project is drawn in one plane: XY, XZ or YZ. Its nodal loads are placed with the load tool as a force across the plane, a force up it and a moment in it, and the canvas draws them that way.

When such a project was solved in XZ or YZ, the load was read as a force along global X, a force along global Y and a moment about global Z, and then projected onto the plane. In XZ that left out its vertical force and its moment. In YZ it left out its horizontal force and its moment, and put its vertical force across the plane. The solve ran and showed results without them.

A 3 m cantilever with 5 kN at its tip and 2 kN/m along it, solved in XZ, gave 6 kN and 9 kN·m at its support instead of 11 kN and 24 kN·m: the tip load was not in the solve. The same beam with only the tip load gave no reaction at all.

Stabileo AI wrote its plane models without saying their plane. The app then asked for one, and with XZ chosen it gave the result above. The assistant's plane models now say that they are drawn in XY.

A planar nodal load now acts in the drawing plane, as it is drawn and as every other planar load already did. The cantilever gives 11 kN and 24 kN·m in the three planes.

The change concerns Basic 2D projects whose drawing plane is XZ or YZ, or is not stored, and that hold a planar nodal load with a part that was misread: in XZ a vertical force or a moment, in YZ any force or a moment. Projects in XY, and loads given in space (`nodal3d`), give the same numbers as before.
