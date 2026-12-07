### Fixed

#### TS 500 wall proposal answers a horizontal out-of-plane moment with horizontal bars (2026-11-30)

When a TS 500 wall's horizontal out-of-plane bending did not verify, the proposal made the vertical bars denser, which does not carry that moment, and the wall could end failing after every iteration although denser horizontal bars would verify it. The two bending directions are now tracked apart and each raises its own bars.
