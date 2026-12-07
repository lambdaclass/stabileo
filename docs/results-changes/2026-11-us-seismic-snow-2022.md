# ASCE 7-22 snow in seismic weight

The US earthquake generator uses ASCE/SEI 7-22 §12.7.2(4). It includes 15% of the uniform design snow load, evaluated on the flat-roof basis, when the flat-roof snow pressure exceeds 45 psf. The previous integration build included 20% above 30 psf. On a 36 m² roof with a flat-roof pressure of 40 psf the corrected contribution is zero. At 50 psf it is 0.15 × 50 psf × 36 m², with pressure converted to kN/m². Regenerate earthquake loads and check base shear and dependent designs. Stored load plans retain their original derivations until regenerated.
