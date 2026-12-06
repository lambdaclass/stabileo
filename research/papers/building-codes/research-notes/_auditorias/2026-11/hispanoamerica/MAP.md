# Hispanic America: map of the building codes

Audit of 2026-11-29, following `docs/codes/METHOD.md` of the stabileo-code-audit worktree
(steps 1 to 3: find, evaluate, analyse against the mother; step 4 started). Nothing here is implemented in Stabileo yet; every
code below is **not yet** in the "What Stabileo implements" sense.

How to read the status marks:
- **read**: the value was read in the official or legal text cited (one source, weight 3 or 2);
- **cross-read**: read in two independent sources;
- **to confirm**: from a secondary source, a draft, an older edition or memory of the code; it must not be
  encoded as `checked` until the official text is read;
- clause numbers are those of the edition named; values are short numbers only, no text is reproduced.

Units: kN/m² = kPa; 1 kgf/m² ≈ 0.0098 kPa (Mexico and Peru print both).

---

## 0. What changed in 2023–2026, and what is in force on 2026-11-29

| Country | Code | In force today | Pending |
|---|---|---|---|
| Mexico (CDMX) | NTC 2023 (Criterios y Acciones, Sismo, Viento, Concreto, Acero, Cimentaciones, Madera, Mampostería) | Yes: Gaceta Oficial de la CDMX 2023-11-06, in force 2023-11-07 | A 2024–2029 revision of the Reglamento and NTCs was announced (Gaceta, Sept 2024) |
| Mexico (federal practice) | CFE MDOC Diseño por Sismo 2015, Diseño por Viento 2020 | Reference manuals, not law; used outside CDMX and by many state codes | A 2024 edition of the Sismo chapter is mentioned by a secondary source, unverified |
| Colombia | NSR-10 (Decree 926 of 2010) as amended by Decrees 2525/2010, 092/2011, 340/2012, 945/2017, 2113/2019, 1711/2021, 1401/2023 and 1580/2023 | Yes | AIS 100-24, the proposed successor, was reviewed by the Comisión Asesora (CAP) on 2026-02-06; not adopted |
| Peru | E.020 (2006), **E.030 (2026)**, E.060 (2009) | E.030-2026 by RM 183-2026-VIVIENDA (2026-04-28); transition widened by RM 217-2026-VIVIENDA (June 2026) | E.060 update: a 2019 proposal exists, no approving resolution found |
| Chile | NCh433 Of1996 Mod2009 + DS 61 (2011); NCh432.Of71; NCh1537; NCh3171 (new edition, in force since about 2025-04-17); DS 60 (2011) with ACI 318S-08 | Yes | **NCh433:2026** declared official 2026-08-10, **applies from 2027-02-10**; **NCh432:2025** declared 2026-08-18, **applies from 2027-02-18** |
| Costa Rica | CSCR-2010, revision 2014 | Yes | CSCR-2025 approved by CFIA 2025-11-24; executive decree still unpublished as of Sept 2026 |
| Guatemala | AGIES NSE 2018 | Yes (through CONRED NRD-1) | NSE 2024 published on CONRED's site in Feb 2026; NSE 3-2024 labelled "beta"; legal adoption not found |
| Bolivia | NBDS-2023 (RM 271, Ministerio de Obras Públicas, 2023-11-27) | Yes | |

Two traps for implementers follow from the table:
1. A Chilean project calculated today must use NCh433 Mod2009 + DS 61 and NCh432.Of71; from February 2027 it
   must use the 2026/2025 editions. Stabileo needs both profiles, chosen by the project's permit date.
2. The current `RELATIONS.md` says NCh 432:2025 is "official since 2026". It was *declared* official in August
   2026 but applies only from 2027-02-18; until then NCh432.Of71 rules (the 2010 edition was never made official).

---

## 1. Mexico

Mexico has no single national building code. The Reglamento de Construcciones de la Ciudad de México (RCCDMX)
with its Normas Técnicas Complementarias (NTC) is the de facto reference; many states copy it. Outside CDMX,
the CFE Manual de Diseño de Obras Civiles (MDOC) is used for seismic and wind hazard. Steel (NTC Acero) and
concrete (NTC Concreto) are the CDMX ones nationwide in practice.

### 1.1 NTC CDMX 2023: Criterios y Acciones para el Diseño Estructural de las Edificaciones

**Identity**

| | |
|---|---|
| Issuer | Gobierno de la Ciudad de México; technical body: Instituto para la Seguridad de las Construcciones (ISC) |
| Edition | 2023. Published in the Gaceta Oficial de la CDMX 2023-11-06, in force 2023-11-07 (CDMX regulations registry, cross-read with a Congress gazette that lists the six NTCs updated by the 2023-11-06 agreement) |
| Legal instrument | Acuerdo published in the GOCDMX under the RCCDMX (Reglamento de Construcciones, 2004 with amendments) |
| Mother code | Its own lineage (Rosenblueth school, since the 1976 and 1987 NTCs). Not derived from ASCE 7. |
| Access | Free. Official PDFs on isc.cdmx.gob.mx and regulaciones.cdmx.gob.mx (both refused connections from outside Mexico during this audit); a faithful copy of the 2023 text is hosted by IPN (read). |

**Scope by role:** basis and combinations; dead and live loads; hail and ponding; vibrations. Sends seismic to
NTC-Sismo, wind to NTC-Viento.

**Procedures and values**

- **Occupancy groups** (RCCDMX art. 139): Group A (essential, factor raised) and Group B (B1, B2).
- **Three live-load intensities for every use** (§6.1.2.1, Table 6.1.2.2): **Wm** maximum, for gravity design;
  **Wa** instantaneous, for seismic and wind combinations and for patterned load; **W** mean, for long-term
  settlement and deflection. No other code in the family does this; it replaces the ψ factors of EN 1990 and
  the "0.5L" of ASCE.

| Use (Table 6.1.2.2), kN/m² | W | Wa | Wm | Note |
|---|---|---|---|---|
| a) Dwellings, hotel rooms, hospitals | 0.8 | 1.0 | 1.9 | Wm = 0.6 + 7.8/√A for A > 36 m²; or 5 kN on 500 × 500 mm |
| b) Offices, laboratories | 1.0 | 1.8 | 2.5 | Wm = 1.1 + 8.5/√A for A > 36 m² |
| c) Classrooms | 1.0 | 1.8 | 2.5 | |
| d) Corridors, stairs, lobbies | 0.4 | 1.5 | 3.5 | dwellings: as a) |
| e) Assembly without seats | 0.4 | 3.5 | 4.5 | |
| f) Other assembly | 0.4 | 2.5 | 3.5 | |
| g) Retail, factories, storage | 0.8Wm | 0.9Wm | Wm | Wm by the designer |
| h) Roofs, slope ≤ 5 % | 0.15 | 0.7 | 1.0 | lower for steeper roofs |
| k) Car parks | 0.4 | 1.0 | 2.5 | + 15 kN concentrated |

  Status: read in the IPN copy. The roof row is garbled in the extracted text (it prints "10 (100)"); the
  kgf/m² values (15, 70, 100) settle it.
- **Construction live load** ≥ 1.5 kN/m² plus 1.5 kN concentrated (§6.1.3.1).
- **Load factors** (§3.4.1):
  - permanent + variable: Group B 1.3 on permanent and **1.5** on variable; Group A **1.5** and **1.7**;
  - with an accidental action (seismic or wind): **1.1** on every action, with live load at Wa;
  - favourable actions 0.9 at their minimum probable value; service 1.0.
  Status: read.
- **Service limits** (§4.1.1): non-seismic interstorey drift h/500 where fragile non-structural elements are
  attached, h/250 otherwise; vertical deflection by the material NTC.
- **Load tests** are mandatory in buildings with frequent crowds (§3.5.2a), with 24 h hold and 75 % recovery
  (§3.5.4). Silent elsewhere.
- **Hail and ponding** (§7.3): hail load with a slope factor Cs. Silent in ASCE 7, NSR-10, E.020, NCh1537.

**Against the mother (ASCE 7 used as reference):** a formula changes (no 1.2D + 1.6L; combinations are by
group); a new procedure (three intensities); values change (dwellings 1.9 vs 1.92; offices 2.5 vs 2.39).

### 1.2 NTC CDMX 2023: Diseño por Sismo

| | |
|---|---|
| Edition | 2023, same Gaceta agreement as above. The text read is the version delivered 2023-09-16 to the IAEE World List ("para entrega"); the published text should be compared clause by clause. |
| Mother code | Its own. Spectral form by Ordaz and Pérez Rocha; performance objectives inspired by ASCE 41 (cited for modelling and acceptance) |
| Hazard data | **SASID** (Sistema de Acciones Sísmicas de Diseño), https://sasid.unam.mx/webNormasCDMX/, free: site spectra by coordinates. There is no zone factor to type. |

**Inputs:** site (SASID gives a0, c, k, Ta, Tb and site period Ts); zone A (firm), B (transition), C (lake);
Group A or B; structural system and ductility (Table 4.3.1); damping (5 % by default).

