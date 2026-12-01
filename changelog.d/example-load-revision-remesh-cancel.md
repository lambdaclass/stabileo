### Fixed

#### An example opens only over the project it found, and a background remesh stops for good after an undo (2026-12-01)

In PRO, opening an example from the gallery no longer installs it over another project or an edit made while it was downloading, nor generates its loads over a project opened right after it went in. If the step before its loads fails, the project that was open comes back. A solve made right after an undo or an edit between two steps of a background plate remesh no longer puts in the meshes planned for the model before it: those plates are reported as interrupted. A remesh that fails names the plate it could not mesh, without saying that no plate was meshed. A bar spacing of at least one grid step, rounded to a grid that is not a whole number of micrometres, stays on that grid's multiples and never above the spacing asked for, including a spacing a hair below a multiple; a spacing under one step is raised to one step.
