# Canada, Australia and New Zealand: the codes Stabileo plans

None of these codes is implemented yet.
- **Canada:** the values below were read in the official NBC 2020 text, which the NRC publishes for free.
- **Australia:** the Standards Australia texts are sold. Values that rest only on software documentation are
  marked "to confirm".
- **New Zealand:** the standards it writes alone are free; the joint AS/NZS ones are not.

## In force on 29 November 2026

| Country | Codes | Notes |
|---|---|---|
| Canada | National Building Code 2020 (Part 4, Division B), second printing with errata of 31 March 2025; CSA A23.3:19 (concrete), CSA S16:19 (steel), CSA O86:19 (timber), as Table 4.1.8.9 references them | The NBC is a model code that provinces adopt with amendments: Ontario applies the 2020 NBC as amended through O. Reg. 163/24, and Quebec publishes its own amended edition. The 2025 NBC has been published; provinces are expected to adopt it by mid-2027 (Yukon on 22 June 2027), and Alberta builders and the national home builders' association have asked for a pause. CSA A23.3 has a 2024 edition that revises the resistance factors |
| Australia | National Construction Code (NCC), free from the ABCB, referencing AS/NZS 1170.0, 1170.1, 1170.2:2021, 1170.3 and AS 1170.4 (seismic); AS 3600 (concrete), AS 4100 (steel) | States and territories may adopt NCC 2025 from 1 May 2026, on their own dates; NCC 2025 moves AS 1170.4 from the 2007 to the 2024 edition (per a Victorian board presentation, to confirm in the NCC schedule). A register of alternative referenced documents allows newer editions between NCC cycles |
| New Zealand | Building Code clause B1, Verification Method B1/VM1 Second Edition (28 July 2025), citing the AS/NZS 1170 suite, NZS 1170.5 (seismic) and NZS 3101 (concrete) | The first edition of B1/VM1 could be used until 31 July 2026. MBIE funds free downloads of the standards New Zealand writes alone (NZS 1170.5:2004, NZS 3101.1&2:2006 among them); joint AS/NZS standards are excluded |

## How they work

| Code | Mother | Main features |
|---|---|---|
| NBC 2020 Part 4 | its own; uniform-hazard seismic spectra at 2 % in 50 years (4.1.8.4) | Combinations with principal and companion loads (Table 4.1.3.2-A); seismic base shear from S(Ta)·Mv·IE·W/(Rd·Ro); site designation from Vs30; ductility and overstrength factors Rd and Ro per system (Table 4.1.8.9) |
| CSA A23.3 | its own | Material resistance factors instead of member factors: φc = 0.65 on concrete and φs = 0.85 on steel (A23.3:19); stress block α1 = 0.85 − 0.0015·f′c and β1 = 0.97 − 0.0025·f′c, both at least 0.67 (two secondary sources) |
| AS/NZS 1170.0 | its own | 1.35G; 1.2G + 1.5Q; 1.2G + 1.5ψl·Q; wind 1.2G + Wu + ψc·Q and 0.9G + Wu; ψ factors in its Table 4.1 (software documentation; to confirm in the text) |
| AS 1170.4 | its own | Hazard factor Z by locality and the probability factor kp; values to confirm in the 2024 edition |
| NZS 1170.5 | its own | Elastic spectrum C(T) = Ch(T)·Z·R·N, ductility μ and structural performance factor Sp; Wellington Z = 0.40 (to confirm in the text) |
| AS 3600 | its own | φ by action and reinforcement class; the same α and γ stress-block expressions as A23.3 (to confirm) |
| NZS 3101 | its own | Capacity design, the origin of the method other codes borrowed |

## Numbers that matter (Canada, read in NBC 2020)

| Item | NBC 2020 | ASCE 7-22 | EN 1990, expression 6.10 (6.10a/b, the recommended pair, gives 2.65) |
|---|---|---|---|
| D = L = 1, gravity | 1.25 + 1.5 = 2.75 | 1.2 + 1.6 = 2.80 | 1.35 + 1.5 = 2.85 |
| Wind as principal load | 1.4 W | 1.0 W (strength-level maps) | 1.5 W |
| Seismic combination | 1.0D + 1.0E + 0.5L + 0.25S | 1.2D + Ev + Eh + L + 0.15S | G + AEd + ψ2·Q |
| Offices | 2.4 kPa above the first storey; 4.8 kPa at the ground floor and in basements | 2.4 kPa (50 psf) | 3.0 kPa |
| Classrooms | 2.4 kPa | 1.9 kPa (40 psf) | 3.0 kPa (C1) |
| Retail | 4.8 kPa | 4.8 kPa (100 psf, first floor) | 4.0 to 5.0 kPa |
| Dwellings | 1.9 kPa | 1.9 kPa (40 psf) | 1.5 to 2.0 kPa |
| Seismic importance | IE = 0.8, 1.0, 1.3, 1.5 (low, normal, high, post-disaster) | Ie = 1.0, 1.0, 1.25, 1.5 | γI = 0.8 to 1.4 |
| Drift limit | 0.025 hs, 0.02 hs high importance, 0.01 hs post-disaster, on drifts multiplied by Rd·Ro/IE | 0.020 hs (risk category II) on drifts multiplied by Cd/Ie | dr·ν ≤ 0.005 to 0.010 h (damage limitation) |
| Ductile concrete moment frames | Rd = 4.0, Ro = 1.7 (Rd·Ro = 6.8) | R = 8 | q = 3.9 (DCM) to 5.85 (DCH) |
| Ductile steel moment frames | Rd = 5.0, Ro = 1.5 | R = 8 | q up to 6.5 |

The ground-floor office load of 4.8 kPa is a Canadian rule that the other two families do not have.

## What an implementer has to build

| Code | Profile on | Engine |
|---|---|---|
| NBC 2020 Part 4 | new NBC family | principal and companion combinations; the seismic base shear with Mv and the Rd·Ro table; site designation by Vs30; drift on Rd·Ro/IE-amplified drifts |
| CSA A23.3 | new material-factor concrete module | φc and φs on materials rather than φ on members; the α1/β1 block |
| AS/NZS 1170.0, 1170.1, 1170.2 | new ANZ family | combinations with ψc/ψl; wind regions A to D and their multipliers |
| AS 1170.4, NZS 1170.5 | per country | the Australian kp·Z spectrum; the New Zealand Ch(T)·Z·R·N with μ and Sp |
| AS 3600, NZS 3101 | ACI-like strength design with their own φ | NZS 3101 capacity design is closest to ACI 318 chapter 18 |

## Free and official sources

| Country | What is free | Where |
|---|---|---|
| Canada | NBC 2020 in English and French, with errata; NBC 2025 | NRC Publications Archive |
| Australia | the NCC itself; not the AS standards it references | ncc.abcb.gov.au |
| New Zealand | B1/VM1, the Building Code, and the standards MBIE sponsors (NZS 1170.5, NZS 3101) | building.govt.nz, standards.govt.nz |

CSA and Standards Australia sell their standards. The Cement Association of Canada publishes chapters of its
Concrete Design Handbook (A23.3-14 basis) for free.

See [RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
