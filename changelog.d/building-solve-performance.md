### Performance
#### A building is prepared and solved in about half the time (2026-12-05)

- **Calcular:** the base solve now runs in a worker beside the load cases instead of after them. On
  a building with rigid links each one is a whole solve, so the two times were added. A four-storey
  building went from 10.4 s to 6.6 s.
- **First solve of a session:** each worker that has not run yet first solves a one-member model,
  one worker at a time, and then the cases run together. Before, the real cases were run one
  after another to warm the pool. On a building of 6,900 nodes the four cases took 30 s and now
  take 10 s. The guard against starting two workers at the same instant is kept.
- **Meshing the slabs before an analysis:** what every plate's mesh reads from the whole model is
  read once per pass, not once per plate. Seating each shell's face and thickness no longer copies
  the model for every shell. After meshing a slab, only the members near it are searched for its
  nodes. On the same building the preparation went from 6.9 s to 2.4 s with the same meshes.
- **Results provenance:** the input recorded for the base solve is the one it was solved from, not
  a second preparation of the whole model.
