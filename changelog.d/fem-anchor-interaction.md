### Changed
#### Anchors: tension and shear combined on the five-thirds curve (2026-12-10)

The concrete round a base plate's anchors now combines tension and shear as (Nua/φNn)^5/3 + (Vua/φVn)^5/3 ≤ 1, the curve ACI 318-25 R17.8 draws through the tests and design practice uses; the check reports it as a utilization that scales with the load. `PedestalInput.interaction: "linear"` keeps the trilinear rule of 17.8.2 and 17.8.3.
