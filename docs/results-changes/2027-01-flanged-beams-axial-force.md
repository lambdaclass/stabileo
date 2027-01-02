# Concrete beams with a flange and an axial force

A moment together with an axial force needs an axis. The reinforcement sheets take a beam's resistance about mid-depth, with the axial force there. Two readings used another axis:

- A bar modelled with a T or an inverted L section. The analysis gives its moments about the centroid, which stands above mid-depth. Every concrete code compared them with a resistance about mid-depth: that of the T, or that of the web alone for an inverted L and for a T upside down.
- A rectangular bar that takes the slab as its flange, under CIRSOC 201 and ACI 318-19. The engine gives that section's resistance about the centroid of the T, and the sheets compared it with a moment about mid-depth.

Both now use mid-depth: the moment of a T or an inverted L is taken there, `M = Mg + N·e` with compression positive, and so is the resistance the engine gives. The steps of the sheet state the axis and `e`. Deflections keep the moments about the centroid, which is where curvature takes them.

Web 25 × 55 cm, flange 12 cm thick, H-25 concrete, 3 cm of cover, 4Ø16 on the face the moment pulls and 2Ø10 on the other. The ratio of the combination:

| Beam | Code | Axial force and moment | Before | Now |
|---|---|---|---|---|
| T, flange 60 cm | CIRSOC 201 | 200 kN of tension, 20 kN·m | 0.94 | fails, 1.31 |
| T, flange 60 cm | EN 1992-1-1 | 200 kN of tension, 20 kN·m | 0.98 | fails, 1.36 |
| T, flange 60 cm | EN 1992-1-1 | 200 kN of tension, −90 kN·m | 0.97 | fails, 1.08 |
| T, flange 60 cm | EN 1992-1-1 | 200 kN of compression, 190 kN·m | 0.99 | fails, 1.05 |
| Slab as flange, 150 cm | CIRSOC 201 | 200 kN of tension, 120 kN·m | 1.00 | fails, 1.22 |
| Slab as flange, 150 cm | CIRSOC 201 | 100 kN of tension, 130 kN·m | 0.95 | fails, 1.04 |
| Slab as flange, 150 cm | CIRSOC 201 | 200 kN of compression, 200 kN·m | fails, 1.12 | 1.00 |

The last row is the other direction: a beam in compression with the slab as flange holds more than the sheets said. So does a T with tension and sagging, or with compression and hogging.

Beams without axial force, rectangular beams without a flange, and beams that take the slab as their flange under the other codes keep their results.
