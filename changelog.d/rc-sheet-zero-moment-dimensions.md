### Fixed

#### Beam elevations no longer invent zero-moment points (2026-11-29)

Where the moment envelope gave no slope to extrapolate from, the beam elevation placed the zero-moment dimension halfway between the last loaded station and the next one, so a simply supported span sampled at its ends and middle showed zeros 1.5 m in from both supports. The dimension now goes to the station where the moment is known to vanish, and is left out when that station is the support.
