### Fixed

#### A beam's slab flange is found by geometry, and refused where the mesh does not say (2026-11-30)

The slab beside a beam piece was found only through a shell sharing both of the piece's nodes, so a piece the slab mesh ran along at other nodes, and a piece with no slab at all, both read as "no slab", and a span with such a piece still took the flange of its other pieces. Slabs are now found along the piece's line: a slab along the whole piece is taken, no slab is no flange for the span, and a slab along part of the piece or crossing it fails the beam with a line saying the flange is not verified.
