### Changed
#### PRO plates: faster remesh after a plate shape edit on a large building (2026-12-01)

Cutting a hole in a plate or curving one of its sides remeshes the plate and every neighbour that shares its nodes. Finding the shared nodes on each plate edge now searches only nearby points instead of every node in the same band on all storeys. On the seven-storey example, curving a slab side takes about 10 s instead of 26 s. The meshes produced are unchanged. This applies with the unified plates switch, which is off in production.
