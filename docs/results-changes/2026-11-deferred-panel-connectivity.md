# Deferred slab geometry and connections

A mesh simplified to a single four-node panel could fill a deleted cell or disconnect an intermediate node carrying a force, restraint or frame connection. Rebuilding the slab around a column footprint takes the same path. A 4 m square slab with a 1 m² cell removed and a uniform 5 kN/m² pressure could regain that cell and increase its total load from 75 to 80 kN.

Compare models edited by either operation with the model saved before simplification. Verify the occupied slab area, pressure resultant, supports and the connection of concentrated loads. Restore any lost geometry or load paths before rerunning the analysis. The replacement now requires a matching cell boundary and compatible connections. The material law and shell formulation are unchanged.
