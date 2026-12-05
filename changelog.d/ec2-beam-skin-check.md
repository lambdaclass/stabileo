### Fixed

#### EC2 skin reinforcement is checked against its area and spacing (2026-11-29)

The Eurocode 2 skin reinforcement line of a beam at least 1 m deep always passed when a mesh was proposed. It now compares the mesh's area per metre on each face with the required area and its spacing with the limit, and fails when the available diameters cannot give either.
