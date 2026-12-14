### Fixed

#### Legacy-project judge tests no longer depend on registry order

The judge tests build their unscoped result-change fixtures from a registry entry's text only, so a scoped entry sorted first in the registry no longer turns them into thermal-scoped changes. (#2491)
