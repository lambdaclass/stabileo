### Added
#### Every plate takes a type in Specifications, and walls can be masonry that bears, fills or only weighs (2026-12-02)

Specifications › Surfaces had a slab system only for slabs and for flat plates of the plate tool.
Its card is now **Plate system**, and it shows every selected plate, however it was drawn, with
the types that suit how it lies:

- **Flat:** any slab type.
- **Inclined:** any slab type, or a stair or ramp. A stair's steps weigh γ·r/2 per m² of plan on
  the dead case, and both take their live load per m² of plan.
- **Upright:** concrete, load-bearing masonry, masonry infill, non-load-bearing partition or
  basement.
- **Building stairs and ramps:** shown with the same fields as in their list. Changing a stair to a
  ramp lays it out again.
- **Loose shells:** they become a slab or a wall when given a type, one for each set of shells
  that touch and lie alike. A slab made of shells takes its outline and holes from them.

The wall types change what the analysis gets, from the wall tool, the wall's fold, this card and
Stabileo AI alike:

- **Load-bearing masonry:** shells of their own material, with Em = 1200·f'm (INPRES-CIRSOC 103
  Parte III, Tablas 2.4 and 2.5) and the unit's weight (CIRSOC 101-1982, Tabla 1, unplastered).
  They are designed as confined, confined reinforced or reinforced masonry.
- **Infill:** it carries nothing. Its weight goes on the beam under it, and each frame bay it fills
  takes two equivalent diagonal struts (FEMA 356).
- **Partition:** its weight is a line load on the beam or slab under it, over its clear height and
  less its openings. On the ground floor it loads nothing.

A wall turned back to concrete or bearing masonry is meshed again on its line.
