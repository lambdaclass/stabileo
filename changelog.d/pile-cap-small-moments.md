### Fixed

#### A pile cap no longer reads small moments as rounding (2026-11-30)

The pile cap sheet dropped any moment across a line of piles under 0,5 kN·m and any top moment under 1 kN·m, whatever the size of the cap and its loads: a light cap on two piles passed with a moment its piles cannot take, and a cap bent upward by less than 1 kN·m asked for no top bars. The rounding floor is now a billionth of the largest moment the columns' actions can put on the cap, so every moment of the structure's own scale is checked.
