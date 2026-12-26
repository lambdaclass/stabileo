### Fixed
#### Sheds of one slope bear on both of their columns (2026-12-25)

In a shed of one slope on solid-web rafters or on trusses of parallel chords, the column of the high
side stopped at the clear height, below the roof, which was left as a cantilever from the other
column. It now goes up to where the roof bears on it, in the Generators panel and in Stabileo AI
alike, and so does the shared column of several spans. Make again any shed of this kind.

With several spans of one slope, Stabileo AI also shared out the roof's dead load, snow and wind as if
the two edges over a column were one; each is loaded on its own now, and the wall strip between them
takes wind. A shed of flat trusses or arches with only two frames is solved instead of being refused as
unstable, and one of trusses without purlins, which cannot stand, is no longer offered.

When no number of panels is asked for, Stabileo AI now spaces the panels and purlins of a roof of one
slope about 1.5 m apart, as it does on two slopes; it left them 3 m apart.
