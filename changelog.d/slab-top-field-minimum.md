### Fixed

#### A slab's top-face moments inside a panel get at least the least steel (2026-11-30)

Top-face moments inside a panel were only checked where they exceeded the cracking moment, so a smaller factored negative moment could leave the top face bare, and a larger one was checked against strength steel alone. Every top-face moment inside a panel now needs the strength steel scaled to it and never less than the face's least steel.
