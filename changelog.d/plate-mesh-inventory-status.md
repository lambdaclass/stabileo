### Fixed

#### A plate whose mesh lost a cell is no longer reported current (2026-12-01)

Physical plates: a plate whose mesh lost a shell is marked invalid everywhere its mesh state is read (RC sheets, IFC export, diagnostics, live calculation), as the analysis already refused it.
