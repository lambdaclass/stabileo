### Fixed
#### Public pages under reduced motion take focus and keys from the moment they replace the prerendered copy (2026-12-05)

With reduced motion on, every element of a public page ran a 0.01 ms transition on every property.
When the application replaced the prerendered copy, the newly shown page stayed `visibility: hidden`
until the next frame. A control focused in that frame, including the focus the page carries over
from the prerendered copy, did not take focus, and the next key went to the page body. On the arches
experiment, a width chosen at that moment was dropped without starting a calculation.
Reduced motion now sets transition and animation durations and delays to zero, so nothing on a
public page passes through an intermediate state.
