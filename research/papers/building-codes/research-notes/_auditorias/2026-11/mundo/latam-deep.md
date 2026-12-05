# Latin American building codes: second-level audit (29 Nov 2026)

Scope: verify and deepen the Brazil, Mexico, Colombia, Chile and Peru entries of
`docs/codes/planned/hispanic-america.md`, `brazil-europe.md` (Brazil) and
`central-america-caribbean-andes.md` (Bolivia and the rest).

## Method and source weights

- Weights as briefed: official text 3, legal gazette or legal database 2, faithful copy 2, university material 2,
  handbook 2, third party 1. Search snippets, and anything I did not open, count 0.
- **checked** means sources weighing at least 6 agree, with at least one official or legal text among them.
  Everything else is **to confirm**, with the weight reached.
- Conventions I applied:
  - A ministry-issued PDF counts as the official text (3) even when another public body hosts it (IDRD Bogotá,
    a Peruvian municipality on gob.pe, the BRI/IISEE World List). The host is named in each case.
  - One legal instrument counts once, even when I read two copies of it.
  - Theses and peer-reviewed papers count as university material (2). Committee slides from IBRACON count as
    handbook-level (2). Software vendor pages count 1.
- Pirated copies were excluded:
  - A professor-hosted ABNT NBR 6120 draft whose cover forbids posting.
  - A GitHub copy of "NCh433 + DS 61 refundido".
  - Scribd and similar copies.
- Chile publishes its mandatory NCh standards free of charge, as the Ley General de Urbanismo y Construcciones
  requires. MINVU's portal `normastecnicas.minvu.cl` serves them as page images. I read them with a local OCR and
  checked the tables visually. These count as official (3).
- Blocked or unreachable, so not used:
  - CDMX government hosts (regulaciones, ISC, Gaceta search) timed out from here.
  - Several DSpace repositories (PUCP, UdeA, USM, UV, CORE) returned bot walls.
  - ABNT texts are sold.

Source keys used below. Each key gives the weight in brackets and the URL.

