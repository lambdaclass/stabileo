### Fixed

#### The steel sheet reads second order from the combinations it checks (2026-12-16)

With every combination solved by P-Delta, the steel sheet held each member in compression on CIRSOC 301 C.1 because the linear base result flagged its moments as first-order. It now reads that flag only from the results it checks. A cold-formed member is read as second-order only when its combinations come from P-Delta: a first-order analysis no longer passes the CIRSOC 303 interaction.
