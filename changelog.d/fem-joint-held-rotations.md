### Added
#### A member of a joint may keep its direction at its far end (2026-12-07)

`rotationsHeld` on a member of `analyze_joint` holds the rotations of the far end of its stub and applies its forces only. It is for a member that brings no moment to the joint, a truss bar or an end released in the frame: the member goes on beyond the stub and its other end holds it, while a stub free to turn leaned on the connection and a single angle on a gusset did not converge. The moment that end takes is the member's own and is left out of what the given forces leave out of balance at the node.
