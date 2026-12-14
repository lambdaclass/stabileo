### Added
#### PRO: every slab and wall a plate, and the concrete building examples (2026-12-09)

Every slab and wall in PRO is now a plate: it is selected whole, carries a name (L1, L2… for slabs, M1, M2… for walls) and the levels it spans, and is meshed again from its own card. Columns, beams and braces are read off the model as it changes, so the "Recognise" buttons are gone. The example gallery opens with the reinforced concrete buildings (a two-storey house, a four-storey frame, concrete floors on steel columns, a building with a lift core and one between party walls) and the steel building with slabs, each loaded by the load generator.

With it, the wind generators for EN 1991-1-4 (and its UK annex), ASCE 7-22 and TS 498 can be chosen in any project, and UK concrete beams take the National Annex limit on the neutral axis depth (xu/d ≤ 0.6 up to C50/60, K' = 0.207 instead of 0.167): a saved UK project is asked to check its beams again.
