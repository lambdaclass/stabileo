### Fixed

#### A wall made special by pure compression confines its whole length (2026-11-30)

A combination with no in-plane moment gave the wall no neutral-axis depth. When it alone raised the extreme-fibre stress past 0.2·f'c, the special boundary check either failed with "c —" or took a short depth from an unrelated bending combination (0.11 m instead of the whole wall in the regression case). A wholly compressed section now has its neutral axis outside the section, so §18.10.6.4(a) confines the full length.
