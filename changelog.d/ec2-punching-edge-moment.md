### Fixed

#### An EC2 edge or corner column under a transferred moment no longer passes punching unchecked (2026-11-30)

At an edge or corner column the Eurocode punching sheet read the moment's share on the interior column's perimeter and its modulus, not on the edge or corner perimeter. Such a column, where a combination transfers a moment, now carries a failing line saying its punching is not verified.
