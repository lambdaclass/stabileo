### Changed

#### A plate remesh after a shape edit finishes several times sooner (2026-12-01)

In PRO, curving or cutting a slab remeshes the slabs that share its edges in the background. On the seven-storey example that remesh now ends in about 19 s instead of about 67 s. Merging the members a mesh had cut, and planning each plate, read the whole model once instead of once per node or per plate. While a remesh runs, the 3D view and the model error badge wait and update once at the end, instead of after every slice of plates.
