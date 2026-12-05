### Fixed

#### An edge footing's slab tie is balanced over the storey up to the first slab (2026-12-01)

RC sheets: the tie that balances an edge footing at the first floor took its lever arm up the column to the first beam, past any slab that framed into the column lower down. In a building whose floors are slabs, the arm was too long and the tie force too small. A meshed slab or a physical slab at a column node now ends the storey, as a beam does.
