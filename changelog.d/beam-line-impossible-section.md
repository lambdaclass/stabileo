### Fixed

#### A beam line on a section too small for its moment fails instead of crashing the sheets (2026-12-01)

RC sheets: when a span of a beam line cannot carry its moment even doubly reinforced, the line proposed an endless count of compression bars and the whole set of sheets stopped with an error. The line now proposes from the needs it can meet and fails its envelope check as impossible, so the sheets build and offer a larger section.
