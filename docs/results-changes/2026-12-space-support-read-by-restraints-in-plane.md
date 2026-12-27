# 3D supports in a 2D project off the XY plane

A 3D support says which of the six movements of its node it holds, by its type or by restraints of its own (`custom3d`). When Basic solved a 2D project in the XZ or YZ plane, it read such a support by its name: one with its own restraints as a pin, and each of the three 3D rollers as a roller that holds the vertical direction.

Two results followed.

A generated roof truss holds its two bearings in its plane and every other node only across it, so that it does not fall sideways in space. Read as pins, those braces held every node. A 12 m truss under 72.9 kN of roof loads was solved with a reaction under each loaded node and no force in any bar. In space the same truss carries 36.45 kN on each bearing and up to 69.29 kN in its bars. Stabileo AI drew such a truss in Basic 2D; saved and opened again, the project asked for its plane and in XZ gave that result. The same happened without the assistant when a 3D truss was taken to 2D by projecting it onto its plane.

A 3D roller that slides in the X–Z plane holds only the direction across it, and one that slides in Y–Z holds only X. In an XZ project both were read as holding the vertical direction: a 6 m triangle with 10 kN on its apex, a pin at one foot and such a roller at the other, was solved with 5 kN on each foot, where nothing holds the second foot up.

A 3D support is now read by what it holds in the plane: both translations and the rotation as a fixed end, both translations as a pin, the vertical one as a roller, the horizontal one as a roller that slides vertically, and none of them as no support. A support whose restraints are in member axes, that holds the rotation without both translations, or that has its own restraints together with a spring or a settlement has no 2D support that says it: the solve is refused, naming its node. Taking a 3D model to 2D reads its supports the same way.

The change concerns Basic 2D projects whose drawing plane is XZ or YZ, or is not stored and is not XY by inference, and that hold a 3D support read differently from before. A fixed or pinned 3D support, and a roller that holds the vertical direction, give the same numbers as before. The registry entry covers the results that move and the refusal.

A roof truss asked of Stabileo AI in Basic 2D is now written as a plane model, x across and y up, with a pin and a roller, and solves there with the forces it has in space.
