# A slab's, a stair's and a ramp's shells face up however they were drawn (2026-12-02)

Results-change entry `slab-shells-face-up`.

A shell's local z follows the order of its corners. Three paths left slab-like shells with local
z pointing down:

- a physical plate drawn clockwise seen from above, flat or inclined: its mesh followed the outline's order;
- a quad drawn clockwise and turned into a flight (`convertQuadToFlight`);
- stairs and ramps placed before `edf4851cb8`, which oriented new circulation only.

What reads a slab's moments in plan (the slab panel reading, `store/slab-panel-reading.ts`, and the
designs built on it) takes local z as up, so on such a shell it read sagging as hogging and mixed
the directions of mx and my.

Now:

- every mesh laid by `applyPlacedMesh` turns a shell that faces down (one not upright) to face up,
  keeping its first corner (`model/shell-facing.ts`);
- `buildFlightInto` mirrors a flight's corners side to side when they face down, so it still
  divides along its run;
- a stored project (a `.ded` or an autosave) has its slab, stair and ramp shells that face down
  turned on opening (`turnSlabShellsUp`, in `storedProjectSnapshot`). The new corner order is
  `[n0, n3, n2, n1]`; a surface load's corner values follow it, a load along local z and a thermal
  gradient change sign, a local offset becomes `(y, x, −z)`;
- a whole plate's triad and its results summary use its frame turned up (`facingUp`).

Displacements and reactions do not change: only the order of corners of the turned shells does.
Their local stresses and moments, and what the slab design reads from them, do.
