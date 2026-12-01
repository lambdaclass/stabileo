### Changed

#### A plate remesh after a shape edit finishes several times sooner (2026-12-01)

In PRO, curving or cutting a slab remeshes the slabs that share its edges in the background. On the seven-storey example that remesh now ends in about 19 s instead of about 67 s. Merging the members a mesh had cut builds one index of the model per merge instead of scanning the model for every node, and planning builds one index per run instead of one per plate. While a remesh runs, the 3D view (also hiding, isolating and showing plates as their mesh) waits and redraws once at the end, and the MODEL badge keeps the count of the last check, or shows nothing if the model was not checked yet. Deleting nodes, members or shells and splitting a member now look up only the loads on them, and the area loads of a slab's shells are read once per change of the load list. The plate list's pending count and the mesh state next to Analyse keep their last value while a remesh runs and update once it ends.
