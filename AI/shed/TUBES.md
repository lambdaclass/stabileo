# Which shed layouts survive an axial member check?

**All five lightest zero-lift layouts fail the new axial screen.** The original stress and movement limits allow a slender compression member to govern without exceeding either limit. With larger webs the layout with crossed end panels is still lightest. The conclusion depends on the assumed restraints.

## Reproduce the comparison

From the repository root with NumPy and Cargo installed, run

```sh
OPENBLAS_NUM_THREADS=1 AI/.venv/bin/python AI/pipeline.py shed-tubes
OPENBLAS_NUM_THREADS=1 AI/.venv/bin/python AI/shed/test_tubes.py --live
```

The pipeline checks all three briefs against the [saved results](../reference/shed-tubes.json). Detailed reports go to `AI/runs/shed/tubes-{0,0.75,1.5}.json`. For one custom lift run `AI/.venv/bin/python AI/shed/tubes.py --lift 0.5`. A family with no qualifying design has a null best entry.

The [Python search](tubes.py) tests all 243 [mirrored web layouts](README.md#five-web-families) with 512 combinations of eight circular hollow sections across the top chord, bottom chord and webs. Every lift has 124,416 candidates. Every candidate carries its own weight plus either the original gravity pattern or the asymmetric uplift pattern. The catalogue consists of synthetic outside diameters and wall thicknesses in mm. It does not establish availability.

| Central lift | Linear filters only | Add axial checks | Double bottom chord lateral buckling length, then reselect |
|---|---:|---:|---:|
| 0 m | XDDDD · 1,737.65 kg | XDDDD · 2,129.44 kg | XDDDD · 2,386.24 kg |
| 0.75 m | XXUDD · 1,781.37 kg | XDDDD · 2,082.03 kg | XDDDD · 2,340.41 kg |
| 1.50 m | XXUXD · 2,355.44 kg | XDUDD · 2,567.13 kg | XDUDD · 2,567.13 kg |

Across the three lifts, 14 of the 15 linear family winners fail the additional axial checks. The only survivor is XDUDD at 1.5 m. The 120 finalist and challenge load cases include 5,360 member sensitivity comparisons. The largest absolute gradient error was below 10⁻⁹ mm/kg.

The table uses one tube catalogue throughout. The earlier 1,526.84 kg result used independent areas with no section shapes. Comparing that number directly with the last column would mix a catalogue change with the effect of two additional requirements.

## Inspect the rejected design

At zero lift, 23,741 designs meet the 160 MPa and 45 mm filters. Of those, 16,416 also pass the axial screen. With the longer assumed buckling length, 14,328 remain.

1. In the zero-lift report open `evidence["outer/linear"].cases[0].checks[41]`. Member 42 from joint 1 to 13 carries 106.15 kN compression under gravity. Its calculated buckling resistance is only 40.06 kN. The ratio is 2.65 even though peak stress anywhere is 122.26 MPa and peak movement is 38.02 mm.
2. Compare `outer/axial`. The winning web tube changes from 76.1 × 4 mm to 114.3 × 4 mm. Both chords stay at 139.7 × 5 mm. The maximum axial demand divided by resistance drops to 0.879.
3. Open `outer/fixed_under_longer_bottom`. The same design and loads give identical planar responses. Doubling only the bottom chord's assumed lateral buckling length puts member 14 at 1.130 under uplift. This is a sensitivity test on the check input. The planar model has no physical lateral bracing system.
4. In `outer/longer_bottom`, reselecting changes the bottom chord to 168.3 × 6.3 mm. The additional mass is 256.80 kg. The report excludes the mass and cost of any physical restraint system.

Holding the axial winners fixed while changing the length invalidates all five families at the first two lifts and none at 1.5 m. The same planar outputs can therefore accompany different member decisions. Preserve restraint assumptions alongside geometry and loads in future datasets.

## Verification and limits

- The [Rust experiment](examples/tubes.rs) reconstructs each web, rebuilds both load cases and calls the [engine's EC3 member checker](../../engine/src/postprocess/ec3_check.rs). Positive axial force denotes tension. Forces enter the checker in N and are reported in kN. Each member record contains its end joints, tube, effective lengths, force, resistances, utilization ratios, axial decision and signed roof-centre displacement derivative. The detailed request, reactions, residuals and warnings remain available for replay.
- These study inputs use E = 200 GPa, yield and ultimate stresses of 235 and 360 MPa, gross area equal to net area, section class 1, curve c on both axes and partial factors of 1, 1 and 1.25. The experiment assumes unperforated tubes, bilateral supports and joint-to-joint buckling lengths except for the stated bottom chord perturbation. Crossing diagonals share no joint. These are fixed assumptions for a numerical comparison.
- The independent calculation uses annular geometry, an elastic critical load and the curve c reduction. At dimensionless slenderness one the hand control has a reduction factor of 0.539939. An additional [engine regression](../../engine/tests/ec3_jrc_examples.rs) covers a separate column case from the [JRC worked examples](https://publications.jrc.ec.europa.eu/repository/handle/JRC96658). See also the [roof truss design guidance](https://steelconstruction.info/upload/Wiki-Files/c/c4/SN027a.pdf) for the distinction between in-plane and out-of-plane restraints.
- For every selected design and fixed-design challenge, require the same member decisions, axial forces and compression resistances within 10⁻⁷ kN, vertical displacements within 10⁻⁹ m and ratios within 10⁻⁸. Rust checks its adjoint derivatives against central differences at a relative area change of 10⁻⁴, including self-weight. The tolerance is 2 × 10⁻⁷ mm/kg plus 2 × 10⁻⁶ times the absolute derivative. These derivatives concern continuous area and roof-centre displacement. A catalogue change needs a fresh solve.
- **All reports set `eligible_for_design` to false.** The linear solver warns about unbounded second-order effects. Global stability, verified restraints, connections, support capacity, applicable combinations and project serviceability limits remain unevaluated. Nothing here establishes code compliance.
