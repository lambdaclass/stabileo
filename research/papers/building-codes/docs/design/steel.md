# Steel: CIRSOC 301, AISC 360 and EN 1993

## Identity

| Code | Edition | Status |
|---|---|---|
| CIRSOC 301 | 2018, derived from ANSI/AISC 360-10 | In force by Resolución MOP 112/2023; free on INTI |
| AISC 360 | 360-22, with AISC 341-22 (seismic) and 358-22 (prequalified connections) | Free from AISC |
| EN 1993 | First generation (1-1:2005, 1-8:2005 and the other parts); second generation 1-1:2022 | First generation on Public.Resource.Org; German annexes in the Lower Saxony official gazette |

In Stabileo, steel design is not offered as a role yet. The engine has CIRSOC 301 member checks, an AISC 360 and
an EN 1993-1-1 checker, and a connection module (shear tabs, end plates, splices, gussets, base plates).

## What it covers, and what Stabileo implements

| Part | Subject | Stabileo |
|---|---|---|
| CIRSOC 301 B, D, E, F, G, H | Classification, tension, compression, flexure with lateral-torsional buckling, shear, combined forces | yes, in the engine with a certified twin, including the mandatory slenderness limits of D.1 and E.2 (300 and 200; 250 and 150 with dynamic actions) and the waivers the member declares |
| CIRSOC 301 J | Bolts, welds, connecting elements, bearing on concrete | partly, in the connection module |
| CIRSOC 301 K, I | Tube joints, composite members | no (the code itself points to AISC 360-10 and CIRSOC 302) |
| AISC 360 A–N | Same chapters | members partly; tension rupture on Ae from the member's end connections, not evaluated without them |
| AISC 341, 358 | Seismic provisions, prequalified connections | no |
| EN 1993-1-1 | Members with buckling curves a0 to d, χLT; Nu,Rd = 0.9·Anet·fu/γM2 from the end connections | partly |
| EN 1993-1-2 | Fire | partly: unprotected and protected heating, and the critical temperature by eq. (4.22) |
| EN 1993-1-3, 1-5, 1-8, 1-9, 1-12 | Cold-formed, plates, connections, fatigue, high strength | no |

## Relations

| Code | Derives from |
|---|---|
| CIRSOC 301-2018 | AISC 360-10, keeping several rules of AISC LRFD 1999 (CIRSOC 301-2005) |
| SNI 1729:2020, NSCP 2015, SBC 306, NCh 427/1 | AISC 360 (editions 10 or 16; not confirmed) |
| NSR-10 Título F | AISC 360-05 and 341-05 (not confirmed) |
| IS 800:2007, NBR 8800:2008 | Their own lineages, with EN-type buckling curves (India) and AISC influence (Brazil) |

**Where CIRSOC 301-2018 differs from AISC 360-16:**

| Item | CIRSOC 301-2018 | AISC 360-16 | Effect |
|---|---|---|---|
| φc | 0.85 | 0.90 | −5.6 % on every column |
| Strong-axis Mp | ≤ 1.5·My | no cap | lower for high shape factors |
| FL for rolled sections | Fy − 69 MPa | 0.7·Fy | +15 % Mr at Fy 355 |
| Shear on rolled I | φ 0.90, kv 5 | φ 1.00, kv 5.34 | −10 % |
| A325 bolt shear, threads included / excluded | 330 / 415 MPa | 372 / 469 MPa | −11 % |
| Fillet welds | φ 0.60, no directional increase | φ 0.75 with (1 + 0.5·sin^1.5 θ) | −20 % longitudinal, −47 % transverse |
| Bearing on concrete | φ 0.60 | φ 0.65 | −7.7 % |
| Shear lag U | capped at 0.9 | no cap | up to −10 % for long connections |

**Worked cases.** The app computes an IPE 300 column and a flange-bolted tension member under the three codes
([COMPARISON.md](../COMPARISON.md), cases C3 and C5): in compression AISC 559 kN, EN 538 kN and CIRSOC 528 kN;
in tension AISC and CIRSOC 890 kN and EN 1128 kN, because EN's 0.9·Anet does the work of AISC's shear-lag U.

**AISC 360 against EN 1993-1-1** (recommended values):
- EN's gross-section yield is 11 % above AISC's (γM0 = 1.0 against φ = 0.9);
- design buckling factors at λ̄ = 1.0: AISC 0.59, CIRSOC 0.56, EN curve b 0.60, curve c 0.54;
- an IPE 300 in shear: AISC 1278·fy, CIRSOC 1150·fy, EN 1482·fy;
- 8.8 or A325 bolt shear per plane, threads included: EN 300 MPa, AISC 279, CIRSOC 248.

Rules others could borrow:
- CIRSOC's top-flange loading in lateral-torsional buckling (F.2.4b, F.2.5b, F.2.6b), which AISC and EN leave to commentary;
- CIRSOC's built-up members with battens and lacing (E.6);
- EN's buckling curve by section and residual stress.

## How Stabileo verifies it

The 2026-11 audit checked 175 values against:
- the official CIRSOC 301-2018 text (the file INTI serves today differs from the converted one, with the same numbers on every page);
- AISC 360-16 from a university-hosted copy;
- EN 1993-1-1 and the German annex;
- the INTI-CIRSOC worked examples.

Corrections made:
- **Bolt bearing in the joint typologies:** it includes tear-out. Group bearing was 20 to 29 % high, 67 % on the end bolt.
- **Standard holes:** M24 takes 27 mm, as Tabla J.3.3 prints.
- **Base plates:** a plate with no stated support area takes √(A2/A1) = 1. It took twice the bearing.
- **Tube shear areas:** AISC takes h − 3t, and EN takes A·h/(b + h). Both read 2·h·t, up to 43 % high. A filled
  composite tube reads 2(h − 3t)·t too, and its shear takes φv = 1.0 only for a rolled web within 2.24·√(E/Fy).
- **Tabla B.4.1b:** cases 11, 17, 19, 21 and 22 now carry the values the official table prints; case 17 asks for
  hc/hp and Mp/My instead of guessing.
- **Slenderness limits D.1 and E.2:** checked, with the waivers the code gives.
- **Net-section rupture on the AISC and EN paths:** from the end connections; not evaluated without them.
- **Fire:** the critical temperature by EN 1993-1-2 eq. (4.22).

Still open:
- concrete breakout of anchors, which assumes a 300 mm embedment and no edge or cracking factors;
- column web crippling and buckling at moment joints, and flange bending near the column end;
- the yield stress of F-24, 240 MPa in the app against 235 in INTI-CIRSOC's own examples;
- the values the joint design assumes without declaring them (plate and anchor grades, electrode, γM1).

Two passages of CIRSOC 301-2018 look like errata and are worth raising with INTI-CIRSOC:
- the F.5.3 formula, which jumps at Lr;
- the two values of FL for rolled flanges.

## Official sources

- [CIRSOC 301-2018](https://www.inti.gob.ar/areas/servicios-industriales/construcciones-e-infraestructura/cirsoc/reglamentos), INTI
- [AISC 360, 341 and 358](https://www.aisc.org/publications/steel-standards/), AISC
- [Public.Resource.Org, Eurocodes](https://law.resource.org/pub/eu/eurocode.html)
