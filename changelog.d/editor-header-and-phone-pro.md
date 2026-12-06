### Changed
#### One tab dropdown at every width, a PRO ribbon led by the pointer and the stages, phone bars that carry File, the pointer and the view, a deeper command search, and curated galleries (2026-12-05)

The tabs are one dropdown in the header on a desktop too, and every tab in it carries its mode
(`2D`, `3D`, `PRO`, or `3D → 2D` for a view). PRO's save status left the header; autosave
failures still raise their toast.

PRO's desktop ribbon has no tab row: Move and Selection sit where Basic has them, then View, then
the stages (Model, Analyse, Design) stacked with their glyphs, then the stage's groups, with More
tools at the end of Automate. The ribbon never scrolls sideways: it tightens its cells, drops the
names, then shows the stages as glyphs until it fits.

On a phone, Basic's and PRO's bars are drawn alike: a File menu (new, open, examples, tutorials,
save, project), undo and redo, one pointer button that switches between moving the view and
selecting (Basic's offers moving nodes from its caret), and the view control at the right end.
Neither floats over the model any more, and the 2D/3D button left Basic's bar because the mode
selector above switches it. PRO's bar opens the sheet on Model, Analyse or Design the way Basic's
ribbon opens its panel. While a stage's commands are up they are the whole sheet, under a
one-line head that reads as a control. A new project closes the sheet so its start card is not
left underneath it.

The command search also looks inside the panels: "stair", "waffle" or "second order" lead to the
panel that holds them, with the text that matched. Its index is built when the search opens and
dropped when it closes.

An analysis notice is one line that opens on More and closes with ×; the results panel no longer
repeats it in full, and it stays listed under Diagnostics. A notice that withholds results
cannot be closed.

The galleries are curated: fifteen plane examples ending on the three-storey building, PRO's
simple shed in Basic 3D in place of the industrial building, and in PRO the CAD drawings, the
long spans, the setback tower, the plane frame, the steel building with slabs and the older
concrete buildings left out of the list while staying loadable by id. With unified plates, PRO
opens on the generated concrete buildings, now with previews that draw their slabs and walls, and
its start card offers the party-wall building, the storehouse and La Bombonera.
