# Earlier CIRSOC editions

Stabileo designs with the CIRSOC editions in force nationally. This page records the earlier generations:
- their legal status;
- the differences that change a result;
- what offering them as a choice would take.

The priority stays the current editions. The earlier ones are documented so that a project in a jurisdiction that
still uses them, or a review of an existing building, can later run on the edition that applies, and so that a
model can be compared under two editions.

Every value below was read in the official INTI text of both editions. Pages whose symbols the text extraction
loses were rendered and read as printed. Values that are not marked "to confirm" carry two official sources at
least, plus the code's own commentary or its mother code.

## Three generations

INTI groups the codes in generations.

| Generation | Approved by | In force from | Main codes |
|---|---|---|---|
| First | Res. 977/1983, ratified by Res. 621/1984 and updated by Res. 168/1985 (Ministry of Public Works and Services) | 1983 | CIRSOC 101 (1982), 102 (1982; its Part 1 cites a 1994 edition), 201 (1982; the INTI scan is the December 1984 printing), 301 (the INTI copy is the December 1984 edition); INPRES-CIRSOC 103 (1983; CIRSOC 301 cites a 1991 edition) |
| Second | Res. 247/2012 (Secretariat of Public Works) | 1 January 2013 | CIRSOC 101, 102, 104, 201 and 301 (2005); INPRES-CIRSOC 103 Parts II and IV (2005); 302 (2005); 108, 304, 305, 308 and 501 (2007); 303 (2009); 701 and 704 (2010) |
| Third | Res. 30/2019 (INPRES-CIRSOC 103 Parts I and IV, CIRSOC 306 and 401); Res. MOP 112/2023, corrected by 170/2023 (301-2018 and INPRES-CIRSOC 103 Part II-2021); Res. 11/2026 (101 and 102-2025, 200-2024, 201-2025) | 2019 to 2026 | the editions Stabileo implements, and 103 Part IV, which Stabileo does not use |

CIRSOC 104-2005 (snow and ice) has no later edition and is still the one in force. INPRES-CIRSOC 103 Part II-2005
(seismic concrete) was followed by the 2021 edition, Anexo XVII of Res. MOP 112/2023 as Res. 170/2023 corrected it.

## Why the earlier editions still matter

- **National public works.** Res. 247/2012 (art. 1) binds "todas las obras públicas de carácter nacional".
  Res. 11/2026 puts its codes in force without naming the works it binds.
- **Provinces adopt them on their own.** Both resolutions invite provinces, their municipalities and the City of
  Buenos Aires to adhere for public and private works.
- **No derogation.** Res. 11/2026 neither repeals the 2005 editions nor sets a transition, and does not mention
  projects already started.
- **Local instruments.** INTI publishes thirteen provincial and municipal instruments. All were read on
  29 November 2026; five are scans and were read as images. Their dates run from 2007 to 2024, so none names
  the 2025 editions. Three, however, follow every update on their own.

