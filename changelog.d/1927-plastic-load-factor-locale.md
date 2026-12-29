### Fixed

#### Plastic course load factors use the application's language

The load-factor curve readout, the step trace, the virtual-work mechanism check and the user mechanism write the load factor with the decimal separator of the language chosen in Stabileo, as the plastic results panel already did, instead of always using a point. The formatter now requires the locale, so a new caller cannot leave it out.
