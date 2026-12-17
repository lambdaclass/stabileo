### Fixed

#### A member's cover counts the kind cover of its elements without their own (2026-12-01)

A cover set on one element of a beam or column was taken as the whole member's cover even where it was smaller than the cover its other elements keep from the element kind, so the effective depth was overstated. The member's cover is now the largest of its elements' covers, each its own or its kind's. The cracked deflection of a beam that reads its bars from the reinforcement sheets now uses that cover too, not the project's beam cover.
