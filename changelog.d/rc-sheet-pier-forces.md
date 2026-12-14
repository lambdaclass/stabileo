### Fixed

#### A pier is verified only against combinations every member read (2026-11-29)

A pier's section check with no force combination passed with a ratio of zero. It now fails with "no force combinations". A combination that one of the pier's walls or columns did not read is no longer summed into a partial resultant and checked; it is listed as missing and the row fails.
