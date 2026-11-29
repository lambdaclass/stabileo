### Fixed

#### Check bending motions against the axial and bending capacities

Correct planar plastic certification for overlapping axial span loads and zero nodal loads. Withhold a bending motion when the static proof cannot reach its kinematic factor and require the incremental collapse factor to match its certified lower endpoint. A full-span axial load on an irrational-length member is bounded together with that member's partial axial loads, so loads that cancel no longer add axial demand. The hinge history stops as unresolved when a bar yields axially at one station while an axial load along it keeps other stations below capacity, instead of removing the whole bar.
