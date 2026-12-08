### Fixed
#### Stairs modelled as plates reach what bears them and carry their live load (2026-12-02)

- **Foot and head:** a stair's foot and head drawn a few centimetres short of a beam, a wall or a
  slab's edge (a stairwell hole's too) stopped there, touching nothing, and the analysis refused
  the model as disconnected. They now go on along the walking line to it, 30 cm at most, and share
  its nodes.
- **Live load:** a stair as plates carried no live load; it now carries the one given (3 kN/m² by
  default), per m² of plan.
- **Stabileo AI:** stairs are modelled as plates by default; as loads on their supports only when
  asked.
