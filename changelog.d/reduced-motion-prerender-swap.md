### Fixed
#### Public pages under reduced motion take focus and keys from the moment they replace the prerendered copy (2026-12-05)

With reduced motion on, public pages set a 0.01 ms transition and animation duration on every
element instead of removing them. On an element whose styles name no transition properties, that
duration applies to every animatable property, `visibility` included. When the application replaced
the prerendered copy, the newly shown page stayed `visibility: hidden` until the next frame. A control
focused in that frame, including the focus the page carries over from the prerendered copy, did not
take focus, and the next key went to the page body. On the arches experiment, a width chosen at that
moment was dropped without starting a calculation. Reduced motion now sets transition and animation
durations to zero, so transitions and animations on public pages change values at once instead of
moving through in-between states. Transitions keep their delays: a delayed change still switches
when its delay runs out, so results being recomputed on a tool keep their look and are dimmed only
when the calculation takes longer than the delay.
