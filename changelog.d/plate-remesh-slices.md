### Fixed

#### Plates meshed behind the progress card finish while the page is busy drawing (2026-12-01)

Plates meshed in the background, after a plate shape edit or before an analysis, now go in by slices that last at least as long as the page took to redraw after the slice before. Previously every slice meshed about 120 ms of plates, however long the redraw took. A hole cut in a slab of the seven-storey PRO building remeshes all 70 plates, and on slower machines the redraw after each slice took over a second, so the card stayed open for most of a minute. The meshes are the same as before.
