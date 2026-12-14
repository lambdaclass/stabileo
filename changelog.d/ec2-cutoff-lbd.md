### Fixed

#### EC2 beam bars are no longer cut short of their anchorage (2026-12-01)

Under EN 1992-1-1 and BS EN 1992-1-1 a curtailed beam bar must run its design anchorage length lbd past the point where the shifted moment envelope no longer needs it (9.2.1.3(3)). The continuous-beam layout stopped such bars only max(d, 12 Ø) past that point and called every cut legal. A cut now stands only where the bar runs lbd past its last needed point; otherwise the bar runs on to the support or through the span.
