### Fixed
#### "Show values" writes the values of "Member colour" and "Colour map" in 3D (2026-12-29)

With "Show values" on, the 3D view of Basic and PRO coloured the members and wrote no number
beside them. Each member now carries its signed axial force, or the largest value of the colour
map along it, in the units chosen. In 2D the axial values follow "Show values" as well.

The 2D colour map took each member's value from its two ends, so a simply supported beam under a
distributed load showed no moment and a utilisation without its bending. It now takes the largest
value along the member. The maps of an envelope read its curves, in 2D and 3D. Re-check any
decision taken from a 2D colour map of moment, shear, stress or σ/fy.

"Export view" offers both as figures, in 2D, 3D and PRO: the members in colour, their values and
the key, for the quantity chosen on screen.
