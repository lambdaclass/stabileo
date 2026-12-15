### Fixed

#### A slab's edge top bar no longer passes a hook that may not fit the slab (2026-12-01)

A top bar hooked into an edge beam or wall was credited its hooked anchorage length with no check that the hook's bend and tail fit within the slab's depth between covers. Under CIRSOC 201 and ACI 318 the hook now fails as not verified when its bend radius plus 12 bar diameters does not fit in the slab; under EN 1992-1-1, BS EN 1992-1-1 and TS 500, which give the plan no hook geometry, every such hook is not verified. The plan shows one note per bar mark.