| Jurisdiction | Instrument | Adopts | Works | Later editions |
|---|---|---|---|---|
| Buenos Aires (province) | Dto. 250/2021 | Res. 247/2012; its annex lists the 2005–2010 codes, and a "103-2005 Part I" that does not exist under that year | provincial public works | not followed |
| Catamarca | Res. 88/2018 (Obras Públicas) | Res. 247/2012 and the 2005 generation, per its recitals; the INTI copy lacks the page with articles 1 and 2 | to confirm | to confirm |
| Chubut | Dto. 1575/2024 | Res. 247/2012 (2005 editions), plus 103 Parts I, III, V and VI, CIRSOC 401 and the bridge codes 801 to 804 of 2019–2023 | provincial public works | not followed |
| Córdoba | Ley 10575/2018 | Res. 247/2012 | provincial public works, and private "where applicable" | **tacit**: a new national code applies unless the Ministry rules otherwise within 60 days of its publication. Without such a ruling, the 2025 editions apply from about 22 March 2026 (to confirm) |
| Entre Ríos | Res. 734/2014 (Planeamiento) | Res. 247/2012 with all its annexes, from 1 January 2015 | provincial public works | not followed |
| Jujuy | Dto. 6487/2010 | "the latest code issued by INPRES" (seismic only) | every construction, under Dto. 991/85 | **automatic** for INPRES codes |
| Mendoza | Dto. 3525/2007 | the whole CIRSOC and INPRES-CIRSOC set "in its most recent versions", by a list a provincial council keeps up to date; it replaced the provincial seismic code CCSR/87 | provincial public works; municipalities invited | through the council's list (to confirm its current state) |
| Rosario (municipality) | Ord. 8993/2012 | the annexes of Res. 247/2012, from 1 January 2013 | public and private | not followed |
| Salta | Res. 136/2008 (Consejo Profesional) | INPRES-CIRSOC 103, editions 1991 or 2005, during a transition to 2005 | plans reviewed by the council | not followed |
| San Juan | Res. 25/2014 (Planeamiento) | the CIRSOC and INPRES-CIRSOC codes of its annex, the 2005–2007 generation; from 8 May 2016 the only ones, replacing the 1983 codes | public and private | not followed |
| Santa Cruz | Ley 3242/2017 | Res. 247/2012 | public and private | **automatic**: "every update or change" |
| Santa Fe | Dto. 1339/2015 | Res. 247/2012 | provincial public works (pliegos) | not followed |
| Tucumán | Ley 7869/2007 | INPRES-CIRSOC 103 (seismic only) | public and private | **automatic** |

- **Not on INTI's list.** The City of Buenos Aires delegates structures to the Reglamentos Técnicos of its building
  code (Ley 6100 and its amendments, approved by resolutions of the planning secretariat). The structural
  regulation and the CIRSOC edition it names could not be read: the portal denies access. A 2025 public-works
  annex of its Ministry of Infrastructure cites CIRSOC 201-2005, 301-2005 and 401-2015, but that is known only
  from a search excerpt. To confirm.

A building designed before 2026, and a project in a jurisdiction that has not adhered, may therefore have to be
checked against the 2005 generation. One designed before 2013 may be on the first.

## What Stabileo has today

- **Bound by default:** the third generation, plus 104-2005.
- **The registry knows the editions.** `web/src/lib/codes/regulation.ts` lists 101, 102 and 201 of 2005, marks
  them as not applied, and forbids mixing clause numbers between editions.
- **CIRSOC 201-2005 φ.** The Basic mode's section calculator computes φ by 201-2005 §9.3.2: spiral 0.70,
  tension-controlled at εt = 0.005. That is the edition the CIRSOC FLEX workbook it is validated against uses.
  The design paths use 2025.

## Differences between the second and third generations that change a result

### Loads: CIRSOC 101-2005 and 101-2025

| Item | 2005 | 2025 | Effect |
|---|---|---|---|
| Partitions | weight to be provided unless the live load exceeds 4 kN/m² (§3.1.5); no minimum value | the same rule (§3.1.4), plus at least 0.75 kN/m², none above 3.85 kN/m² (§4.3.2) | 2025 can add up to 0.75 kN/m² of live load to a light floor |
| Passenger garages | 2.5 kN/m² | 2.0 kN/m² | −20 % |
| Light roofs (≤ 0.5 kN/m²) | no separate class | Lr = 0.45·R1·R2, from 0.203 to 0.765 kN/m² (§4.8.1) | new |
| Unit weights (Tabla 3.1), K_LL (Tabla 4.2), heavy loads, one-way slabs, heavy-roof Lr | same values | same values | none |

### Combinations

In 2005 the strength combinations were in CIRSOC 201 §9.2 (and CIRSOC 301 A.4). In 2025 they are in CIRSOC 101
chapter 2.

| Item | 2005 (201 §9.2) | 2025 (101 §2.3.2) |
|---|---|---|
| Wind as principal action | 1.2 D + 1.6 W + f1·L + 0.5 (Lr, S or R) | 1.2 D + 1.0 W + f1·L + 0.5 (Lr, S or R) |
| Wind as companion | 0.8 W | 0.5 W |
| Assembly floor up to 5 kN/m² beside wind or snow | 0.5 L | 1.0 L |
| Wind with minimum dead load | 0.9 D + 1.6 W | 0.9 D + 1.0 W |

