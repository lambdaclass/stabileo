### Added
#### The seams welded in full penetration, in a joint's geometry (2026-12-10)

A joint's geometry now lists the seams welded in full penetration between two parts (`JointGeometry.butts`), with the edge of the plate where it meets the other, so a view can draw them as it draws the fillets. The walls of one member and two lengths of a member that runs on, which the analysis also makes one piece, are not listed: they are one rolled section, not a weld.