**Performance objectives** (Table 1.1a), the core of the code:

| Intensity | Return period (commentary) | Group B | Group A |
|---|---|---|---|
| Frequent | ≥ 20 years | 1) non-structural damage limitation: drift check, elastic | |
| Base design | ≥ 250 years | 2) Life Safety: drifts and strength with Q > 1 | 4) Immediate Occupancy: drifts and strength with Q = 1 |
| Infrequent | ≥ 475 years | 3) optional performance-based check | 5) Life Safety with Q > 1 |

**Spectrum** (§3.1.2, eq. 3.1.2a/b), elastic, fraction of g:
- Sa = a0 + (c − a0)·T/Ta for T < Ta; Sa = c for Ta ≤ T < Tb; Sa = c·p·(Tb/T)² for T ≥ Tb, with
  p = k + (1 − k)·(Tb/T)². The branch beyond Tb is new in 2017/2023 and depends on k (soft soils have k < 1).
- Frequent intensity = base design ordinates × **Ks**: 1/6 in zone A, 1/[6 − 4(Ts − 0.5)] in zone B, 1/4 in
  zone C (eq. 3.1.1). SASID does not apply Ks; the user must.
- **Ductility reduction** Q′ (eq. 3.2.1): 1 + (Q − 1)·√(β/k)·T/Ta up to Ta; 1 + (Q − 1)·√(β/k) on the plateau;
  1 + (Q − 1)·√(p·β/k) beyond Tb (β is the damping factor, 1 at 5 %). Q′ can exceed Q on soft soil. The
  extracted text drops the radical; check the exponent form against the printed page before encoding.
- **Overstrength** R = k1·R0 + k2 (eq. 3.3.1a): R0 = 2.0 for masonry and for concrete/steel systems with
  Q ≥ 3, 1.75 for timber and Q < 3; k1 = 0.8 with fewer than three bays in a direction, 1.0 with three or more,
  1.25 for duals with three or more; k2 = 0.5·[1 − (T/Ta)^½] ≥ 0. R′ = R for Life Safety, 0.75·R for Immediate
  Occupancy (eq. 3.3.2).
- Design ordinate = Sa / (Q′·R′).

**Drift** (§1.7): Life Safety drifts = analysis drift × Q·R′ ≤ γSV; Immediate Occupancy drift × R′ ≤ γOI;
damage limitation (frequent, unreduced, no load factors) ≤ **0.002**, or 0.004 when non-structural elements are
separated.

| Concrete system (Table 4.3.1) | Q | γSV | γOI |
|---|---|---|---|
| Moment frames, high ductility | 4 | 0.030 | 0.0075 |
| Moment frames, medium | 3 | 0.020 | 0.0075 |
| Moment frames, low | 2 | 0.015 | 0.0075 |
| Dual frames + walls, high | 4 | 0.020 | 0.0050 |
| Walls, high / medium / low | 4 / 3 / 2 | 0.020 / 0.015 / 0.010 | 0.0050 |
| Flat slabs on columns | 1 | 0.005 | 0.0020 |

Walls with aspect ratio ≥ 4 may add 0.005 to both limits (note [4]). Status: read.

**Against ASCE 7:** a new procedure (site spectra from SASID, two reduction factors, performance matrix);
drift limits higher than ASCE's 0.020 for ductile frames but checked with load factors on (Life Safety is a
failure limit state, §1.7). Effective total reduction for a high-ductility frame on firm ground ≈ Q·R = 4 × 2 = 8,
the same order as ASCE's R = 8, but the base hazard is a 250-year intensity, not 2/3 of a risk-targeted MCE.

### 1.3 NTC CDMX 2023: Diseño por Viento (brief)

Own method: regional speed VR by return period from CDMX maps, design speed VD = FT·Fα·VR, pressure
pz = 0.47·Cp·VD² Pa (VD in m/s), dynamic factor for flexible structures. Status: **to confirm** (formula from
the 2004/2017 editions; the 2023 text was not read). Not ASCE-derived: 0.47 ≈ ½ρ at Mexico City's altitude,
against ASCE's 0.613 at sea level, which is a rule the others leave silent (air density by altitude).

### 1.4 NTC CDMX 2023: Diseño y Construcción de Estructuras de Concreto (brief)

- Own format, close to ACI 318 in content but with its own notation (FR, f″c = 0.85·f′c block, MR).
- Ductility chapters: low (ch. 6, Q = 2), medium (ch. 7, Q = 3), high (ch. 8, Q = 4), confirmed by the
  cross-reference in NTC-Sismo Table 4.3.1 note [2]. These map to ACI ordinary, intermediate and special.
- Strength reduction factors FR: 0.9 flexure, 0.75 shear and torsion, 0.65 compression with unconfined core,
  0.75 with confined core. Status: **to confirm** (2017 values; the 2023 PDF was unreachable).
- Concrete classes 1 and 2 (class 1 for Group A and tall buildings); minimum f′c 20 to 25 MPa by class.
  Status: **to confirm**.
- Differences from ACI 318 that need hooks: FR applied with load factors 1.3/1.5 (not 1.2/1.6); f″c block;
  the NTC's own shear and punching expressions.

### 1.5 CFE MDOC: Diseño por Sismo 2015 and Diseño por Viento 2020

| | |
|---|---|
| Issuer | Comisión Federal de Electricidad, with the Instituto Nacional de Electricidad y Energías Limpias (INEEL, formerly IIE) |
| Legal status | Technical manual, not law; referenced by CFE works, many state codes and federal contracts |
| Sismo 2015 | Seismic hazard computed by the **PRODISIS** program for any coordinate in Mexico (rock spectrum, then site amplification). Spectrum parameters a0, c, Ta, Tb, Tc, k, r; a branch decaying with (Tb/T)^r between Tb and Tc, then a k-dependent displacement branch. Worked example (state procurement study, Culiacán): a0 = 0.15 g, c = 0.42 g, Ta = 0.10 s, Tb = 0.60 s, Tc = 2.5 s, k = 0.5, r = 1.0 for a 2244-year return period. |
| Viento 2020 | Regional speeds by return period and topography for Mexico, with hurricane coasts; the 514-page manual |
| Access | Sold by CFE/INEEL; only third-party and university copies found (CFE Sismo 2015 at UNICLA, CFE Viento 2020 on academia.edu). A "CFE 2024" spectra document appears on Scribd with a new version of the chapter; not verified. |

**Implementation note:** PRODISIS and SASID are closed tools. Stabileo can only take their output parameters
as typed inputs (a0, c, Ta, Tb, k, and r/Tc for CFE), like ASCE's Hazard Tool values.

---

## 2. Colombia: NSR-10

**Identity**

