# Steel joints read each member at its own end

The joint proposals of PRO read the members and the supports of some joints wrong, and two kinds of joint did not look at the moment that reached them. A joint could show as verified without carrying a moment that acts on it. The analysis itself was right: only the joints change.

Look first at the four on the unsafe side.

**The support under a base.** A base was designed for its moment only on a support of a fixed type. A support defined by its restraints, or by a rotation spring, holds a moment too, and its base was designed as pinned, without it. The same happened with the rotation spring of a plane model, and with the pins, rollers and guides of a plane frame placed in a space model, which the analysis holds against turning about the level axes.

**A shear tab with a moment.** A plate on the beam's web was checked for the shear alone. A beam rigid in the model brings a moment too, and the joint showed as verified without it. It is now left unresolved, and says which member brings the moment and how large it is. Where there is a column, an end plate is proposed. Against another beam no joint of the catalog carries it: release that end in the model, or design the joint by hand.

**A pinned base with a moment.** The same: the moment of the column, about either axis, was not read. It is now left unresolved with its moment.

**A plane frame opened in PRO.** Until its first edit it is kept as it was drawn, and its joints were read lying down: the columns were taken as beams, a rigid corner was given a shear tab, and no base was proposed. It is now read standing, as it is solved, and its joints are drawn in their place.

Two more things were read wrong, on either side:

**A member of variable section.** It was read with the section of its first end at both of them. A joint at the other end was designed for a depth the member does not have there, larger or smaller according to the way the member was drawn. Joints were also taken as alike, and given equal plates, by the section of the first end.

**A beam with a released end.** Its releases were not read, so it was taken as rigid and given a moment end plate in place of a plate on its web.

Cases in S275 steel, under CIRSOC 301 and with one combination of factor 1:

| Case | Forces at the joint | Before | Now |
|---|---|---|---|
| HEB 200 column of 4 m, 20 kN across its head, on a support with every restraint set | 80 kN·m at the base | pinned base, verified, no moment | fixed base with 80 kN·m, beyond the limits of the proposal, as on a fixed support |
| The same column in a plane model, 9 kN across its head, on a pin with a rotation spring | 36 kN·m at the base | pinned base, without the moment | fixed base with 36 kN·m |
| IPE 300 cantilever of 2 m with 30 kN at its tip, rigid on an HEB 300 girder | 60 kN·m | shear tab, verified | unresolved, with its 60 kN·m |
| Plane frame of HEB 200 and IPE 300, 3 m by 6 m, 30 kN/m, just opened in PRO | 60 kN·m at the corner | shear tab, verified | end plate, as in the same frame built in space |
| Column of 4 m, 600 mm deep at its base and 250 mm at its head, drawn from its head, 20 kN across its head | 80 kN·m on a 600 mm section | read 250 mm deep: plate of 350 mm, 287 kN against 222 kN in the concrete, not solved | read 600 mm deep: plate of 700 mm, 101 kN against 222 kN, verified |
| IPE 300 beam of 6 m with 10 kN/m, released at both ends | 30 kN and no moment | moment end plate | plate on the web with two Ø16 bolts at 15 kN each |

Joints saved in a project keep the kind and the plates they were given, and a shear tab or a pinned base with a moment stops showing as verified as soon as the project is calculated. Propose the joints again to take the new reading. Joints of members of constant section in a space model, without releases, on fixed supports or on pins free to turn, and of a kind that carries their moment, keep their results.

The haunched portal shed of the library had its rafters shallow at the columns and deep at the ridge, the shape of a simply supported girder. They are now deep at the knees, where a portal has its largest moment. With the same plates, the largest normal stress of the rafters under the loads of the example goes from 164 to 138 MPa, and that of the columns from 99 to 119 MPa. Projects already opened from it do not change.
