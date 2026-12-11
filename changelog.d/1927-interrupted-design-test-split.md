### Changed

#### Check interrupted family design runs without designing the whole frame first

The test that a stopped design run reports only the members it reached now runs its two stopped runs after designing one column and one beam, in separate cases. The check that both families design in full without a stop is its own case, so no single case runs three whole-frame design runs.
