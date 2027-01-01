# Round concrete columns in the reinforcement sheets

The reinforcement sheets design round columns as circles. Up to 0.6.4 they were designed as the square round them, and from [the change that reads the shape of a section](2026-12-sheet-members-by-their-shape.md) they were left out.

What the sheets do with a solid round column of diameter D, under each of the fifteen codes they offer:

- the axial force and moment it carries, integrated over the disc with the concrete law of the code (rectangular block or parabola and constant) and the bars where they stand in the ring;
- the moment about its worst plane, one plane for a section that has no axes, with the slenderness limits, imperfections and moment magnification of the code read with the radius of gyration of the circle;
- shear with the width and depth the code gives a circle, D and 0.8·D, in the ACI family. EN 1992-1-1, NBR 6118, TS 500 and IS 456 have no rule for one: the sheets take the rectangle of the same area over the depth to the bars in tension, and 85 % of the two legs of a hoop (Clarke and Birjandi, 1993);
- the least number of bars of the code, always an even number, with its limits of steel, spacing and cover;
- hoops, or a spiral with the volumetric ratio, clear pitch and anchorage turns of the code. The spiral is chosen for the whole project in the detailing options, or column by column.

Checked against:

| Case | Reference | Difference |
|---|---|---|
| ACI 318-19, 20 in column, 8 No. 10, spiral: seven control points of the diagram | StructurePoint, *Interaction Diagram, Circular Spiral Reinforced Concrete Column* | under 0.5 % |
| EN 1992-1-1, D 500 mm, 8Ø20, C30/37: moment at five axial forces | integration in 8000 strips, and `structuralcodes` 0.8.0 | under 0.1 % |
| EN 1992-1-1, D 800 mm, 14Ø25, C70/85: moment at four axial forces | integration in 8000 strips | under 0.1 % |
| Any code, moment turned to any direction | itself | none |

The bending schedule, the drawings, the 3D view, the IFC file and the purchase order follow. A spiral is taken from coil, so it is not cut from 12 m bars. Round marks are left out of the BVBS file, whose public description does not cover arcs and spirals, and the schedule says so.

Rectangular columns do not change. Tubular, L and T columns stay left out. The re-check notice is shown for PRO projects with round concrete columns.
