### Fixed

#### Eurocode 2 slabs take each layer's own depth (2026-11-29)

The Eurocode 2 slab sheet subtracted a guessed outer bar from the depth of a Y mesh whose X layer was absent, and checked one-way shear at the top layer's depth whenever a top mesh existed, with the bottom steel's area. It now gives a Y mesh with no X layer the depth h − c − Ø/2, and checks shear on each face with its own steel and depth, taking the lower resistance.
