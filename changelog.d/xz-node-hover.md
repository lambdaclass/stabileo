### Fixed
#### Nodes are picked where they are drawn in the XZ plane (2026-11-30)

In the XZ drawing plane, hovering or clicking a drawn node found the member under it, and
the node answered at its unprojected position instead. Nodes are now picked at their drawn
position, as members and supports already were.
