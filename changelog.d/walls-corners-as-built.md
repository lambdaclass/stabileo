### Fixed
#### Walls meet at their corners in the model and in the views, and slabs no longer flicker through them (2026-12-02)

- **Model:** a wall drawn by its outline, captured from the template or drawn along a face ended
  on the face of the wall it met, off that wall's plane. The two did not share the corner's nodes.
  Now an end that lies within another wall's thickness goes onto that wall's axis. A wall whose end
  lies within the new one's thickness is cut or carried to the new axis. The wall met in its middle,
  a T, is meshed again so the corner is one line of nodes. A lift core's U drawn by its three
  rectangles solves as one section.
- **Template:** a click between a wall's two faces, with no closed outline around it, captures
  the wall as the band between them, as beams already did.
- **Sections view:** walls are drawn as they are cast. Each wall is as thick as it is, its ends
  reach the far face of the wall it turns into, and it is net of the columns and beams in it. The
  slabs stop at the walls' faces. The coplanar faces that made a slab and the wall under it
  flicker are gone, and so are the hollow outer corner and the doubled inner one. The quantities
  measure walls the same way.
