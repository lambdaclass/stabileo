### Fixed
#### Hovering or clicking a plane envelope reads its Min and Max (2026-11-30)

Over a drawn envelope of forces, the hover and click label showed one value, taken from
the envelope's largest end forces as if they were one load state. Where those came from
one combination and another combination governed the point, the label disagreed with the
drawn envelope. The label now gives the Min and Max at that point from the envelope's own
combinations, or says the value is not available between drawn stations when those are
missing.
