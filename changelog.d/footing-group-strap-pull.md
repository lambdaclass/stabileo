### Fixed

#### A strapped strip checks each strap's pull (2026-11-30)

A strip footing balanced by a strap at each column never checked the strap's pull against the permanent load of the footing it runs to, so it could pass while that footing would lift. Each strap now has that line, and it fails where the partner's permanent load is unknown or too small. A strap whose pull is unknown now shows a failing line instead of none.
