### Fixed

#### RC sheets read each load group's deflection at its own peak too (2026-12-01)

RC sheets: a beam's deflection checks were read only where the total load sags most, so a live load that deflects most elsewhere was read low. Each load group's own largest deflection is now read as well, and the worst reading governs.
