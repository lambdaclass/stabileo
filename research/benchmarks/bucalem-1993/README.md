# Bucalem and Bathe (1993): the nine-node MITC shell — first version

Route: `/research/benchmarks/bucalem-1993`.
Research, not a design tool. Engine benchmarks track: Stabileo's production nine-node shell
(`element::quad9`, MITC9 tying of the transverse shear) and four-node MITC4, through the production
assembly and 3D linear solver, with no research solver and no change to the engine.

Citation from Crossref: M. L. Bucalem and K.-J. Bathe (1993), "Higher-order MITC general shell
elements", International Journal for Numerical Methods in Engineering 36(21), 3729–3754,
doi:10.1002/nme.1620362109.

## What is checked

Bucalem and Bathe extended the MITC tying to nine- and sixteen-node shells. Stabileo implements the
nine-node element as a flat facet: each element lies in one plane, and curvature comes from the
mesh. The case (`engine/tests/benchmarks/bucalem_1993.json`) covers:

- one free nine-node element, square and distorted: the six rigid-body motions and no other
  zero-energy mode;
- the hard simply supported 1 m square plate under pressure at t/a = 0.01 and 0.0001, on 2 to 16
  nine-node elements per side, against Navier's series with the Reissner–Mindlin term
  (`reference.py`), beside MITC4 on the same nodes;
- the Scordelis–Lo roof and the pinched cylinder of MacNeal and Harder, with their normalisation
  values 0.3024 and 1.8248e-5, again beside MITC4 on the same nodes.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/bucalem_1993.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Zero-energy modes besides the six rigid-body motions | 0 | 0 |
| Plate, 16 × 16 nine-node elements: against the Reissner–Mindlin series | 6.2e-6 | 1e-4 |
| Plate, 4 × 4 nine-node elements, t/a down to 0.0001 | 1.7e-3 | 3e-3 |
| Scordelis–Lo roof, 16 × 16: against 0.3024 | 4.6e-3 | 1e-2 |
| Pinched cylinder, 16 × 16: against 1.8248e-5 | 6.8e-3 | 2e-2 |
| Plate, 8 × 8 MITC9 against 16 × 16 MITC4 on the same nodes: 10 / (error ratio) | 0.77 | 1 |

On the flat plate, where a flat element is exact geometry, the nine-node element is 13 times closer
than MITC4 on the same nodes. On the curved roof and cylinder the two are close (`observations` in
`VALIDATION.json`). The flat-facet MITC9 does not beat MITC4 there, and on the roof it settles
slightly above 0.3024 (0.3038 at 16 × 16) rather than approaching it from one side.

## Limits

We did not have the paper's tables. Stabileo has no sixteen-node element, and its nine-node element
is a flat facet, not the curved general shell of the paper. The shell checks therefore measure
Stabileo's facet MITC9 against MacNeal and Harder's values, not the paper's element.
