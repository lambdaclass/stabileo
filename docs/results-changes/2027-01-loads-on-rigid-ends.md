# Loads on members with rigid ends

A member with a rigid end zone bends only between its ends, and a member load is measured from where that part begins, as the load form and the drawing show. Area loads carried to beams, the member loads of a load plan, and loads read from SAP2000 or ETABS give their distances between nodes instead. They were written as they came.

## What was wrong

A 6 m beam with 0.5 m of rigid end at each side bends on 5 m:

| Load, between nodes | Before | Now |
|---|---|---|
| 10 kN/m from 0 to 6 m, stated by its ends | the analysis was refused: the interval is longer than the member | 10 kN/m on the 5 m, and 5 kN with 1.25 kN·m at each node |
| 10 kN/m over the whole frame, read from SAP2000 or ETABS | 50 kN on the 5 m; the 10 kN on the rigid ends were lost | 60 kN, about the middle of the frame |
| 10 kN/m from 0 to 3 m | on the member from 0.5 to 3.5 m from the node | from 0.5 to 3 m, and 5 kN at the first node |
| 20 kN at 2 m | at 2.5 m from the node | at 2 m |

Models written to SAP2000 and ETABS had the same shift the other way, and have their distances from the joint now. STAAD.Pro places loads as Stabileo does and was already read and written right.

## What lies on a rigid end

It reaches the node that end hangs from, with its moment about it. Force and moment are those of the load as given, for any direction of the member and any shape of the load. The node's load keeps the member as its carrier, so its mass stays where it was.

## Which models

Members set off only across their axis, such as a beam flush with the top of the slab, keep their loads and results. So do loads entered by hand: the distance in the form was, and is, from where the member bends.

Area loads correct themselves when the model is solved. Loads from a code are written once, so generate them again; import again the models that came from SAP2000 or ETABS.

## Vehicles

A vehicle could not run along beams in line with offsets, such as those under the slab of a project with a level reference: each beam ends on its own, and they were refused as not being in line. They are in line now, for the envelope and for the positions written as load cases, when nothing is left between one beam and the next.

The positions written as load cases also put the axles at the two ends of the path on nodes the model does not have, and the analysis was refused. They run from node to node now. An axle over a column reaches its node, with its moment if the beam runs beside it, and an axle over a rigid end does too.

The envelope still asks for a path with no rigid ends between its beams. No result changes: none of these could be solved.
