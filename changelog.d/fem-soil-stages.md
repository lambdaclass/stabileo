### Added
#### The ground as a continuum that yields, analysed in stages (2026-12-07)

`analyze_soil` takes a section through the ground: regions with their materials (elastic, Mohr-Coulomb, Drucker-Prager, or a yield stress alone for clay taken undrained), plates for walls and slabs, anchors and props, loads on lines and at points, lines moved as rigid pieces, water levels, and the stages the work goes through. Plane strain by default, axisymmetric when asked. `preview_soil` returns the mesh alone, for drawing the model before it is analysed.

A stage does not apply loads of its own. It states what is there (which regions, plates, anchors, loads and water level), and the difference between the forces on that and the stresses the ground already holds is applied step by step. Ground dug out leaves on the faces it bared the stresses it held; a fill brings its weight; a load no longer listed goes away. The first stage sets the stresses at rest, from the depth with a ratio K0 per material (1 − sin φ when none is given) or by loading the ground with its own weight when it is not level. A stage may start from any earlier one, so two ways on from the same state can be compared.

Water at rest below a level loads the skeleton of the ground and makes it heavier; a region may have a level of its own, and open water presses on the faces it wets. A material marked undrained takes changes of volume on its water as excess pressure, with the stiffness that follows from the Poisson's ratio given for the soil with its water; a later stage can let that pressure go, which gives the settlement long after loading without a time scale.

A safety stage divides the strength of the ground (cohesion, the tangent of the friction angle, the tensile strength) by a growing factor until no equilibrium is found. The last factor it held is the factor of safety of the stage it starts from, and the displacements it leaves show what slides.

An anchor is tensioned to a force in the stage that asks for it and works as a bar from that force on. A plate or an anchor placed in ground that has already moved starts with no force in it.

Results per stage: displacements, effective stresses, the pressure of the water and its excess, the shear mobilised over the shear available, plastic strain and the points that are yielding, the forces along each plate, the force in each anchor, the force on each line moved, and the path of the points asked to be watched. A stage that cannot be carried through reports the fraction it reached, and the stages that start from it are not run.

Validated against closed forms and published values: stresses at rest in layered ground with a water level (to 10⁻⁵), the oedometric settlement of a loaded layer, of one whose water level is drawn down and the heave under a dig (to 10⁻⁵), the share of a load the water takes in undrained ground, Prandtl's (2 + π)·c under a strip (within 3.5 % with triangles of fifteen nodes; from above with six, 8 % then 4 % as the mesh is refined), a strip loaded beyond that pressure, which stops within 2 % of it, the factor of safety 1.38 of Griffiths and Lane's homogeneous slope (1.36) and 1.47 of their undrained clay slope (1.46), a plate as a cantilever and an anchor sharing a load with it by stiffness.

The mesh is of triangles of six or fifteen nodes over the regions as given, with sides along plates, loaded lines and every water level, finer at the ends of loaded strips and of plates. Its points are set on a lattice of the size asked, in a row beside every edge and in rings that grow away from each place asked to be finer, and triangulated once.

Newton's iterations use a line search by default in ground stages: without it a footing on sand with a small cohesion ran out of steps at half its load on one mesh and carried it all on the mirror image of that mesh.

The search for the factor of safety keeps one system for all its trials and factorizes the elastic stiffness once. Ground whose flow is associated is tried with Newton first, a handful of iterations, and with the elastic stiffness when the step is already small; ground whose flow is not associated goes straight to the elastic stiffness, since its tangent is unsymmetric, costs ten times as much to factorize and seldom carries a change of strength. The step grows with the factor reached. A footing on sand with a factor of safety of 3.1 went from 42 s to 9 s with the same answer.

`Control.elasticWhenSingular` lets the solver go on with the elastic stiffness for an iteration whose tangent is singular: soil at its apex beside a bared face has no tangent stiffness and is no mechanism. Ground stages turn it on; elsewhere a singular tangent is still reported with where it is.