| Key | Document | Weight | URL |
|---|---|---|---|
| B1 | Bastos, *Fundamentos do Concreto Armado*, UNESP Bauru, Sep 2023 (follows NBR 6118:2023) | 2 | https://wwwp.feb.unesp.br/pbastos/concreto1/Fundamentos%20CA.pdf |
| B2 | Bueno & Kimura (IBRACON/ABECE, committee coordinator and secretary), *NBR 6118:2023 principais novidades*, Jul 2023 | 2 | https://www.institutodeengenharia.org.br/site/wp-content/uploads/2023/07/NBR-6118-IE-SP-2023.pdf |
| B3 | AltoQi, *Guia completo NBR 6118:2023* (list of changed items only) | 1 | https://lps.altoqi.com.br/hubfs/%5BMKT%5D%20Materiais%20Ricos/Ebooks/%5BEbook%5D%20Guia%20completo%20NBR%206118%202023.pdf |
| B4 | Rocha, UFU TCC 2024, RC building under NBR 15421:2023 | 2 | https://repositorio.ufu.br/bitstream/123456789/43910/1/AnaliseEstruturalDimensionamento.pdf |
| B5 | Cóco & Schulz, *Rev. IBRACON Estrut. Mater.* 2025, nonlinear seismic analysis, Rio Branco | 2 | https://www.scielo.br/scielo.php?script=sci_arttext&pid=S1983-41952025000100214 |
| B6 | Santos, UFU TCC 2020, mixed-use building, loads per NBR 6120:2019 | 2 | https://repositorio.ufu.br/bitstream/123456789/29585/1/ProjetoEstruturalEdificacao.pdf |
| B7 | Univates TCC 2025, isopleth maps of NBR 6123:2023 | 2 | https://www.univates.br/bduserver/api/core/bitstreams/9e98d1a4-2e6b-4c75-b1af-a2dd46197a8a/content |
| B8 | Leria & Montefusco, Mauá IC paper on wind (NBR 6123/88) | 2 | https://maua.br/files/122014/forcas-devido-ao-vento-em-edificacoes.pdf |
| B9 | Araújo, UFU 2025, spreadsheets per NBR 8800:2024 | 2 | https://repositorio.ufu.br/bitstream/123456789/47194/1/DesenvolvimentoPlanilhasEletr%c3%b4nicas.pdf |
| B10 | Guimarães, UFU TCC Jun 2023, changes from NBR 6118:2014 to 2023 | 2 | https://repositorio.ufu.br/bitstream/123456789/38372/1/Atualiza%c3%a7%c3%b5esABNTNBR.pdf |
| M1 | Gaceta Oficial CDMX, 15 Dec 2017, NTC Criterios y Acciones (PAOT copy of the gazette pages) | 3 | https://paot.mx/centro/normas_a/2022/8.pdf |
| M2 | Gaceta Oficial CDMX, 9 Jun 2020, NTC Diseño por Sismo con Comentarios (PAOT copy) | 3 | https://paot.mx/centro/normas_a/2022/2%20NORMAS%20TECNICAS%20COMPLEMENTARIAS%20PARA%20DISENO%20POR%20SISMO%20CON%20COMENTARIOS.pdf |
| M3 | NTC Diseño por Sismo 2023, "para entrega" text dated 2023-09-16, hosted by BRI/IISEE World List | 2 | https://iisee.kenken.go.jp/worldlist/34_Mexico/Mexico%202023-09-16%20NTC-SISMO%20-%20Para%20Entrega.pdf |
| M4 | IBERO legal-information circular on Gaceta CDMX of 19 Sep 2024 (2024–2029 revision announced) | 1 | https://extbox.ibero.mx/portaldocentes/url/20_1_33_69039_S.pdf |
| C1 | NSR-10 Título A, MinVivienda/CAP edition ("Ver-2017" file), hosted by BRI/IISEE | 3 | https://iisee.kenken.go.jp/worldlist/11_Colombia/Colombia%20Titulo%20A-NSR-10-Ver-2017.pdf |
| C2 | NSR-10 Títulos B, C, F, ministry edition hosted by IDRD (Bogotá) | 3 | https://www.idrd.gov.co/sites/default/files/documentos/Construcciones/2titulo-b-nsr-100.pdf (and 3titulo-c, 6titulo-f) |
| C3 | MinVivienda, *Actualización de la Norma de Sismo Resistencia NSR-10: retos, alcances y transformaciones*, Jul 2026 | 3 | https://conocimiento.minvivienda.gov.co/sites/default/files/2026-07/Art%C3%ADculo%20NSR.%20Actualizaci%C3%B3n%2C%20Retos%2C%20Alcances%20y%20Transformaciones%20para%20el%20Territorio%20Colombiano.pdf |
| C4 | BRI/IISEE World List 2024, Colombia page | 1 | https://iisee.kenken.go.jp/worldlist/Web/11_Colombia.htm |
| C5 | CRA normograma, Decreto 926 de 2010 | 2 | https://normas.cra.gov.co/gestor/docs/decreto_0926_2010.htm |
| P1 | RM 183-2026-VIVIENDA (28 Apr 2026) | 3 | https://cdn.www.gob.pe/uploads/document/file/9902956/8081915-rm-183-2026-vivienda-modifica-norma-tecnica-e-030.pdf |
| P2 | NT E.030 Diseño Sismorresistente 2026 | 3 | https://cdn.www.gob.pe/uploads/document/file/9902957/8081915-nt-e-030-diseno-sismorresistente-2026.pdf |
| P3 | E.060 Concreto Armado, DS 010-2009 (gob.pe, Municipalidad de Santa María del Mar) | 3 | https://cdn.www.gob.pe/uploads/document/file/2686419/E.060%20Concreto%20Armado%20DS%20N%C2%B0%20010-2009.pdf |
| P4 | E.090 Estructuras Metálicas (same host) | 3 | https://cdn.www.gob.pe/uploads/document/file/2686420/E.090%20Estructuras%20Met%C3%A1licas.pdf |
| P5 | SENCICO, *Propuesta de Norma E.060* 2019 (draft, not in force), via CIP | 2 | https://www.cip.org.pe/publicaciones/2021/enero/portal/e.060-concreto-armado-sencico.pdf |
| CH1 | Diario Oficial 10 Aug 2026, MINVU Decreto Exento 28 (31 Jul 2026) | 2 | https://www.diariooficial.interior.gob.cl/publicaciones/2026/08/10/44521/01/2850138.pdf |
| CH2 | Diario Oficial 18 Aug 2026, MOP Decreto Exento 584 (28 Jul 2026) | 2 | https://www.diariooficial.interior.gob.cl/publicaciones/2026/08/18/44527/01/2852017.pdf |
| CH3 | Diario Oficial 17 Oct 2024, MINVU Decreto Exento 54 (8 Oct 2024) | 2 | https://www.diariooficial.interior.gob.cl/publicaciones/2024/10/17/43975/01/2555768.pdf |
| CH4 | NCh433:2026, 5th ed. (2026-03-26), MINVU free portal | 3 | `normastecnicas-api.minvu.cl/uploads/images/nch433-dise-o-s-smico-de-edificios/page.N.png` (index at http://normastecnicas.minvu.cl/) |
| CH5 | NCh432:2025, 3rd ed. (2025-06-27), same portal | 3 | `.../nch432-c-lculo-de-la-acci-n-del-viento-sobre-las-construcciones/page.N.png` |
| CH6 | NCh3171:2017, 2nd ed. (2017-05-23), same portal | 3 | `.../nch3171-dise-o-estructural-disposiciones-generales-y-combinaciones-de-cargas/page.N.png` |
| CH7 | NCh1537.Of2009, same portal | 3 | `.../nch1537-dise-o-estructural-cargas-permanentes-y-cargas-de-uso/page.N.png` |
| CH8 | NCh430.Of2008, same portal | 3 | `.../nch430-hormig-n-armado-requisitos-de-dise-o-y-c-lculo/page.N.png` |
| CH9 | DS 61 (V. y U.) 2011, seismic design regulation: MINVU scan, read alongside the LeyChile copy | 3 | https://www.minvu.gob.cl/wp-content/uploads/2019/05/DECRETO-61-2011-DISEN%CC%83O-SISMICO-DE-EDIFICIOS.pdf ; https://www.bcn.cl/leychile/navegar?idNorma=1034101 |
| CH10 | DS 60 (V. y U.) 2011, RC design regulation, MINVU scan | 3 | https://www.minvu.gob.cl/wp-content/uploads/2019/05/DECRETO-60-2011-DISE%C3%91O-Y-CALCULO-HORMIGON-ARMADO.pdf |

---

## 1. Brazil

### In force on 29 Nov 2026

| Code | Edition | Legal status | Notes |
|---|---|---|---|
| NBR 8681 | 2025 (Sept 2025) per the Stabileo page | voluntary ABNT standard, made mandatory through contracts, public works rules and the Consumer Code | I opened no source for the 2025 edition. Only snippets and a vendor page appeared (weight 0). B5 (2025) still cites NBR 8681:2004 (Versão Corrigida). **To confirm.** |
| NBR 6120 | 2019 | same | B6 applies it (2). A confirmation in 03/2024 appeared only in snippets (0). |
| NBR 6123 | 2023 | same | B7 (2) uses "NBR 6123 (ABNT, 2023)" and states the isopleth map is still the Padaratz 1977/1988 map. The new maps (Vallis 2019, Loredo-Souza 2023) are still proposals. |
| NBR 6118 | 2023, plus Emenda 1 (2026) per the page | same | B1, B2 and B10 (6 together, none official). B2 announced an amendment expected for 2024. I found no source for the 2026 amendment. |
| NBR 8800 | 2024 | same | B9 (2) cites NBR 8800:2024. A 10/2024 date appeared only in a snippet. |
| NBR 15421 | 2023 (published 23 May 2023, snippet only) | same | B4 and B5 cite the 2023 edition (4). |

None of these values can reach "checked": no official ABNT text is free, and the brief excludes paid or pirated
copies. The best reachable weight is about 6 from university material alone.

### Lineage

| Code | Mother | Relation |
|---|---|---|
| NBR 6118:2023 | own text in the CEB/fib and EN 1992 family | close. Parabola-rectangle diagram with 0.85·fcd, γc 1.4, γs 1.15 (B1). ηc = (40/fck)^(1/3) above C40 (B1, B2). |
| NBR 8681 | own text in the EN 1990 format (γf = γf1·γf3, ψ0/ψ1/ψ2) | close. |
| NBR 15421:2023 | ASCE 7-05/IBC site factors and R/Ω0/Cd tables | partial. Own zone map with ag ≤ 0.15 g (B4). |
| NBR 6123 | own (Blessmann school) | own method. V0 is a gust speed at 10 m in open terrain. q = 0.613·Vk² (B8). |
| NBR 8800:2024 | AISC 360 and Eurocode-style γ format | partial. γa1 1.10, γa2 1.35 (B9). |

### Inputs, process, checks, outputs

- **Inputs.**
  - Site: seismic zone (ag), terrain class A–E from vs or N-SPT (B4 Table 2), V0 from the isopleth map, and S1,
    S2 (category, class) and S3.
  - Building: use category I–III (I = 1.0, 1.25, 1.5 per B4), fck and steel class, and the detailing class of the
    lateral system.
- **Process.**
  - Combinations: Fd = Σγg·Gk + γq·[Q1k + Σψ0j·Qjk] (NBR 8681, NBR 6118 §11.7).
  - Concrete: ULS section design with the parabola-rectangle diagram. γz is used for global second order
    (NBR 6118 §15).
  - Wind: Vk = V0·S1·S2·S3 and q = 0.613·Vk² (B8).
  - Seismic by equivalent lateral force (B4):
    - H = Cs·W with Cs = 2.5·(ags0/g)/(R/I), Cs ≥ 0.01, and Cs ≤ (ags1/g)/(T·(R/I)).
    - ags0 = Ca·ag.
    - T = CT·hn^x: CT = 0.0466 and x = 0.9 for RC frames; 0.0724 and 0.8 for steel moment frames.
    - Vertical distribution with k = 1 for T < 0.5 s, k = (T + 1.5)/2 between 0.5 and 2.5 s.
- **Checks.**
  - ULS of sections, and slenderness up to 200 per the page.
  - SLS deflections (NBR 6118 Table 13.3). Wind lateral drift under the frequent combination (ψ1 = 0.30) limited
    to H/1700 overall and Hi/850 per storey; this is NBR 6118:2014 Table 13.3 as reproduced in B6 (2), and 2023
    is unconfirmed.
  - Seismic drift limits per NBR 15421 (not read in any source).
- **Outputs.** Design forces, reinforcement, γz, displacements and the seismic base shear.

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| ULS factors (concrete code) | γg 1.4 (1.3 for low-variability self-weight), γq 1.4. D = L sum **2.80** | NBR 6118 Table 11.1 | B1 (2). B3 lists only that Table 11.1 changed (1) | to confirm (3) |
| ψ0, ψ1, ψ2 for imposed loads | dwellings and restricted access 0.5/0.4/0.3. Offices, shops, public areas 0.7/0.6/0.4. Libraries, archives, garages 0.8/0.7/0.6. Wind 0.6/0.3/0 | NBR 6118 Table 11.2 | B1 (2) | to confirm (2) |
| Seismic combination | γg 1.2, γq 1.0, γexc 1.0, γc 1.2, γs 1.0, ψ0 = 0.7 on live loads | NBR 15421:2023 / NBR 8681 | B5 (2) | to confirm (2) |
| Offices live load | 2.5 kN/m² (page) | NBR 6120:2019 Table 10 | none opened | to confirm (0) |
| Dwellings live load | 1.5 kN/m² (dry and wet rooms); classrooms 3.0; stairs 3.0 | NBR 6120:2019 | B6 (2) | to confirm (2) |
| Partition rule | "≥ 1.0 kN/m²" (page) | NBR 6120:2019 | none opened | to confirm (0) |
| γc, γs (normal combinations) | 1.4 and 1.15. Special or construction: 1.2 and 1.15. Exceptional: 1.2 and 1.0 | NBR 6118 Table 12.1 | B1 (2) | to confirm (2) |
| Stress block | 0.85·ηc·fcd. εc2 = 2 ‰, εcu = 3.5 ‰ up to C50. ηc = 1 for fck ≤ 40, (40/fck)^(1/3) above (0.93 at 50, 0.87 at 60, 0.76 at 90) | NBR 6118 §8.2.10.1 | B1 (2), B2 (2) | to confirm (4) |
| Minimum flexural steel | not read | NBR 6118 §17.3.5.2 | — | to confirm (0) |
| Steel resistance factors | γa1 1.10, γa2 1.35 (normal and construction). Exceptional 1.00 and 1.15 | NBR 8800:2024 Table 3 (cited as Table 2.2 in B9) | B9 (2) | to confirm (2) |
| Seismic zones | zone 0 ag = 0.025 g; zone 1 0.025–0.05 g; zone 2 0.05–0.10 g; zone 3 0.10–0.15 g; zone 4 0.15 g (ag on class B rock) | NBR 15421:2023 Table 1 | B4 (2) | to confirm (2) |
| Site factors | Ca: C 1.2/1.2, D 1.6/1.5, E 2.5/2.1. Cv: C 1.7/1.7, D 2.4/2.2, E 3.5/3.4 (for ag ≤ 0.10 g / ag = 0.15 g). A 0.8 and B 1.0 throughout | NBR 15421:2023 Table 3 | B4 (2). B5 (2) uses Ca 1.6 and Cv 2.4 for soil D at ag = 0.10 g, consistent | to confirm (4) |
| ags1 definition | **disagreement.** B4 prints ags1 = Cv·**0.75**·ag for the 2023 edition. The Stabileo page's 0.255 g at 1 s (= 1.7 × 0.15) implies ags1 = Cv·ag | NBR 15421 §6.3 | B4 (2) against the page (recall 0) | to confirm |
| R for RC moment frames | B4's 2023 table lists only "detalhamento usual": RC frames R 3, Ω0 3, Cd 2.5; RC walls 4, 2.5, 4; dual 4.5, 2.5, 4. Whether the 2023 edition dropped the intermediate and special lines of 2006 is not established | NBR 15421:2023 Table 6 | B4 (2) | to confirm (2) |
| Seismic drift limit | not read | NBR 15421 | — | to confirm (0) |
| Wind basic speed | V0: gust of 3 s at 10 m, open flat terrain, 50-year recurrence. B8 says "3 to 5 s" | NBR 6123 §5.1 | B8 (2) | to confirm (2) |
| Wind load factor | γq 1.4 as a variable action, ψ0 = 0.6 | NBR 6118 Tables 11.1–11.2 | B1 (2) | to confirm (2) |

### Common site (0.25–0.30 g on stiff soil)

- **Not possible in Brazil.** NBR 15421 caps ag at 0.15 g (zone 4).
- The nearest case is zone 4 (ag = 0.15 g) on class D (Ca 1.5, Cv 2.2):
  - plateau 2.5·Ca·ag = **0.56 g**;
  - Sa(1 s) = ags1 = 0.33 g if ags1 = Cv·ag, or 0.25 g with B4's 0.75 factor.
- On class C at 0.15 g: plateau 0.45 g, Sa(1 s) 0.255 g or 0.19 g.

### Free worked examples

| Source | What it computes |
|---|---|
| B4 (UFU 2024) | Four-storey RC frame in zone 3: ELF base shear per NBR 15421:2023, CT·hn^x period, Cvx distribution, column design with and without seismic action. V0 = 30 m/s |
| B5 (Rev. IBRACON 2025) | Nonlinear seismic analysis of an RC building in Rio Branco: zone 2, ag 0.10 g, soil D, Ca 1.6, Cv 2.4; seismic combination factors |
| B6 (UFU 2020) | Mixed-use RC building in São Paulo designed in TQS: NBR 6120:2019 loads; wind V0 39 m/s, S1 1.0, category IV, class A, S3 1.0; drag 1.31/1.13; pressures 0.78 and 0.67 kN/m² |
| B9 (UFU 2025) | Spreadsheets for tension and compression of rolled sections per NBR 8800:2024 |
| B1 (UNESP) | Course notes with worked section examples (fck 30, γc 1.4, fcd 21.4 MPa, fyd 434.8 MPa) |

### Open questions

1. NBR 15421:2023: is ags1 = 0.75·Cv·ag, and does the spectrum's corner period change to match? Were the
   special and intermediate detailing lines (2006: RC frames R 8 and 5) removed? What are the drift limits?
2. NBR 6120:2019: office load (page says 2.5) and partition rule (page says ≥ 1.0). Not seen in any opened source.
3. NBR 8681:2025: does it change γg/γq (2003 Table 1) or ψ? I have no opened source.
4. NBR 6118 Emenda 1:2026: existence and content not found.
5. NBR 6123:2023: is the S3 table change the only change? B7 confirms only that the map is unchanged.

### Corrections to the Stabileo page (`brazil-europe.md`)

- **NBR 15421.** The page's 1-s ordinate assumes ags1 = Cv·ag. A 2023-edition source prints 0.75·Cv·ag. Flag it
  as a disagreement, not a value. Also add that Brazil's hazard stops at 0.15 g, so the EN 1998 comparison at
  0.15 g is the upper bound.
- **NBR 8800.** Add the steel code to the Brazil table: NBR 8800:2024 (replaces 2008), γa1 1.10, γa2 1.35
  (to confirm).
- **NBR 8681:2025.** Keep it marked "to confirm". No opened source supports the 2025 date yet.
- **NBR 6123.** The 2023 edition kept the 1977/1988 isopleth map (B7). The "only S3 changed" claim is still
  unverified.

---

## 2. Mexico (Mexico City NTC; CFE manuals)

### In force on 29 Nov 2026

- **Mexico City.** The page says the NTC set was updated by an "Acuerdo por el que se actualizan las Normas
  Técnicas Complementarias que se indican", Gaceta Oficial CDMX of 6 Nov 2023 (No. 1229), in force 7 Nov 2023.
  - I could not open that Gaceta: CDMX servers time out from here. The date rests on search snippets (0) and on
    M3, the 2023 seismic text prepared for publication (2).
  - M4 (1) confirms that SOBSE announced on 19 Sep 2024 a 2024–2029 revision of the Reglamento and all NTC.
  - **To confirm (3).**
- **CFE MDOC Sismo 2015 and Viento 2020** (federal reference manuals). I opened no text. **To confirm (0).**

### Lineage

Mexico City's code is its own family.

- NTC-Sismo 2023 (M3) keeps the 2017/2020 spectral format with the parameters a0, c, Ta, Tb, k taken from the
  SASID web tool. The long-period branch is new: Sa = c·p·(Tb/T)², with p = k + (1 − k)·(Tb/T)².
- It adds an explicit performance matrix: Limitation of Non-Structural Damage, Immediate Occupancy, Life Safety.
- Concrete and steel NTC follow ACI 318 and AISC 360 in substance, with own resistance factors FR (not read).

### Inputs, process, checks, outputs (NTC-Sismo 2023, M3)

- **Inputs.**
  - Site coordinates, giving a0, c, k, Ta, Tb and Ts from SASID for the base-design and infrequent intensities.
  - Zone A, B or C; group A or B; structural system and ductility (Q, γSV, γOI from Tables 4.3.1–4.3.4);
    number of resisting bays (for k1); damping.
- **Process.**
  - Elastic Sa(T) by Eq. 3.1.2a: a0 + (c − a0)·T/Ta for T < Ta; c for Ta ≤ T < Tb; c·p·(Tb/T)² for T ≥ Tb.
  - Divide by Q′ (Eq. 3.2.1): 1 + (Q − 1)·√(β/k)·T/Ta, then 1 + (Q − 1)·√(β/k), then 1 + (Q − 1)·√(pβ/k).
    The radical layout is garbled in the extracted text; the structure is clear.
  - Divide by R′. Overstrength is R = k1·R0 + k2 (Eq. 3.3.1a):
    - R0 = 2.0 for Q ≥ 3 and for masonry; 1.75 otherwise.
    - k1 = 0.8 with fewer than three bays, 1.0 with three or more, 1.25 for duals with three or more.
    - k2 = 0.5·[1 − (T/Ta)^½] ≥ 0.
    - R′ = R for Life Safety and 0.75·R for Immediate Occupancy.
  - Frequent intensity: base-design ordinates × Ks, with Ks = 1/6 in zone A, 1/[6 − 4(Ts − 0.5)] in zone B,
    1/4 in zone C (Eq. 3.1.1).
- **Return periods** (commentary to §3.1): frequent at least 20 years, base design at least 250, infrequent at
  least 475.
- **Checks (§1.7).**
  - Life Safety: drifts from the design spectrum × Q·R′ ≤ γSV, with load factors applied.
  - Immediate Occupancy: drifts × R′ ≤ γOI.
  - Non-structural damage: drifts under the unreduced frequent spectrum ≤ 0.002, or 0.004 when non-structural
    elements are detached. No load factors.
  - Group A in concrete or steel: γSV ≤ 0.015.
- **Outputs.** Design forces per performance level, drifts per level, and spectra for site-response and SSI.

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| Load factors | group B 1.3 permanent and 1.5 variable (D = L sum **2.80**). Group A 1.5 and 1.7 (**3.20**). Accidental combinations 1.1 on all actions. Favourable 0.9. Service 1.0 | NTC-Criterios §3.4 | M1 (3, 2017 edition). 2023 text not read | to confirm (3) |
| Live loads, dwellings | W 0.8, Wa 1.0, Wm 1.9 kN/m² | NTC-Criterios Table 6.1.1(a) | M1 (3, 2017) | to confirm (3) |
| Live loads, offices | W 1.0, Wa 1.8, Wm 2.5 kN/m² | Table 6.1.1(b) | M1 (3, 2017) | to confirm (3) |
| Which intensity where | Wm for gravity design and foundations; Wa for seismic and wind; W for long-term settlement and deflection | §6.1.2 | M1 (3) | to confirm (3) |
| Partition rule | the tabulated live loads exclude partition walls, which are quantified separately and stated in the calculations and drawings. Cast-in-place slab self-weight +0.2 kN/m², +0.2 more with a mortar topping | §6.1.1, §5.1.2 | M1 (3) | to confirm (3) |
| Q and γSV, RC frames | high ductility Q 4.0, γSV 0.030. Medium 3.0, 0.020. Low 2.0, 0.015. γOI 0.0075 (new in 2023) | NTC-Sismo 2023 Table 4.3.1 (2020: Table 4.2.1) | M3 (2), M2 (3) for Q and γSV | to confirm (5) |
| Q and γSV, RC walls and duals | high 4.0 and 0.020; medium 3.0 and 0.015; low 2.0 and 0.010. γOI 0.005 | Table 4.3.1 | M3 (2). M2 (3) for high and medium | to confirm (5) |
| Non-structural drift | 0.002, or 0.004 if detached, under the frequent spectrum | §1.7 | M3 (2), M2 (3) | to confirm (5) |
| Overstrength | R = k1·R0 + k2 with R0 2.0 or 1.75 and k1 0.8, 1.0 or 1.25 | §3.3 | M3 (2), M2 (3) for R0 | to confirm (5) |
| Equivalent elastic drift under reduced forces | 0.030/(Q·R) ≈ 0.030/(4 × 2) = **0.0038** for a high-ductility RC frame with T ≫ Ta | derived | — | derived |
| Concrete FR, stress block, ρmin | not read (NTC-Concreto 2023) | — | — | to confirm (0) |
| Steel FR | not read (NTC-Acero 2023) | — | — | to confirm (0) |
| Wind speed basis | not read (NTC-Viento 2023, CFE MDOC Viento 2020) | — | — | to confirm (0) |

### Common site

There is no zone-based site in Mexico City. Spectra come per coordinates from SASID
(https://sasid.unam.mx/webNormasCDMX/), so a "0.25–0.30 g stiff soil" case cannot be computed without a SASID
query. Not computed.

### Free worked examples

| Source | What it gives |
|---|---|
| M2 | NTC-Sismo 2020 with official commentary: the explanation of Q′, R and the spectrum shape |
| M3 | 2023 commentary, Figure C3.2.1: Q′ for Q = 4 and several k at Ts = 2 s. Usable as a check curve |
| SASID | the official generator of site spectra; parameters can be typed into a test |
| UNAM theses citing NTC 2023 | not opened; the repository blocks automated download |

### Open questions

1. Is the gazetted 2023 NTC-Sismo identical to M3 (dated 2023-09-16)?
2. What exactly did the 6 Nov 2023 acuerdo change in NTC-Criterios? The 2017 load factors and Table 6.1.1 are
   assumed.
3. NTC-Concreto 2023, NTC-Acero 2023 and NTC-Viento 2023 numbers are needed: FR, stress block, ρmin, wind speed
   basis and its factor.
4. CFE MDOC Sismo 2015 and Viento 2020: are the official texts free, and what are their values?
5. Status of the announced 2024–2029 revision (M4).

### Corrections to the Stabileo page (`hispanic-america.md`)

- **NTC-Sismo 2023.** Add the 2023 performance matrix: frequent (≥ 20 years), base (≥ 250) and infrequent
  (≥ 475) intensities; R′ = 0.75·R for Immediate Occupancy; the Ks factor; γOI = 0.0075 for RC frames; and the
  Group A cap γSV ≤ 0.015.
- **Load factors and live loads.** The values the page quotes (1.3/1.5, 1.5/1.7, 1.1; Wm 2.5 offices; Wa 1.8)
  match the 2017 Gaceta. The 2023 text was not seen.

---

## 3. Colombia (NSR-10)

### In force on 29 Nov 2026

- NSR-10, adopted by Decreto 926 of 19 Mar 2010 (Diario Oficial 47.663, 26 Mar 2010). Its validity was moved to
  15 Dec 2010 by Decreto 2525 of 2010 (C5).
- C3 lists the amending decrees: 2525/2010, 092/2011, 340/2012, 945/2017, 2113/2019, 1711/2021, 1401/2023 and
  1580/2023.
  - Decreto 1401/2023 adopted AIS 410-23 (vulnerability of informal masonry housing).
  - Decreto 1580/2023 replaced the annex attached by mistake.
- AIS 100-24 (the AIS proposal) is under review: MinVivienda presented its title-by-title review to the CAP on
  6 Feb 2026 (C3). It is not adopted.
- Sources: C3 (3), C5 (2), C4 (1) = 6. **Checked** for "NSR-10 in force with these decrees". The AIS 100-24
  status rests on C3 (3) and C4 (1) = 4: to confirm.

### Lineage

| Title | Mother | Relation |
|---|---|---|
| A (seismic) | NEHRP and ASCE 7-05 | partial. Own Aa and Av map. Fa and Fv by profile A–F. Spectrum Sa = 2.5·Aa·Fa·I, then 1.2·Av·Fv·I/T, then 1.2·Av·Fv·TL·I/T². R = φa·φp·φr·R0. Drift on unreduced forces |
| B (loads) | ASCE 7-05 | solid for combinations and wind; own live-load and partition tables |
| C (concrete) | ACI 318-08 | solid (C.9.3.2 φ, C.10.2.7 β1, C.10.5.1 ρmin as ACI 318-08) |
| F (steel) | ANSI/AISC 360-05 per its reference list | solid; φ 0.90 throughout |

### Inputs, process, checks, outputs

- **Inputs.** Aa, Av (Table A.2.3-2 for capitals, e.g. Bogotá 0.15/0.20, Medellín 0.15/0.20, Cali 0.25/0.25),
  soil profile (A.2.4), use group I–IV (I 1.0, 1.10, 1.25, 1.50, Table A.2.5-1), structural system and
  dissipation class (DES, DMO, DMI), and irregularities.
- **Process (A.1.3 steps 7–11).**
  - Step 8: analyse for the design ground motion **not divided by R**.
  - Steps 9–10: drifts from those displacements, checked against Chapter A.6.
  - Step 11: element forces E = Fs/R in combinations B.2.4-5 and B.2.4-7 with factor 1.0 (B.2.4.2.1).
- **Checks.**
  - Drift ≤ 1.0 % hpi for RC, steel, timber and qualifying masonry; 0.5 % for other masonry (Table A.6.4-1).
  - Drifts may be × 0.7 with cracked sections (A.6.4.1.1) or after an inelastic LS check (A.6.4.1.2).
  - Strength of members with the φ factors; ρmin.
- **Outputs.** Design spectrum, drifts, member forces and detailing per class.

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| Combinations | 1.4(D+F); 1.2(D+F+T) + 1.6(L+H) + 0.5(Lr, G or Le); 1.2D + 1.0E + 1.0L; 0.9D + 1.0E + 1.6H; 1.2D + 1.6W + 1.0L + 0.5(Lr…). D = L sum **2.80** | B.2.4.2 | C2 (3) | to confirm (3) |
| L factor relief | 0.5 in B.2.4-3, -4 and -5, except parking, assembly and L0 > 4.8 kN/m² | B.2.4.2.2 | C2 (3) | to confirm (3) |
| Wind factor | 1.6W, or 1.3W when the directionality factor Kd is not applied | B.2.4.2.3 | C2 (3) | to confirm (3) |
| Offices live load | 2.0 kN/m² | Table B.4.2.1-1 | C2 (3) | to confirm (3) |
| Dwellings live load | 1.8 kN/m² (private rooms and corridors) | Table B.4.2.1-1 | C2 (3) | to confirm (3) |
| Partitions (dead load, storey height < 3 m) | offices: movable full-height 1.0, fixed masonry 2.0. Residential: masonry 3.0, light 2.0. Finishes 1.4–1.8 extra | Table B.3.4.3-1 | C2 (3) | to confirm (3) |
| Concrete φ | tension-controlled 0.90; shear and torsion 0.75; spiral columns 0.75; other compression members 0.65 | C.9.3.2 | C2 (3) | to confirm (3) |
| Stress block | 0.85·f′c; β1 = 0.85 for 17–28 MPa, −0.05 per 7 MPa, ≥ 0.65 | C.10.2.7 | C2 (3) | to confirm (3) |
| Minimum steel | As,min = 0.25·√f′c/fy·bw·d ≥ 1.4·bw·d/fy | C.10.5.1 (Eq. C.10-3) | C2 (3) | to confirm (3) |
| Steel φ | φc 0.90, φb 0.90, φt 0.90 (yield), φv 0.90 | Title F | C2 (3) | to confirm (3) |
| Spectrum | Sa = 1.2·Av·Fv·I/T; plateau 2.5·Aa·Fa·I for T ≤ TC = 0.48·Av·Fv/(Aa·Fa); TL = 2.4·Fv; Sa = 1.2·Av·Fv·TL·I/T² beyond TL | A.2.6.1 | C1 (3) | to confirm (3) |
| Fa, profile D | 1.6, 1.4, 1.2, 1.1, 1.0 at Aa ≤ 0.1, 0.2, 0.3, 0.4, ≥ 0.5 | Table A.2.4-3 | C1 (3) | to confirm (3) |
| Fv, profile D | 2.4, 2.0, 1.8, 1.6, 1.5 at Av ≤ 0.1 … ≥ 0.5 | Table A.2.4-4 | C1 (3) | to confirm (3) |
| R0, RC DES frames | 7.0, Ω0 3.0, no height limit. DMO 5.0, not allowed in high hazard | Table A.3-3 | C1 (3) | to confirm (3) |
| Drift limit and basis | 1.0 % hpi under unreduced forces (Step 8 of A.1.3, B.2.4.2.1). × 0.7 allowed with cracked sections | A.6.4.1, Table A.6.4-1 | C1 (3), C2 (3) | **checked (6)** |
| Equivalent drift under reduced forces | 0.010/7 = **0.0014**, or 0.0020 with cracked sections (R0 = 7, no φ penalties) | derived | — | derived |
| Wind speed basis | 3-s gust at 10 m, exposure C; qz = 0.613·Kz·Kzt·Kd·V²·I | B.6.5 (Eq. B.6.5-13) | C2 (3) | to confirm (3) |

The drift row is checked because two separate titles of the official text (A and B) state the unreduced-force
basis. If two titles of one code count as one source, it falls to 3.

### Common site (Cali values: Aa = Av = 0.25, profile D, I = 1)

- Fa = 1.3 and Fv = 1.9, interpolated from Tables A.2.4-3/4.
- TC = 0.48 × 0.25 × 1.9 / (0.25 × 1.3) = **0.70 s**; TL = 4.56 s.
- Plateau = 2.5 × 0.25 × 1.3 = **0.81 g**; Sa(1 s) = 1.2 × 0.25 × 1.9 / 1 = **0.57 g**.
- Plateau/R for an RC DES frame (R0 = 7): 0.116 g.
- A UIS project sheet (snippet only, not opened) shows the same Aa 0.25, Fa 1.30, Fv 1.90 for profile D.

### Free worked examples

- NSR-10 Título A itself (C1): Fa/Fv figures and the step list.
- Leads not opened (bot walls): UdeA practice reports (2020, 2025), EAFIT course material and the Rochel Awad
  book (EAFIT), Redalyc paper comparing ACI 318-19 with NSR-10.

### Open questions

1. Second sources for Titles B and C values (university notes were blocked).
2. AIS 100-24 adoption timeline: Congress bill on Law 400; CAP decision after 6 Feb 2026.
3. Does the "Ver-2017" Title A include the 2019 and 2021 changes? Decreto 2113/2019 and 1711/2021 subjects were
   not read.

### Corrections to the Stabileo page

- **Combinations.** Add the 1.3W option (B.2.4.2.3) and the 0.5L relief.
- **Partitions.** Partitions are dead load from Table B.3.4.3-1 (masonry 2.0 offices, 3.0 residential), not
  "2.0 to 3.0" as a range for one use.
- **Decree list.** The full list is 2525/2010, 092/2011, 340/2012, 945/2017, 2113/2019, 1711/2021, 1401/2023
  and 1580/2023 (C3).
- **Drift.** The page's 0.0013 assumes R ≈ 8. With R0 = 7 for DES concrete frames it is 0.0014, and 0.0020 with
  cracked sections.

---

## 4. Chile

### In force on 29 Nov 2026

| Subject | In force now | Coming | Instrument |
|---|---|---|---|
| Seismic | DS 61 (V. y U.) 2011 plus NCh433.Of1996 Mod.2009 (the 2026 decree calls it "NCh433:2010", declared by DE 406 of 8 Jun 2010) | **NCh433:2026** (5th ed., 2026-03-26), in force six months after 10 Aug 2026, about **10 Feb 2027** | MINVU Decreto Exento 28 of 31 Jul 2026, DO 10 Aug 2026 (CH1) |
| Wind | NCh432.Of71 | **NCh432:2025** "Diseño estructural — Cargas de viento", applies six months after 18 Aug 2026, about **18 Feb 2027** | **MOP** Decreto Exento 584 of 28 Jul 2026, DO 18 Aug 2026 (CH2) |
| Combinations | **NCh3171:2017** (2nd ed.) since about 17 Apr 2025 | — | MINVU Decreto Exento 54 of 8 Oct 2024, DO 17 Oct 2024: replaces NCh3171:2010, six months' delay (CH3) |
| Loads | NCh1537.Of2009 | — | MINVU portal (CH7) |
| Concrete | DS 60 (V. y U.) of 2 Nov 2011, built on ACI 318S-08 (CH10); NCh430.Of2008 (ACI 318-05 with observations, CH8) | — | DS 60 replaces DS 118/2010 |
| Steel | NCh427/1:2016 and NCh427/2:2019 listed as mandatory on the MINVU portal | — | not read |

Status of these facts:

- The NCh433:2026 and NCh432:2025 instruments and dates rest on the Diario Oficial (2 each) plus the MINVU portal
  listing (3). For NCh432 the portal lists the 2025 edition but is not the instrument, so I keep it at 5 for the
  instrument facts.
- Results:
  - NCh433:2026 date: CH1 (2) + CH4 (3, edition and date on the cover) = 5. To confirm.
  - NCh432:2025: CH2 (2) + CH5 (3) = 5. To confirm.
  - NCh3171:2017: CH3 (2) + CH6 (3) = 5. To confirm.

### Lineage

| Code | Mother | Relation |
|---|---|---|
| NCh433:2026 | own | Same spectrum family as DS 61 (Table 8 identical). New: per-system drift limits in Table 5, fault-proximity Type F sites (Table 4), site-hazard spectra divided by 1.4 with a 75 % floor |
| NCh432:2025 | ASCE 7-22 procedures | partial. It keeps a **50-year, 3-s gust** basic speed with importance factors, like ASCE 7-05, not ASCE 7-22's strength-level maps (C5.3.1) |
| NCh3171:2017 | ASCE 7 LRFD combinations | close, but with 1.4E (service-level seismic from NCh433) |
| DS 60 | ACI 318S-08 | solid, with Chilean modifications (covers, bundled bars, walls) |

### Inputs, process, checks, outputs (NCh433:2026 with DS 61)

- **Inputs.** Seismic zone 1–3 (A0 0.20, 0.30, 0.40 g; Table 7, by comuna in Table 1), site type A–F (Vs30 and
  more), occupancy category I–IV (I 0.6, 1.0, 1.2, 1.2; Table 6), system (R, R0, Dcm from Table 5) and T*.
- **Process.**
  - Modal spectral: Sa = S·A0·α/(R*/I), with α = [1 + 4.5·(Tn/T0)^p]/[1 + (Tn/T0)³] (Eqs. 8–9).
  - R* = 1 + T*/(0.10·T0 + T*/R0) (Eq. 10).
  - Static: Qb = C·I·P, with C = 2.75·S·A0/(g·R)·(T′/T*)^n (Eq. 4); C ≥ A0·S/6g; C ≤ Cmax from Table 9.
  - Minimum modal base shear I·S·A0·P/6g (DS 61 art. 14).
  - RC walls: design roof displacement from the elastic displacement spectrum Sde × 1.3 (DS 61 art. 9.2), Cd*
    from Table 10.
- **Checks.**
  - Storey drift at the centre of mass ≤ Dcm from Table 5: 0.0020 h for RC frames and walls, 0.0025 h for steel
    frames and braced frames (§5.9.2).
  - At any point ≤ max(drift at CM + 0.001 h, Dcm) (§5.9.3).
  - 0.002 h out-of-plane at wall tie-beams without diaphragm (§5.9.4).
  - Separation 2R1/3 × displacement (DS 61 art. 10).
- **Outputs.** Reduced spectra, member forces (to NCh3171 with 1.4E), drifts and the roof design displacement for
  walls.

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| LRFD combinations | 1.4D; 1.2D + 1.6L + 0.5(Lr, S or R); 1.2D + 1.6(Lr, S or R) + (L or 0.8W); 1.2D + 1.6W + L + 0.5(Lr, S or R); **1.2D + 1.4E + L + 0.2S**; 0.9D + 1.6W; **0.9D + 1.4E**. D = L sum **2.80** | NCh3171:2017 §9.1.1 | CH6 (3) | to confirm (3) |
| L factor relief | 0.5 in (3a), (4), (5) where L0 ≤ 5 kN/m², except parking and assembly. 1.3W allowed when Kd is not applied | §9.1.1 a), e) | CH6 (3) | to confirm (3) |
| Offices live load | **2.5** kPa private without equipment; **5.0** public, or private with equipment; corridors 4.0 | NCh1537 Table 4 | CH7 (3) | to confirm (3) |
| Dwellings live load | 2.0 kPa (general use and bedrooms); balconies ≤ 10 m² 3.0 | NCh1537 Table 4 | CH7 (3) | to confirm (3) |
| Partition rule | movable partitions in offices ≥ **0.7 kN/m²** of plan; not required when L ≥ 4.0 kN/m² | NCh1537 §5.x b) | CH7 (3) | to confirm (3) |
| Concrete | DS 60 adopts ACI 318S-08 with modifications, so φ and the stress block are those of ACI 318-08. Numbers not re-read here | DS 60 | CH10 (3) | to confirm (3) |
| A0 | zone 1 0.20 g, zone 2 0.30 g, zone 3 0.40 g | NCh433:2026 Table 7 | CH4 (3) | to confirm (3) |
| Site parameters (S, T0, T′, n, p) | A 0.90, 0.15, 0.20, 1.00, 2.0. B 1.00, 0.30, 0.35, 1.33, 1.5. C 1.05, 0.40, 0.45, 1.40, 1.6. D 1.20, 0.75, 0.85, 1.80, 1.0. E 1.30, 1.20, 1.35, 1.80, 1.0 | NCh433:2026 Table 8; DS 61 art. 12.3 | CH4 (3), CH9 (3) | **checked (6)** |
| Spectrum formulas (Sa, α) | as above | NCh433:2026 Eqs. 8–9; DS 61 arts. 12.1–12.2 | CH4 (3), CH9 (3) | **checked (6)** |
| Static C and Cmin | C = 2.75·S·A0/(gR)·(T′/T*)^n; C ≥ A0·S/6g | NCh433:2026 §6.2.3.1; DS 61 art. 15 | CH4 (3), CH9 (3) | **checked (6)** |
| Minimum modal base shear | I·S·A0·P/6g | DS 61 art. 14; NCh433:2026 §6.3 | CH9 (3), CH4 (3) | **checked (6)** |
| R*, the reduction for the modal method | R* = 1 + T*/(0.10·T0 + T*/R0) | NCh433:2026 Eq. 10 | CH4 (3) | to confirm (3) |
| R and R0, RC special frames | R 7, R0 11. Special walls 7 and 11. Ordinary cast-in-place walls 4 and 4. Steel SMF 7 and 11 | NCh433:2026 Table 5 | CH4 (3) | to confirm (3) |
| Drift limit | Dcm ≤ 0.0020 h for RC (frames and walls); 0.0025 h for steel moment and braced frames; plus 0.001 h at any point | NCh433:2026 Table 5, §5.9.2–5.9.3 | CH4 (3) | to confirm (3) |
| Cmax | R = 2: 0.90·S·A0/g. 3: 0.60. 4: 0.55. 5.5: 0.40. ≥ 6: 0.35. Otherwise 2.5/(R + 0.8)·S·A0/g | NCh433:2026 Table 9 | CH4 (3) | to confirm (3) |
| Importance | I = 0.6 (cat. I), 1.0 (II), 1.2 (III and IV) | NCh433:2026 Table 6 | CH4 (3) | to confirm (3) |
| Wind speed basis | 3-s gust at 10 m, exposure C, **50-year** mean return period; I = 0.87, 1.00, 1.15, 1.22 for categories I–IV (25, 50, 100, 150 years); qz = 0.613·I·Kz·Kzt·Kd·V² (N/m²) | NCh432:2025 §5.3, Table 2, Eq. 2 | CH5 (3) | to confirm (3) |
| Wind factor | 1.6W (1.3W without Kd) | NCh3171:2017 | CH6 (3) | to confirm (3) |

