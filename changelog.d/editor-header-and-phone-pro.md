### Changed
#### One tab dropdown at every width, a PRO ribbon led by the pointer and the stages, phone bars that carry File, the pointer and the view, a deeper command search, and curated galleries (2026-12-05)

The tabs are one dropdown in the header on a desktop too, and every tab in it carries its mode
(`2D`, `3D`, `PRO`, or `3D → 2D` for a view). PRO's save status left the header; autosave
failures still raise their toast.

PRO's desktop ribbon has no tab row: Move and Selection sit where Basic has them, then View, then
the stages (Model, Analyse, Design) stacked with their glyphs, then the stage's groups, with More
tools at the end of Automate. At a given width Move, Selection, View and the stages stay put from
stage to stage, and only the commands to their right give up room (tighter cells, names on two
lines, icons alone); the ribbon never scrolls sideways. Model ends with Solve, which solves and
lands on Analyse. Meshing the plates before the analysis moved from beside Solve into Settings,
under Solve.

Node ids start off. The Nodes, Members and Shells panels in PRO, and the node and member tools in
Basic, carry an IDs check bound to the same setting as View or Settings. The members panel starts
at its top, with the link to a member's specifications in its count row. The note on what a
selection took on the equal storeys sits at the bottom right of the model.

On a phone, Basic's and PRO's bars are drawn alike: a File menu (new, open, examples, tutorials,
save, project), undo and redo, one pointer button that switches between moving the view and
selecting (Basic 2D's offers moving nodes from its caret), and the view control at the right end.
Neither floats over the model any more, and the 2D/3D button left Basic's bar because the mode
selector above switches it. PRO's bar opens the sheet on Model, Analyse or Design the way Basic's
ribbon opens its panel. While a stage's commands are up they are the whole sheet. Inside a
command the head reads "‹ Model" as the way back, beside the command's name; over the commands it
offers the way back to the command. What a tap selects is chosen from the pointer's caret, which
also arms selecting; the sheet's head carries no chips. The three bars (2D, 3D and PRO) share nine
equal slots, so File, undo, redo, the pointer and the view stand at the same place in every mode,
with the carets in a corner of their slot. On a phone the gear opens Settings in the sheet, with
the stage's commands folded away.

Selecting starts on All, so a first click takes whatever lies under it; from All, a kind pressed
narrows the selection to that kind. Moving nodes is offered only in the plane view: Basic 3D's
Move panel, its options bar and the phone's pointer menu no longer list it, and a remembered
choice falls back to moving the view. A new project closes the sheet so its start card is not
left underneath it.

The command search also looks inside the panels: "stair", "waffle" or "second order" lead to the
panel that holds them, with the text that matched. Its index is built when the search opens and
dropped when it closes.

An analysis notice is one line that opens on More and closes with ×, and it stays listed under
Diagnostics. The results table keeps a permitted result's known-issue warning in full beside it,
as on main. A notice that withholds results cannot be closed.

The galleries are curated: fifteen plane examples ending on the three-storey building, PRO's
simple shed in Basic 3D in place of the industrial building, and in PRO the CAD drawings, the
long spans, the setback tower, the plane frame, the steel building with slabs and the older
concrete buildings left out of the list while staying loadable by id. With unified plates, PRO
opens on the generated concrete buildings, now with previews that draw their slabs and walls, and
its start card offers the party-wall building, the storehouse and La Bombonera.
