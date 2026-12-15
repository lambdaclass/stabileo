### Fixed

#### A seismic beam's capacity shear uses its actual clear span and never guesses the gravity shear (2026-11-30)

The capacity shear Ve divided the probable moments by a clear span of at least 0.5 m, so a shorter clear span understated Ve. It now uses the actual clear span. With only earthquake combinations, the gravity shear was taken as half the design shear, which can understate Ve; the Ve check now fails instead, until a combination without earthquake gives the gravity shear.
