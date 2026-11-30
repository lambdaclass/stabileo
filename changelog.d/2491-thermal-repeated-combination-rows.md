### Fixed

#### List a combination with repeated rows of a heated case in the thermal recheck

The thermal coefficient recheck now covers a combination that lists the same heated load case on several rows, as long as the rows do not cancel. It sums the rows exactly, the same way the solve does. (#2491)
