### BREAKING (results)

#### Punching at edge and corner columns

The punching check at an edge or corner column takes the slab where the model ends it instead of at the column's outer face, reads the sides of a rectangular column as it stands, and uses the sense of the moment where only the slab reaches the joint. A corner column's section bends about both axes at once. Where the slab's edge runs more than 2° askew of the column, the joint is reported as not verified. See [the results change](../docs/results-changes/2027-01-punching-at-slab-edges.md).
