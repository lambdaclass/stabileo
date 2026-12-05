### Fixed

#### The seismic capacity shear of a beam includes the snow (2026-12-01)

Seismic design and RC sheets: the gravity shear Vg a beam's capacity shear Ve adds was 1,20 D + L and left out the snow. INPRES-CIRSOC 103 Parte II §2.2.8.1 takes the factored gravity load of the seismic combination, 1,20 D + f1 L + f2 S (§1.3.1), so a snow case now enters Vg with f2 = 0,20, or the larger snow factor of the project's seismic combinations. In the RC sheets, a beam whose snow cases are not solved fails the Ve check.
