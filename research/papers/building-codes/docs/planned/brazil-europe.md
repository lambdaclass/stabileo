# Brazil and the European national annexes: the codes Stabileo plans

Stabileo runs the Eurocodes with the recommended values and with the UK annexes. This page maps the Brazilian
codes and the other national annexes. Values marked "to confirm" in the 2026-11 map were not read in an official
text. No Brazilian value comes from the ABNT text itself: those codes are sold, and the map used committee
material, guides and older editions.

## Brazil

| Code | Subject | Edition | Relation |
|---|---|---|---|
| NBR 8681 | Actions and safety | 2025 (September 2025; no source for the 2025 edition opened yet, to confirm) | its own, in the EN 1990 format; ψ by concentration of people |
| NBR 6120 | Loads on buildings | 2019 | its own; offices 2.5 kN/m², partitions at least 1.0 kN/m² |
| NBR 6123 | Wind | 2023 | its own; V0 a 3-second gust at 10 m, open terrain, 50 years; the 2023 edition kept the 1977/1988 isopleth map and changed the S3 table (1.11 to 0.83 for return periods of 100 to 15 years; whether that is the only change is to confirm) |
| NBR 15421 | Seismic | 2023 | R, Cd, Ω0 and drift from ASCE 7-05; spectrum from Ca and Cv; zones up to ag = 0.15 g. A 2023-edition source gives ags1 = 0.75·Cv·ag and lists only the "usual" detailing lines (RC frames R = 3), both to settle against the text |
| NBR 6118 | Concrete | 2023 with Emenda 1:2026 (the amendment not yet found in any source) | mostly EN 1992-1-1 with γc = 1.4, αcc = 0.85 and the brittleness factor ηc = (40/fck)^(1/3) above C40; its own procedures below |
| NBR 8800 | Steel | 2024, replacing 2008 | γa1 = 1.10, γa2 = 1.35 (university material, to confirm) |

NBR 6118:2023 Table 11.1 gives its own load factors (1.4 on G and Q), so a concrete profile can be built without
NBR 8681.

NBR 6118 procedures that need their own hooks:
- the concrete term Vc0 kept with stirrups;
- slab shear without stirrups;
- γz for global stability, with the amplification 0.95·γz;
- reduced stiffnesses in global analysis;
- γn on actions for thin columns and slabs;
- the ACI-style minimum eccentricity;
- slenderness up to 200, with γn1 above 140.

NBR 6118 crack width (17.3.3.2), implemented in the sheets of beams and slabs:
- the less of its two expressions, for each bar with the concrete up to 7.5φ around it, where EN 1992-1-1 has one width for the face;
- under the frequent combination, where EN 1992-1-1 takes the quasi-permanent one;
- steel stress in state II with Es/Ec = 15;
- limits of Tabela 13.4: 0.4 mm in class I, 0.3 mm in II and III, 0.2 mm in IV. The sheets read class IV from the cover (Tabela 7.2) and use 0.3 mm otherwise;
- the waiver of 17.3.3.3 by diameter and spacing is not used.

At a 0.15 g site on stiff soil, NBR 15421 nearly matches EN 1998 type 1 on ground C: plateau 0.45 g against
0.43 g, and 0.255 g against 0.26 g at 1 s if ags1 = Cv·ag (0.19 g with the 0.75 factor a 2023 source prints).
Brazil's hazard stops at 0.15 g, so this is its upper bound.

## The European national annexes

**Combination of dead and imposed load, D = Q = 1:**

| Country | Factor sum | How |
|---|---|---|
| Germany, France, Spain | 2.85 | expression 6.10 (Germany checked: 6.10a/b forbidden) |
| Brazil | 2.80 | 1.4G + 1.4Q |
| Italy | 2.80 | structural permanent 1.3, non-structural 1.5 |
| United Kingdom | 2.75 | ξ = 0.925 |
| Netherlands, Norway, Sweden class 3 | 2.70 | |
| Belgium | 2.65 | 6.10a/b with ξ = 0.85 (industry fiche, to confirm) |
| Poland, Hungary | 2.65 | 6.10a/b with ξ = 0.85 (university notes, to confirm) |
| EN recommended, Finland | 2.65 | |
| Denmark, consequence class 2 | 2.50 | |
| Sweden, safety class 2 | 2.46 | γd = 0.91 |

