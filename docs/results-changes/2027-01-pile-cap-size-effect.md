# Shear of pile caps with their size effect

A deep section without stirrups carries less shear per unit of area than a shallow one. ACI 318-19 and CIRSOC 201-2025 take that into account with λs = √(2/(1 + 0.004·d)), d in millimetres, at most 1 (§22.5.5.1.3). The concrete sheets left it out, λs = 1, in the punching and the one-way shear of every pile cap, by the clause written for shallow foundations.

## When it may be left out

| Code | Clause | Pile caps |
|---|---|---|
| CIRSOC 201-2025 | §13.4.6.8 | With the piles at most four diameters apart: Vc = 0.17·λ·√f'c·bw·d one way, and λs = 1 two ways |
| ACI 318-19 | §13.2.6.2 | It names shallow foundations; caps are not among them |

The sheets now read the widest distance the piles leave between them: the longest link of the shortest set of links that joins them all. On an even grid that is its spacing; two rows set apart are as far as the rows are, however close the piles of each. A single pile counts as far from any other.

- CIRSOC 201-2025, up to four diameters: no result changes.
- CIRSOC 201-2025, farther apart: λs counts in the punching, and the one-way strength is that of Table 22.5.5.1 for a section without stirrups, 0.66·λs·λ·ρw^(1/3)·√f'c, at most 0.42·λ·√f'c.
- ACI 318-19: λs counts in both at any distance. The one-way strength already followed the bars.

| Effective depth | λs |
|---|---|
| 0.40 m | 0.88 |
| 0.60 m | 0.77 |
| 0.80 m | 0.69 |
| 1.20 m | 0.59 |
| 1.60 m | 0.52 |

Shallow foundations keep their strengths: isolated and combined footings, strips and mats on the ground.

## What it does to a cap

3,200 caps at random: 2 to 36 piles of 0.30 to 0.80 m, under columns with 230 to 13,800 kN and moments both ways. Each was designed as before, read again with its size effect, and designed again.

| Code | Diameters between piles | No longer verify as they stood | Worst shear ratio, median | Worst shear ratio, largest | Concrete of the new proposal, median | With no proposal that verifies |
|---|---|---|---|---|---|---|
| CIRSOC 201-2025 | 3 | 0 of 400 | 0.95 | 1.00 | 1.00 | 0 |
| CIRSOC 201-2025 | 4 | 0 of 400 | 0.96 | 1.00 | 1.00 | 0 |
| CIRSOC 201-2025 | 4.5 | 368 of 400 | 2.03 | 3.32 | 3.00 | 3 |
| CIRSOC 201-2025 | 6 | 380 of 397 | 1.88 | 3.52 | 2.61 | 6 |
| ACI 318-19 | 3 | 248 of 400 | 1.43 | 2.15 | 1.68 | 1 |
| ACI 318-19 | 4 | 319 of 400 | 1.51 | 2.13 | 1.90 | 0 |
| ACI 318-19 | 4.5 | 334 of 400 | 1.52 | 2.13 | 1.99 | 3 |
| ACI 318-19 | 6 | 366 of 397 | 1.49 | 2.12 | 1.91 | 6 |

Farther than four diameters apart the one-way shear governs most caps: its strength falls with the bars as well as with the depth. Bringing the piles to four diameters or less is what CIRSOC 201-2025 offers instead.

The steps of the cap's sheet say the distance read in diameters, λs and the clause.

## Caps narrow enough to be cut from edge to edge

Where the section d/2 from a column meets both long edges of a narrow cap, what is left of it are two sides that face each other, and nothing punches: the cap works in one direction, and §13.4.6.5(a) asks for its one-way shear. The sheet checks that at d from the column on every cap not designed by struts. It also keeps the reading at d/2, at the two-way strength, as an upper limit for the piles that stand between the two sections, which the one-way check leaves out. C 13.4.6.7 recommends a limit of that kind for them. This is as it was.

## Who is asked to check again

The re-check notice is shown to projects whose foundations are designed under ACI 318-19 or CIRSOC 201-2025 and that have pile caps, or let the sheets found on piles.
