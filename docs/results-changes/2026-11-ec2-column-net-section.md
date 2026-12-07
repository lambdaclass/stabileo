# EC2 column resistance with displaced concrete

Recheck EC2 and UK EC2 column designs, including columns already detailed. The rectangular concrete block previously occupied the same area as the compression reinforcement. The section integration now deducts the concrete block stress at a steel layer inside the block. The deduction affects both axial force and moment about the section centroid. This applies to two-layer design and verification of individual placed bars.

In the 400 mm square regression the neutral axis is 250 mm from the compression face. The concrete block is 200 mm deep at 20 MPa. The near steel layer has 1000 mm² at a 160 mm lever arm. Counting concrete there twice adds 20 kN and 3.2 kN·m. The same correction applies at the other face if it is also inside the block.

For symmetric layers that both yield, write A for total steel area, b and h for section width and depth, d₂ for the steel depth, and c for the design block stress. The depth of the block at a prescribed N is a = (N/c + A/2)/b. Its moment about the section centroid is cba(h/2 − a/2) + (fyd − c/2)A(h/2 − d₂). The net section increases the required steel in the 250 × 600 mm short-column examples and in the slender 400 mm square example. The strain and second-order demand models retain their previous definitions.

An explicit asymmetric cage now also uses the compressed face appropriate to each signed moment. A smaller reverse moment at a column end or an interior station can govern if it acts on the weaker face. In the pure-bending regression, the same 400 mm section with unequal face steel resists approximately 386.06 kN·m in one direction and 75.68 kN·m in the other. Recheck both directions when verifying asymmetric layouts.