The live load factor f1 differs too:
- **2005** (201 §9.2.1): 1.0 for garages and for public assembly above 5 kN/m²; 0.5 for any other live load.
- **2025** (exception 1): 0.5 is permitted only up to 5 kN/m², and never for garages or public assembly.

A public assembly floor of 5 kN/m² or less therefore takes 0.5 L in 2005 and 1.0 L in 2025.

The wind factor changed because the wind maps changed. A 2005 wind speed has to go with the 2005 factors, and a
2025 speed with the 2025 ones. An edition choice therefore has to bind wind and combinations together.

### Wind: CIRSOC 102-2005 and 102-2025

| Item | 2005 | 2025 |
|---|---|---|
| Velocity pressure | qz = 0.613·Kz·Kzt·Kd·V²·I | qz = 0.613·Kz·Kzt·Kd·Ke·V² |
| Map | one 50-year map; Buenos Aires 45.0 m/s | one map per risk category, strength level; Buenos Aires 51.4, 55.1 and 59.1 m/s for categories I, II and III–IV |
| Importance | I = 0.87, 1.00, 1.15 and 1.15 for categories I to IV (Tabla 1) | inside the map |
| Load factor on W | 1.6 | 1.0 |
| Exposure categories | A, B, C, D | B, C, D; A only in the commentary, as a reference for the chapter 6 procedure |
| Kz | 2.01·(z/zg)^(2/α), zg 366, 274 and 213 m | 2.41·(z/zg)^(2/α), zg 1000, 750 and 590 m |
| Ground elevation factor Ke | none | e^(−0.000119·z) |
| Minimum load on the main system | 0.50 kN/m² | 0.75 kN/m² on walls plus 0.40 kN/m² on the roof projection |
| Kd for round chimneys | 0.95 | 1.00 |

In Buenos Aires, the term that multiplies the pressure (load factor × I × V²) falls by 6.3 % in all three risk
categories:
- category II: 1.6 × 1.00 × 45² = 3240 against 55.1² = 3036;
- categories III and IV: 3726 against 3493;
- category I: 2819 against 2642.

The other changes in the table move the result as well. The comparison has to be made building by building.

### Concrete: CIRSOC 201-2005 and 201-2025

CIRSOC 201-2005 follows ACI 318-05; 201-2025 follows ACI 318-19. The numbering changed throughout: for example,
2005 chapter 12 (development) became chapter 25 of 2025.

