### Performance
#### Editing a building with meshed slabs waits less on each change (2026-12-11)

On the 7-storey example after its analysis (8,414 nodes, 7,998 slab elements, 14,532 loads), moving a node held the editor for about 1.2 s; it now holds it for about 0.8 s. The check for coincident nodes compared every pair of nodes on each change, 35 million comparisons here, and now compares only nodes in neighbouring cells; it reports the same pairs in the same order. The 3D view decides whether to redraw the loads once per change, where five parts of it each decided on their own, and reads each node and each load case once, not once per load. No result changes.
