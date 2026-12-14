### Fixed
#### Plastic collapse opens from Advanced on every 2D model the engine certifies (2026-11-30)

The Advanced panel, its step links and the plastic step-by-step methods now ask the same
engine check before showing a collapse factor. A model whose collapse factor the exact
certificate confirms runs as before from the steps catalog; one the engine refuses or cannot
confirm shows the withheld note (#758) everywhere, instead of the panel withholding every
2D model while the steps catalog offered some.
