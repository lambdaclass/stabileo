# Member stresses in members of variable section

A member of variable section has one section at end I, another at end J and the outline between them along it. The solve cuts it into pieces, each with its own section, and gives its N, My and Mz back along the member. Three readings then turned those forces into stresses with the section at end I at every point: the stress colour maps, the values written beside the members (on screen and in the exported figures) and the Stresses sheet of the exported workbook.

## What was wrong

A rectangle 200 mm wide, 600 mm deep at end I and 200 mm at end J, under a constant 10 kN·m. By hand σ = 6M/bh²:

| Station | Depth | By hand | Table on screen | Workbook and maps, before |
|---|---|---|---|---|
| End I | 600 mm | 0.833 MPa | 0.833 | 0.833 |
| Middle | 400 mm | 1.875 MPa | 1.875 | 0.833 |
| End J | 200 mm | 7.500 MPa | 7.500 | 0.833 |

The error goes with the ratio of the two sections' moduli, in either direction: a member drawn from its small end read too high along the rest. Shear stress, von Mises stress and the ratio to fy in the maps took end I's area as well.

The member stress table, its CSV and the section stress panel already took the section at each point, and so do the design checks. The plane analysis refuses a member of variable section, so the 2D maps never showed one.

## What it is now

Every reading takes the outline at its own station. The largest value of a member in the maps is looked for among the map's stations, the diagrams' critical points and closer and closer points around the highest one, because in such a member the largest stress can stand where no diagram peaks. It is the largest of the points read, not a bound, and the legend says so. In a cantilever tapered from 700 to 200 mm under a tip load, whose largest stress stands at 0.4 of the length from the tip, it is within 0.002 % of the exact one.

Where the two ends give no outline at some point between them, the member is not coloured and the legend counts it. The table and the workbook keep the row of that station with no stress and the basis `none`.

Forces, reactions, displacements and the design checks do not change, and neither does any member of one section.

The re-check notice is shown for a project with a frame member of variable section.
