# Timoshenko (1921): shear and rotary inertia in beam vibration — first version

Route: `/research/benchmarks/timoshenko-1921`.
Research, not a design tool. Engine benchmarks track: the production 2D frame element and modal
solver, no research solver and no change to the engine.

Citation from Crossref: S. P. Timoshenko (1921), "On the correction for shear of the differential
equation for transverse vibrations of prismatic bars", Philosophical Magazine 41(245),
doi:10.1080/14786442108636264. Crossref has no abstract, so the catalogue has no summary.

## The case

A simply supported steel beam of rectangular section: L = 2 m, width 0.1 m, depth L/(L/h) with
L/h = 4, 8, 16 and 32, E = 210 000 MPa, ν = 0.3, ρ = 7850 kg/m³, shear coefficient κ = 5/6 for the
rectangle. The engine-owned definition is `engine/tests/benchmarks/timoshenko_1921.json`; the
native test and the page build the same mesh from it.

The production frame element carries shear deformation through φ = 12EI/(κGAL²) (`asY = κA`). Its
consistent mass has no rotary inertia, so the rotary inertia ρI is added as nodal rotary mass,
ρIℓ per interior node and half of that at the ends. Axial modes are left in the model; the test and
the page keep the flexural ones (more transverse than axial motion).

## The reference

`reference.py` computes, for each mode n with k = nπ/L, the closed-form frequencies of the
equation Timoshenko derived, EI k⁴ − ρAω² − ρI(1 + E/κG)k²ω² + (ρ²I/κG)ω⁴ = 0 (lower root), and its
three limits: Euler–Bernoulli, shear only and rotary inertia only. The values are in
`reference-results/closed-form.json` and in the shared case.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/timoshenko_1921.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Timoshenko, modes 1–5, L/h 4–32, 80 elements: largest relative error | 5.9e-4 | 1e-3 |
| Euler–Bernoulli limit, 40 elements | 1.6e-5 | 1e-4 |
| Shear only, 80 elements | 7.1e-4 | 1e-3 |
| Rotary inertia only, 80 elements | 5.1e-4 | 1e-3 |
| Convergence order 40 → 80 elements, mode 1 and mode 5 (|order − 2|) | 0.001, 0.009 | 0.1 |
| Shear correction over rotary-inertia correction, mode 1, L/h 32: engine against closed form | 7.7e-5 | 1e-2 |

The error falls as h² (40 → 80 elements divides it by 4), so the tolerances bound the
discretization error of an 80-element mesh with margin; at 40 elements, the page's default, the
largest error is 2.4e-3 (mode 5 of the deepest beam). The last check is the point Timoshenko made:
for a slender beam the drop in frequency from shear is E/(κG) ≈ 3.1 times the drop from rotary
inertia, and the engine reproduces the ratio (3.1158 against 3.1160).

## Limits

The paper was not available to us; nothing here is transcribed from it, and the comparison is
with the closed form of the equation it introduced, not with its tables. κ = 5/6 is the usual value
for a rectangle; other choices change the reference and the model together. The editor export is
the beam with its density; the editor's own modal analysis has no rotary inertia.
