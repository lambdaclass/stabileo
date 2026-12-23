### Added
#### Solid elements: Lagrange hexahedra and block meshes (2026-12-07)

`fem::element::solid` is a hexahedron of order 1 (8 nodes) or 2 (27 nodes) with full Gauss integration and any material of the engine, so the plasticity of soils and concrete works in three dimensions. `fem::mesh::block` meshes a box of them along three axes from stations given per axis, finer where they are asked to be, and finds the element a point lies in with the nodes that carry it. A tip deflection within 2 % of a Timoshenko cantilever and the Mohr-Coulomb strength of a cube in compression and at its tension cut-off, with both orders, are checked in `continuum/solid.rs`.
