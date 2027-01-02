# P-Delta and buckling with rigid arms

A rigid arm joins two points that move as one body: the rigid end zone of a column, a member set off from its node, a rigid link between two separate nodes, an eccentric connection. P-Delta, linear buckling and the large-displacement analysis now give it the second-order effect a bar in its place would have. Linear analysis, modal analysis and models without rigid arms keep their results.

## What was missing

Both analyses took the geometric stiffness of the members only. An arm handed its force over without leaning with it, so a column with a rigid end buckled as if it were shorter, and its base moment left out the lean of that length.

Cantilever column, 3 m, EI = 4000 kN·m², 400 kN down and 10 kN across at the free end of a rigid arm along its axis:

| Arm | Critical factor before | Now | Exact |
|---|---|---|---|
| 0.5 m | 2.742 | 2.024 | 2.024 |
| 1.5 m | 2.742 | 1.289 | 1.289 |
| −0.5 m (the load arrives below the top) | 2.742 | 3.900 | 3.900 |

The exact value solves tan(kL) = 1/(k·a), with a the arm. With the 0.5 m arm the second-order moment at the base read 52.7 kN·m and is 63.0 kN·m.

The same arm at the foot, between the column and its support, had the same gap. With the head guided and the foot pinned 0.5 m below the column, under 400 kN, the factor read 10.52 and is 8.20 (exact 8.20, from tan(kL) = −k·a); with 1.5 m it read 8.74 and is 5.82. Which node of the link is the master makes no difference.

Linear buckling also looked for compression in the members only. A cantilever beam with a loaded upright on its tip, modelled as a link, was answered with "no compressed elements"; it now gives the load at which the upright turns the beam over, GJ/(L·h).

## The term

An arm r with a force q at its end takes the geometric stiffness (q·r)·(I − q̂q̂ᵀ) on the rotations of the node it hangs from, with q̂ the direction of the force. For a force along the arm it is that of a bar of its length that does not bend. Only the length of the arm along the force counts. Members keep their own term, from the axial force alone.

The force follows from the equilibrium of the nodes the arm joins, whichever is the master. Where several supports hold one rigid group, equilibrium leaves a choice and the smallest forces that meet it are taken, each arm counting by its length. Arms in a row add up, and an arm made of several in line carries what a single one does. Rigid diaphragms are left as they were.

## Arms across the force

A beam flush with the top of a slab, or a column set to one side of its node, hands its force over across the arm. Their results change by little or nothing: in the thirteen examples compared, moments change by 0.06 % of the model's largest at most.

The moment that force makes about the node turns with the arm as well, which couples bending and twisting. Half of that effect belongs to the arm and half to the members that take the moment, and the members leave theirs out. Counting the arm's half alone can err to either side: with it, a frame on a 1 m bracket read a critical load 26 % above what large displacements give, and without it 0.1 % below. So it is left out in both.

That was a limit before this change and still is: P-Delta and linear buckling do not count the bending and twisting that a moment couples. A frame whose bracket points away from its beam, 0.5 m long, reads a critical load 14 % above large displacements, as it did. A 3 m HEB 200 cantilever loaded 0.2 m off in the plane of its web reads a critical load of 1153 kN, and the closed form gives about 720. Members under a moment need their lateral-torsional buckling check, and the large-displacement analysis counts the whole effect.

## Large displacements

The co-rotational analysis tied the two ends of an arm with the arm as it stood before loading. Now the arm turns with its node by the whole finite rotation in every iteration: the far end is where the turned arm leaves it, and its force acts there. Where a support holds the far end, the iterations end only when the node has moved to where the turned arm puts it. On the column of the table with the 0.5 m arm the base moment read 52.6 kN·m and is 62.9 kN·m; with the 1.5 m arm it read 69.8 kN·m and is 172.4 kN·m. This analysis refuses members with offsets, so it was only reached through links.

## Which way

A compressed arm beyond the end of a column lowers the critical load and raises the second-order moments: the earlier results were unconservative. An arm in tension, or a load that arrives below the top of the column, goes the other way.

The re-check notice is shown to projects with a rigid arm along a member, or a link between separate nodes, that ran P-Delta, buckling or a large-displacement analysis, or that solve their combinations with P-Delta. The links that tie a slab's mesh around a column do not count: level, from the end of the column and no longer than its own section.
