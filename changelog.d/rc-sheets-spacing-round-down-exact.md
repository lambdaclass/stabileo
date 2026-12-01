### Fixed

#### Bar spacings rounded down to the 2.5 cm grid are the exact decimal (2026-12-01)

A tie, stirrup or bar spacing rounded down to its grid could be stored a hair above the printed value, 0.30000000000000004 m for 30 cm, which reached anything that multiplied or compared it without a tolerance. Every spacing rounded down in the reinforcement sheets, including walls, stairs, pile caps and piers, now goes through one rounding that gives the decimal itself.
