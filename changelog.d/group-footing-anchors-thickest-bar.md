### Fixed

#### A strip or mat footing checks the hooked anchorage of its thickest bar (2026-11-30)

The anchorage past the outer columns was read for the bottom mesh's diameter alone, so a thicker top mesh or an added bar laid over a column line passed without its own, longer, hook length. The check now reads the thickest bar of every layer the footing carries.
