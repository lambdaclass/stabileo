# Cross (1932): moment distribution, cycle by cycle — first version

Route: `/research/benchmarks/cross-1932`. Catalogue area: `numerical-methods`. Research, not a design
tool. The production engine's 2D linear static solver (`solve_2d`), with prescribed joint rotations
and displacements for the intermediate states; no research solver and no change to the engine.

## Sources

- **The paper (read in full).** H. Cross, "Analysis of continuous frames by distributing fixed-end
  moments", Transactions of the ASCE 96 (1932), paper No. 1793, pp. 1-10 (first published in the
  Proceedings, May 1930), doi:10.1061/TACEAT.0004333. Read from the page images of the public-domain
  scan on the Internet Archive, item `sim_american-society-of-civil-engineers-transactions_1932_96`
  (pages 1-10 are scan leaves 14-23; page n is leaf n + 13).
- **The discussions.** pp. 11-156 of the same volume. Read in full: O. H. Pilkey (pp. 29-32, the
  two-storey bent of Figs. 10 and 11) and Cross's closure (pp. 138-156: the two sign conventions,
  p. 142; side-sway "in finite jumps" and its four questions, pp. 142-144). The others were skimmed
  from the OCR text and are not used.

What the page takes from them, all in `reference-results/paper-data.json`:

- Fig. 1 (p. 5): the members, their relative I/L (AB 2, BC 4, CD 5, DE 3, CF 2, CG 1) and the
  fixed-end moments Cross assumed (BC -100 at both ends; CD -200 at C and -100 at D; CF +80 at C
  and +60 at F; CG -50 at both ends; the cantilever -10 at E), in his sign convention.
- Table 1 (p. 7): the moments at the joints after one to six distributions (60 values).
- Pilkey: spans 16, 24 and 18 ft, storeys 15 and 12 ft, relative stiffnesses (girders 0.144, 0.395,
  0.168; columns 0.389 and 0.479), the fixed-end moments -1000 of the loaded top left girder, the
  no-sway column shears (Fig. 11(a)), the restraining forces 35.7 and 46.3 (p. 30), the top left
  girder moment -802 held and -775 corrected (Fig. 11(a), (d)), and "27, or 3.4 per cent" (p. 32).

## Signs

Cross's convention: a girder moment is positive when it sags the girder; a column is read with the
sheet turned so that its top is the right end. With M_cw the clockwise end moment on the member (the
slope-deflection sign), M_Cross = M_cw at the start (left end, bottom) and -M_cw at the end (right
end, top). The engine's `mStart`/`mEnd` are -M_Cross at both ends. Everything shown is in Cross's
convention.

## The models (`model.py` -> `engine/tests/benchmarks/cross_1932.json`)

Units kN, m, MPa (E). E = 200 GPa; I = (I/L) L 1e-4 m^3 per member so the relative stiffnesses are the
paper's; area 10 m^2 for every member (the methods assume inextensible members). Every member is split
into six elements for the diagram stations.

- **Fig. 1.** Lengths are ours (AB 5, BC 6, CD 4.5, DE 4, CF 4, CG 4 m, cantilever 1 m) and the loads
  are chosen so that their fixed-end moments are exactly Cross's: 75 kN at the third points of BC,
  300 kN at a third of CD from C, a trapezoidal 90 to 15 kN/m on CF (pointing left), 37.5 kN/m on CG
  (pointing right), 10 kN at the cantilever tip. A and G fixed, F pinned (the hinge), D pinned, E a
  roller, and B and C pinned: the paper assumes no joint moves.
- **Pilkey's bent.** His feet entered as metres, his relative stiffnesses, bases fixed, a load of
  8000/L kN at mid-span of the loaded top girder (fixed-end moments 1000).

