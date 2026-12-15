### Fixed

#### A plate mesh put in behind the progress card stays consistent while it runs (2026-12-01)

The plates meshed so far get their area loads back after every slice, a solve started while the mesh goes in waits for it to finish, a plan made before an edit is no longer applied after it, and an undo during the run reports every plate of it as interrupted.