| Item | 2005 | 2025 | Effect |
|---|---|---|---|
| φ, spiral columns | 0.70 (§9.3.2.2) | 0.75 (Tabla 21.2.2) | +7 % |
| Tension-controlled limit | εt ≥ 0.005 (§10.3.4) | εt ≥ εty + 0.003, 0.0051 for fy = 420 MPa | slightly stricter |
| One-way shear without stirrups | Vc = (1/6)·√f'c·bw·d (11-3) | Vc = 0.66·λs·ρw^(1/3)·√f'c·bw·d, λs = √(2/(1 + 0.004·d)) ≤ 1 (Tabla 22.5.5.1, 22.5.5.1.3) | for d = 600 mm and ρw = 1 %: 0.109 against 0.167·√f'c·bw·d, −35 % |
| One-way shear with at least minimum stirrups | (1/6)·√f'c·bw·d | 0.17·λ·√f'c·bw·d, or the ρw form | +2 % with the simple form |
| Development length, straight bars | (12/25, 3/5, 18/25, 9/10)·fy/√f'c·db (§12.2.2) | Tabla 25.4.2.3 | between −2 % and +1 % |
| Torsion threshold | φ·(1/12)·√f'c·Acp²/pcp, with the 1/3 axial term (§11.6.1) | φ·0.083·√f'c·Acp²/pcp·√(1 + Nu/(0.33·Ag·√f'c)) (Tabla 22.7.4.1) | equivalent |

Seismic concrete detailing stays in INPRES-CIRSOC 103 Part II in both generations: the 2005 edition in the second, that
of 2021 in the third. The concrete sheets design with either.

### Steel: CIRSOC 301-2005 and 301-2018

CIRSOC 301-2005 follows AISC LRFD 1999; 301-2018 follows AISC 360-10 and keeps several 2005 rules.

| Item | 2005 | 2018 | Effect |
|---|---|---|---|
| φc, compression | 0.85 | 0.85 (E.1; AISC 360-10 uses 0.90) | none |
| Column curve | Fcr = 0.658^(λc²)·Fy up to λc = 1.5, 0.877·Fy/λc² beyond | the same curve written with Fe (E.3) | none |
| Stability analysis | first-order analysis amplified by B1 and B2 | direct analysis method (chapter C); which alternatives remain is to confirm | different procedure |
| FL for rolled flanges | Fy − Fr, Fr = 69 MPa | 0.7·Fy in Tabla B.4.1b, Fy − Fr in F.2 and F.3 | inconsistency in the 2018 text |

## The first generation

The first generation is listed for completeness. The values below were read in the INTI copies.
- CIRSOC 201-1982 and INPRES-CIRSOC 103-1983 are scans with no text layer: their values are to confirm by reading
  the pages.
- CIRSOC 101-1982, 102-1982 and 301 (December 1984) have text and were read.

| Code | Method | Values read |
|---|---|---|
| CIRSOC 101-1982 | live loads by room | dwellings 2 kN/m², balconies 5, classrooms 3.5, offices 2.5, corridors and stairs in other buildings 4; reduction for dwellings by number of storeys (Tablas 3 and 4), at most 1 kN/m² per storey |
| CIRSOC 102-1982 (Part 1, dynamic effects) | mean hourly wind; takes the basic speed V0 from CIRSOC 102-1994 | |
| CIRSOC 301 (1984) | allowable stress with a global safety coefficient γ (Tabla 6) | class I: 1.60, 1.50 and 1.40 for P, and 1.40, 1.30 and 1.25 for P–S, by use class A, B and C; class II: 1.60 and 1.50 for P, 1.40 and 1.30 for P–S |
| CIRSOC 201-1982 | ultimate load with global safety coefficients, after DIN 1045 | to confirm |
| INPRES-CIRSOC 103 (1983, 1991) | seismic | to confirm; CIRSOC 301-1984 cites the 1991 edition |

## What offering an earlier edition takes

1. **One edition for each family of codes.** Loads, wind and combinations of one generation go together, as the
   combinations table shows.
2. **A profile per edition** with its own clause numbers. The registry already refuses to mix editions in one
   result.
3. **Procedures where the method differs.**
   - 2005 wind: one map with I and the 1.6 factor.
   - 201-2005 shear without the size factor.
   - 301-2005 amplified first-order analysis.
   - The first generation needs its own families: global safety coefficients and allowable stress.
4. **Comparison.** Running the same model under two editions and listing the changes by member uses the same
   machinery.
5. **Verification as for any code.** Three sources per value, with the official text first. The 2005 texts and
   their commentaries are free on INTI, and the copies verified on 29 November 2026 are identical to the files
   INTI serves:
   - 101, 102, 301 and 103 Part II: byte for byte;
   - 201: word for word, except the front matter of a later printing.

## Sources

| Source | Weight | Where |
|---|---|---|
| CIRSOC 101, 102, 201, 301 and INPRES-CIRSOC 103 Part II, Edición Julio 2005, with their commentaries | official (3) | INTI, `vigencia-2013/` folder |
| CIRSOC 101-2025, 102-2025, 201-2025 and 301-2018 | official (3) | INTI and the Boletín Oficial annexes |
| Res. 247/2012 with its annex list; Res. 11/2026; Res. MOP 112/2023, 170/2023 and 302/2023 | legal (2) | INTI legal folder; Boletín Oficial |
| Provincial and municipal adhesion instruments | legal (2), listed and not read | INTI legal folder |
| CIRSOC 101-1982, 102-1982, 301 (1984), 201-1982 and 103 (1983) | official (3) where read | INTI, `area100`, `area200` and `area300` folders |
| ACI 318-05 and 318-19, AISC LRFD 1999 and 360-10 | mother codes (2) | through the audits in this folder |

See [the loads page](../loads/cirsoc.md), [the concrete page](../design/aci-318-cirsoc-201.md),
[the steel page](../design/steel.md) and [the index](../README.md).
