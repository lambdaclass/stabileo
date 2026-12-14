### Fixed

#### Slender members keep the rotary inertia warning beside a deep one

In modal, harmonic and time-history analysis, a model with one deep member no longer loses the NL-DYNAMIC-MODES warning for its slender frames and curved beams. The deep members are still listed under NL-DYNAMIC-GAPS, and a model whose members are all deep carries only that warning.
