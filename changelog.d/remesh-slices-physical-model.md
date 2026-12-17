### Fixed

#### Curving a slab's side in a large building meshes its neighbours behind the progress card again (2026-12-01)

In PRO, curving one side of a slab of the seven-storey example remeshes the slabs and walls that share its edges, in short steps behind the progress card. Reading the physical model after the first step finished all of them at once, freezing the page, and on that building the page then failed with "Set maximum size exceeded", leaving most plates waiting for their mesh. The physical model is now read once the remesh ends, and the remesh keeps its steps.
