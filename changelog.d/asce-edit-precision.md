### Fixed

#### Preserve ASCE wind and seismic inputs when leaving an unedited field (2026-11-28)

The optional ASCE load editor retains the stored precision and wind elevation override when a field is left unchanged. Malformed text shows a validation message and preserves the last valid value. Clearing an optional value requires an explicit edit.
