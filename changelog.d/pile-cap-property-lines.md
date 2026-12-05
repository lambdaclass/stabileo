### Fixed

#### A pile cap between two property lines keeps its piles inside both (2026-11-30)

The pile cap sheet moved the piles off one property line and then off the other; when the pile pattern was wider than the room between the two lines, the second move undid the first and left a pile past a line while the cap was cut to it, and the sheet still passed. A pattern that does not fit between the lines is now refused, and every cap at a property line, proposed or adopted, prints a check that each pile's axis stays the criterion's clearance off the line; a pile closer than that fails the cap.
