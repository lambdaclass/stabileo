### Fixed
#### A steel member over its deflection limit fails, and a loaded case without a result makes the deflection «not verified» (2026-12-04)

The steel member verdict never took its deflection check: a steel beam over its L/n limit read OK in the
design desk, the inspector and the report counts while the Deflections table showed it failing. It now fails,
as a concrete member does. The deflection check also chose its gravity cases, its Tabla 24.2.2 load sums and
its service-envelope members only among the results that existed, so a loaded case the solve left without a
result was left out and the member was checked against the rest. A dead case loaded only by the self-weight
switch was never added to the live load: its solved self-weight now joins the gravity sum, and only a missing
result for it makes the deflection «not verified». A composite case's own loads were dropped from the gravity
sum, and a composite that carries loads only through the cases it takes, or a combination of it, dropped out
when its result was missing. When a refused case left the solve without per-case results, the check read
whatever case was on screen alone. An unreadable D + L or all-load sum counted as no live deflection.
Each of these is now a «not verified» deflection that names the cases, in the verdict, the memoria, the report,
the beam listing, the Deflections table and the steel optimiser's deflection criterion. A case with no load
and no result still stays out. The Deflections table, its CSV and the report now read a span under the
strictest rule among its elements, where they read only its first element's. Re-check steel members whose
deflection is near or over its limit, spans with a stricter rule on part of their length, and projects that
switch self-weight on without loads of their own in the dead case.
