# Zheng et al. (2014): ultralight, ultrastiff mechanical metamaterials — first version

Route: `/research/benchmarks/zheng-2014`.
Research, not a design tool. Engine benchmarks track: lattice blocks through Stabileo's production
3D linear solver and kinematic analysis, as frames and as pin-jointed trusses. No research solver,
no change to the engine.

Citation from Crossref: X. Zheng, H. Lee, T. H. Weisgraber, M. Shusteff, J. DeOtte, E. B. Duoss,
J. D. Kuntz, M. M. Biener, Q. Ge, J. A. Jackson, S. O. Kucheyev, N. X. Fang and C. M. Spadaccini
(2014), "Ultralight, ultrastiff mechanical metamaterials", Science 344(6190), 1373–1377,
doi:10.1126/science.1252291.

## What is checked

The paper's microlattices are octet trusses. Their members, as its abstract puts it, are "designed
to carry loads in tension or compression", and their stiffness per unit density stays nearly
constant across orders of magnitude of density. That rests on the distinction between
stretch-dominated lattices, whose stiffness scales as E ∝ ρ̄, and bending-dominated ones, where
E ∝ ρ̄². In 3D it follows Maxwell's count: a lattice needs a connectivity of at least 6 to be rigid
when its joints are pins.

The case (`engine/tests/benchmarks/zheng_2014.json`):
- **Octet:** FCC points, struts between nearest neighbours, connectivity 12.
- **Kelvin:** truncated octahedra on a BCC packing, connectivity 4.
- **Blocks:** 2, 3 and 4 cubic cells a side, circular struts of radius 0.005 to 0.04, E = 200 GPa.
- **Loading:** each block is compressed between plates. The bottom face is held vertically and
  against rigid motion, and the top face is moved down.
- **Modulus:** the top reaction over area and strain.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/zheng_2014.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Octet blocks with a mechanism, or refused as pin-jointed trusses | 0 | 0 |
| Kelvin blocks the solver solves as pin-jointed trusses | 0 | 0 |
| Octet: E/(Eₛρ̄) extrapolated in 1/n against 1/9 (Deshpande, Fleck and Ashby) | 1.4e-3 | 1e-2 |
| Octet: \|n − 1\| of E ∝ ρ̄ⁿ | 8.9e-4 | 0.01 |
| Kelvin: \|n − 2\| of E ∝ ρ̄ⁿ | 1.5e-3 | 0.02 |
| Octet: frame over pin-jointed truss modulus, minus 1 | 4.1e-4 | 1e-3 |
| Kelvin: \|d ln E / d ln I − 1\| | 1.0e-3 | 0.02 |
| Octet: d ln E / d ln I | 6.0e-4 | 1e-3 |

**What the runs show:**
- **Octet:** the block is rigid as a pin-jointed truss, and rigid joints add 0.04 % to its
  stiffness.
- **Second moment of area:** doubling it at fixed area leaves the octet unchanged and doubles the
  Kelvin lattice's stiffness. That is the meaning of "bending-dominated".
- **At equal density:** near ρ̄ = 0.0015 the octet is about 160 times stiffer, and the gap narrows as
  1/ρ̄, to about 40 times near ρ̄ = 0.006. At equal strut radius it is about 640 times, but the octet
  is then twice as dense.
- **Kelvin:** as a truss it has 157 to 1021 mechanisms, and the solver refuses it.

`reference.py` gives the infinite lattices' closed forms. Each has 24 struts per cubic cell, with
lengths √2/2 and √2/4. The octet's E/(Eₛρ̄) is 1/9, and the exponents are 1 and 2.

## Limits

- **The paper:** we could not read its full text, so no number of the paper is reproduced. The
  bending-dominated comparison lattice here (Kelvin) is our choice.
- **What is modelled:** linear elastic stiffness of finite blocks. Strength, buckling,
  manufacturing and the paper's materials are not modelled.
- **Relative density:** it counts strut volume without node overlap.
