### Fixed

#### Column ties at faces and zone boundaries (2026-11-29)

Column tie placement distributes the available length inside each governing zone and keeps ties within half a spacing of its faces. Equally spaced confinement and ordinary zones retain their own clause and extent. The existing 2000-tie limit now refuses the whole layout on overflow.
