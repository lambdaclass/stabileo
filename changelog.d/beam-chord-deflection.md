### Fixed

#### Beam deflection between moment stations (2026-11-29)

The sheet recovers the slope and displacement from the piecewise-linear service moment diagram. It now evaluates maxima between stations as well as at the stations. With a centre point load P on a simple span L, the midspan deflection times EI is PL³/48; the previous three-station integral gave PL³/32. Recalculate affected deflection checks.
