# EN 1992-1-1 (Eurocode 2): concrete

## Identity

| | |
|---|---|
| Issuer | CEN, published in each country with a national annex |
| Edition Stabileo implements | EN 1992-1-1:2004 with the corrigenda of 2008 and 2010, as "recommended values" and as BS EN 1992-1-1 with the UK National Annex |
| Amendment not yet applied | A1:2014 (kmax for punching with shear reinforcement, Annex C ductility) |
| Second generation | EN 1992-1-1:2023 merges buildings, bridges and liquid-retaining structures. National application is expected by 2027–2028. |
| UK annex | Transcribed from the 2005 text as amended in 2009. The annex in force is NA+A2:2014, and BSI announces a UK annex to the 2023 edition for 2026. |
| Status in Stabileo | The profiles and sheets exist; the concrete role does not offer EN 1992 to users yet. |
| Access | First generation on [Public.Resource.Org](https://law.resource.org/pub/eu/eurocode.html); the full German text with its annex in the Lower Saxony official gazette |

## What it covers, and what Stabileo implements

| Part or section | Subject | Stabileo |
|---|---|---|
| EN 1992-1-1 §2, §3 | Partial factors; materials, creep and shrinkage (Annex B), αcc, αct, stress blocks | partly: persistent γc and γs; accidental factors and steel ductility classes no |
| §4 | Durability and cover by exposure class | no: cover is user data |
| §5 | Analysis: imperfections, flange width, redistribution, plastic analysis, second order (nominal curvature, nominal stiffness), lateral stability of beams | partly: imperfections, l0, λlim, φef, nominal curvature, biaxial |
| §6.1–6.4 | Bending with axial force, shear, torsion, punching | yes; flange-web shear, interfaces and loads near supports no |
| §6.5–6.8 | Strut-and-tie, partially loaded areas, fatigue | no |
| §7 | Stress limits, crack control, deflection | partly: crack width of 7.3.4 against 0.3 mm in beams and slabs, with the tables of 7.3.3 for skin reinforcement; span/depth; calculated deflection of 7.4.3 with creep and shrinkage |
| §8, §9 | Detailing: anchorage, laps, beams, slabs, columns, walls | partly: deep beams, foundations and tying systems no |
| EN 1992-1-2, -2, -3, -4 | Fire, bridges, liquid-retaining structures, fastenings | no |
| EN 1998-1 §5 | Concrete buildings in seismic regions | no |

## Relations

- **Lineage:** CEB-FIP Model Codes 1978 and 1990, then ENV 1992-1-1:1991. The UK BS 8110 and German DIN 1045-1
  traditions survive in their annexes.
- **Adopted with a national annex** in the EU, the UK, Singapore, Malaysia, Kenya (KS EN 1992-1-1 with its 2025 annex) and Ethiopia (ES EN 1992), among others.
- **Close without adopting it:** TS 500:2000 (Türkiye), NBR 6118 (Brazil), and Italy's NTC 2018.

**Nationally Determined Parameters, four annexes.**

| Parameter | Recommended | UK | Germany | Denmark |
|---|---|---|---|---|
| αcc | 1.0 | 0.85 in flexure and axial load | 0.85 | 1.0 |
| Shear above C50/60 | as computed | limited to C50/60 | as computed | |
| cotθ | 1 to 2.5 | 1 to 2.5; 1.25 with external tension | up to 3.0 by formula | ≤ 2.0 with curtailed bars |
| xu/d without redistribution | 0.448 | 0.60 | 0.45 | |
| ρw,min | 0.08·√fck/fyk | same | 0.16·fctm/fyk | 0.063·√fck/fyk |
| vRd,max in punching | 0.4·ν·fcd | 0.5·ν·fcd and 2·vRd,c at u1 | 1.4·vRd,c at u1 | |
| Span/depth ceiling | none | 40·K | 35·K and 150·K²/l | |
| Column minimum bar | 8 mm | 12 mm | 12 mm | |
| Slender columns | nominal curvature or stiffness | same | same | nominal stiffness only |

**Compared with ACI 318-19** (C30/37 against f'c = 30 MPa, fy = 500 MPa):
- EN asks less minimum steel in beams (0.15 % against 0.28 %) and columns, and more minimum shear steel, with no exemptions;
- EN's shear strength without links is higher at depth;
- EN's punching capacity is lower at ρ = 1 % and depends on the flexural steel.

See [RELATIONS.md](../RELATIONS.md) and [the ACI 318 page](aci-318-cirsoc-201.md).

## How Stabileo verifies it

The 2026-11 audit compared 165 implemented values with:
- EN 1992-1-1 (Public.Resource.Org copy, Figure 6.1 rendered);
- the official German reprint of the full EN text with its annex;
- the Danish annex of 2024 and the UK annex of 2009;
- the JRC worked examples (EUR 26566).

Corrections made:
- curtailed bars run lbd past the shifted envelope (Figure 9.2), where the sheets used ACI's max(d; 12φ);
- simple end supports anchor VEd·cotθ/2 (9.2.1.4(2));
- the UK set limits shear strength to C50/60 and takes cotθ = 1.25 with external tension;
- the UK set caps span/depth at 40·K;
- the column strain pivot at (1 − εc3/εcu3)·h;
- links holding compression bars at 15φ (9.2.1.2(3));
- comments and the UK annex edition.

Serviceability, December 2026:
- the crack width is calculated by (7.8), (7.9), (7.11) and (7.14) at each section with the bars that reach it. Tables 7.2N and 7.3N, which stand for 25 mm of cover, no longer decide it;
- the calculated deflection adds the shrinkage curvature of (7.21), with the strain of 3.1.4 and Annex B.2 at 50 % humidity;
- the creep coefficient, where the design data give none, is that of Annex B.1 for the member's own concrete and size.

Still open:
- the punching kmax of A1:2014;
- c = 8 for constant first-order moment in nominal curvature;
- d with face bars;
- u1* at edge and corner columns;
- ψ2 by category of use in creep;
- the relative humidity as design data: it is 50 % in creep and shrinkage.

The Rust creep and shrinkage functions, which no screen calls, follow Annex B since December 2026.

## Official and legal sources

- [Public.Resource.Org, Eurocodes](https://law.resource.org/pub/eu/eurocode.html)
- [DIN EN 1992-1-1 and its German annex, Nds. MBl. Nr. 37 g/2012](https://www.niedersachsen.de/download/80807/Nds._MBl._Nr._37_2012_vom_30.10.2012_Anlagenband_37g.pdf)
- [JRC Eurocodes](https://eurocodes.jrc.ec.europa.eu), including worked examples and the second-generation material