### Common site (zone 2, A0 = 0.30 g, I = 1)

| Soil | Peak S·A0·α | Sa(1 s) = S·A0·α(1 s) | Cmin (A0·S/6g) | Cmax for R = 7 | R* at T* = 1 s, R0 = 11 | Design Sa(1 s) |
|---|---|---|---|---|---|---|
| C (1.05, T0 0.40, p 1.6) | 0.88 g at 0.36 s | 0.39 g | 0.053 | 0.110 | 8.64 | 0.045 g |
| D (1.20, T0 0.75, p 1.0) | **1.11 g at 0.52 s** | **0.75 g** | 0.060 | 0.126 | 7.03 | 0.106 g |

- **Caveat.** Chile's S·A0·α is a design-format spectrum, divided by R*, not a 475-year elastic spectrum. A0 is
  an "effective" acceleration, so raw comparisons with NEHRP plateaus overstate Chile.
- The page's "soil D peak 1.48 g at 0.52 s" for A0 = 0.40 g is reproduced exactly: 1.2 × 0.40 × 3.09.

### Free worked examples and sources

- The MINVU portal of mandatory norms (http://normastecnicas.minvu.cl/) serves NCh433:2026, NCh432:2025,
  NCh3171:2017, NCh1537, NCh430 and NCh427/1 and /2 free of charge. The NCh433:2026 commentary column explains
  each clause.
- DS 61 at LeyChile (formulas and tables are embedded images) and on minvu.gob.cl.
- No independent worked building example was opened. Chilean university repositories blocked downloads.

### Open questions

1. Transition between DS 61 and NCh433:2026. CH1 replaces NCh433:2010 but does not repeal DS 61. Does DS 61 stay
   in force alongside the 2026 standard, or will MINVU amend it? DS 61 art. 16 redirects OGUC references to NCh433
   to itself.
2. NCh427/1:2016 steel factors were not read.
3. NCh433:2026 §5.9.5 and Table 10: the RC wall displacement design method moved into the standard; still to be
   compared with DS 61 art. 9.2.

### Corrections to the Stabileo page (`hispanic-america.md`)

- **NCh432:2025 is not strength-level wind.** It keeps a 50-year 3-s gust speed with I = 0.87–1.22 and is meant
  to be used with 1.6W of NCh3171 (CH5 §C5.3.1). It borrows ASCE 7-22 procedures, not its return periods.
- **NCh432:2025 instrument.** It is declared by the **MOP** (Decreto Exento 584/2026), not MINVU. The date of
  about 18 Feb 2027 is right.
- **NCh3171.** The edition in force is NCh3171:2017, since about 17 Apr 2025 (DE 54/2024). Its seismic factor is
  **1.4E** (E at service level), not 1.0E.
- **NCh433:2026.**
  - Instrument: MINVU Decreto Exento 28 of 31 Jul 2026 (DO 10 Aug 2026); in force after six months (about
    10 Feb 2027, as the page says).
  - Drift limits become system-dependent: 0.0025 h for steel frames, 0.0020 h for RC.
  - It also adds Type F sites near active crustal faults (Table 4).
- **NCh1537 offices.** 2.5 kPa applies to private offices without equipment. Public offices, or offices with
  equipment, take 5.0 kPa.
- **Name of the edition in force.** The 2026 decree calls the replaced standard "NCh433:2010"; the page's
  "Of1996 Mod2009" is the same document under its INN designation.

---

## 5. Peru

### In force on 29 Nov 2026

| Code | Edition | Instrument | Notes |
|---|---|---|---|
| E.030 | **2026** | RM 183-2026-VIVIENDA of 28 Apr 2026; P1 orders publication in El Peruano and on gob.pe on the same day (the 2 May 2026 publication date appeared only in snippets, 0) | Transitory clause: projects with an approved Invierte.pe file, a building-permit procedure already started, or Fast Track execution keep the previous text until completion (P1). A later RM 217-2026 amending that clause appeared only in snippets (0). P1 (3) + P2 (3) = **checked (6)** for edition and instrument |
| E.060 | 2009 | DS 010-2009-VIVIENDA (P3) | The 2019 SENCICO proposal (P5) is not adopted |
| E.090 | 2006 text (P4) | DS 011-2006-VIVIENDA | LRFD and ASD |
| E.020 | 2006 | DS 011-2006 (El Peruano, 23 May 2006, snippet) | Official text not opened |

### Lineage

- **E.030-2026.** Own format: V = Z·U·C·S·P/R.
  - New since 2018: Vs30, N60 and Su soil classification (Table 3); interpolation of S, TP and TL inside the S2
    and S3 ranges by Vs30; and the mandatory H/V site period Ts for categories A and B in zone 4.
  - Also new: simultaneous bidirectional seismic action, revised limited-ductility walls (R0 3.5, drift 0.004),
    and microzonation rules (P1 considerations a–e, P2).
- **E.060-2009.** ACI 318-05/08 layout with ACI 318-99 factors: 1.4D + 1.7L, φshear 0.85, φtied 0.70.
- **E.090.** AISC LRFD of the 1990s: φc 0.85, φb 0.90; combinations 1.2D + 1.6L, and 1.2D ± 1.0E + 0.5L + 0.2S.

### Inputs, process, checks, outputs (E.030-2026)

- **Inputs.**
  - Zone Z (0.45, 0.35, 0.25, 0.10; Table 1).
  - Soil S0–S4 from Vs30, N60 or Su (Table 3); S, TP and TL (Tables 4–5).
  - Category and U: A1 and A2 1.5; B 1.3; C 1.0. New A1 health buildings in zones 3 and 4 are base-isolated with
    U = 1; in zones 1 and 2 U ≥ 1.5 if not isolated (Table 7 note).
  - System and R0 (Table 10); irregularities Ia, Ip (Tables 11–12).
- **Process.** C per Table 6:
  - 1 + 7.5·T/TP for T < 0.2·TP;
  - 2.5 up to TP;
  - 2.5·TP/T up to TL;
  - 2.5·TP·TL/T² beyond.
- **Further process steps.**
  - Static analysis uses C = 2.5 for all T ≤ TP (art. 18.3).
  - V = Z·U·C·S·P/R with R = R0·Ia·Ip and **C/R ≥ 0.11** (art. 34).
  - k = 1 up to 0.5 s; (0.75 + 0.5T) ≤ 2.0 above.
  - Modal combination r = 0.25·Σ|ri| + 0.75·√(Σri²).
- **Checks.**
  - Drifts from linear elastic analysis with reduced forces × **0.75·R** (regular) or **0.85·R** (irregular),
    ignoring the C/R and minimum-shear floors (art. 50).
  - Limits (Table 14): RC 0.007; steel 0.010; masonry 0.005; timber 0.010; limited-ductility walls 0.004.
    Industrial buildings up to twice these.
  - Building separation (art. 52).
- **Outputs.** Base shear, storey forces, drifts and separations.

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| Concrete combinations | 1.4CM + 1.7CV; 1.25(CM + CV) ± CS; 0.9CM ± CS; 1.4CM + 1.7CV + 1.7CE. D = L sum **3.10** | E.060 §9.2 | P3 (3) | to confirm (3) |
| Steel combinations (LRFD) | 1.4D; 1.2D + 1.6L + 0.5(Lr, S or R); 1.2D + 1.3W + 0.5L + …; 1.2D ± 1.0E + 0.5L + 0.2S; 0.9D ± (1.3W or 1.0E). D = L sum **2.80** | E.090 §1.4 | P4 (3) | to confirm (3) |
| Offices and dwellings live loads | 2.5 and 2.0 kPa (page; snippets only) | E.020 Table 1 | none opened | to confirm (0) |
| Movable partitions | 0.5 or 1.0 kPa (snippets only) | E.020 | none opened | to confirm (0) |
| Concrete φ | flexure 0.90; axial tension 0.90; spiral compression 0.75; tied 0.70; shear and torsion 0.85; bearing 0.70 | E.060 §9.3.2 | P3 (3) | to confirm (3) |
| β1 | 0.85 for f′c 17–28 MPa | E.060 §10.2.7.3 | P3 (3) | to confirm (3) |
| Minimum steel | As,min = 0.22·√f′c/fy·bw·d (MPa) | E.060 §10.5.2 (Eq. 10-3) | P3 (3) | to confirm (3) |
| Steel φ | φc 0.85, φb 0.90 | E.090 §5.2.1 and Chapter 6 | P4 (3) | to confirm (3) |
| Z | 0.45, 0.35, 0.25, 0.10 | E.030-2026 Table 1 | P2 (3) | to confirm (3) |
| S, TP, TL | S0 0.80, 0.3, 3.0. S1 1.00, 0.4, 2.5. S2: S 1.00–1.10 (Z4), 1.00–1.15 (Z3), 1.00–1.30 (Z2, Z1); TP 0.4–0.6; TL 2.5–2.0. S3: S 1.10–1.20 (Z4) up to 1.30–1.60 (Z1); TP 0.6–0.9; TL 2.0–1.6. S4: site study in Z4, 1.30–2.40 elsewhere; TP 1.2; TL 1.6. Without Vs30: S2 takes the upper S with TP 0.6, TL 2.0 | Tables 4–5 | P2 (3) | to confirm (3) |
| R0, RC | frames 8, dual 7, walls 6, limited-ductility walls 3.5, masonry 3. Steel SMF 8, IMF 5, OMF 4, SCBF 7, OCBF 4, EBF 8 | Table 10 | P2 (3) | to confirm (3) |
| C/R floor | ≥ 0.11 | art. 34.2 | P2 (3) | to confirm (3) |
| Drift basis and limit | 0.75·R or 0.85·R × reduced-force drift ≤ 0.007 for RC | arts. 50–51, Table 14 | P2 (3) | to confirm (3) |
| Equivalent drift under reduced forces | 0.007/(0.75 × 8) = **0.0012** | derived | — | derived |
| H/V rule | categories A and B in Z4 on S1–S4: if Ts > 0.65·TP, use the next worse profile (capped at its TP) or a site study | art. 14.8 | P2 (3) | to confirm (3) |
| Base isolation | new A1 health buildings in Z3 and Z4 | Table 7 note | P2 (3) | to confirm (3) |

### Common site (zone 2, Z = 0.25; S2 without Vs30, so S 1.30, TP 0.6, TL 2.0; U = 1)

- Plateau Z·U·C·S = 0.25 × 2.5 × 1.30 = **0.81 g**.
- Sa(1 s) = 0.25 × 2.5 × 0.6 × 1.30 = **0.49 g**.
- RC frame with R = 8: 0.10 g at the plateau.
- For zone 3 (Z = 0.35, S 1.15): plateau 1.01 g, Sa(1 s) 0.60 g.

### Free worked examples

- E.030-2026 Annex I: an optional step-by-step procedure (steps 1–n: Z, soil, S, U, Ia/Ip, R0) usable as a test
  script.
- The 2019 E.060 proposal (P5) is a candidate future benchmark.
- PUCP theses on building design (E.020, E.030, E.060) were blocked by a bot wall.

### Open questions

1. E.020 official text: live loads and partitions not read.
2. RM 217-2026: exact change to the transitory clause.
3. Second sources for E.030-2026 values (SENCICO or university material, which is new and still scarce).

### Corrections to the Stabileo page (`hispanic-america.md`)

- **E.030-2026 soils.** S, TP and TL interpolate by Vs30 inside S2 and S3, so "S2 plateau 1.24 g" is the upper
  bound for Z4: 0.45 × 2.5 × 1.10.
- **H/V rule.** It applies to categories A and B in Z4 (threshold 0.65·TP). The rule is not general.
- **E.060 and E.090.** Add E.090 (LRFD, φc 0.85; combinations totalling 2.80), and add E.060's spiral φ 0.75 and
  As,min = 0.22·√f′c/fy·bw·d.
- **Transitory clause.** It covers Invierte.pe files, started permits and Fast Track works, and a later
  RM 217-2026 amended it (to confirm). It is not only "projects already filed".

---

## 6. Other countries (brief)

| Country | What I could verify | Status |
|---|---|---|
| Bolivia | NBDS-2023 approved by Resolución Ministerial 271 of 27 Nov 2023 (GEM seismic-regulations page, 1). Official text not retrieved | to confirm (1) |
| Ecuador, Venezuela, Uruguay, Paraguay, Cuba | not re-examined in this pass; the page's checked items (NEC-15 instruments, R = 8, drift 0.02) stand on the earlier map | unchanged |

---

## 7. Cross-country comparison

Values are as read. Status abbreviations: **c** checked, **tc** to confirm.

| Item | Brazil | Mexico City | Colombia NSR-10 | Chile | Peru |
|---|---|---|---|---|---|
| D = L factor sum | 2.80, NBR 6118 1.4 + 1.4 (tc) | 2.80 group B; 3.20 group A (2017 text, tc) | 2.80 (tc) | 2.80, NCh3171:2017 (tc) | 3.10 concrete (E.060); 2.80 steel (E.090) (tc) |
| Seismic combination | 1.2G + 1.0E + 1.0Q, ψ0 0.7 (tc) | 1.1 on all actions (tc) | 1.2D + 1.0E + 1.0L (tc) | 1.2D + **1.4E** + L + 0.2S (tc) | 1.25(D + L) ± E (E.060, tc) |
| Offices live load (kN/m²) | 2.5 (page, tc 0) | Wm 2.5 / Wa 1.8 (tc) | 2.0 (tc) | 2.5 private; 5.0 public (tc) | 2.5 (tc 0) |
| Dwellings live load | 1.5 (tc) | Wm 1.9 / Wa 1.0 (tc) | 1.8 (tc) | 2.0 (tc) | 2.0 (tc 0) |
| Partitions | ≥ 1.0 (page, tc 0) | weighed separately; not in live load (tc) | dead load 1.0–3.0 by use (tc) | movable ≥ 0.7 as live, not if L ≥ 4 (tc) | 0.5/1.0 (tc 0) |
| Concrete factors | γc 1.4, γs 1.15 (tc) | not read | φ 0.90 / 0.75 / 0.65 (tc) | ACI 318S-08 through DS 60 (tc) | φ 0.90 / 0.85 / 0.70 (tc) |
| Stress block | 0.85·ηc·fcd parabola-rectangle (tc) | not read | 0.85·f′c, β1 0.85 (tc) | ACI 318-08 | 0.85·f′c, β1 0.85 (tc) |
| ρmin | not read | not read | 0.25·√f′c/fy ≥ 1.4/fy (tc) | ACI 318-08 | 0.22·√f′c/fy (tc) |
| Steel factor | γa1 1.10, γa2 1.35 (tc) | not read | φ 0.90 (tc) | not read | φc 0.85, φb 0.90 (tc) |
| Spectrum form | 2.5·Ca·ag plateau, ags1/T (tc) | a0, c, Ta, Tb, k from SASID; c·p·(Tb/T)² (tc) | 2.5·Aa·Fa·I; 1.2·Av·Fv·I/T; TL = 2.4·Fv (tc) | S·A0·α/(R*/I) (**c**) | Z·U·C·S; C = 2.5, 2.5·TP/T, 2.5·TP·TL/T² (tc) |
| Ductile RC frame reduction | R 3 for "usual" detailing (2023 table, tc) | Q 4 and R = k1·R0 + k2 ≈ 2 (tc) | R0 7 (tc) | R 7 static, R0 11 modal (tc) | R0 8 (tc) |
| Drift basis and limit | not read | (Q·R′)·δ ≤ 0.030 Life Safety; 0.002/0.004 frequent (tc) | 1.0 % under unreduced forces (**c**) | 0.0020 h at CM under design forces (tc) | 0.75R·δ ≤ 0.007 (tc) |
| Equivalent drift under reduced forces | — | ≈ 0.0038 | 0.0014 (0.0020 cracked) | 0.0020 | 0.0012 |
| Wind speed basis | V0 3-s gust, 10 m, 50 years (tc) | not read | 3-s gust, 10 m, exposure C, ASCE 7-05 (tc) | 3-s gust, 10 m, exposure C, 50 years, I 0.87–1.22 (tc) | not read |
| Wind factor | 1.4, ψ0 0.6 (tc) | not read | 1.6W (1.3W without Kd) (tc) | 1.6W (1.3W without Kd) (tc) | 1.3W (E.090, tc) |
| Common site: plateau | 0.56 g at the 0.15 g cap, soil D | needs SASID | 0.81 g (Aa = Av = 0.25, D) | 1.11 g peak (A0 0.30, D, design-format) | 0.81 g (Z 0.25, S2) |
| Common site: Sa(1 s) | 0.33 g or 0.25 g (ags1 disagreement) | — | 0.57 g | 0.75 g | 0.49 g |

Reading the comparison:

- At a 0.25 g stiff-soil site, Colombia and Peru give the same plateau (0.81 g). Colombia's 1-s ordinate is about
  15 % higher (0.57 against 0.49 g).
- Chile's ordinates are not elastic 475-year values. They feed R*, which is period-dependent and about 7 at 1 s
  on soil D.

---

## 8. Coverage summary

Counted over the value rows of the "Numbers" tables plus the in-force rows. Derived rows are excluded.

| Country | Checked | To confirm (official text read, one source) | To confirm (non-official sources only) | Not read (weight 0) |
|---|---|---|---|---|
| Brazil | 0 | 0 | 12 (B-sources, 2–4 each, including the ags1 disagreement) | 4 (offices, partitions, ρmin, seismic drift) |
| Mexico | 0 | 6 (2017 Criterios text) | 4 (2020 + 2023 seismic, weight 5) | 3 (concrete, steel, wind) |
| Colombia | 2 (in force and decrees; drift basis and limit) | 15 | 0 | 0 |
| Chile | 4 (site table, spectrum formulas, static C and Cmin, minimum shear) | 13 | 0 | 1 (steel) |
| Peru | 1 (E.030-2026 instrument) | 15 | 0 | 2 (E.020 live loads, partitions) |
| **Total** | **7** | **49** | **16** | **10** |

### Main corrections to carry into the Stabileo pages

1. **NCh432:2025** keeps a 50-year 3-s gust and importance factors. It is not strength-level. It is declared by
   the MOP (DE 584/2026).
2. **NCh3171:2017** has been in force since about April 2025 (DE 54/2024), with 1.2D + 1.4E + L + 0.2S and
   0.9D + 1.4E.
3. **NCh433:2026** sets per-system drift limits (0.0025 h for steel, 0.0020 h for RC), R0 11 / R 7 for RC special
   frames, and Type F sites near faults.
4. **E.030-2026** interpolates S, TP and TL by Vs30, and its H/V rule is limited to categories A and B in Z4.
5. **NBR 15421:2023.** ags1 = 0.75·Cv·ag in a 2023-edition source conflicts with the page's 1-s ordinate. Its
   R table shows only "usual" detailing. Both are open.
6. **NTC-Sismo 2023** adds performance levels: frequent, base and infrequent intensities, γOI, Ks, R′ = 0.75R.
7. **Brazil.** Add NBR 8800:2024 (γa1 1.10, γa2 1.35).

### Biggest remaining gaps

- The official Gaceta CDMX text of 6 Nov 2023, so that the NTC-Criterios, Concreto, Acero and Viento numbers can
  be read.
- CFE MDOC manuals.
- Peru E.020.
- Second sources for Colombia and Peru (university notes were behind bot walls from this machine).
- Any free source for NBR 6120:2019, NBR 8681:2025 and the NBR 15421:2023 spectrum.
