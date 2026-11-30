### Fixed

#### Provenance registry tests no longer depend on registry order

The applicability, registry and judge tests build made-up result changes from one shared fixture that copies only a registry entry's text, so a scoped entry sorted first no longer changes what they check. (#2491)