| | |
|---|---|
| Title | Reglamento Colombiano de Construcción Sismo Resistente NSR-10 |
| Issuer | Ministerio de Vivienda, Ciudad y Territorio (MVCT), on the advice of the Comisión Asesora Permanente para el Régimen de Construcciones Sismo Resistentes (CAP); text prepared by the Asociación Colombiana de Ingeniería Sísmica (AIS) |
| Legal instrument | Ley 400 de 1997; Decreto 926 de 2010 (2010-03-19), amended by Decrees 2525/2010, 092/2011, 340/2012, 945/2017, 2113/2019, 1711/2021, 1401/2023 and 1580/2023 (list from MVCT's 2026 article, cross-read with Decree 1166 of 2025) |
| What the 2017–2023 amendments did | 945/2017: independent design review and technical supervision (Ley 1796 de 2016), chapter A.11 instrumentation. 1711/2021: hurricane wind speeds for San Andrés (200 km/h) and Providencia–Santa Catalina (220 km/h) after hurricane Iota; a light-steel system for rural social housing. 1401/2023, corrected by 1580/2023: adopts **AIS 410**, evaluation and reduction of seismic vulnerability of masonry dwellings (equations 7.8-2 and 7.8-3 corrected). **None of the 2017–2023 decrees changes the seismic spectrum, the load table or the concrete title.** |
| Next edition | AIS 100-24, proposed as the replacement of NSR-10; MVCT's review was presented to the CAP on 2026-02-06 (33 comments on Título A, 6 on Título B, among others). Not adopted. |
| Access | Free. Títulos A, B and C as PDFs from IDRD (Bogotá district institute, faithful copies of the AIS edition; read); decrees on minvivienda.gov.co and the Rama Judicial's SIDN. |

**Scope by role:** Título A seismic; B loads including wind (B.6); C concrete; D masonry; E houses of one and two
storeys; F steel; G timber and guadua; H geotechnics; I–K supervision, fire, egress.

### 2.1 Título A: seismic

- **Hazard:** Aa (effective peak acceleration) and Av (effective peak velocity, as acceleration) by municipality,
  475-year (10 % in 50 years) (A.2.2, Appendix A-4). Capitals (Table A.2.3-2) include Bogotá 0.15/0.20,
  Medellín 0.15/0.20, Cali 0.25/0.25, Cúcuta 0.35/0.30, Quibdó 0.35/0.35, Villavicencio 0.35/0.30. Zones low
  (≤ 0.10), intermediate, high (> 0.20). Status: read.
- **Soil profiles A to F** by Vs30, N and su (A.2.4), with **Fa and Fv tables identical to ASCE 7-05 Tables
  11.4-1 and 11.4-2**, indexed by Aa = SS/2.5 and Av = S1 (Table A.2.4-3: profile D 1.6, 1.4, 1.2, 1.1, 1.0;
  Table A.2.4-4: profile D 2.4, 2.0, 1.8, 1.6, 1.5). Status: read.
- **Importance** I (Table A.2.5-1): Group IV 1.50, III 1.25, II 1.10, I 1.00. Status: read.
- **Spectrum** (A.2.6.1, Figure A.2.6-1), 5 % damping:
  - plateau Sa = 2.5·Aa·Fa·I up to TC = 0.48·Av·Fv/(Aa·Fa);
  - Sa = 1.2·Av·Fv·I/T up to TL = **2.4·Fv**;
  - Sa = 1.2·Av·Fv·TL·I/T² beyond;
  - for modes other than the fundamental, below T0 = 0.1·Av·Fv/(Aa·Fa): Sa = 2.5·Aa·Fa·I·(0.4 + 0.6·T/T0).
  The NEHRP two-period shape, with TL tied to Fv instead of a map. Status: read.
- **Period:** Ta = Ct·h^α, RC frames Ct = 0.047, α = 0.9 (Table A.4.2-1); T ≤ Cu·Ta with Cu = 1.75 − 1.2·Av·Fv ≥ 1.2
  (A.4.2.1). Status: read.
- **Base shear** Vs = Sa·g·M (A.4.3-1). The mass is the dead load plus 25 % of stored contents (A.4.2); **no
  live load otherwise**. No minimum Cs like ASCE's 0.044·SDS·Ie. Status: read.
- **Systems and R** (Tables A.3-1 to A.3-4): R = φa·φp·φr·R0, with φa (vertical irregularity), φp (plan
  irregularity), φr (redundancy) each ≤ 1 (A.3.3.3). RC moment frames: **DES (special) R0 = 7.0, Ω0 = 3.0**,
  any height in all zones; DMO (moderate) R0 = 5.0, not allowed in high hazard; DMI (minimum) R0 = 2.5, low
  hazard only. Status: read. The dissipation class is **forced by the hazard zone**: DES in high, DMO or DES in
  intermediate, any in low (A.3.1).
- **Design forces** E = Fs/R, used with factor 1.0 in the combinations (B.2.4.2.1).
- **Drift** (A.6): computed from the **unreduced** forces Fs (elastic), limit **1.0 % of storey height** for RC,
  steel, timber and some masonry; 0.5 % for other masonry (Table A.6.4-1). With cracked sections the drifts may
  be multiplied by 0.7 (A.6.4.1.1). Status: read. There is no Cd: the elastic drift is the inelastic estimate.

### 2.2 Título B: loads and wind

- **Combinations** (B.2.4.2), the ASCE 7-05 set:
  1.4(D + F); 1.2(D + F + T) + 1.6(L + H) + 0.5(Lr or G or Le); 1.2D + 1.6(Lr or G or Le) + (L or 0.8W);
  1.2D + 1.6W + 1.0L + 0.5(Lr or G or Le); **1.2D + 1.0E + 1.0L**; 0.9D + 1.6W + 1.6H; 0.9D + 1.0E + 1.6H.
  L may drop to 0.5 except car parks, assembly and L0 > 4.8 kN/m² (B.2.4.2.2). 1.3W replaces 1.6W when the
  directionality factor is not used (B.2.4.2.3). E may be 1.4E if service-level seismic forces are used. G is
  ash (volcanic) on roofs, a Colombian load (B.4.8). Status: read.
- **Live loads** (Table B.4.2.1-1): **residential private rooms and corridors 1.8 kN/m²**, **offices 2.0 kN/m²**,
  office corridors and stairs 3.0, classrooms 2.0, assembly 5.0, retail 5.0 (retail floor), balconies 5.0,
  car garages 2.5. Status: read.
- **Partitions** as dead load per m² of floor (Table B.3.4.3-1): offices with masonry partitions 2.0 kN/m²
  (movable 1.0), residential with masonry façade and partitions 3.0 kN/m² (light 2.0). Status: read. Far heavier
  than ASCE's 0.72 kN/m² because masonry partitions are the norm.
- **Wind** (B.6): **ASCE 7-05 Chapter 6** transcribed in SI: qz = 0.613·Kz·Kzt·Kd·V²·I (N/m², V in m/s)
  (eq. B.6.5-13); basic speed from the map Fig. B.6.4-1 (zones 1 to 5: 17, 22, 28, 33, 36 m/s outside special
  regions); minimum 0.40 kN/m² on the projected area for the MWFRS and 0.40 kN/m² net on cladding (B.6.1.3).
  Factored by **1.6** (ASCE 7-05 service-level wind). San Andrés and Providencia speeds were raised by Decree
  1711/2021. Status: read, except the 2021 values (from the decree summary).

### 2.3 Título C: concrete

- **Mother:** ACI 318S-08, adapted under licence from ACI (C, preface). Status: read.
- **Differences that matter:**
  - three dissipation classes DMI / DMO / DES, the C.21 counterparts of ordinary / intermediate / special,
    chosen by hazard zone (A.3.1);
  - φ (C.9.3.2): 0.90 tension-controlled, 0.75 spiral, **0.65** other compression-controlled, 0.75 shear and
    torsion (as ACI 318-08). The B.2 note warns not to mix these with NSR-98's higher φ. Status: read;
  - minimum f′c 17 MPa, 21 MPa in DMO and DES members. Status: read (C.1.1.1 and C.21);
  - Colombian bar designations (No. 2 to No. 18, in eighths of an inch, and metric bars), covers in C.7.7.
- **Implementation:** an ACI 318-08 profile on top of ACI 318-19 (Stabileo's planned mother) is mostly data:
  318-08 φ table, shear Vc = 0.17·λ·√f′c·bw·d without the size effect of 318-19, development lengths of 318-08.

---

## 3. Peru

The Reglamento Nacional de Edificaciones (RNE, DS 015-2004-VIVIENDA and DS 011-2006-VIVIENDA) holds the
technical norms; the Ministerio de Vivienda, Construcción y Saneamiento (MVCS) amends each one by Resolución
Ministerial.

### 3.1 E.030 Diseño Sismorresistente, 2026

**Identity**

| | |
|---|---|
| Edition | 2026, approved by **RM 183-2026-VIVIENDA** (Lima, 2026-04-28), published in El Peruano and on gob.pe the same day; prepared by the working group created by RM 379-2024-VIVIENDA; project published by RM 279-2025-VIVIENDA |
| Transition | Projects with an approved technical file (Invierte.pe), a building licence application already filed, or Fast Track execution started keep the previous E.030 (2018, RM 355-2018-VIVIENDA) until completion (sole transitory provision). RM 217-2026-VIVIENDA (June 2026) widened this provision; its exact text was not read. |
| Mother | Its own lineage (E.030 1977–2018), with NEHRP-style site factors and an ASCE-style irregularity system |
| Access | Free and official: the resolution and the full norm on gob.pe (both read) |

**What changed from 2018** (RM 183-2026 recitals, cross-read with the norm text):
- soil profiles by Vs30, N60 and su, with **S4** (Vs30 < 200 m/s) and intermediate values interpolated by Vs30;
- site period Ts by H/V ratios **mandatory for categories A and B in zone 4**: if Ts > 0.65·TP, use the next
  softer profile or a site study (art. 14.8);
- simultaneous action in both directions (100 % + 30 %) in the analysis (arts. 33.3 and modal equivalent);
- ductility-limited walls: R0 3.5 and drift 0.004 (previously 4 and 0.005, **to confirm**);
- minimum content for microzonation studies;
- a rising branch C = 1 + 7.5·T/TP below 0.2·TP for modal analysis.

**Inputs and values** (all read in the 2026 text)

| Item | Clause | Value |
|---|---|---|
| Zone factor Z (rock PGA, 10 % in 50 years) | Table 1 | Z4 0.45, Z3 0.35, Z2 0.25, Z1 0.10 |
| Soil profiles | Table 3 | S0 ≥ 800 m/s; S1 550–800; S2 350–550; S3 200–350; S4 < 200 |
| Soil factor S, zone 4 | Table 4 | S0 0.80, S1 1.00, S2 1.00–1.10, S3 1.10–1.20, S4 site response analysis required |
| Soil factor S, zone 1 | Table 4 | S0 0.80, S1 1.00, S2 1.00–1.30, S3 1.30–1.60, S4 2.40 |
| TP, TL (s) | Table 5 | S0 0.3/3.0; S1 0.4/2.5; S2 0.4–0.6/2.5–2.0; S3 0.6–0.9/2.0–1.6; S4 1.2/1.6. Without Vs30: upper S, and TP 0.6/TL 2.0 (S2), TP 0.9/TL 1.6 (S3) |
| Amplification C | Table 6 | 1 + 7.5·T/TP (T < 0.2·TP); 2.5 (to TP); 2.5·TP/T (to TL); 2.5·TP·TL/T² |
| Static analysis | 18.3, 34.1 | C = 2.5 from T = 0 to TP; V = Z·U·C·S·P/R |
| Minimum | 34.2 | C/R ≥ 0.11 |
| Use factor U | Table 7 | A1 and A2 1.5; B 1.3; C 1.0. New A1 hospitals in zones 3 and 4 **must be base-isolated** (then U = 1); without isolation in zones 1–2, U ≥ 1.5 |
| R0, RC | Table 10 | frames **8**, dual 7, walls 6, ductility-limited walls 3.5, confined or reinforced masonry 3 |
| R0, steel | Table 10 | SMF 8, IMF 5, OMF 4, SCBF 7, OCBF 4, EBF 8 |
| R | 22–24 | R = R0·Ia·Ip (irregularity factors from Tables 11 and 12, the lowest applies) |
| Static method limits | 33.2 | any structure in zone 1; elsewhere regular up to 30 m, and bearing-wall RC or masonry up to 15 m |
| Inelastic displacement | 50.1–50.3 | elastic × **0.75·R** (regular) or **0.85·R** (irregular), without the C/R minimum or the minimum base shear |
| Drift limits | Table 14 | **RC 0.007**, steel 0.010, masonry 0.005, timber 0.010, ductility-limited walls 0.004; industrial up to twice |
| Separation | 52.2 | ≥ 2/3 of the sum of displacements and ≥ s = 0.02·Z·S·h ≥ 0.03 m |

- **Seismic weight:** 50 % of live load for categories A and B, 25 % for C, 80 % of storage, 25 % of roofs
  (E.030-2018 art. 26). Status: **to confirm** in the 2026 numbering.
- **Design spectrum for modal analysis:** Sa = Z·U·C·S·g/R. Minimum dynamic base shear as a share of the static
  one (80 % regular, 90 % irregular in 2018). Status: **to confirm** in 2026.

**Against ASCE 7:** a formula changes (single site factor S on a 475-year Z, instead of Fa and Fv on MCE
values); values change (R0 = 8 for RC frames equals ASCE's R; drift 0.007 is about a third of ASCE's 0.020);
new procedures (Ts check by H/V; mandatory isolation of A1 hospitals; C/R floor).

### 3.2 E.020 Cargas (2006)

| | |
|---|---|
| Legal instrument | DS 011-2006-VIVIENDA (RNE). No later amendment found (searches of El Peruano and gob.pe, 2026). |
| Mother | Its own, older than and unrelated to ASCE 7 |
| Access | Official RNE compendium on gob.pe (blocked to automated readers during this audit); third-party copies |

- **Live loads** (Table 1): dwellings **2.0 kPa** (200 kgf/m²), offices **2.5 kPa** (250 kgf/m²) except
  archives and computer rooms; corridors and stairs by use; roofs up to 3° slope 1.0 kPa. Status: dwellings,
  offices **to confirm** (common knowledge in Peruvian practice; one third-party copy shows the roof value).
- **Partitions:** a uniform equivalent load when partitions are not located (§2.5 or 3.3, **to confirm**).
- **Wind** (ch. 3): Vh = V·(h/10)^0.22 with V from the national map, not less than 75 km/h; pressure
  Ph = 0.005·C·Vh² (kgf/m², Vh in km/h) with shape factors C. Status: **to confirm**. An old, own method, silent
  on gust factor and exposure categories.
- **Combinations** live in the material codes (E.060, E.090), not in E.020.

### 3.3 E.060 Concreto Armado (2009)

| | |
|---|---|
| Legal instrument | DS 010-2009-VIVIENDA. A 2019 "Propuesta de Norma E.060" (SENCICO, distributed by the CIP) keeps the 2009 load factors; no approving resolution found up to 2026-11. |
| Mother | ACI 318-05/08 chapter structure, with **ACI 318-99-era load and φ factors** |
| Access | Official (RNE on gob.pe); the 2019 proposal on cip.org.pe (read) |

- **Combinations** (9.2): U = **1.4·CM + 1.7·CV**; with seismic at strength level U = **1.25·(CM + CV) ± CS** and
  0.9·CM ± CS; wind at service level 1.25·(CM + CV ± CVi), 0.9·CM ± 1.25·CVi. Status: read in the 2019 proposal;
  the 2009 values are the same per Peruvian practice (**cross-read with theses**, to confirm against the 2009 PDF).
- **φ** (9.3.2): flexure 0.90; compression with spirals 0.75, other 0.70 (rising to 0.90 at low axial load);
  **shear and torsion 0.85**; bearing 0.70. Status: as above.
- **Seismic chapter 21:** special frames and walls, plus Peru's ductility-limited wall buildings (with E.030).
- **Implementation:** a profile on the ACI mother with its own combinations and φ (data), as CIRSOC 201-2005 had.
  The pair (1.4/1.7, φ_v 0.85) gives about the same shear demand-to-capacity as (1.2/1.6, φ_v 0.75): for D = L,
  3.10/0.85 = 3.65 against 2.80/0.75 = 3.73.

---

## 4. Chile

Chilean norms (NCh) are written by the Instituto Nacional de Normalización (INN) and become mandatory when a
ministry declares them official by decree. The Ley General de Urbanismo y Construcciones (art. 2) requires that
mandatory technical norms be **published on the internet free of charge**, which the 2026 decrees repeat; the
2026 and 2025 texts were not yet found on a free official viewer during this audit (MINVU's viewer at
normastecnicas.minvu.cl was not checked for them).

### 4.1 Seismic: NCh433 Of1996 Mod2009 + DS 61 (in force), and NCh433:2026 (from 2027-02-10)

**Identity**

| | |
|---|---|
| In force | NCh433.Of1996 Mod2009 ("NCh433:2010", declared by Decreto Exento 406 of 2010-06-08, DO 2010-06-12), modified by **DS 61 (V. y U.) of 2011-11-02** ("Reglamento que fija el diseño sísmico de edificios", which repealed DS 117 of 2010) |
| New edition | **NCh433:2026**, declared official by **Decreto Exento 28 (MINVU), 2026-07-31, DO 2026-08-10**; applies after six months, i.e. from **2027-02-10**, when the 2010 declaration lapses (resolutions 2 and 3 of the decree). Status: read in the Diario Oficial. |
| What 2026 changes (University of Chile news, 2026) | merges NCh433 and DS 61, which "were not fully compatible"; finer site characterisation; near-fault provisions for active faults (e.g. San Ramón); adjusted spectra; updated provisions for timber, steel and precast; modified drift limits for some systems. No numbers published outside the norm. |
| Mother | Its own (Chilean spectral form by Arias and Hidalgo; strict drift control) |
| Access | 1996/2009 + DS 61: free consolidated copy (university-hosted, read); DS 61 on LeyChile (legal, read). 2026: only a third-party copy (Scribd, not opened) and the 2022 public-consultation draft on consultapublica.cl (official draft, read). |

**Values in force (NCh433 Mod2009 + DS 61)**, all read in the consolidated text:

| Item | Clause | Value |
|---|---|---|
| Zones, Ao | Table 6.2 | zone 1 0.20 g, zone 2 0.30 g, zone 3 0.40 g |
| Importance I | Table 6.1 | category I 0.6, II 1.0, III 1.2, IV 1.2 |
| Soil (DS 61) | Table 4.2 | A Vs30 ≥ 900 m/s; B ≥ 500; C ≥ 350; D ≥ 180; E < 180; F special |
| Soil parameters | Table 6.3 | S / To / T′ / n / p: A 0.90/0.15/0.20/1.00/2.0; B 1.00/0.30/0.35/1.33/1.5; C 1.05/0.40/0.45/1.40/1.6; D 1.20/0.75/0.85/1.80/1.0; E 1.30/1.20/1.35/1.80/1.0 |
| Amplification | 6.3.5.2 | α = [1 + 4.5·(Tn/To)^p] / [1 + (Tn/To)³] |
| Modal spectrum | 6.3.5.1 | Sa = S·Ao·α / (R*/I) |
| Reduction | 6.3.5.3 | R* = 1 + T*/(0.10·To + T*/Ro); for wall buildings R* = 1 + N·Ro/(4·To·Ro + N) |
| Static coefficient | 6.2.3 | C = 2.75·S·Ao/(g·R)·(T′/T*)^n |
| Limits on C | 6.2.3.1, 6.3.7 | Cmin = Ao·S/(6g); Cmax (Table 6.4) by R: 2 → 0.90, 3 → 0.60, 4 → 0.55, 5.5 → 0.40, 6 and 7 → 0.35, times S·Ao/g |
| R, Ro (Table 5.1) | 5.7 | RC frames **R = 7, Ro = 11**; RC walls 7/11; steel SMF 7/11, IMF 5/6, OMF 4/5, SCBF 5.5/8, EBF 6/10; timber 5.5/7; confined masonry 4/4 |
| Drift | 5.9.2–5.9.3 | interstorey drift at the centre of mass **≤ 0.002·h**, computed with the **reduced** design forces; at any point, not more than 0.001·h above the centre-of-mass value |
| RC wall design displacement | 5.9.5 (DS 61) | roof displacement δu = elastic displacement spectrum Sde at the cracked period, with Cd* by soil (Table 6.5): it drives the boundary-element check of DS 60 |

The formulas of α, R* and C are garbled in the text extraction; their form above is the standard one and must be
checked against the printed page (**cross-read** only with the 2022 draft, which keeps the same equations
10–12).

**The 2022 draft (direction of NCh433:2026, not the final text):** Vs30 and site period Tg classify soils
(A ≥ 900 m/s and Tg < 0.15 s; B ≥ 500 and < 0.30; C ≥ 350 and < 0.40; D ≥ 180 and < 1.0; E < 180); the centre-of-mass
drift stays at 0.002; the drift at any point becomes ≤ 0.003·h and ≤ the centre-of-mass value + 0.001·h; the
spectrum keeps α and R*. Until the final text is read, a 2026 profile can only be `draft`.

**Against ASCE 7:** a new procedure throughout. The drift check (0.002 with reduced forces) is the strictest in
the family and is what makes Chilean buildings wall-dominated; Cmax caps the base shear so that soft-soil
spectra do not govern strength.

### 4.2 Wind: NCh432.Of71 (in force) and NCh432:2025 (from 2027-02-18)

- **NCh432.Of71**, declared by Decree 994 (MOP) of 1971-11-08: own 1971 method (basic pressure by height,
  shape factors). The 2010 revision was never made official.
- **NCh432:2025** "Diseño estructural – Cargas de viento", declared official by **Decreto Exento 584 (MOP),
  2026-07-28, DO 2026-08-18**; it and the repeal of NCh432.Of71 apply **six months after publication, from
  2027-02-18** (art. 4). Requested by the Colegio de Ingenieros and the Asociación de Ingenieros Civiles
  Estructurales (AICE). Status: read in the Diario Oficial.
- **Mother:** ASCE 7-22 (secondary sources: Meteored and the existing Stabileo lineage table). Text not found
  anywhere (still on the purchase list).
- **Open question for implementers:** ASCE 7-22 wind is strength level, factored by 1.0. The Chilean combination
  norm NCh3171 historically factored wind by 1.6 (ASCE 7-05 style). Whether the new NCh3171 or NCh432:2025 itself
  resolves this must be read before encoding.

### 4.3 Loads and combinations: NCh1537 and NCh3171

- **NCh1537:2009** (reissue of NCh1537.Of86, declared by Decree 212 of 1986-11-07): dwellings general areas
  **2.0 kPa**, balconies and stairs 2.5; offices private without equipment **2.5 kPa**, public or with equipment
  5.0; corridors and public areas 4.0; roofs 1.0 kPa reducible by area to ≥ 0.3 kPa; movable partitions as an
  equivalent load ≥ 1 kPa, not needed when the live load ≥ 4 kPa (§5.2). Status: read in the Of86 text
  (third-party copy); **to confirm** that 2009 kept them (MINVU viewer).
- **NCh3171** "Diseño estructural – Disposiciones generales y combinaciones de cargas": the new edition (2017
  per INN's catalogue) replaced NCh3171:2010 by **Decreto Exento 54 (MINVU), 2024-10-08, DO 2024-10-17**,
  applying six months after publication (about 2025-04-17). Status: decree read; norm text not read.
- **Combinations** (NCh3171:2010, LRFD, **to confirm** for the new edition): 1.4D; 1.2D + 1.6L + 0.5(Lr or S or R);
  1.2D + 1.6(Lr or S or R) + (L or 0.8W); 1.2D + 1.6W + L + 0.5(Lr or S or R); **1.2D + 1.4E + L + 0.2S**;
  0.9D + 1.6W; **0.9D + 1.4E**. The factor 1.4 on E is Chile's own, because NCh433 forces are at a reduced level.

### 4.4 Concrete: DS 60 (2011) with ACI 318S-08; NCh430

- **DS 60 (V. y U.) of 2011-11-02** (repealed DS 118 of 2010): reinforced concrete is designed with **ACI 318S-08**
  "with the adjustments of article 3" until INN publishes the national norm and it is declared official (art. 1
  and 6). Every reference in the OGUC to NCh430 means DS 60 (art. 4). Status: read on LeyChile.
- **Chilean adjustments** (art. 3, from the 2010 earthquake panel): covers (7.7.1–7.7.3); chapter 21 for walls:
  axial load limit in special walls, boundary elements triggered by the design displacement δu of NCh433 5.9.5,
  a compressive strain limit of 0.008, confinement and minimum thickness of boundary zones. Status: **to
  confirm** (the clause tables are images missing from the LeyChile text; MINVU's PDF link returned an HTML page).
- **No newer adoption found** (ACI 318-19 or a new NCh430) up to 2026-11.
- **Implementation:** an ACI 318-08 profile (shared with NSR-10 Título C) plus a Chilean wall hook fed by the
  NCh433 displacement spectrum.

### 4.5 Industrial: NCh2369:2025 (for reference)

Declared official by Decreto 12 exento (MINVU), 2026-02-27, DO 2026-03-09 (except clauses 4.6.2, C.4.6.2 and C.11.6);
Decreto 36 exento of 2026-09-07 extended the entry into force from six to **eighteen months** and lets projects
under way use either 2003 or 2025. Not a building code, but the seismic code for industrial structures, which
Chilean users will ask for.

---

## 5. Other countries, briefly

| Country | What exists (in force unless noted) | Mother code | Access |
|---|---|---|---|
| Ecuador | NEC-15: NEC-SE-CG (non-seismic loads), NEC-SE-DS (seismic hazard: zones Z 0.15 to ≥ 0.50, η 1.8 coast / 2.48 highlands / 2.6 Amazon, Tc = 0.55·Fs·Fd/Fa; values **to confirm**), NEC-SE-HM (concrete), NEC-SE-AC (steel); MIDUVI ministerial agreement of 2014–2015 (number **to confirm**). No newer edition found. | ASCE 7-10 for loads and the spectrum form; ACI 318 for concrete; AISC 360/341 | Official and free (MIDUVI / habitatyvivienda.gob.ec, **to confirm**) |
| Venezuela | COVENIN 1756-1:2001 (seismic, FUNVISIS), 2002-88 (criteria and minimum loads), 2003-89 (wind), 1753-2006 (concrete), 1618:1998 (steel). A 1756-1 draft (2017–2019) was never approved. | own spectral form close to NEHRP; 1753 adapts ACI 318-05; 1618 adapts AISC | 1756 free on FUNVISIS (IAEE World List) |
| Costa Rica | CSCR-2010, revision 2014 (Colegio Federado de Ingenieros y Arquitectos, CFIA; made official by executive decree). **CSCR-2025** approved by the CFIA assembly 2025-11-24, with a chapter for buildings of 20 storeys and more; the presidential decree was still unpublished in Sept 2026. Wind: CFIA's 2013 wind guidelines. | own spectra (FED, dynamic spectral factor by ductility); concrete refers to ACI 318 | CSCR free from the CFIA |
| Guatemala | AGIES NSE 2018 (NSE 1 to 8), binding through CONRED's NRD-1; NSE 2024 published on CONRED's site in Feb 2026 (NSE 3-2024 still marked beta). | ASCE 7 for NSE 2 and 3 (two-parameter maps Scr, S1r); ACI 318 for NSE 7.1; AISC for 7.5 | Official and free (conred.gob.gt) |
| Other Central America and Caribbean | Panama REP, Nicaragua RNC-07, El Salvador, Honduras CHOC, Dominican Republic R-001, Cuba NC 46:2017: not audited. | mostly ASCE 7 and ACI 318 | not checked |
| Bolivia | NBDS-2023, Norma Boliviana de Diseño Sísmico (RM 271, Ministerio de Obras Públicas, 2023-11-27), succeeding the GBDS 2018/2020 guides; concrete NB 1225001 (2017, 2020 editions), loads NB 1225002 (status not found). | ASCE 7 style hazard; NB 1225001 follows ACI 318-14 (per a Bolivian paper on GBDS 2020) | GBDS 2020 free (UAJMS university copy); NBDS-2023 **to confirm** |
| Uruguay | UNIT 1050:2005 (concrete), UNIT 33:1991 (loads), UNIT 50:1984 (wind), cited in state tenders; no seismic building code found. | UNIT 1050 follows the European (CEB/EHE) tradition (**to confirm**) | UNIT sells them |
| Paraguay | No national structural code found; practice uses ACI 318 and CIRSOC/ASCE through municipal ordinances (Asunción). | | **to confirm** |

---

## 6. RELATIONS

### 6.1 Lineage

| Code | Mother | What it keeps and changes |
|---|---|---|
| NTC CDMX 2023 (all) | its own | Site spectra by coordinates (SASID); three live-load intensities; load factors by occupancy group; performance objectives |
| CFE MDOC Sismo 2015 | its own | National hazard by coordinates (PRODISIS); spectrum with r and k |
| NSR-10 Título A | NEHRP / ASCE 7-05 | Two-period shape with ASCE 7-05 Fa and Fv indexed by Aa = SS/2.5 and Av = S1; 475-year Aa, Av by municipality; TL = 2.4·Fv; drift from elastic forces at 1 %; R reduced by φa·φp·φr |
| NSR-10 Título B | ASCE 7-05 | Combinations (1.6W), wind chapter 6 in SI with I inside qz, minimum 0.40 kN/m²; own live loads and partition loads; volcanic ash G |
| NSR-10 Título C | ACI 318S-08 | DMI/DMO/DES forced by hazard zone |
| E.030-2026 | its own, NEHRP-like site terms | Single S factor; C(T) with TP, TL; C/R ≥ 0.11; drift 0.007 RC from 0.75R/0.85R |
| E.020 (2006) | its own | Wind by an old power law and 0.005·C·V² |
| E.060 (2009) | ACI 318-05/08 structure, ACI 318-99 factors | 1.4/1.7 and 1.25(D + L) ± E; φ shear 0.85, tied 0.70 |
| NCh433 + DS 61 | its own | α(T) with soil parameters; period-dependent R*; drift 0.002 at the centre of mass |
| NCh432:2025 | ASCE 7-22 | Not read |
| NCh3171 | ASCE 7 combinations | 1.4E |
| DS 60 | ACI 318S-08 | Chilean wall rules tied to NCh433's displacement spectrum |
| NEC-15 | ASCE 7-10, ACI 318 | Regional η plateau factor |
| COVENIN 1756 | own, NEHRP-like | |
| CSCR | own | Spectral factor by ductility |
| AGIES NSE 2/3 | ASCE 7 | |

### 6.2 Spectra at a common site

Site: 475-year rock PGA about 0.40 g (0.45 g in Peru, whose zone 4 is the nearest), stiff soil (Vs30 about
350–550 m/s), ordinary occupancy (I = U = 1). NTC CDMX cannot be placed here: it has no zone factor, only SASID site
spectra.

| Code | Site input | Elastic plateau (g) | Corners (s) | Elastic Sa at T = 1 s (g) |
|---|---|---|---|---|
| NSR-10 | Aa = Av = 0.40, profile C (Fa 1.0, Fv 1.4) | 2.5·0.40·1.0 = **1.00** | T0 0.14, TC 0.67, TL 3.36 | 1.2·0.40·1.4 = **0.67** |
| NSR-10 | Aa = Av = 0.40, profile D (Fa 1.1, Fv 1.6) | **1.10** | T0 0.15, TC 0.70, TL 3.84 | **0.77** |
| E.030-2026 | Z4 = 0.45, S2 without Vs30 (S 1.10, TP 0.6, TL 2.0) | 0.45·2.5·1.10 = **1.24** | 0.2TP = 0.12, TP 0.6, TL 2.0 | 0.45·1.5·1.10 = **0.74** |
| E.030-2026 | Z4 = 0.45, S1 (S 1.00, TP 0.4, TL 2.5) | **1.13** | TP 0.4, TL 2.5 | **0.45** |
| NCh433 + DS 61 | zone 3, Ao = 0.40 g, soil C | peak S·Ao·α = **1.17** at 0.36 s | To 0.40, T′ 0.45 | **0.52** |
| NCh433 + DS 61 | zone 3, soil D | peak **1.48** at 0.52 s | To 0.75, T′ 0.85 | **1.00** |
| CFE 2015 (example, Culiacán rock, 2244-year) | PRODISIS | c = 0.42 | Ta 0.10, Tb 0.60, Tc 2.5 | (r = 1) 0.25 |

The Chilean α curve has no flat plateau: it peaks at about 2.8 (soils A–C) to 3.1 (D, E) times S·Ao. The NSR-10 and
E.030 plateaus sit at 2.5 times the site PGA, the NEHRP ratio.

**Design level for an RC moment frame (regular, plateau):**

| Code | Reduction | Design ordinate at the plateau |
|---|---|---|
| NSR-10 profile D | R0 = 7 (DES) | 1.10/7 = **0.157 g**, used ×1.0 in 1.2D + 1.0E + L |
| E.030-2026 S2 | R = 8 | 1.24/8 = **0.155 g**, used ×1.0 in 1.25(D + L) ± E; floor C/R ≥ 0.11 gives ≥ 0.054 g |
| NCh433 soil D | R* = 5.15 at T* = 0.5 s (Ro = 11); static R = 7 | 1.48/5.15 = 0.29 g, **capped** by Cmax = 0.35·1.2·0.40 = **0.168 g** and ≥ Cmin = 0.080 g; then ×1.4 in NCh3171 |
| NTC CDMX | Q = 4, R ≈ 2 (k1 = 1) | c/(Q′·R′) ≈ c/8 on firm ground, at a 250-year intensity |
| ASCE 7-22 | R = 8, Ie = 1 | SDS/8 at 2/3 of a risk-targeted MCE (not the same hazard) |

### 6.3 R for RC moment frames, and drift

| Code | System | R (and companions) | Drift limit | How drift is computed |
|---|---|---|---|---|
| ASCE 7-22 | special RC moment frame | R 8, Ω0 3, Cd 5.5 | 0.020·hsx (Risk Category II) | Cd·δe/Ie |
| NTC CDMX 2023 | frame, high ductility | Q 4 × R (R0 2.0, k1 0.8–1.25, + k2) | γSV **0.030**; γOI 0.0075; frequent 0.002 or 0.004 | drift × Q·R′, with load factors |
| NSR-10 | DES frame | R0 7, Ω0 3 (× φa·φp·φr) | **0.010** | unreduced elastic forces; × 0.7 if cracked sections |
| E.030-2026 | RC frames | R0 8 (× Ia·Ip) | **0.007** | × 0.75·R regular, 0.85·R irregular |
| NCh433 + DS 61 | RC frames | R 7, Ro 11 (R* by period) | **0.002** at the centre of mass (+0.001 elsewhere) | reduced design forces, not amplified |
| NEC-15 | special RC frame | R 8 (**to confirm**) | 0.020 (**to confirm**) | 0.75·R·δe (**to confirm**) |

To compare the limits on one basis, express them as allowed elastic drift under the reduced forces for an R ≈ 8
frame: ASCE 0.020/5.5 = 0.0036; NTC 0.030/8 = 0.0038; NSR-10 0.010 under unreduced forces is 0.010/8 =
0.0013 under reduced ones (0.0018 with the 0.7 cracking factor); E.030 0.007/(0.75·8) = 0.0012; NCh433 0.002
with R* ≈ 5–10, the strictest. **NSR-10, E.030 and NCh433 are three to four times stricter than ASCE 7 on
drift**, which governs member sizes in those countries; a Stabileo check that applies ASCE's limit to them
would be unsafe.

### 6.4 Live loads and partitions

| kN/m² | NTC CDMX 2023 (Wm / Wa) | NSR-10 | E.020 | NCh1537 | ASCE 7-22 | CIRSOC 101-2025 |
|---|---|---|---|---|---|---|
| Dwellings | 1.9 / 1.0 | 1.8 | 2.0 (to confirm) | 2.0 | 1.92 | 2.0 |
| Offices | 2.5 / 1.8 | 2.0 | 2.5 (to confirm) | 2.5 (5.0 public or with equipment) | 2.39 | 2.5 |
| Corridors, offices | 3.5 / 1.5 | 3.0 | | 4.0 | 3.83 (above ground floor) | |
| Partitions | not included; weighed separately (6.1.1.2) | 2.0 offices, 3.0 dwellings with masonry (dead load) | equivalent load (to confirm) | ≥ 1.0 movable, none from 4 kPa | 0.72, none from 3.83 | 0.75, none from 3.85 |
| Live load in the seismic mass | Wa (1.0 dwellings, 1.8 offices) | none (25 % of storage) | 25 % (C), 50 % (A, B) (to confirm) | per NCh433: 25 % to 50 % (to confirm) | storage 25 %, partitions | |

- **NSR-10 asks for less** uniform live load on offices (2.0) than all the others, and for **far more
  partition load** (masonry).
- NTC's Wa is the only explicit seismic live load in the family: it puts about 50 % to 70 % of Wm in the mass.

### 6.5 Combinations, dead and live with G = Q = 1

| | NTC (Group B) | NTC (Group A) | NSR-10 | E.060 | NCh3171 | ASCE 7-22 |
|---|---|---|---|---|---|---|
| D + L | 1.3 + 1.5 = **2.80** | 1.5 + 1.7 = **3.20** | **2.80** | 1.4 + 1.7 = **3.10** | **2.80** | **2.80** |
| D = 3L | **5.40** | | **5.20** | **5.90** | **5.20** | **5.20** |
| Seismic | 1.1(D + Wa + E) | 1.1(D + Wa + E) | 1.2D + 1.0E + L (0.5L) | 1.25(D + L) ± E | 1.2D + 1.4E + L + 0.2S | 1.2D + Ev + Eh + 0.5L |
| Wind factor | 1.1 (accidental) | 1.1 | 1.6 (1.3 without Kd) | 1.25 (service) or 1.0 (strength) | 1.6 (to confirm against NCh432:2025) | 1.0 |

Pairing with φ: E.060's higher factors go with higher φ in shear (0.85) and lower in tied columns (0.70); the
demand-to-capacity ratios come out within 2 % to 11 % of ACI 318-08/19 for D = L.

### 6.6 Concrete codes against ACI 318-19

| Topic | ACI 318-19 | NTC Concreto 2023 | NSR-10 C | E.060 (2009) | DS 60 (Chile) |
|---|---|---|---|---|---|
| Base | | own | ACI 318S-08 | ACI 318-05/08 layout | ACI 318S-08 + adjustments |
| φ flexure | 0.90 | FR 0.9 (to confirm) | 0.90 | 0.90 | 0.90 |
| φ shear | 0.75 | FR 0.75 (to confirm) | 0.75 | **0.85** | 0.75 |
| φ tied compression | 0.65 | FR 0.65 unconfined, 0.75 confined (to confirm) | 0.65 | **0.70** | 0.65 |
| One-way shear without stirrups | size effect λs and ρw (22.5.5.1) | own expression | 0.17·√f′c (no size effect) | 0.17·√f′c | 0.17·√f′c |
| Load factors paired | 1.2D + 1.6L | 1.3D + 1.5L (B) | 1.2D + 1.6L | 1.4D + 1.7L | 1.2D + 1.6L |
| Seismic classes | ordinary, intermediate, special | low, medium, high (ch. 6–8) | DMI, DMO, DES (forced by zone) | ch. 21 | ch. 21 + Chilean walls |
| Minimum f′c | 17 MPa (21 in special) | 20–25 MPa by class (to confirm) | 17 (21 DMO/DES) | 17 (21 seismic, to confirm) | as ACI 318-08 |

The 318-08 shear without size effect matters for deep members: a University of Chile thesis on foundations
found the 318-08 one-way shear capacity on average about 3.4 times the 318-19 value with size effect, in its
sample of thick footings. NSR-10, E.060, DS 60 (and CIRSOC 201-2005) all sit on the 318-08 side.

### 6.7 Rules one code has and others leave silent

**From NTC CDMX 2023**
- three live-load intensities (Wm, Wa, W) instead of combination factors;
- performance matrix with frequent, base and infrequent intensities, and a non-structural damage limit
  (0.002 / 0.004) under the frequent earthquake;
- overstrength computed from redundancy and period (R = k1·R0 + k2) rather than tabulated;
- ductility reduction depending on site softness (Q′ > Q possible for k < 1);
- mandatory load tests for crowd buildings; hail load on roofs;
- wind pressure with altitude-corrected air density (0.47 in place of 0.613).

**From NSR-10**
- drift checked on unreduced elastic forces with an explicit cracked-section factor of 0.7;
- dissipation class imposed by hazard zone;
- R reduced by explicit irregularity and redundancy factors φa, φp, φr;
- volcanic ash load G on roofs;
- partition loads by occupancy and wall type;
- seismic vulnerability evaluation of masonry dwellings (AIS 410).

**From E.030-2026**
- a floor on C/R (0.11);
- site period from H/V measurements, with a rule that shifts the soil class (Ts > 0.65·TP);
- mandatory base isolation for new major hospitals in high zones;
- displacement amplification 0.75·R or 0.85·R by regularity;
- separation s = 0.02·Z·S·h.

**From NCh433 + DS 61**
- period-dependent reduction R*;
- base shear bounded below and above (Cmin, Cmax by R);
- the 0.002 centre-of-mass drift and the 0.001 torsional increment;
- the elastic displacement spectrum (with Cd*) as the design roof displacement for RC walls;
- importance 0.6 for low-occupancy buildings (NSR-10 and E.030 never go below 1.0);
- near-fault provisions (NCh433:2026, values not read).

**From E.020**
- nothing to borrow; its wind method is obsolete next to ASCE 7 and CIRSOC 102.

---

## 7. What an implementer must do, code by code

| Code | Profile on | Data | Hooks |
|---|---|---|---|
| NTC CDMX Criterios | own | live-load triad table, factors by group | combinations by intensity (Wm in gravity, Wa in accidental) |
| NTC CDMX Sismo | own | Table 4.3.1 (Q, γSV, γOI), Ks, R0/k1 | spectrum 3.1.2, Q′, R, performance objectives by group, drift checks |
| CFE Sismo 2015 | own | | spectrum with r, k, Tc (inputs from PRODISIS) |
| NSR-10 A | ASCE 7-05 seismic | Aa/Av by municipality (1,100 municipalities, Appendix A-4), Fa/Fv, R0 tables | spectrum with TL = 2.4·Fv; R = φa·φp·φr·R0; elastic drift check |
| NSR-10 B | ASCE 7-05 | combinations, live and partition tables, wind map | wind chapter B.6 = ASCE 7-05 ch. 6 (needs a 7-05 wind hook, not 7-22) |
| NSR-10 C, DS 60 | ACI 318-08 (on ACI 318-19) | φ, 318-08 shear and development | Chilean wall boundary elements (DS 60) |
| E.030-2026 (and 2018) | own | Z, S, TP, TL, U, R0, Ia, Ip, drift table | C(T), C/R floor, 0.75R/0.85R, H/V soil shift |
| E.020 | own | live table | wind 0.005·C·V² |
| E.060 | ACI 318-08 | 1.4/1.7 combinations, φ 0.85/0.70 | |
| NCh433 + DS 61; NCh433:2026 | own | Ao, I, soil table, R/Ro, Cmax, Cd* | α(T), R*, Cmin/Cmax scaling, 0.002 drift; edition chosen by permit date |
| NCh432:2025 | ASCE 7-22 wind | Chilean speeds (unknown) | probably none beyond 7-22 |
| NCh1537, NCh3171 | ASCE 7 combinations | values | 1.4E |

---

## 8. SOURCES

Kind follows METHOD.md: official (issuer or government), legal (gazette or legal repository), university,
handbook (manual, commentary, worked example, draft by the issuer), thirdParty. "Read" means the file was opened
in this audit; "listing" means only a search result or index page was seen.

| # | Code / item | Source | Kind | Access | URL | Status |
|---|---|---|---|---|---|---|
| MX-1 | NTC Criterios y Acciones 2023, full text | IPN ESIA Zacatenco, copy of the 2023-11-06 publication | university | free | https://uteycv.esiaz.ipn.mx/comunidad/estructuras/comunicados/NTC%2006.nov.2023_edificacion.pdf | read |
| MX-2 | NTC 2023 publication and entry dates | CDMX regulations registry | official | free (refused connection from outside Mexico) | https://regulaciones.cdmx.gob.mx/mejora/public/regulacionPdf/605 | listing |
| MX-3 | NTC Sismo 2023, version of 2023-09-16 | IAEE/IISEE World List of seismic regulations | university (research institute) | free | https://iisee.kenken.go.jp/worldlist/34_Mexico/Mexico%202023-09-16%20NTC-SISMO%20-%20Para%20Entrega.pdf | read |
| MX-4 | SASID site spectra | UNAM / ISC | official | free | https://sasid.unam.mx/webNormasCDMX/ | listing |
| MX-5 | NTC Concreto with comments | ISC CDMX | official | free (refused connection) | https://www.isc.cdmx.gob.mx/storage/app/uploads/public/62d/849/10e/62d84910ed7a6795449961.pdf | not read |
| MX-6 | NTC Sismo with comments (earlier edition) | PAOT CDMX | official | free | https://paot.mx/centro/normas_a/2022/2%20NORMAS%20TECNICAS%20COMPLEMENTARIAS%20PARA%20DISENO%20POR%20SISMO%20CON%20COMENTARIOS.pdf | listing |
| MX-7 | CFE Sismo 2015 | UNICLA copy | university | free | https://uniclanet.unicla.edu.mx/assets/contenidos/437020250505222242.pdf | listing (from the 2026-11-28 survey) |
| MX-8 | CFE Sismo 2015 worked spectrum (PRODISIS) | Congreso de Sinaloa tender, spectral study | handbook (worked example) | free | https://www.congresosinaloa.gob.mx/images/fpage/single/licitaciones/HCES-SG-OP-LPN-001-2022/documentos/proyecto-ingenieria/Copia_de_ESNSIS_Estudio_de_espectro_sismico.pdf | listing |
| MX-9 | CFE Viento 2020 | academia.edu | thirdParty | free with account | https://www.academia.edu/99055261 | listing |
| CO-1 | NSR-10 Título A | IDRD (Bogotá) copy of the AIS edition | official | free | https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/titulo-a-nsr-100.pdf | read |
| CO-2 | NSR-10 Título B | IDRD | official | free | https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/2titulo-b-nsr-100.pdf | read |
| CO-3 | NSR-10 Título C | IDRD | official | free | https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/3titulo-c-nsr-100.pdf | read |
| CO-4 | Decree 926 of 2010 | Cancillería normograma | legal | free | https://www.cancilleria.gov.co/sites/default/files/Normograma/docs/pdf/decreto_0926_2010.pdf | listing |
| CO-5 | Decree 1401 of 2023 | MVCT | official | free (PDF is a scan) | https://minvivienda.gov.co/normativa/decreto-1401-2023 | read (page) |
| CO-6 | Decree 1580 of 2023 | MVCT | official | free | https://minvivienda.gov.co/sites/default/files/normativa/1580_2023.pdf | read |
| CO-7 | Decree 1711 of 2021 | DMS Jurídica | legal | free | https://www.dmsjuridica.com/buscador_20179478954/legislacion/decretos/?p=55763 | read (summary) |
| CO-8 | Decree 1166 of 2025 (cites NSR-10 with 1401/1580) | Camacol copy | thirdParty | free | https://camacol.co/sites/default/files/descargables/DECRETO%201166%20DEL%204%20DE%20NOVIEMBRE%20DE%202025%20MVCT.pdf | read |
| CO-9 | NSR-10 update, AIS 100-24 review, amendment list | MVCT knowledge portal, 2026 article | official | free | https://conocimiento.minvivienda.gov.co/sites/default/files/2026-07/Art%C3%ADculo%20NSR.%20Actualizaci%C3%B3n%2C%20Retos%2C%20Alcances%20y%20Transformaciones%20para%20el%20Territorio%20Colombiano.pdf | read |
| CO-10 | Decree 945 of 2017 and A.11 | Servicio Geológico Colombiano | official | free | https://www2.sgc.gov.co/ProgramasDeInvestigacion/geoamenazas/Documents/NSR-10/Capito-A11-Instrumentacion-Sismica-Y-Decreto-945-2017%20.pdf | listing |
| PE-1 | RM 183-2026-VIVIENDA | MVCS on gob.pe | official | free | https://cdn.www.gob.pe/uploads/document/file/9902956/8081915-rm-183-2026-vivienda-modifica-norma-tecnica-e-030.pdf | read |
| PE-2 | E.030-2026 full text | MVCS on gob.pe | official | free | https://cdn.www.gob.pe/uploads/document/file/9902957/8081915-nt-e-030-diseno-sismorresistente-2026.pdf | read |
| PE-3 | RM 183-2026 and RM 217-2026 notices | El Peruano | legal | free | https://busquedas.elperuano.pe/dispositivo/NL/2521423-1 | listing |
| PE-4 | E.060 proposal 2019 | Colegio de Ingenieros del Perú (SENCICO draft) | handbook (draft) | free | https://www.cip.org.pe/publicaciones/2021/enero/portal/e.060-concreto-armado-sencico.pdf | read |
| PE-5 | E.060-2009 (DS 010-2009-VIVIENDA) | RNE compendium on gob.pe | official | free (blocked to automated readers) | https://www.gob.pe/institucion/munisantamariadelmar/informes-publicaciones/2619713-e-060-concreto-armado-ds-n-010-2009 | not read |
| PE-6 | E.020 (2006) | academia.edu copy | thirdParty | free with account | https://www.academia.edu/36667604/NORMAS_LEGALES | listing |
| CL-1 | NCh433:2026 declared official (Dec. Ex. 28, MINVU) | Diario Oficial 2026-08-10 | legal | free | https://www.diariooficial.interior.gob.cl/publicaciones/2026/08/10/44521/01/2850138.pdf | read |
| CL-2 | Same decree | LeyChile (BCN) | legal | free | https://www.bcn.cl/leychile/navegar?idNorma=1226873 | read (JSON service) |
| CL-3 | NCh432:2025 declared official (Dec. Ex. 584, MOP) | Diario Oficial 2026-08-18 | legal | free | https://www.diariooficial.interior.gob.cl/publicaciones/2026/08/18/44527/01/2852017.pdf | read |
| CL-4 | NCh3171 new edition (Dec. Ex. 54, MINVU) | Diario Oficial 2024-10-17 | legal | free | https://www.diariooficial.interior.gob.cl/publicaciones/2024/10/17/43975/01/2555768.pdf | read |
| CL-5 | NCh2369:2025 (Dec. 12) and its extension (Dec. 36) | Diario Oficial 2026-03-09 and 2026-09-10 | legal | free | https://www.diariooficial.interior.gob.cl/publicaciones/2026/03/09/44395/01/2778372.pdf ; https://www.diariooficial.interior.gob.cl/publicaciones/2026/09/10/44547/01/2868655.pdf | read |
| CL-6 | DS 60 (2011), concrete | LeyChile (BCN) | legal | free | https://www.bcn.cl/leychile/navegar?idNorma=1034100 | read (clause tables missing) |
| CL-7 | DS 61 (2011), seismic | LeyChile (BCN) | legal | free | https://www.bcn.cl/leychile/navegar?idNorma=1034101 | read |
| CL-8 | DS 60 PDF | MINVU | official | free (link returned HTML) | https://www.minvu.gob.cl/elementos-tecnicos/decretos/d-s-n-60-v-y-u-2011/ | not read |
| CL-9 | NCh433 Of1996 Mod2009 + DS 61 consolidated | ingenieria-civil.github.io | university (community, provenance stated) | free | https://ingenieria-civil.github.io/chile/normas/00-NCh-433-Of-1996-Mod-2009-DS-61-2011-refundido.pdf | read |
| CL-10 | prNCh433 2022 public consultation | consultapublica.cl (INN) | handbook (issuer's draft) | free | https://www.consultapublica.cl/PdfDoc/NCh00433-2022-043.pdf | read |
| CL-11 | What NCh433:2026 changes | Universidad de Chile news | university | free | https://uchile.cl/noticias/245852/nueva-nch433-que-cambia-en-el-diseno-sismico-de-edificios- | read |
| CL-12 | NCh1537.Of86 (reissue text) | ingsoluciones.cl | thirdParty | free | https://ingsoluciones.cl/wp-content/uploads/2025/08/norma-nch1537-cargas-permanentes-y-sobrecargas-de-uso-en-edificios.pdf | read |
| CL-13 | MINVU technical norms viewer | MINVU | official | free | https://normastecnicas.minvu.cl/ | not checked |
| CL-14 | NCh433:2026 | Scribd | thirdParty | account | https://www.scribd.com/document/1057180206/NCh-433-2026 | not opened, not to be downloaded |
| CL-15 | ACI 318-08 vs 318-19 shear in footings | Universidad de Chile thesis | university | free | https://repositorio.uchile.cl/handle/2250/175989 | listing |
| OT-1 | CSCR-2025 status | CRHoy, 2026-09-07 | thirdParty (press) | free | https://crhoy.com/nacionales/presidencia-tiene-pendiente-desde-2025-publicar-decreto-de-nuevo-codigo-sismico/ | listing |
| OT-2 | AGIES NSE 2024 | CONRED | official | free | https://conred.gob.gt/wp-content/uploads/2026/02/NSE-2-2024-Demandas-estructurales-y-condiciones-de-carga-.pdf | listing |
| OT-3 | AGIES NSE 2018 | IAEE/IISEE World List | university | free | https://iisee.kenken.go.jp/worldlist/66_Guatemala/NSE-2-2018-Demandas-estructurales-y-condiciones-de-carga.pdf | listing |
| OT-4 | COVENIN 1756 availability | IAEE/IISEE World List | university | free | https://iisee.kenken.go.jp/worldlist/Web/58_Venezuela.htm | listing |
| OT-5 | Bolivia NBDS-2023 | Global Earthquake Model, seismic regulations | thirdParty | free | https://www.globalquakemodel.org/seismic-regulations/bolivia | listing |
| OT-6 | Bolivia GBDS 2020 | Universidad Autónoma Juan Misael Saracho | university | free | https://www.uajms.edu.bo/relinter/wp-content/uploads/2020/10/SISMICO_2020.pdf | listing |
| OT-7 | Uruguay codes cited in tenders | Compras Estatales | official | free | https://www.comprasestatales.gub.uy/Aclaraciones/aclar_llamado_985182_8.pdf | listing |
| OT-8 | Ecuador NEC-SE-CG copy | Universidad Nacional de Chimborazo | university | free | https://moodle.unach.edu.ec/pluginfile.php/4392938/mod_folder/content/0/4.%20NEC-SE-CG-Cargas-NO%20Si%CC%81smicas.pdf | listing |

**Three-source status today.** No value above reaches weight 6 yet. The ones closest: NSR-10 values (official
copy, weight 3, plus ASCE 7-05 for Fa/Fv, weight 2); E.030-2026 (official, 3); NCh433 + DS 61 (university copy 2 +
LeyChile for DS 61 text 2 + the 2022 draft for the equations). The next pass should add, per code, a worked
example (university theses with solved buildings exist for all four countries) and a second faithful copy.

**Purchase or request list for this family:** NCh432:2025 and NCh433:2026 (INN; by law they must become free —
ask MINVU/MOP for the free publication first); CFE MDOC Sismo 2015 / Viento 2020 (CFE/INEEL); NTC Concreto and
NTC Viento 2023 (free, need a connection from Mexico or a mirror).
