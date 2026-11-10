# RC pushover net concrete area (2026-11-10)

Issue [#1575](https://github.com/lambdaclass/stabileo/issues/1575).

The draft `rc-pushover.ts` at d27796c99 supplied full-width concrete layers, then added the steel fibres. The engine sums the supplied tributary areas; it cannot infer overlap. The model therefore supplied gross concrete area plus steel area. Its separate moment-curvature reference repeated that overlap, and its cracked transformed section used `n` for the compression bar even where concrete was already counted.

This module is absent from origin/main at 99d5ee06c, including the examples catalog and route ids. Its model module is restored here to make the issue's correction and regression reviewable without publishing the example. A separate signed reproducer commit retains the original full-area section and skips four failing Vitest cases with `known wrong result: #1575`. The fix removes those skips.

Each bar layer's area is spread across its bar-diameter band and deducted according to the band's overlap with each concrete strip. Both the 40-strip engine model and the 400-strip reference use those net concrete areas. The tests independently require the summed area to equal `b h − As`, every strip to remain positive, and the concrete first moment to vanish. The code's nominal axial resultant, summing `0.85 f′c` on the concrete fibres and `fy` on the steel fibres, must equal `0.85 f′c (Ag − As) + fy As`. This is the code nominal squash formula also used by `rc-column.ts`; it is not a global capacity of the unbounded-hardening Hognestad/steel constitutive model.

The four cases use the example's default inputs, its smallest section with the largest bars, the exact companion issue's concrete/bar combination, and the alternative steel grade. Before the fix all four nominal axial checks fail. At default inputs the overlap adds 48.06636759992671 kN to the code nominal axial resultant. The assertions retain their original precision after the correction.

The cracked section solves axial first-moment equilibrium with `(n − 1) As` for a compression bar inside the concrete compression zone and `n As` for a tension bar. If the top bar lies outside that zone, it also uses `n`. Tests check the transformed equilibrium equation and inertia independently.

The old `sectionPeak` name is replaced by `sectionCrushingLimit`: the scan ends at εcu and is not the peak of the full unbounded-hardening law. The readout is `lastConvergedShear`, with an explicitly strain-limited reference. It retains the engine's stopped status and unavailable certificate. The engine continuation correction is registered separately as `fibre-load-control-refinement`; this example-input correction changes no fixed-input engine constitutive law or saved-model builder. No additional advisory or public page is introduced.
