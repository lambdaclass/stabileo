# Eurocodes for actions: EN 1990, EN 1991 and EN 1998, with national annexes

## Identity

| | |
|---|---|
| Issuer | CEN (European Committee for Standardization), published in each country by its standards body (BSI, DIN, AFNOR, UNI, PKN…) with a national annex |
| Editions Stabileo implements | First generation: EN 1990:2002+A1:2005, EN 1991-1-1:2002, EN 1991-1-3:2003 (+A1:2015), EN 1991-1-4:2005+A1:2010, EN 1998-1:2004 (+A1:2013), with the recommended values and the UK National Annexes |
| Second generation | Published: EN 1990:2023, EN 1991-1-1 and 1-3:2025, EN 1998-1-1:2024; EN 1991-1-4 expected in 2026. The first generation is withdrawn on 30 March 2028. |
| Nationally Determined Parameters | Each clause marked in the foreword lets a country set its own value. The EN gives a recommended value; the national annex chooses. A code profile in Stabileo is "EN + recommended values" or "EN + one national annex". |
| Access | Sold by the national bodies. Legal public copies of the first generation are on [Public.Resource.Org](https://law.resource.org/pub/eu/eurocode.html). Several countries publish their annexes free (Denmark, the German Länder gazettes). The [JRC Eurocodes site](https://eurocodes.jrc.ec.europa.eu) publishes background documents and worked examples. |

## What it covers, and what Stabileo implements

| Part | Subject | Stabileo |
|---|---|---|
| EN 1990 | Combinations: fundamental 6.10a/6.10b (set B), seismic 6.12b, characteristic, frequent and quasi-permanent; ψ by category of use; partial factors γG, γQ, ξ | yes, for set B and the SLS combinations. Not yet: single expression 6.10, accidental, EQU (set A), GEO (sets C, approaches 1 to 3), reliability differentiation (Annex B) |
| EN 1991-1-1 | Self-weight; imposed loads A to E with qk and Qk; movable partitions; area and storey reductions αA, αn; roofs H, I, K | partly: categories A to E, partitions, αA, αn, roof H. Not yet: industrial E2 and forklifts, garages F and G, helicopters, barriers |
| EN 1991-1-2 | Fire | no |
| EN 1991-1-3 | Snow: s = μi·Ce·Ct·sk; monopitch and duopitch μ1; multi-span, cylindrical, abutting roofs; drift at obstructions; overhangs | partly: monopitch and duopitch, sliding prevented, UK annex rules. Not yet: multi-span, cylindrical, abutting, drifts |
| EN 1991-1-4 | Wind: vb, log-law roughness cr(z), turbulence, qp; structural factor cscd; external pressure on walls and roofs; internal pressure; friction | partly: qp and walls (zones D and E). Not yet: roofs, internal pressure, friction, torsional cases, cscd by 6.3 |
| EN 1991-1-5 to 1-7, 2, 3, 4 | Thermal, execution, accidental, bridges, cranes, silos | no |
| EN 1998-1 | Ground types A to E and spectra types 1 and 2; design spectrum with q; masses G + ψE·Q; importance γI; lateral force method; accidental torsion; combination of components; vertical component | partly: spectra, masses, γI, lateral force method, torsion, 0.30 combination, vertical component (on G). Not yet: modal analysis in the load generator, regularity checks, q by system, drift limits |

## Relations

- **Inside Europe:** the national annex is where countries differ. Examples:
  - **United Kingdom:** ξ = 0.925; wind ψ0 = 0.5; snow Ce = Ct = 1.0 and its own pitched-roof drift rule; ground snow from zone and altitude; its own wind terrain method (sea, country, town).
  - **Germany:** minimum ground snow values.
  - **Denmark:** Ce from topography and shelter.
  - **Italy:** uses NTC 2018 instead of the EN for most actions.
- **Second generation changes:**
  - offices Qk (concentrated) 4.5 → 3.0 kN;
  - partitions 0.5 → 0.4 kN/m²;
  - climate-change factors for snow and wind;
  - the seismic action defined by Sα and Sβ.
- **Outside the EU:** Singapore and Malaysia adopt EN with their own annexes. Türkiye's TBDY 2018 spectrum follows ASCE/NEHRP, not EN 1998, despite the EN-like layout.
- **Compared with ASCE 7-22:**
  - EN combinations factor variable actions at 1.5 with ψ companions, where ASCE uses fixed sets.
  - Imposed loads are similar for offices and higher in EN for assembly.
  - EN 1998 uses a behaviour factor q where ASCE uses R, Ω0 and Cd.

See [RELATIONS.md](../RELATIONS.md).

## How Stabileo verifies it

The 2026-11 audit checked 146 implemented values. Sources included:
- public copies of the EN texts;
- three UK annexes;
- the Danish and German official annexes;
- JRC material;
- handbooks (SCI, Concrete Centre, BSI).

Corrections made:
- the UK snow rules (Ce, Ct and the pitched-roof drift cases);
- category D1 (4.0 kN/m², not 5.0);
- UK snow ψ above 1000 m;
- clause citations and edition labels.

To buy before the remaining UK rows can be confirmed: NA to BS EN 1991-1-1, NA to BS EN 1991-1-4 and PD 6688-1-4. The UK wind method is not implemented yet, and the app says so.

## Official and legal sources

- [Public.Resource.Org, Eurocodes](https://law.resource.org/pub/eu/eurocode.html) and [UK annexes](https://law.resource.org/pub/uk/index.html)
- [JRC Eurocodes](https://eurocodes.jrc.ec.europa.eu), including the 2025 workshops on the second generation
- [Danish annex to EN 1991-1-1](https://www.ds.dk/media/mv5dsp34/ds-en-1991-1-1-dk-na-2013-english.pdf) and [to EN 1991-1-3](https://bygningsreglementet.dk/media/zs3lu0qv/ds-en-1991-1-3-dk-na-2015-english_2024-07-01-a.pdf)
- German annexes reproduced in the Lower Saxony official gazette (Nds. MBl. Nr. 37 b/2012)
