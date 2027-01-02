# Steel joints read each member at its own end

The joint proposals of PRO read three things of a member's end wrong, so a joint could be proposed for a member or a support other than the one in the model. The analysis itself was right: only the joints change.

**The support under a base.** A base was designed for its moment only on a support of a fixed type. A support defined by its restraints, or by a rotation spring, holds a moment too, and its base was designed as pinned, without it. The same happened with the pins, rollers and guides of a plane frame placed in a space model, which the analysis holds against turning about the level axes. This one is on the unsafe side: the base could show as verified.

**A member of variable section.** It was read with the section of its first end at both of them. A joint at the other end was designed for a depth the member does not have there, larger or smaller according to the way the member was drawn. Joints were also taken as alike, and given equal plates, by the section of the first end.

**A beam with a released end.** Its releases were not read, so it was taken as rigid and given a moment end plate in place of a plate on its web.

Three cases worked by statics, in S275 steel, under CIRSOC 301 and with one combination of factor 1:

| Case | By statics | Before | Now |
|---|---|---|---|
| HEB 200 column of 4 m, 20 kN across its head, on a support with every restraint set | 80 kN·m at the base | pinned base, verified, no moment | fixed base with 80 kN·m, beyond the limits of the proposal, as on a fixed support |
| Column of 4 m, 600 mm deep at its base and 250 mm at its head, drawn from its head, same load | 80 kN·m on a 600 mm section | read 250 mm deep: plate of 350 mm, 287 kN against 222 kN in the concrete, not solved | read 600 mm deep: plate of 700 mm, 101 kN against 222 kN, verified |
| IPE 300 beam of 6 m with 10 kN/m, released at both ends | 30 kN and no moment | moment end plate | plate on the web with two Ø16 bolts at 15 kN each |

Joints saved in a project keep the kind and the plates they were given: propose them again to take the new reading. Joints of members of constant section, without releases, on fixed supports or on pins free to turn keep their results.

The haunched portal shed of the library had its rafters shallow at the columns and deep at the ridge, the shape of a simply supported girder. They are now deep at the knees, where a portal has its largest moment. With the same plates, the largest normal stress of the rafters under the loads of the example goes from 164 to 138 MPa, and that of the columns from 99 to 119 MPa. Projects already opened from it do not change.
