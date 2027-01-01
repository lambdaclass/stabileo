### Fixed

#### Stabileo AI: making joints alike among the nodes it is given reads and writes only those (2026-12-30)

`design_joints` with `nodes` and `equalize` sized the joints of those nodes and then gave the same plates to every group of like steel joints in the model: a joint outside the list lost the plate set by hand, a thicker one outside the list thickened the ones named, and an empty list or a node where no joint is made every joint alike as well. It now makes alike only the joints of the nodes it is given. An empty list, or a node where no steel joint is, changes nothing and says so. With no `nodes` it still makes every joint alike, as «Equalize plates» does in the joints list.
