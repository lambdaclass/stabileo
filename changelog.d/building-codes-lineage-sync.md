### Fixed

#### The building codes paper follows the lineage of the two steel codes added last

The paper keeps its own copy of the lineage table and a Lean file generated from it. Neither was regenerated when the steel sheets gained IS 800:2007 and ABNT NBR 8800:2008, so `Research isolation` failed on every pull request that touches research. Both are regenerated with `make sync.building-codes`.
