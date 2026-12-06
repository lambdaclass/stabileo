# Wall resultants at the base edge

Rerun floor and sheet wall design for tapered walls and walls meshed with triangles. Previously a cell touching the cut at just one node could contribute its full projected width. The axial resultant could also use a lever arm shifted by the wall head. The same error affected shear, the sheet's plan dimensions and the global forces passed to pier design.

For the regression wall the base is 3 m wide, the head is 4 m wide and the thickness is 0.2 m. Uniform compression of 1000 kN/m² acts over 0.6 m² at the base. The correct resultant is 600 kN at mid-base. The former floor design reported 800 kN. Rectangular single cells retain the same width and lever arm.
