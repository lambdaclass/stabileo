### Fixed

#### Eurocode 2 walls count the boundary bars of both ends (2026-11-29)

A wall's boundary bars are laid at each end, but the Eurocode 2 wall sheet counted one end's bars toward the 4 % maximum of vertical steel and none toward the horizontal minimum of a quarter of the vertical steel. A short wall with heavy boundary bars could pass at about half its real ratio. Both checks now read the boundary steel the section lays at both ends.
