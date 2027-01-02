### Added

#### Earthquake loads with members set off from their nodes (2027-01-02)

Static earthquake loads were refused as soon as one member on a level stood beside, above or below the line of its nodes, or had rigid ends. They are now generated: the member weighs where its axis is in plan, so the level turns by that weight times its distance, and it stays on the level of its nodes however high it sits over them. An axis outside the outline of the nodes widens the plan that accidental torsion is taken from. Models without offsets get the same loads as before.
