### Fixed

#### EC2 walls fail when the tie list cannot supply their links (2026-11-29)

An EC2 wall whose boundary bars need links larger than any diameter in the project's tie list was drawn with the largest listed diameter and still verified. Such a wall now fails with the missing tie diameter, as ACI and CIRSOC walls already did.
