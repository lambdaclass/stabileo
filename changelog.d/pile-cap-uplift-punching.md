### Fixed

#### A pile cap no longer passes with a pulled pile's upward punching unchecked (2026-11-30)

Pile punching through the cap was read from the piles' compressions only, so a pile pulled up in some combination, which a criterion that counts shaft friction in tension lets the cap hold, was never checked for punching upward. Such a cap now names the pulled piles in a failing line saying that check is not verified.
