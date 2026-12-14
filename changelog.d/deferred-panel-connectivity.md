### Fixed
#### Preserve the loaded area and connections of deferred slabs

Panel simplification and column-footprint remeshing retain the original mesh when a cell is missing, cells overlap or an intermediate node carries a connection that the panel would lose. [Results change](../docs/results-changes/2026-11-deferred-panel-connectivity.md)
