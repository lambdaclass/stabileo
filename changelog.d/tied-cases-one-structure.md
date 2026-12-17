### Changed

#### Load cases of a model with diaphragms or rigid links are solved on one factorization (2026-12-14)

A 3D model with constraints (a rigid diaphragm per floor, rigid links, tied nodes) assembled its stiffness, classified its stability and factored it again for every load case, although none of that depends on the loads. The engine now does it once and solves each case on the same factor. On the seven-storey example with meshed slabs (8,414 nodes, 7 cases) the engine goes from 22 s to 5.5 s, and every number of every case, combination and envelope is the same, bit for bit.
