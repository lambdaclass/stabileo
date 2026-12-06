### Changed
#### The reinforcement sheets read the Building mode's typologies (2026-12-05)

- **Each typology to its own design:** a load-bearing masonry wall, an infill or partition, a precast plank floor, a post-tensioned member and a composite deck or column are no longer sized as reinforced concrete. The sheets name each with the design it takes instead of reporting its layout as failed.
- **Beams:** a flat beam, one below the slab and the foundation, tie, strap and ring beams take no flange from the slab beside them.
- **Ribbed slabs' ribs:** they are not listed as concrete bars that belong to no element, they do not cut a beam's flange to the rib spacing, and the slab's load they bring is not taken as a point load on the beam.
- **A beam drawn over a stretch another beam holds** becomes two beams, one each side, which the sheets design as two lines.
- **Walls with doors and windows:** a storey is designed as the piers its openings leave. A door that reaches the floor splits the base, and each pier takes its own P, M and V from its stretch of the cut; a window adds the piers beside it at its sill. The storey is no longer one section across a door.
- **Lintels:** the wall over each opening is read at the opening's edges and near mid-span, and designed as a beam of the chosen code. Under earthquake, a lintel that couples two piers gets its diagonal bars: ACI 318-19 §18.10.7, or INPRES-CIRSOC 103 Parte II §3.8.1 under CIRSOC 201.
- **Bars round openings:** two Ø16 each side of every opening in a wall with two curtains, one with one, past the corners by the wall's tension lap (ACI 318-19 and CIRSOC 201-2025 §11.7.5.1; a criterion under EN 1992-1-1 and TS 500, which state none).
- The wall's detail draws the openings with those bars and lintels and each lintel's section and checks; the bending schedule lists them.
- **Slabs with openings:** the bars an opening cuts in a panel are placed beside it, half each side, in every face and way that has bars, the same diameter and developed past it (ACI 318-19 and CIRSOC 201-2025 §8.5.4.1; a criterion under EN 1992-1-1 and TS 500). The panel's detail draws them in plan and the bending schedule lists them.
- **Punching beside an opening:** the part of a column's control perimeter that an opening near it shadows no longer counts, within 4h of the column under ACI 318-19, CIRSOC 201-2025 and TS 500 (§22.6.4.3) and 6d under EN 1992-1-1 and BS EN 1992-1-1 (§6.4.2(3)). The check names the effective perimeter and the share lost.
