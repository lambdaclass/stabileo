### Fixed
#### Buildings drafted over a real plan reach an analysis without remeshing anything by hand (2026-12-05)

- **Slabs over a thin strip:** two supports a few centimetres apart under one line of the drawing
  (a wall's axis and a beam's) put the sides of the slabs on either side on different lines, and
  the second slab overlapped the first by that strip. Its mesh was then refused as occupied. A new
  slab is now cut back to the slabs already on its level where they share a strip no wider than
  10 cm. A wider overlap is still named.
- **Walls under slabs:** a wall is meshed when it is drawn and the slabs only at the analysis, so
  the nodes a slab's mesh put on the wall's top were not the wall's, and the analysis stopped at
  the joint. Before an analysis, each wall missing such nodes is meshed again as a grid through
  them. A wall standing under the middle of a slab now gives the slab's mesh edges along its top,
  not only nodes.
- **Floors of many slabs:** neighbouring meshes add points to each other, and a floor could need
  more than the four passes the analysis allowed. It now takes up to sixteen and stops sooner if a
  plate would be meshed as it already was.
- **Members offset differently at their ends:** a loaded member cut at a node on it was cut at a
  parameter rounded to 1e-9, so its offset was read a little away from that node and the cut was
  refused. It is now cut where the node is.
- **Stabileo AI's stairs:** a stair whose head rests on no beam or wall stands apart from the
  building, and the analysis refused the whole model. The AI now puts it on its supports as loads
  and says so. In the building review, a stair that lands on nothing is an error, as it stops the
  analysis.

Of the ten buildings modelled over the test plans, all ten now solve. Four did not before.
