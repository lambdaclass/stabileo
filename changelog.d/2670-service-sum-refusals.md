### Fixed

#### A service sum the engine refuses is a named refusal, not a crash (2026-12-02)

When the engine refused to add up the service load cases (a case it withholds, distorted shell elements summed beyond their bound, cases listing different shells), the reinforcement sheets and the Deflections table stopped with an error. They now refuse visibly instead: each beam and slab of the sheets has no service state and its deflection step names the load cases and the engine's reason, or the load case that has no result of its own; the Deflections table shows the refused gravity sum and its reason and lists no deflections. The EN 1992 slab crack check refuses where the dead and live element fields do not list the same elements, instead of reading a missing one as zero.
