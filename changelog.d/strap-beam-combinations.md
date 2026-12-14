### Fixed

#### A strap over a modelled beam keeps the beam's own combinations and axial force (2026-11-30)

When a footing's strap runs along a beam of the model, the reinforcement sheets rebuilt the beam's combinations from the footings' combinations only: a combination that loads the beam but not the footings was dropped from the per-combination checks, and the beam's axial force was read as zero in every combination. Both are now kept, with the strap's forces added to the combinations the footings share.
