### Fixed

#### Wall out-of-plane checks read the end strips under in-plane bending (2026-11-29)

The out-of-plane check of a wall's vertical bars used the average axial force over the wall, even when in-plane bending put one end in tension, so a wall could pass while its end strip failed. Both end strips are now checked at their own axial force, in every code.
