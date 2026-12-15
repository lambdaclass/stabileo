### Fixed
#### A clicked or hovered value always belongs to the diagram on screen (2026-11-30)

Clicking or hovering a member in 2D or 3D reads the diagram that is drawn, over the results that
are drawn. A value clicked under one diagram is no longer shown under another, and while the
viewport keeps the previous picture during a live re-solve, clicks and hovers read nothing instead
of mixing that picture with the store.
