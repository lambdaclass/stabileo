# Recalculate all loads when a spatial batch omitted a requested case

A spatial static solve with load combinations could label the sum of the returned cases as “All loads” when the batch omitted a requested case. Reports could also identify that partial sum as case superposition. Recalculate the model and regenerate reports made from that selection. The application now checks every nonzero factor in the physical load state and uses a direct solve if an input is missing or refused.

In the regression portal, the dead load is vertical and the wind case applies horizontal forces of 10 and 7 kN in the same direction. Horizontal equilibrium requires a total horizontal support reaction of −17 kN. A batch returning only the dead load gave zero horizontal reaction to numerical precision. The direct solve recovers −17 kN.
