# Regional shell pressure and independently supported decks

## Verify the loaded area before converting pressure to shell mass

A 4 m square loaded over its left half at 1 kN/m² carries 8 kN at x = 1 m. Moving the load to the right half gives the same weight at x = 3 m. Previous dynamic inputs assigned both cases the same uniform mass over the square, at x = 2 m. That can change modal participation and torsional response.

The mass source now refuses regional pressure when it cannot establish zero weight or uniform pressure over the whole shell. The diagnostic names the case and shell. Mesh the loaded area separately and assign the equivalent uniform pressure to its cells before rerunning analyses that use the mass source. A horizontal wall pressure contributes zero weight in a mass-only analysis. Analyses using the pressure as excitation also check its applied forces.

A region enclosing an entire shell with a nonzero projected area now uses whole-element quadrature and the independent whole-element corner checks. This includes non-affine quadrilaterals and nearly edge-on shells. Contact at the end of a projected wall trace carries zero load. A cut through a nearly edge-on shell and a loaded edge-on trace still require a projection that can be assembled. A genuinely partial pressure on a non-affine quadrilateral still requires remeshing.

### Checking zero vertical weight

For local and projected pressures, a zero vertical contribution requires a geometric check. A rounded cross product can lose the normal component that supplies vertical weight. The mass source checks the projection of the authored coordinates exactly before accepting zero. If whole-shell integration returns zero for a nonzero regional weight, the same blocking diagnostic applies.

## Retain gravity loads across fully fixed frame ties and remote bay openings

A frame between two foundations with all six degrees of freedom fixed at both ends permits independent deck loading. A free rotation at either end still couples the frame components for this check. On a horizontal bay with an opening, an independently supported pitched roof can also qualify when it clears the bay over their entire overlap. The opening may lie outside that overlap. Regenerate affected panel gravity loads and repeat the analysis.

Saved-project regeneration checks use the horizontal beam bays and their plan intersections with shell cells. Shell-only models, open frame chains and shells touching only the edge of a bay do not qualify for the independent-deck notices. The rafter-gap notice inspects all runs, including those following an uncertified attachment.
