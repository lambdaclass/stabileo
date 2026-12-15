### Fixed

#### Wall vertical bars are laid no wider apart than the adopted spacing (2026-11-29)

A wall's distributed vertical bars were counted from its full length but spread between its end bars, so the gaps could be wider than the adopted spacing, and the drawing and the capacity used fewer bars than that spacing asks for. They are now counted over the span they are laid on.
