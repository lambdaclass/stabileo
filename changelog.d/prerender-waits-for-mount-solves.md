### Fixed

#### Five benchmark pages are prerendered with their results, the same on every build

The pages of Bathe and Dvorkin (1985 and 1986), Batoz (1980), Bucalem and Bathe (1993) and Menun and Der Kiureghian (2000b) solve their model when they open. The prerender did not wait for that solve, so a build published some languages of a page with its table filled in and others with the placeholder, and two builds of the same commit differed. That made `Switch-off production parity` fail on pull requests that do not touch these pages. The pages now hold the prerender until the solve they start on opening has finished.
