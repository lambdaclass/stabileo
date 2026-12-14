### Fixed

#### A wall row fails where its member check fails, and grows the bars that govern (2026-11-30)

The wall sheet re-judged each in-plane, out-of-plane and shear utilization with its own 1 + 1e-6 margin, so a moment the member check had just rejected could pass the row. It now takes each check's own verdict. A failing horizontal out-of-plane check also grew only the vertical bars. It now grows the horizontals.
