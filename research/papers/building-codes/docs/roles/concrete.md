# The reinforced concrete role across codes: inputs, process, checks and outputs

This page reads every documented concrete code by what an implementer has to handle. Values come from the code
pages and keep their status; most planned codes are still to confirm. The worked cases C1 and C2 of
[COMPARISON.md](../COMPARISON.md) are computed by the app.

## The families

| Family | Safety format | Compression block | Codes |
|---|---|---|---|
| ACI strength design | φ on the member's nominal strength (0.90 tension-controlled, 0.65 tied columns, 0.75 shear in ACI 318-19) | 0.85·f'c over β1·c | ACI 318 (runs as a check), CIRSOC 201-2025 and 2005 (implemented), NSR-10 Título C, DS 60, E.060 (with the ACI 318-99 factors 0.85 and 0.70), SNI 2847, KDS 14 20, NSCP, SBC 304, NSE 2024, REP-2021, Dubai, Taiwan, Thailand |
| ACI-like with their own φ | φ by action and reinforcement class | α2·f'c over γ·ku·d (to confirm) | AS 3600, NZS 3101 (the origin of capacity design) |
| Material resistance factors | φc = 0.65 on concrete, φs = 0.85 on steel | α1·φc·f'c over β1·c, both from f'c | CSA A23.3:19 (2024 edition revises them) |
| EN partial factors | γc = 1.5 and γs = 1.15 on the materials, αcc on fcd | parabola-rectangle, or 0.8·x with η | EN 1992-1-1 and the national annexes (implemented with the recommended values; UK profile under way), NBR 6118 (γc 1.4, αcc 0.85, ηc), Italy NTC 2018; TS 500 is close |
| Cube strength, BS line | γc 1.5 on 0.67·fcu, γs 1.15 | 0.36·fck·b·xu at 0.42·xu (IS 456) | IS 456, ECP 203, the Hong Kong code of practice (close to BS 8110), NBC 110 Nepal (on IS 456:1978) |
| Cube strength, Chinese | γc not less than 1.4, γs not less than 1.1 on design strengths | α1·fc over 0.8·xn | GB 55008 over GB/T 50010 |
| Design resistances (Russia) | normative strengths divided into design resistances, long-term factor 0.9 | rectangular block on Rb | SP 63.13330, TCVN 5574 (a transcription) |
| Allowable stress | long-term Fc/3, short-term 2Fc/3 | elastic | AIJ RC standard (Japan), within the Building Standard Law's routes |

## Inputs the designer gives

| Input | What varies |
|---|---|
| Concrete strength | Cylinder f'c or fck (ACI, EN, CSA, AS) against 150 mm cubes (IS, GB, ECP, BS line, SP classes B). A cube of 25 MPa is about a 20 MPa cylinder, and China's C30 is about a 24–25 MPa cylinder: a profile must convert or refuse, never read one as the other |
| Steel | fy 420 or 500 (ADN, Grade 60, B500); Russia A500 with Rs = 435 MPa; China HRB400; transverse steel capped at 300 MPa in SP 63 |
| Cover | by exposure and element (CIRSOC 201-2025 Tabla 20.5.1.3.1; EN 4.4.1 with cmin,dur by exposure class and structural class) |
| Section and bars | the same everywhere |
| Ductility class | seismic detailing level: ACI chapter 18 classes, EN DCL/DCM/DCH, IS 13920, China grades 1 to 4 |

## Process

| Step | What varies |
|---|---|
| Flexure | The block. On the C1 beam (30 × 50, 25 MPa, 4 Ø16 of 420 MPa) ACI and CIRSOC give φMn = 131.5 kN·m, EN 1992-1-1 MRd = 126.2 kN·m |
| Ductility limit | tension-controlled at εt ≥ εty + 0.003 for φ = 0.90, and beams and slabs must be tension-controlled (ACI 318-19 9.3.3.1 and 8.3.3.1, CIRSOC 201-2025; ACI 318-02 to 318-14 used 0.005 and allowed beams down to 0.004); xu,max/d 0.48 for Fe 415 (IS); ξb 0.518 for HRB400 (GB); x/h0 up to 0.49 for A500 (SP 63, against 0.32 in ACI terms); EN through the strain limits and the redistribution rules |
| Shear without stirrups | ACI 318-19 and CIRSOC 201-2025: 0.66·λs·ρw^(1/3)·√f'c with the size effect, 68.7 kN on the C2 beam. ACI 318-08 and its family (CIRSOC 2005, NSR-10, DS 60, E.060): about √f'c/6, 114.8 kN. EN: 0.12·k·(100·ρl·fck)^(1/3), 67.0 kN. GB: 0.7·ft with no size effect in beams. IS: a τc table on ρ |
| Shear with stirrups | variable strut angle in EN (cot θ 1 to 2.5) against 45° in ACI; minimum shear steel 0.08·√fck/fyk in every EN beam, with exemptions in ACI |
| Columns | interaction diagrams in all; minimum eccentricity in EN, IS and GB; ACI caps the axial load at 0.80·φPo (tied) |
| Slenderness | moment magnification (ACI), nominal curvature or stiffness (EN), additional moments (IS) |

## Checks

| Check | ACI family | EN family | Others |
|---|---|---|---|
| Beam minimum steel | max(0.25·√f'c; 1.4)/fy = 0.28 % at f'c 30, fy 500 | max(0.26·fctm/fyk; 0.0013) = 0.15 % | SP 63: 0.10 % |
| Column minimum and maximum | 1 % and 8 % | 0.1·NEd/fyd ≥ 0.2 % and 4 % | ACI asks about five times EN's column minimum |
| Slab minimum | 0.0018·Ag for any fy (ACI 318-19, CIRSOC 201-2025); CIRSOC 2005: 0.0018·420/fy ≥ 0.0014 above fy 420 | the beam rule | |
| Spacing | CIRSOC 2005: 25·db and 300 mm in slabs; 1.33·dagg between bars | 8.2 (clear spacing), 9.3 (slabs) | SP 63: stirrups at most 300 mm |
| Deflection | span/depth tables or computed with Ie | span/depth with K, or computed | |
| Seismic detailing | ACI chapter 18; in Argentina sent to INPRES-CIRSOC 103 Part II (NZS 3101 lineage) | EN 1998-1 section 5 | IS 13920 strong column 1.4; China 1.7 to 1.2 by grade |

## Outputs

Every family hands back the same kinds of results, which the app shows per member:
- the required steel for each region (top, bottom, stirrups), or the ratio of demand to strength for the bars given;
- the governing check and clause;
- detailing: covers, spacing, minimum steel, development lengths, and what the code leaves to the designer.

## What Stabileo runs today

| Code | Beams | Columns | Slabs | Walls | Seismic detailing |
|---|---|---|---|---|---|
| CIRSOC 201-2025 | yes | yes | yes | yes | ACI 318-19 chapter 18 as a check marked "not verified" |
| CIRSOC 201-2005 | not selectable yet; the engine keeps the rules where it differs (flexure ductility, shear, slab steel and spacing) for the edition choice | | | | |
| ACI 318-19 | as a check under another code | as a check | | | |
| EN 1992-1-1 | as a check, recommended values | refused for axial load | | | |

See [aci-318-cirsoc-201.md](../design/aci-318-cirsoc-201.md), [eurocode-2.md](../design/eurocode-2.md) and
[RELATIONS.md](../RELATIONS.md#concrete-design).
