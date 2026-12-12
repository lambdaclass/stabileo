### Fixed
#### The building's loads step shows every load on what carries it, once (2026-12-02)

- **All loads together:** the slabs drawn in the building are meshed at the first solve, so
  before it the storeys' loads and the slab systems' weight had no shells to stand on, and only
  the stairs' loads were there to see. The loads step now prepares the model as the solve does,
  on opening and when the loads are shown, so every load stands where it acts. A plate that
  cannot be meshed is named there. The loads stay hidden until "Show the loads" is ticked.
- **Not on the beams first:** a storey's load stated before its slabs were meshed went two-way
  onto its beams. It now waits for the slabs drawn on its level.
- **No second load from the table:** Stabileo AI loaded each level with a plain slab load that the
  storeys' table did not show, so typing the storey's load there added a second one. AI's loads
  are now the storeys' own, and a plain slab load already on a level is shown and replaced there.
