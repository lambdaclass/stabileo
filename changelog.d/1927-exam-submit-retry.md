### Fixed

#### Retry an exam hand-in that could not be prepared

When the answers of an exam hand-in could not be prepared, for example before the calculation engine had loaded, the hand-in stopped with the session busy and never tried again. It now reports the failed hand-in and sends it again on its own before the deadline.
