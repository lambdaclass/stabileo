### Fixed

#### Curving a plate side, cutting a hole or closing one no longer freezes the page (2026-12-01)

A shape edit meshes the plate again, and its neighbours when they share an edge, which on a building can be dozens of plates. That ran inside the click, so the page stopped responding until it finished. The edit now returns at once and the new mesh is planned and put in behind the progress card, into the same undo step; the shape buttons wait until it is done. The mesh is the same as before. This applies with the unified plates switch, which is off in production.
