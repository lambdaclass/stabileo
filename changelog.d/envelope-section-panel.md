### Fixed

#### No single-state readout from an envelope

In envelope view the section-analysis panel no longer computes stresses from the envelope's largest end forces, which come from different combinations; it asks for a case or a combination instead. The colour-map hover reads the Min and Max of M, V and N from the envelope's combinations, and shows the stress maps as not available.

The CIRSOC flexure check no longer takes its demand from a member in envelope view; it asks for a case or a combination.

The stress colour maps paint nothing in envelope view, in 2D and 3D, and say to choose a case or a combination. The element panel no longer computes stresses from an envelope, and says that its end forces in envelope view are each end's own largest absolute value.
