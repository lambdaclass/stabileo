# In-plane moment of concrete walls and lintels

The reinforcement sheets and the design desk read a wall's forces from one stress a shell, at the shell's middle. Three things were missing or wrong.

**The sense the wall was drawn in.** The moment at a cut is the forces times their arms, plus the shear times the height from the cut to where the stresses are read. The arms follow the wall from its start; the shear did not turn with them. In walls whose shells face the other way the two parts were subtracted.

**The bending inside each shell.** One stress a shell leaves out what each carries about its own middle: 1/n² of the moment with n equal shells, 25 % with two.

**The lintels.** Their moments were read at the middle of the shells beside the opening, not at its edge, and without the bending inside each shell. With one shell over the depth they were zero.

A cantilever wall 4 m long and 3 m high, with 60 kN along its top, has 180 kN·m at its base:

| Wall | Before | Now |
|---|---|---|
| 4 × 3 shells | 169.4 | 178.7 |
| 4 × 3 shells, drawn the other way | 109.4 | 178.7 |
| 2 × 2 shells | 147.4 | 181.5 |
| 8 × 6 shells | 176.7 | 179.2 |

A lintel 1.50 m long and 1 m deep, with 44.2 kN of shear and no load of its own, has 33.2 kN·m at each edge. It read 16.8 with two shells over its depth and 20.3 with four; it reads 33.5 and 32.6.

A lintel with one shell over its depth cannot give its moment. It now asks for a finer mesh and does not verify.

The design desk also took each shell's own axes as the wall's. A shell numbered from another corner, as an imported model may have, gave the horizontal stress for the vertical one. Its stresses are now turned to the wall's axes.

Design the walls of your projects again: they may need more reinforcement.
