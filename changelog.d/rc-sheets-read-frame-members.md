### Fixed

#### The reinforcement sheets design a frame whose members nobody had read yet (2026-12-01)

With plates not yet unified, a frame's bars were never read as beams and columns unless someone ran the recognition in the Elements panel, so the sheets said the model had no physical members and offered nothing to design. The sheets now offer to design whenever the bars or shells can be read as members, and designing reads them first, as PRO does with plates unified.
