### Fixed

#### The IFC export no longer says a member satisfies when its reinforcement sheet fails (2026-12-01)

A beam or column whose own design check passed kept "satisfies" as its design state in the IFC file even when its reinforcement sheet failed or was not fully verified. The exported state now fails, or is not fully verified, when either the member's check or its sheet does.
