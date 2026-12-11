# Chapelle and Bathe (1998): how a thin shell carries load — first version

Route: `/research/benchmarks/chapelle-1998`.
Research, not a design tool. Engine benchmarks track: Stabileo's production curved shell
(`element::curved_shell`) and flat MITC4 (`element::quad`) through the production 3D linear solver,
with no research solver and no change to the engine.

Citation from Crossref: D. Chapelle and K.-J. Bathe (1998), "Fundamental considerations for the
finite element analysis of shell structures", Computers & Structures 66(1), 19–36,
doi:10.1016/S0045-7949(97)00078-3.

## What is checked

Chapelle and Bathe classify shells by how they carry load as they get thin. If the geometry and
supports allow inextensional displacements, the shell bends (bending-dominated): its displacement
grows as t^-3, like a plate. If they forbid them, it stretches (membrane-dominated): it grows as
t^-1. An element fit for both must reproduce each exponent without locking. The case
(`engine/tests/benchmarks/chapelle_1998.json`) is their classic cylinder: radius 1, length 2,
E = 200 GPa, ν = 1/3, under the pressure cos(2θ), modelled on an octant. With **free ends** it
bends; with **clamped ends** bending is inhibited. Both elements are solved at t = 0.01, 0.001 and
0.0001, on 16 × 16 and 32 × 32 meshes. `reference.py` records the exponents and the inextensional
ring estimate of the free-end displacement, p R⁴ / (9 D) in plane strain.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/chapelle_1998.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Free ends, 32 × 32, both elements: largest \|ρ − 3\| | 4.1e-3 | 1e-2 |
| Clamped ends, 32 × 32, both elements: largest \|ρ − 1\| | 7.5e-3 | 1e-2 |
| Free ends, coarse 16 × 16: change of t³ w over three decades | 1.1e-2 | 2e-2 |
| Free ends, 32 × 32, t ≤ 0.001: against the inextensional ring p R⁴ / (9 D) | 1.9e-3 | 5e-3 |
| 32 × 32, both cases: largest difference between the two elements | 1.3e-3 | 1e-2 |

A locking element would show a bending exponent well below 3: as t falls, shear or membrane stiffness
it should not have would take over. Both production elements keep it within 0.005 of 3, and their
scaled displacement t³ w moves by about 1 % over a thousandfold change of thickness on a coarse mesh.

## Limits

We did not have the paper's figures. The paper measures energies in a mathematical norm; the page
uses the displacement at one point, which scales with the same exponent.

At t = 0.0001 the stiffness matrix is ill-conditioned enough that the displacements agree to about
seven digits from one machine to another, and the checks built from their differences to about
three. VALIDATION.json is the research CI's run, which that CI reproduces exactly; on another
platform the verdicts are the same and the last digits move.
