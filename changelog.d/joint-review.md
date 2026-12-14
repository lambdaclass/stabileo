### Added
#### A review of the model's joints, in Diagnostics, that fixes only what the user chooses (2026-12-05)

After a solve in PRO, Stabileo asks once whether to go over the model's joints. The pass marks
each joint it finds in the view, a band crossing the model as it goes, and Diagnostics lists them
under Joints: members that pass a node or cross without sharing one, free ends that stop at a
member or run a little past it, members put on a wall's nearest node away from where they reach
it, and stairs that rest on a slab without sharing its mesh. Each can be fixed, set aside or fixed
with the others ticked or recommended, in one undo step; a crossing of braces is offered but not
recommended. Nothing is joined until the user fixes it.

- **A beam on a wall** gets a node where its axis reaches the wall, and the wall is meshed again
  through it, so no rigid arm along the wall is left. A wall meshed again later keeps that node.
- **A stair on a slab** can be joined to it: before each analysis the slab's mesh follows the
  stair's head and the stair's plates are cut where the slab's nodes fall on their edges, so the
  two share every node there. Not joined, a stair is kept out of the slab's mesh as before, and
  the building review offers the same two ways out, joining it or putting it as loads.
- The pass reads the model through a spatial grid: on the largest test building, of 7,800 nodes,
  it takes some 35 ms.
