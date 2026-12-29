### Fixed
#### The gallery's concrete buildings load again: wind in a few parts per member, lift overruns carried, stair treads noted (2026-12-06)

Generating wind on a column could cut it into thousands of slivers (over a million loads on the
four-storey building) and freeze the page; each stretch is now fitted in two exact parts at every
subdivision, with at most a few dozen loads per member. A lift overrun carried by its walls alone
refused the whole building's wind; the wind on a band above every member is now lumped on the
frame's top nodes, with its torque in the eccentric cases 2 and 4. A stair's concentrated load (CIRSOC 101 Tabla 4.1 j) blocked automatic loads
for the whole building; it is now a note asking to check the treads by hand, while garages and
roofs still block. Re-generate the loads of a building with a lift overrun or stairs to get them.
