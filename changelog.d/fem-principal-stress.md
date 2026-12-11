### Added
#### The principal stress of each face of a joint's plates, with its sign (2026-12-10)

Each plate of a joint's result now gives, at each node, the principal stress of larger magnitude on each of its two faces with its sign, tension positive (`PlateResult.principal_stress`, the face behind the plate's normal first). The von Mises stress says how hard a plate works but not whether it is pulled or pushed; this one tells a flange in tension from one in compression, and the two faces of a plate in bending apart.
