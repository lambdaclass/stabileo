### Fixed

#### Stabileo AI: a distributed load asked downward pushes down on a 2D member drawn right to left (2026-12-27)

`set_all_beam_loads` and `add_distributed_load` reversed the load on a 2D member whose second node lies left of its first: 10 kN/m asked downward on a 6 m beam drawn right to left was stored as +10 and gave −30 kN at each support, with the chat saying applied and solved. The load is now stored as asked. Loads the assistant already placed are not changed: on 2D members drawn right to left, check the direction of each distributed load the assistant added before 2026-12-27 and enter it again if it points the wrong way. A new 2D model from the assistant also stores XY as its drawing plane, so a beam or cantilever with a point load solves on its first run.
