### Fixed

#### Check bending motions against the axial and bending capacities

Correct planar plastic certification for overlapping axial span loads and zero nodal loads. Withhold a bending motion when the static proof cannot reach its kinematic factor and require the incremental collapse factor to match its certified lower endpoint. A full-span axial load on an irrational-length member is bounded together with that member's partial axial loads, so loads that cancel no longer add axial demand. When a bar yields axially at one station while an axial load along it keeps other stations below capacity, the hinge history now yields only that station. The rest of the bar keeps its capacity and takes its share of the load by statics, so the history reaches the true mechanism instead of removing the whole bar.
