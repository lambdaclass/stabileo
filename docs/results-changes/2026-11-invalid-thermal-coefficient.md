# Check the units of out-of-range thermal expansion coefficients

Thermal loads on members and shells require a finite material coefficient with |α| < 0.001 /°C. The workbook and project solve now give the same refusal in SI units. The structural input check also refuses an explicit out-of-range coefficient on a mechanical-only model. An existing project with a finite out-of-range coefficient can be opened to correct the value. Correct the material and recalculate any affected result. A coefficient of zero and negative coefficients inside the interval remain valid.

In a replay of a saved 4 m bar heated by 20 °C, the earlier project adapter substituted the concrete family coefficient for an explicit −0.001 /°C. Both the plane and spatial solve returned +0.0008 m of free extension with informational diagnostics. The corrected adapter refuses the load before dispatch. Positive coefficients at the same limit already triggered the member engine’s unit check.

Direct native and WASM shell solves and prepared load sessions now enforce the same limits. Earlier versions could return displacements from a triangular, four-node, nine-node or curved shell with an out-of-range coefficient. Re-run affected shell analyses after correcting the input.

Explore also applies the spatial section multiplier to both bending inertias. Re-run any spatial Explore comparison made with the former I control. For a session multiplier of two the former control doubled only Iy. The revised control doubles Iy and Iz and keeps the torsion constant J fixed.