Three kinds of engine solve (`engine/tests/benchmarks/cross_1932.rs`, and the page's `case.ts`):
the locked frame (every joint fixed: the fixed-end moments), the frame held at given joint rotations
(and floor displacements) through prescribed support rotations, and the real frame.

## Moment distribution and the engine

Releasing joint j with unbalanced moment U turns it by -U / K_j (K_j the sum of 4EI/L of its members);
each member end gets its share and carries half over. After every carry-over the moments are
therefore exactly those of the frame held at the accumulated rotations, which the engine solves
directly; the page shows that held frame at every cycle and the native test checks it against the
Python distribution at every cycle (16 cycles, four orders) to 1e-9 of 260 kN m.

Cross's arrangement (balance every joint, then carry every moment over) is the Jacobi iteration on
the slope-deflection equations; one joint at a time with the carry-over at once is Gauss-Seidel; the
page also offers "largest unbalance first". For prismatic members each joint's own stiffness is at
least twice the sum of its couplings (carry-over 1/2), so the iteration matrix is strictly
diagonally dominant and both converge.

Pilkey's correction for sway is carried out by moment distribution: the frame held at the floors,
one case per floor with that floor displaced 1 m alone (column fixed-end moments 6EI/h^2), every case
distributed, and the two mixed so that each floor is in horizontal equilibrium. The corrected state
is again a held frame (rotations and floor displacements), solved by the engine.

## Checks (`VALIDATION.json`, written by the native test)

| Check | Tolerance | Why |
|---|---|---|
| Locked Fig. 1 against Cross's fixed-end moments | 1e-9 kN m | the loads were chosen to give them exactly; round-off |
| Fig. 1 against slope deflection | 1e-9 of 260 kN m | the same frame (held joints make inextensibility exact) |
| Every cycle, held frame against the distribution | 1e-9 of 260 kN m | the held frame is the distribution's state |
| Pilkey's bent held against sway, against slope deflection | 1e-9 of 1000 kN m | same frame |
| Pilkey's bent free to sway, against slope deflection with sway | 1e-5 of 1000 kN m | the engine's members stretch (observed 3.0e-6) |
| The same with 100 times the area: ratio of the differences | 0.02 | about 0.01 if the difference is axial strain (observed 0.0107) |
| Sway correction by distribution (30 cycles) against the engine | 1e-5 of 1000 kN m | the same axial strain |

`reference.py` (standard-library Python, no engine code) also reproduces Table 1 with its own
distribution in Cross's arrangement: the largest difference over all 60 entries is 0.021 kN m.

## Comparison with the paper (`reference-results/published_comparison.json`)

| Row | Paper | Stabileo | Tolerance |
|---|---|---|---|
| Table 1 after six distributions, A, B, C in CB, CF, CD, CG, D, G | e.g. CD -259.93 | -259.9135 (exact) | 0.1 kN m |
| Pilkey, top left girder, held against sway | -802 | -810.45 | 2 % |
| Pilkey, the same free to sway | -775 | -781.93 | 2 % |
| Pilkey, change due to sway | 3.4 % | 3.52 % | 0.5 points |

Tolerances. Table 1: Cross stopped after six distributions (our own unrounded distribution is 0.030
from exact there) and carried two decimals with slide-rule arithmetic (his second distribution at C
adds up to 32.04 for an unbalance of 32.09; our distribution reproduces his table within 0.021), so
0.1 kN m; observed at most 0.026. Pilkey: his hand distribution has two-decimal distribution factors,
whole-unit moments and about two cycles; two cycles of our own distribution put that moment 1.6 % from
exact, so 2 %; observed 1.05 % and 0.89 %. The change due to sway from a distribution stopped after
three or four cycles is 3.32 to 3.99 % against the exact 3.52 % (`reference.json /pilkey/cycleStudy`),
so 0.5 points; observed 0.12. Pilkey's restraining forces (35.7 and 46.3) are 4.8 % and 5.2 % below the
exact 37.50 and 48.86; they come from the same short distribution and are reported in the text, not
compared as rows.

## How to run

```
python3 -I research/benchmarks/cross-1932/model.py
python3 -I research/benchmarks/cross-1932/reference.py
CROSS_1932_VALIDATION_OUT=$PWD/research/benchmarks/cross-1932/VALIDATION.json \
CROSS_1932_PUBLISHED_OUT=$PWD/research/benchmarks/cross-1932/reference-results/published_comparison.json \
CROSS_1932_REPLAY_OUT=$PWD/research/benchmarks/cross-1932/results/stabileo_results.json \
  cargo test --release --manifest-path engine/Cargo.toml --test solver cross_1932 -- --nocapture
```

`results/stabileo_results.json` is the page's replay: Fig. 1 held at each of the 16 cycles of Cross's
arrangement, the exact Fig. 1, and Pilkey's bent held and free (moments at every station, rounded to
1e-4 kN m; displacements in micrometres, rounded to 1e-3).

## Limits

Linear elastic prismatic members without shear deformation. The lengths and loads of Fig. 1 are ours;
only the fixed-end moments and relative stiffnesses are Cross's. Pilkey's values are read from his
figures, rounded to whole units by him. Agreement with a reference code is not experimental
validation and never an engineering certification.
