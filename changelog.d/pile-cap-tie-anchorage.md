### Fixed

#### A pile cap's bottom bars are checked for anchorage past the piles (2026-11-30)

The pile cap sheet computed its bottom bars' anchorage from the column face but never printed or checked it, so a cap with no room past its piles to hook the tie still showed every check met. A deep cap's bars are now checked as the hooked bars the drawing shows, from the pile's outer face to the cap's edge (CIRSOC 201 §23.8.3), only in a direction where piles stand past the column; a cap designed by sections keeps the column-face measure. The check has its own line, a failing one fails the cap, and a proposed cap is carried out past its piles until the hook fits.
