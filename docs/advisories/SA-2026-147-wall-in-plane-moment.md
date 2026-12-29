# SA-2026-147: In-plane moment of concrete walls and lintels too small

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-29 |
| Issue | — |
| Fix | PR [#3145](https://github.com/lambdaclass/stabileo/pull/3145) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | the design desk, from v0.4.0 (2026-10-28) to v0.6.4 and stabileo.com until the fix; the reinforcement sheets, only on stabileo.com, from 2026-12-05 until the fix |
| Re-check registry | web/src/lib/provenance/result-changes/`wall-in-plane-moment`.json |

## Affected features

In PRO, the concrete design of walls modelled with shells:

- the wall rows of the reinforcement sheets, and the lintels over the openings of those walls;
- the walls of the design desk.

What the engine solves is not affected: the forces, stresses, reactions and displacements shown for the shells were right. Beams, columns and slabs do not use this reading.

## What was wrong

The moment of a wall is put together from the stresses of the shells along a cut. Three parts were missing or had the wrong sign, with no warning:

1. **The direction the wall was drawn in.** The sheets add the shear times the height at which the stresses are read. For a wall drawn the other way that part was subtracted. The design desk left it out.
2. **The bending inside each shell** was left out: 1/n² of the moment with n equal shells along the wall, 25 % with two.
3. **Lintels** were read at the middle of the shells beside the opening instead of its edge, and without the bending inside each shell. With one shell over the depth the moment was zero and the lintel verified.

The design desk also took each shell's own axes as the wall's. In a shell numbered from another corner, as an imported model may have, it read the horizontal stress as the vertical one.

A cantilever wall 4 m long and 3 m high with 60 kN along its top has 60 × 3 = 180 kN·m at its base. The sheets read:

| Wall | Before | Now |
|---|---|---|
| 4 × 3 shells | 169.4 | 178.7 |
| 4 × 3 shells, drawn the other way | 109.4 | 178.7 |
| 2 × 2 shells | 147.4 | 181.5 |
| 8 × 6 shells | 176.7 | 179.2 |

A lintel 1.50 m long with 44.2 kN of shear and no load of its own has 44.2 × 1.50 / 2 = 33.2 kN·m at each edge. It read 16.8 with two shells over its depth and 20.3 with four. It reads 33.5 and 32.6 now.

A smaller moment gives less vertical reinforcement at the ends of the wall, and can leave out a boundary element the code asks for.

## How to tell if your model is affected

It has concrete walls modelled with shells, designed or checked in the reinforcement sheets or the design desk, with a moment in the plane of the wall: wind, earthquake or eccentric load. The error is largest in walls with few shells along their length, in walls drawn the other way, and in lintels.

## Fixed in

PR [#3145](https://github.com/lambdaclass/stabileo/pull/3145) and the next release after 0.6.4.

## Workaround

Work out the moment at the base of the wall from the reactions of its supports, which are right, and the moment at each edge of a lintel from its shear.

## What to do with results you already have

Design the walls and their lintels again and compare the reinforcement: they may need more. A lintel with one shell over its depth now asks for a finer mesh instead of verifying.

## Credits and references

Found in an internal review of the reinforcement sheets. Regression: `web/src/lib/store/__tests__/wall-in-plane-moment.switch-on.test.ts`, `web/src/lib/store/__tests__/lintel-moment.switch-on.test.ts`.
