### Fixed

#### The bar-by-bar kinematic analysis counts every support at a node

When a node carried two supports, for example a horizontal and a vertical roller, the bar-by-bar analysis of the kinematic report kept only one of them, so a bar could be explained as missing a restraint it has. The restraints of every support at a node are now combined.
