### Fixed

#### The independent load case notice skips models that cannot be solved

A saved model with load cases and no combination gets the "Inspect individual load cases" re-check notice only when it has a member, shell, connector or spring. Supports and loads alone have no case reactions to re-check. (#2491)