With each country's concrete factors (αcc/γc), Germany asks about 39 % more than Denmark of a section governed by
concrete.

Mechanisms that need their own procedures:
- Denmark's consequence factor on loads and ψ0 = 0.3 for snow and wind;
- Sweden's γd by safety class;
- Finland's 1.35·G or 1.15·G + 1.5·Q;
- the Netherlands' ψ0 = 0 for snow, wind and temperature;
- Italy's split of permanent loads into structural and non-structural;
- Spain's favourable permanent load at 0.80.

**Imposed loads, offices (kN/m²):** EN recommended 3.0; Germany and Spain 2.0; Italy 2.0 for offices not open to
the public and 3.0 for those open; Belgium and Austria 3.0 (to confirm); Brazil, UK, Denmark, Sweden and Finland
2.5; ASCE 7-22 2.39. Italy, Spain and Denmark treat partitions as permanent load, so they get γG, no ψ,
and stay at 100 % in the seismic mass.

**Italy and Spain need their own profiles.** Both are detailed in [europe-national.md](europe-national.md), read in
their official texts.
- **Italy.** NTC 2018 builds its seismic spectrum from site values on a national grid (ag, F0, TC*), sets the
  return period from design life and use, and lists partitions as permanent load in five steps.
- **Spain.** It uses the CTE for actions, the Código Estructural for concrete and NCSE-02 for seismic; the
  EN 1998-based NCSR-23 was withdrawn from the EU notification procedure on 19 Dec 2025, so NCSE-02 remains.

**France.** Its seismic parameters are set by law (arrêté of 22 October 2010): agr 0.4, 0.7, 1.1, 1.6 and 3.0 m/s²
by zone.

## Second generation

| Part | CEN publication |
|---|---|
| EN 1990 | 22 March 2023 |
| EN 1992-1-1 | 22 November 2023 |
| EN 1998-1-1 | 25 September 2024 |
| EN 1991-1-1 and 1-3 | 26 February 2025 |
| EN 1991-1-4 | expected in 2026 |

National publication is due by 30 September 2027, and the first generation is withdrawn by 30 March 2028.

Country dates found:
- the UK announces annexes from 2026;
- Finland plans decrees in 2027 and use from early 2028;
- Germany's introduction into building law is reported as not before 2029.

Sweden replaced EKS with BFS 2024:6 on 1 July 2025.

## Free and official sources

| Country | What is free | Where |
|---|---|---|
| Germany | DIN EN 1990, 1991-1-1, 1-3, 1-4 and 1992-1-1 with their annexes | Lower Saxony official gazette, Nds. MBl. 37a/37b/37g of 2012 |
| Denmark | Every DK NA:2024, in Danish | bygningsreglementet.dk |
| Sweden | BFS 2024:6: factors, combinations, loads, snow and wind maps, concrete factors | rinfo.boverket.se |
| Finland | Ministry decrees on the national choices | Finlex |
| Italy | NTC 2018 (law) | Gazzetta Ufficiale |
| Spain | CTE DB SE and SE-AE, NCSE-02, Código Estructural | official portals |
| France | Seismic parameters only | Légifrance |
| Netherlands | NEN-EN with annexes, to view since November 2025 | NEN Connect |

Poland, Portugal and Norway sell their annexes, and ABNT sells the five Brazilian codes. The first on the purchase
list are NBR 8681:2025 and NBR 6118 Emenda 1:2026.

See [eurocodes.md](../loads/eurocodes.md), [eurocode-2.md](../design/eurocode-2.md) and
[RELATIONS.md](../RELATIONS.md).
