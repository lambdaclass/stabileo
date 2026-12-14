### Fixed

#### Footings read only complete support reactions (2026-11-29)

A footing whose support had no reaction in a combination, at its column or at one of a pier's base nodes, left that combination out or summed only the nodes that had one. That combination is now named as missing and the footing fails. A service load with a gravity case missing at any node is reported as unavailable, not as the sum of the other cases.
