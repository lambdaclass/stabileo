# Burland, Jamiolkowski and Viggiani (2003): the Leaning Tower of Pisa — first version

Route: `/research/case-studies/burland-2003`. Catalogue area: `case-studies`. Research, not a design
tool. The production 2D P-delta (`solve_pdelta_2d`) and linear buckling (`solve_buckling_2d`)
solvers, no research solver and no change to the engine.

Source: J. B. Burland, M. B. Jamiolkowski, C. Viggiani (2003), "The stabilisation of the Leaning
Tower of Pisa", Soils and Foundations 43(5):63–80, doi:10.3208/sandf.43.5_63 (free on J-STAGE,
read in full from the scanned paper). Every number used here is transcribed by hand, with its page
or figure, in `reference-results/paper-data.json`.

## The case

The tower weighs 141.8 MN, is nearly 60 m high and stands on an annular foundation 19.6 m in
diameter over soft, highly compressible clay; it has settled about 3 m. In 1990 the foundation
leaned about 5.5° to the south and the lean grew by about six seconds of arc a year. The paper
explains the lean as *leaning instability*: an inverted pendulum of height h (the centre of
gravity, 22.6 m) carrying W on a foundation of rotational stiffness k_alpha is in neutral
equilibrium when k_alpha = W h, and the factor of safety is FS = k_alpha / (W h) (p. 67, Fig. 13).
It evaluates FS = 0.36 for Winkler springs (k = 0.157 MN/m³, from the 3 m settlement) and 1.12 for
an elastic half space (E/(1 − ν²) = 2.85 MN/m²), and FS = 59 from the stiffness measured while lead
ingots loaded the north side in 1993–94 (k_alpha = 6.96 MN × 6.3 m / 48″ = 188,423 MN m). The
stabilisation by underexcavation (1999–2001) reduced the tilt by half a degree.

## The model (`model.py` → `engine/tests/benchmarks/burland_2003.json`)

A 2D frame, x towards the south (the lean), z up from the foundation; kN, m, rad.

- **Pole**: nodes at 10, 20, …, 60 m along an axis leaning θ0 from the vertical, plus a node at the
  centre of gravity h where the weight W acts. Above h the pole carries no load and only draws the
  tower.
- **Foundation**: a beam across the diameter, nodes at the two edges, the centre (the pole's base)
  and one per strip. The circular footprint is cut into ten strips of D/10; each strip's spring
  sits at the strip's radius of gyration `sqrt(∫ w x² / ∫ w)` (w the chord width) and carries
  `k · A_strip`, so the springs give exactly `k ∫ w = k π D²/4` vertically and
  `k ∫ w x² = k π D⁴/64` in rotation. For a chosen k_alpha the page and the test set
  `k = k_alpha / Σ A_i x_i²`.
- **Base**: pinned at the foundation's centre, so the springs carry only the overturning moment. In
  the paper's linear models settlement and rotation are uncoupled (p. 67), so this leaves the tilt
  unchanged. The settlement row of the comparison frees the base and lets the springs carry W.
- **Rigid members**: every member has `E I = 10⁴ · k_alpha · D` (I = 1 m⁴, A = 1 m²), scaled with the
  ground so the stiffness contrast and the conditioning stay the same for every foundation; the
  pole and foundation then rotate as rigid bodies, as in the paper's pendulum, and their
  flexibility moves the load factor by about 4e-5.
- **Underexcavation**: a lowering s of the ground's rest level under the outer north strip (the
  1.96 m nearest the north edge; the final extraction reached at most 2 m under the foundation).
  A spring whose base drops by s pushes up `k A s` less, applied as that force downwards at the
  strip's node.

P-delta (`maxIter` 50, `tolerance` 1e-8) gives the tilt `θ0 − ry(base)`; linear buckling of the
weight alone gives the critical load factor, which for a vertical pole is the paper's FS.

## The reference (`reference.py` → `reference-results/pendulum.json`)

The pendulum in closed form, standard-library Python, reading only `paper-data.json`: k_alpha for
the three foundations, `λ = k_alpha / (W h cos θ0)`, the tilt linearised as P-delta is,
`θ = θ0 + (W h sin θ0 + ΔM) / (k_alpha − W h cos θ0)`, the exact rigid-body tilt from
`k_alpha φ − ΔM = W h sin(θ0 + φ)` (Newton), and the moment of a lowering s of the outer north strip
integrated over the strip, `ΔM = −k s ∫ w |x| dx`. 36 cases: three foundations × (141.8, 135 and
93 MN at 22.6 m, 141.8 MN at 18 m) × θ0 = 0.25°, 0.5°, 1°. Cases with λ ≤ 1 carry no tilt.

