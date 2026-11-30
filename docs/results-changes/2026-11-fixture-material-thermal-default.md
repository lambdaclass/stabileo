# Thermal coefficient in fixture replay

## Preserve the fixture material's thermal coefficient

Replaying a fixture with a separate default material could install fields absent from its first material when the fields the fixture did declare matched the default. An explicit zero expansion coefficient on the default could suppress the fixture's free thermal extension and restrained thermal response. The fixture loader now installs the authored properties before remapping its members and shells.

The regression uses a cantilever with a 4 m span and a uniform temperature rise of 20 °C. The first material uses the steel family in `engine/thermal-alpha.ts`. Its family coefficient gives a free tip translation of 0.00096 m by αΔTL. A declared zero gives zero translation. The planar and spatial tests check both inputs through direct, asynchronous and second-order solves.

For a project originally loaded from a fixture, compare the first material's declared coefficient with the original fixture and reload the fixture if the default supplied a different value. Opening an already saved model preserves its stored material. The recheck applies to a thermal load on the first material with a declared coefficient. The saved project does not record the fixture/default pair, so the notice alone cannot establish that a particular result changed.
