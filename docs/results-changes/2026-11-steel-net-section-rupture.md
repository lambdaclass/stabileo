# AISC 360 and EN 1993-1-1 tension rupture on the net section (2026-11-29)

AISC 360 D2(b) rates tension rupture on the effective net area Ae = An·U of the end connection, and EN 1993-1-1 6.2.3(2)(b) takes Nu,Rd = 0.9·Anet·fu/γM2 at the holes beside the gross-section yield of (a). The AISC checker (`steel_check.rs`) defaulted An to Ag and U to 1, and the app never sent either, so rupture was rated on the gross section; the EN checker (`ec3_check.rs`) had no Nu,Rd. For A36, 0.75·400 = 300 against 0.9·250 = 225 MPa: holes of up to a quarter of the area went unnoticed. The CIRSOC 301 path already refused rupture without the end connection.

Both foreign paths now read the member's described end connections (`Element.tensionConnection`, through `memberEndsFor` and the engine's net-area routine): AISC receives Ae, EN 1993-1-1 the least An, with fu and γM2 = 1.25 (the recommended value). The holes are deducted as CIRSOC 301 and AISC B4.3b do, d + 2 mm, which is more than EN 1993's d0 and so on the safe side for EN. A member whose tension ratio on the gross section exceeds 1e-9 without those data is not evaluated (`Tension D2(b)` or `Tension 6.2.3(2)(b)`), and the certified twins refuse it the same way.

Describe the end connections of members in tension and re-run the foreign-code checks.