## Checks (`engine/tests/benchmarks/burland_2003.rs` → `VALIDATION.json`)

| Check | Tolerance | Why |
|---|---|---|
| Rotational stiffness of the springs under a base moment vs k_alpha, three foundations | 1e-4 relative | the rigid members' flexibility; observed 5e-6 |
| Critical load factor vs `k_alpha / (W h cos θ0)`, 36 cases | 1e-4 relative | the rigid members' flexibility; observed 4.4e-5 |
| P-delta tilt vs the linearised closed form, every stable case | 1e-3 of the tilt the weight adds | the same flexibility amplified by up to 1/(1 − 1/λ) ≈ 10; observed 3.8e-4 |
| Change of tilt for a 50 mm lowering vs the closed form | 3e-3 relative | the strip's spring sits at its radius of gyration, the closed form integrates the strip (8.646 m vs centroid 8.631 m, 0.18 %); observed 2.1e-3 |
| P-delta stability verdict vs λ ≤ 1 | 0 mismatches | — |
| Vertical reactions vs applied load | 1e-9 relative | equilibrium |

## Comparison with the paper (`reference-results/published_comparison.json`)

| Row | Paper | Stabileo | Tolerance | Why |
|---|---|---|---|---|
| Settlement on Winkler springs, k = 0.157 MN/m³ | about 3 m | 2.9935 m | 0.0096 m | k printed to three digits (±0.0005/0.157 of 3 m) |
| FS, Winkler springs | 0.36 | 0.3549 | 0.0062 | half a unit of the printed digit (0.005) plus k's printed precision (0.0011) |
| FS, elastic half space | 1.12 | 1.1160 | 0.007 | 0.005 plus E/(1 − ν²) printed as 2.85 (0.002) |
| FS, stiffness under the counterweight | 59 | 58.79 | 0.5 | half a unit of the printed integer |

The paper's 0.36 sits at the edge of what its own inputs give (0.3549 rounds to 0.35); the
tolerance covers the rounding of k. The page draws these rows from the JSON and never retypes them.

## Replay (`results/stabileo_results.json`)

The elastic half space, θ0 = 0.5°, h = 22.6 m, the weight rising in 24 steps to 141.8 MN: tilt,
nodal displacements and each member's largest bending moment, rounded. At full weight λ = 1.11603
and the tilt is 4.81°, about 9.6 times the unloaded lean. The page's vitest solves the same steps
in WASM and matches the native replay to 1e-6.

## What the page shows that the paper does not compute

The tilt for a given unloaded lean θ0 and the change of tilt from a lowering s are model results,
not numbers from the paper. With the half space, a lowering of 48 mm under the outer north strip
turns the tower 0.5° north, the reduction the underexcavation achieved; with the counterweight's
stiffness the same reduction needs about 460 mm. The page says so and states that the real
response was nonlinear and history dependent.

## Limits

- Linear and static: no consolidation, creep or ratcheting, so no growth of the lean in time; the
  deduced history (p. 65) is drawn beside the model for comparison only. Before 1370 the centre of
  gravity was lower than 22.6 m.
- The real restoring moment is nonlinear and depends on the direction of movement (p. 68, Fig. 18);
  no single k_alpha fits both FS = 1.12 and FS = 59.
- No critical line: in the linear model any lowering north of the axis turns the tower north; the
  scale model tests placed the critical point about 5 m north of the axis (p. 72).
- P-delta is a small-rotation analysis; at 5° the exact rigid-body tilt is about 1 % smaller
  (`exactTiltDeg` in `pendulum.json`).
- A straight pole stands for the tower. The paper's 1990 overturning moment of about 327 MN m
  (e = 2.3 m, Fig. 1) belongs to the real, curved tower; the pole at 5.5° gives 307 MN m. FS does
  not depend on it.

## Run it

```
python3 -I research/case-studies/burland-2003/model.py
python3 -I research/case-studies/burland-2003/reference.py
BURLAND_2003_VALIDATION_OUT=$PWD/research/case-studies/burland-2003/VALIDATION.json \
  cargo test --release --manifest-path engine/Cargo.toml --test solver burland_2003 -- --nocapture
```
