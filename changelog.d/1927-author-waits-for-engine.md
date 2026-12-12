### Fixed

#### Assigning a parametric exercise right after opening it no longer does nothing

Assign, Preview, Save, Download, Share and Show variants on a parametric exercise now wait for the calculation engine to load before they check the variants. Before, a click made while the engine was still loading found every variant unsolvable, and the action quietly did nothing.
