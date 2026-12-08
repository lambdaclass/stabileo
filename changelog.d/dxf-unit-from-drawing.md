### Fixed
#### A DXF's unit read from the drawing, not only from its header (2026-12-01)

Most architectural drawings say millimetres in their header and are drawn in metres. The template
import already corrected that from the drawing's size, but a block or a title far from the plan
made the size misleading: three of twenty real drawings came in as centimetres, a building twenty
centimetres wide. The size is now that of the drawing's core, without what lies far from it, and a
unit is believed only if the drawing's lines read as a door or a wall in it, so a sheet of several
plans side by side comes in metres too.
