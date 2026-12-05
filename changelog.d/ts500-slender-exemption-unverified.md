### Fixed

#### A TS 500 column above slenderness 40 is no longer exempted from magnification unverified (2026-11-30)

Under TS 500 a non-sway column was treated as short whenever ℓk/i ≤ 34 − 12·M1/M2, a limit that reaches 46 in double curvature, so a column at 43 passed on first-order moments. CIRSOC 201 §6.2.5.1(c) caps that exemption at 40, and no TS 500 text is available to confirm whether TS 500 does. A column exempted only above 40 now gets a failing line saying the exemption is not verified against TS 500; a column at or below 40, or one that is magnified, is unchanged.
