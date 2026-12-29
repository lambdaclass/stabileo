### Fixed
#### Quads and triangles never share an id; slab panels and deflections read triangles (2026-12-02)

Quads and triangles were numbered from 1 each, while the slab design, the panel readings and the
deflection check read their results by number: a building with both kinds of shell could mix quad 5's
moments with triangle 5's. New shells now take their numbers from one count, so the two never meet;
a project saved with coinciding numbers keeps them, as before. The special slabs' panel reading and
the slab deflection check read a slab meshed in triangles as they read one in quads, where before they
found no result in it.
