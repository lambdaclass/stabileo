### Fixed

#### The wall shear line prints one combination's demand and capacity (2026-11-30)

The wall sheets (CIRSOC 201, ACI 318, EN 1992 and TS 500) printed the largest Vu over all combinations against the smallest capacity, and named the combination with the worst ratio, so the three could come from different cases. The shear line and its steps now read Vu, the capacity, the ratio and the combination from the governing case. The base-moment equation now shows the Σ(V·dz) term the calculation includes.
