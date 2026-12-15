### Fixed

#### Sharded web tests select both build profiles

Sharded web unit tests exercise both production and switch-on builds even when the caller sets a unit profile on the Make command line.
