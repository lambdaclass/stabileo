### Fixed

#### The reinforcement drawings leave out an element with no possible reinforcement (2026-12-01)

The plans export (DXF and PDF) drew a beam, column, wall, footing or stair whose row says "No possible reinforcement" as if its proposal were a valid arrangement. Those elements are no longer drawn: the export dialog names them, and asking for one of them alone downloads nothing.
