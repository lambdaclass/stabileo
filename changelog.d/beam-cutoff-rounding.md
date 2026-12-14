### Fixed

#### A beam bar cut exactly at its required extension is no longer refused at one end (2026-11-30)

The reinforcement sheets check that a bar stopped in a beam runs at least max(d, 12 db) past the section that no longer needs it. A bar placed exactly at that distance could be refused by a rounding difference far below a millimetre, and then ran through to the support at one end of a span while it was cut at the other. Such a cut is now accepted at both ends; a cut short of the extension by a micrometre is still refused.
