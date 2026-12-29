### Fixed

#### An exercise file without parameters opens even when the calculation engine fails to load

Opening an exercise file in the author no longer requires the calculation engine when the exercise has no parameters. A parametric exercise still needs the engine, because its variants are solved when it is opened, and without it the file is refused as engine not ready.
