### Fixed

#### A beam whose support face sits within a tenth of a millimetre of its end no longer stops the sheets (2026-12-01)

The stations along a beam span were rounded to 0.1 mm, so a support face a few microns inside the end of a span such as 5.12346 m was read at 5.1235 m, past the span, and producing the sheets failed. Stations now keep their exact positions; rounding only merges stations that coincide.
