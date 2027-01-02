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

## The term

An arm r that carries the axial force N takes N·|r|·(I − r̂r̂ᵀ) on the rotations of the node it hangs from, the geometric stiffness of a bar of its length that does not bend. N is the force the arm hands over, from the unbalanced force at its far end. As in the members, only the axial force counts. Arms in a row add up.

An arm across the force it carries, such as a beam flush with the top of a slab, has little or no axial force, so these models change little or nothing. Rigid diaphragms are left as they were: their arms carry in-plane forces only.

## Large displacements

The co-rotational analysis tied the two ends of an arm with the arm as it stood before loading. Now the arm turns with its node by the whole finite rotation in every iteration: the far end is where the turned arm leaves it, and its force acts there. On the column of the table with the 0.5 m arm the base moment read 52.6 kN·m and is 62.9 kN·m; with the 1.5 m arm it read 69.8 kN·m and is 172.4 kN·m. This analysis refuses members with offsets, so it was only reached through links.

## Which way

A compressed arm beyond the end of a column lowers the critical load and raises the second-order moments: the earlier results were unconservative. An arm in tension, or a load that arrives below the top of the column, goes the other way.

The re-check notice is shown to projects with a rigid arm along a member or a link between separate nodes that ran P-Delta, buckling or a large-displacement analysis, or that solve their combinations with P-Delta.
