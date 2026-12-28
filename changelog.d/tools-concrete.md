### Added
#### Reinforced concrete beam and column in the public tools (2026-12-28)

- **Beam:** span, supports and loads, or the moment and shear of one section. Its section, span and
  point load are dragged, and the bars, the stirrups, the moment against what the bars resist, the
  sag and every check follow. The reader may choose the bars and see what fails.
- **Column:** the force is a point dragged over the interaction diagram, with the moment that
  slenderness adds drawn beside it.
- **Seven codes:** CIRSOC 201-2025, ACI 318-19, Eurocode 2, its UK annex, TS 500, IS 456 and
  NBR 6118, starting with the one of the reader's country. The design is the one of the PRO sheets.
- **What it costs:** concrete, formwork and steel as one figure for every depth. The verdict offers
  the cheapest depth that holds, and a score says how near the section is to it.
- **In the editor:** the member opens with its cases and combinations.

The column replaces the earlier `/tools/rc-column`, which designed by one code from fixed bars.

### Changed
#### Faster search for beam bars in the sheets (2026-12-28)

A beam too shallow for its loads made the search lay out about thirty sets of bars that could not
fit in two rows, and check every section after one had failed. Both stop earlier, with the same bars
as a result: such a beam takes 5 to 30 ms instead of 50 to 100 ms.
