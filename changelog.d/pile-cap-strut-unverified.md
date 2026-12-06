### Fixed

#### A deep pile cap no longer passes struts it never checks (2026-11-30)

A pile cap designed by struts and ties checked the strut angle and the bearing at the column and pile faces, but never each strut's force against its effective area, which can govern at shallow angles. Until that check is made, a deep cap shows its struts as not verified and fails.
