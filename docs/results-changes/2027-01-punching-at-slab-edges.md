# Punching at edge and corner columns

The punching check of a slab at a column on its edge now takes the slab where the model ends it, the column as it stands, and the sense of the moment the slab brings. Interior columns, footings and pile caps keep their results. The analysis did not change.

## Where the slab ends

The control perimeter of an edge or corner column was cut at the column's outer face: it counted the slab beside the whole depth of the column. A slab drawn to the column's axis, the usual way to model it, ends half a column before that, and the plans and the 3D view already drew it ending there.

The check now reads the contour of the slab. The perimeter runs out to that edge, or closes round the column where that is shorter, as ACI 318 §22.6.4.1 and EN 1992-1-1 §6.4.2 (4) ask. A concrete beam along all the edge a column sees carries the concrete out to its outer face. A slab that reaches past the column is read the same way: with a short overhang the perimeter still runs to the edge.

| Column 35 × 35 cm, d = 16.5 cm, control section at d/2 | Slab to the outer face | Slab to the axis |
|---|---|---|
| Edge column, bo | 1.38 m | 1.03 m |
| Corner column, bo | 0.865 m | 0.515 m |

Where the slab stops short of the column's outer face, the sheet's figure says at what distance. If it is built out to that face, draw it that far or offset the column from its node.

## The sense of the moment

ACI 318 §8.4.4.2.3 takes the moment about the centroid of the critical section. At an edge that centroid lies towards the slab, and so does the load the slab brings, so the moment of the column and the one of the shear about the centroid subtract. The check added them, whichever way they went, because it did not know where the edge was.

It now uses their sense where only the slab and the columns meet at the joint. Where a beam, a tie, a diagonal, a wall, a support, a link, a connector or a load on the node reaches the joint too, part of the shear or the moment is not the slab's and the two are still added, which is on the safe side.

The two corrections go opposite ways. For a 35 × 35 cm edge column of a 20 cm slab on 5 m spans, with H-30, 1.5 kN/m² of finishes and 2 kN/m² of live load, and the slab ending at the axis:

| Moment over shear at the column | Before | Now |
|---|---|---|
| 0 (a pinned column) | 0.72 | 1.48 |
| 0.10 m | 0.95 | 1.02 |
| 0.20 m | 1.18 | 0.61 |
| 0.30 m | 1.40 | 0.76 |

So a joint that verified can fail, mostly with columns that take little moment, and many that failed now verify.

## Corner columns

The section of a corner column is an L, and it bends about both axes at once. The stress is now the linear one in equilibrium with the shear and both moments, its product of inertia included. Where the sense of the moments is not known, the worst of their four combinations is taken. The check used to add each direction's share as if the other were not there.

Stress for a shear of 100 kN at a 35 × 35 cm corner column with d = 16.5 cm and the same moment about each axis:

| Moment over shear, each way | Before | Slab to the axis | Slab to the outer faces |
|---|---|---|---|
| 0 (a pinned column) | 2.02 MPa | 4.18 MPa | 1.71 MPa |
| 0.10 m | 2.90 MPa | 2.63 MPa | 1.04 MPa |
| 0.20 m | 3.78 MPa | 1.28 MPa | 1.04 MPa |
| 0.30 m | 4.66 MPa | 2.84 MPa | 1.72 MPa |

## Edges askew of the column

Up to 2° the section is cut where the askew edge crosses each of its sides. Past 2° the joint is reported as not verified, with that reason: turn the column to follow the edge, or check the joint apart. Before, an edge of any direction was read as if it were square to the column.

## Rectangular columns

With no roll, a column's depth h runs along global X. The check took its width b along X, so at an edge the two sides of a rectangular column were exchanged. The sides, the moments about them, the figure, the stirrups in plan and the 3D view now follow the column as it stands, turned columns included.

## By code

| Codes | What changes |
|---|---|
| CIRSOC 201, ACI 318-19, NSR-10, DS 60, E.060, BNBC 2020, SNI 2847, NTC-Concreto, IS 456 | the perimeter, the sides and the sense of the moment |
| TS 500 | the perimeter and the sides; its own formula for the moment has no centroid |
| EN 1992-1-1, UK annex, Código Estructural, NTC 2018 | the basic control perimeter and the one at the column's face; an edge column with moment is still not verified |
| NBR 6118 | edge and corner columns are still not verified; a column read as interior whose slab ends inside the contour at 2d is no longer verified either |

The re-check notice is shown to projects with concrete members and slabs.
