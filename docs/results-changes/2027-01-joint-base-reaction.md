# Column bases take everything that reaches them

The proposal of a steel base in PRO looked at its column alone. Where a brace or a beam also arrives, the base passes to the concrete the sum of them all, which is the reaction of the support. A base with a brace could show as verified without the shear and the uplift the brace brings. The analysis itself was right: only the joints change.

**The reaction, in each combination.** The base is designed for the sum of the forces of every member at the joint, with their signs. The axial force, the shear and the moment of one combination go together. They were the largest of each, taken from different combinations, and the axial force was the one of largest absolute value, so a small uplift did not show beside a larger compression.

**A lifted base.** While the moment is no larger than the uplift times the distance from the anchors to the center, no part of the plate bears, and both lines of anchors pull: each takes half of the uplift, plus or minus the couple of the moment. Beyond it, one edge bears, in equilibrium. The plate is checked for the line pulled most, and the breakout of the concrete for the group. The parts are sized for these checks, and the base is then left unresolved: the bearing of the anchors' heads (CIRSOC 201 17.6.3) and the edges of the concrete can govern, and they are not checked.

**A column that hangs from its support.** It pulls the plate off when it carries a load down. The base was designed as if that load pressed it. It now counts as lifted, and is left unresolved.

**Anchors pulled and sheared at once, under CIRSOC 301.** The tension left in each anchor beside its shear is that of J.3.7. The breakout counts at most three times the depth of the anchors between one and the next, so lines far apart no longer add the concrete between them. In the concrete, the pryout under shear of CIRSOC 201 17.7.3 is checked, and tension and shear are added as in 17.8.3 where each passes a fifth of its strength. NBR 8800 already checked the anchors for both together.

**What is not designed.** The weld or the gusset that joins the braces and the beams to the base is not, and the joint says so. Neither are the edges of the concrete nor the bearing of the head of the anchors, which are taken as headed, embedded 300 mm and far from the edges. A base that is not lifted says so as an assumption, next to its state in the list of joints and in its panel. A fixed base that the other members also turn across its column is left unresolved.

**The sheets of the joints.** Two joints with the same plates went on one sheet when their members had the same first section, even if one of them tapers and is deeper at the joint. They now have a sheet each, with the section the member has there.

Cases in S275 steel, under CIRSOC 301:

| Case | What reaches the base | Before | Now |
|---|---|---|---|
| HEB 200 column of 4 m, pinned, with a brace at 45°, 200 kN across its head and 50 kN down | 200 kN of shear and 150 kN of uplift | designed for the column alone: 0.7 kN of shear, four Ø20 anchors, verified | four Ø32 anchors for both together, 0.93 of 17.8.3, unresolved because it is lifted |
| The same with 60 kN across its head | 60 kN of shear and 10 kN of uplift | 0.2 kN of shear, verified | 15 kN of shear and 2.5 kN of pull on each anchor, unresolved because it is lifted |
| HEB 200 post of 4 m, fixed, 300 kN down and 10 kN across its head, in two combinations: 1.4 and 0.3 of the first, each with all of the second | 90 kN with 40 kN·m | 420 kN with 40 kN·m: 0.2 kN on each anchor, Ø20 | 66 kN on each anchor, Ø24 |
| The same with 5 kN across its head | 90 kN with 20 kN·m | plate of 15 mm, no anchor pulled | plate of 20 mm, 17 kN on each anchor |
| HEB 200 post of 4 m, fixed, 50 kN down and 5 kN across its head, with an IPE 300 of 2 m from its foot and 5 kN at its tip, in the same plane | 55 kN with 30 kN·m | 28 kN on each anchor, without the beam | 50 kN on each anchor |
| The same with the IPE 300 across the plane of the column | 20 kN·m and 10 kN·m about the two axes | verified without the 10 kN·m | unresolved, turned across the column |

Joints saved in a project keep the kind and the plates they were given, and are checked again as soon as the project is calculated. Propose the bases again to take the new reading. Joints without a support change only where a member has a different offset at each end: its forces were read along the line between its nodes, and are now read along the line it is solved on.
