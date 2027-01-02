# Mass of the dynamic analyses by region and at member ends

The modal, spectral, time history and harmonic analyses in PRO cut each member into pieces, four unless the project says another number. Two masses were read on those pieces. They are now read on the members as they are drawn, so the mass does not depend on the number of pieces.

## What changes

**A weight per metre stated for the members of a region.** The region takes the members with both ends in it. Once cut, a member that only crosses the region had pieces with both ends in it, and those counted. In a storey of 6 × 4 m with a weight stated for the members in its first 3 m, one beam of 4 m is in the region. The analyses counted that beam and half of each 6 m beam, 10 m in all.

**A floor's load that a beam takes at its end node.** Beside a re-entrant corner of a floor, part of a region's load goes to the node at the end of its beam, and its mass to that beam. When the node was the second one of the beam, the piece that kept the beam's number did not reach it and the mass was left out. The report of the mass listed that weight among the loads that could not become mass.

The same happened when a beam with such a load was cut by hand or had a variable section. Its load now follows the piece that reaches the node. In a project saved after such a cut the load still names the beam that was cut, so generate the floor loads again.

A weight stated on a group or a load zone stopped these analyses with an error, because the group did not reach the mass. It is read now.

## How much it changes

Only the two masses above, each by its whole amount. In the storey of the example with 5 kN/m, the weight that goes with the structure drops from 50 kN to 20 kN. A load of 40 kN at the second node of a beam adds its 4.08 t, where it added none.

With one piece per member, members of a constant section and no cut by hand, the results are the same as before.

## Who is told

Projects in PRO that ran one of these analyses and have a weight stated for the members in a box of coordinates, or a floor load on the second node of the beam that carries it.
