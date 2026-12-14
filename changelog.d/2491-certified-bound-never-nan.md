### Fixed
#### A vanishing certified bound no longer reads "± NaN" (2026-11-30)

A certified bound smaller than 1e-290, such as the moment bound on a truss member, was printed as
"exact value within ± NaN" in the diagram tooltip. It now prints a value no smaller than the bound
(1.00e-290), still rounded the safe way. Every certificate figure (bounds, load factors, enclosures)
now prints ∞ or −∞ for a value too large to show, never NaN or Infinity.
