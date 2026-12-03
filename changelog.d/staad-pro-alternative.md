### Added
#### A STAAD.Pro alternative page, checked on STAAD.Pro's own samples (2026-12-03)

A new page at /staad-pro-alternative, in nine languages, compares Stabileo with STAAD.Pro on the
sample models that come with it, rebuilt one to one as the validation models. It gives, per sample,
how many reactions, displacements and member forces were compared and how many agree within 0.5 %
on forces and 1 % on displacements, names the cause of every other row, and says which samples are
left out (the two shell samples, whose meshes Stabileo does not publish results for yet, known
issue #798). Each compared sample opens in PRO from its link: `/app/pro?example=validation-06` and
the like now load a validation model. The footer links the page next to the SAP2000 and ETABS
alternatives.
