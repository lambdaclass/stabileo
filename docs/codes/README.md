# Building codes in Stabileo

Stabileo generates loads from a country's load code and designs members with its design codes. This folder
documents every code Stabileo implements or plans to implement:
- what each code covers;
- what Stabileo takes from it;
- how each value was verified;
- how the codes relate to each other.

| Page | What it has |
|---|---|
| [METHOD.md](METHOD.md) | How we add and verify a code, the roles a project combines, and how to contribute one |
| [RELATIONS.md](RELATIONS.md) | Comparisons between codes, for loads and for concrete design: where each asks for more, and rules one code covers that others leave silent |
| [loads/asce-7-22.md](loads/asce-7-22.md) | ASCE/SEI 7-22, the United States load code |
| [loads/eurocodes.md](loads/eurocodes.md) | EN 1990, EN 1991 and EN 1998, with the recommended values and the UK National Annexes |
| [loads/cirsoc.md](loads/cirsoc.md) | CIRSOC 101, 102, 104 and INPRES-CIRSOC 103, the Argentine load codes |
| [loads/turkey.md](loads/turkey.md) | TBDY 2018, TS 498 and TS 500, the Turkish load codes |
| [design/aci-318-cirsoc-201.md](design/aci-318-cirsoc-201.md) | ACI 318 and CIRSOC 201, reinforced concrete |
| [design/eurocode-2.md](design/eurocode-2.md) | EN 1992-1-1 with the recommended values and the UK annex |
| [design/steel.md](design/steel.md) | CIRSOC 301, AISC 360 and EN 1993, steel members and connections |
| [editions/cirsoc-earlier.md](editions/cirsoc-earlier.md) | The earlier CIRSOC generations (2005 and 1982): legal status, the differences that change a result, and what an edition choice takes |
| [planned/hispanic-america.md](planned/hispanic-america.md) | Mexico, Colombia, Peru and Chile: what is in force, where each code comes from, and what to build |
| [planned/brazil-europe.md](planned/brazil-europe.md) | Brazil and the national annexes after the UK, with the second-generation dates |
| [planned/south-asia.md](planned/south-asia.md) | India, Indonesia, Pakistan, the Philippines, Bangladesh and Saudi Arabia |
| [planned/east-asia.md](planned/east-asia.md) | China, Korea and Japan |
| [planned/russia-vietnam-iran-egypt.md](planned/russia-vietnam-iran-egypt.md) | Russia, Central Asia, Vietnam, Iran and Egypt |
| [planned/canada-australia-nz.md](planned/canada-australia-nz.md) | Canada, Australia and New Zealand |
| [CIRSOC/](CIRSOC/CAPABILITY-INDEX.md) | The Argentine CIRSOC and INPRES-CIRSOC codes, with the official texts INTI publishes for free |
| [code-profiles/README.md](../code-profiles/README.md) | The profile format: every value with its clause, its sources and its status |

## Roles: a project combines codes

A project picks one code for each role, independently. A user can design concrete with their national code
and take the seismic action or the steel connections from another country's code. Every generated load and
every design check says which code, edition and clause produced it.

| Group | Roles |
|---|---|
| Loads | basis and combinations; imposed and permanent loads; wind; snow; seismic; thermal |
| Design | concrete; steel; masonry; timber |

## Coverage today

Maturity is computed from the evidence: **validated** means checked against the official text and external
worked examples; **provisional** means implemented and tested, with values still being confirmed by the
three-source rule ([METHOD.md](METHOD.md#4-break-it-down-with-three-sources-for-every-value)).

### Loads

| Family | Code and edition | Basis | Imposed | Wind | Snow | Seismic | Thermal |
|---|---|---|---|---|---|---|---|
| Argentina | CIRSOC 101-2025, 102-2025, 104-2005, INPRES-CIRSOC 103-2018 | validated | validated | validated | provisional | provisional | validated |
| United States | ASCE/SEI 7-22 | provisional | provisional | provisional | provisional | provisional | |
| Europe | EN 1990, EN 1991-1-1, 1-3, 1-4, EN 1998-1, recommended values | provisional | provisional | provisional | provisional | provisional | |
| United Kingdom | BS EN 1990 and 1991 with the UK National Annexes | provisional | provisional | provisional | provisional | | |
| Türkiye | TS 500:2000, TS 498:1997, TBDY 2018 | provisional | provisional | provisional | provisional | provisional | |

The 2005 editions of CIRSOC 101 and 102 are listed and refused: their text was not supplied, so no value is
taken from them.

### Design

| Material | Code and edition | Status |
|---|---|---|
| Reinforced concrete | CIRSOC 201-2025 | validated |
| | EN 1992-1-1:2004 and BS EN 1992-1-1 with the UK annex | profile under way, not selectable yet |
| | ACI 318-19 | planned |
| Steel | CIRSOC 301-2018, AISC 360, EN 1993-1-1 | planned (member checks and a connection module exist as an experiment) |
| Masonry | TMS 402 | planned |
| Timber | NDS | planned |

## How the codes derive from each other

Most of the world's codes descend from a few mother codes. Once Stabileo runs a mother code, a derived code is
mostly a profile of data: the values, tables and procedures that differ.

A solid arrow means the child follows the parent's text; a dotted one, that it takes part of it or an older
edition, as the label says; "close" means a similar method with no descent. The same edges are in
`web/src/lib/codes/lineage.ts`, and a test fails when the two differ. Where a code is silent, the parent it
derives from fills the gap, as [METHOD.md](METHOD.md#filling-what-a-code-leaves-out) sets out.

```mermaid
flowchart LR
  NEHRP["NEHRP Provisions<br/>FEMA P-2082"] --> ASCE7["ASCE 7-22<br/>loads"]
  ASCE7 --> C101["CIRSOC 101-2025<br/>Argentina"]
  ASCE7 --> C102["CIRSOC 102-2025<br/>Argentina"]
  ASCE7 -. "late 1990s" .-> C104["CIRSOC 104-2005<br/>Argentina"]
  UBC -. "spectrum: Ca, Cv, Na, Nv" .-> IC103["INPRES-CIRSOC 103 Part I 2018<br/>Argentina"]
  ASCE7 -. "period; R, Cd, Ω0" .-> IC103
  EN -. "ENV 1998 damping factor" .-> IC103
  ASCE7 -. "7-16" .-> SNI1726["SNI 1726:2019<br/>Indonesia"]
  ASCE7 -. "7-16" .-> SNI1727["SNI 1727:2020<br/>Indonesia"]
  ASCE7 -. "7-16 via IBC 2021" .-> BCP["BCP 2021<br/>Pakistan"]
  ASCE7 -. "7-10 (2018 edition)" .-> SBC["SBC 301<br/>Saudi Arabia"]
  ASCE7 -. "7-05 wind" .-> NSR["NSR-10 Título B<br/>Colombia"]
  ASCE7 --> NCH432["NCh 432:2025 wind<br/>Chile"]
  NEHRP -. "spectrum model" .-> TBDY["TBDY 2018<br/>Türkiye"]
  UBC["UBC 97<br/>seismic"] -.-> NSCP["NSCP 2015<br/>Philippines"]
  ASCE7 -. "7-05" .-> BNBC["BNBC 2020<br/>Bangladesh"]

  ACI["ACI 318-19<br/>concrete"] --> C201["CIRSOC 201-2025<br/>Argentina"]
  ACI -. "318-14" .-> SNI2847["SNI 2847:2019<br/>Indonesia"]
  ACI -.-> NSRC["NSR-10 Título C<br/>Colombia"]
  ACI -.-> E060["E.060<br/>Peru"]
  ACI -. "318-19" .-> BCPC["BCP 2021 concrete<br/>Pakistan"]

  AISC["AISC 360<br/>steel"] --> C301["CIRSOC 301-2018<br/>Argentina"]

  EN["EN 1990, 1991, 1998<br/>loads"] --> UKNA["BS EN + UK NA"]
  EN --> NAS["EN + national annexes<br/>EU, EFTA, Singapore, Malaysia"]
  EN -. "EN 1998-1:2004" .-> TCVN9386["TCVN 9386<br/>Vietnam"]
  EN -. "EN 1998 spectrum" .-> BNBC
  EC2["EN 1992-1-1<br/>concrete"] --> BSEC2["BS EN 1992-1-1 + UK NA"]
  EC2 -. "close" .-> NBR["NBR 6118<br/>Brazil"]
  EC2 -. "close" .-> TS500["TS 500<br/>Türkiye"]

  SP["Russian SP codes"] --> TCVN5574["TCVN 5574 concrete<br/>Vietnam"]
  ASCE7 -. "7-16 form" .-> IR2800["Standard 2800, 5th edition<br/>Iran"]
  EN -. "EN 1998" .-> ECP201["ECP 201<br/>Egypt"]
  EN -. "EN 1998, in part" .-> KZ["SP RK 2.03-30<br/>Kazakhstan"]
  SP --> TCVN2737["TCVN 2737 loads<br/>Vietnam"]
```

A solid arrow means the code adopts its mother's procedures with its own values; a dotted arrow means it
follows an older edition or keeps only part of the structure. The edition each derived code follows decides
which profile it extends. Pakistan's BCP 2021 points to ASCE 7-16, so it needs a 7-16 profile beside 7-22.
[RELATIONS.md](RELATIONS.md) has the numbers behind each relation.

China (GB), India (IS), Japan (AIJ) and Egypt (ECP) have their own lineages and are mapped code by code. Bangladesh's
BNBC 2020 is a hybrid: the EN 1998 spectrum shape, ASCE 7 R and Cd, and India's seismic mass rule.

## Planned families

The order follows the number of engineers each family reaches, how close it is to a mother code Stabileo
already runs, and whether the code text is available for free.

| Family | Load codes | Concrete | Access |
|---|---|---|---|
| United States | ASCE 7-22 (in Stabileo) | ACI 318-19 and 318-25 | ASCE and ACI sell them; site data are free in the ASCE Hazard Tool |
| Hispanic America | NTC CDMX 2023; NSR-10; E.020, E.030-2026; NCh 433:2026 and NCh 432:2025 from February 2027 (NCh 433 Of1996 Mod2009 and NCh 432.Of71 until then) | NTC CDMX; NSR-10 Título C and DS 60, both on ACI 318S-08; E.060 | mostly official and free |
| India | IS 875 parts 1, 2, 3 and 5; IS 1893-1:2016 | IS 456:2000, IS 13920:2016 | official BIS portal, free with registration |
| Indonesia | SNI 1727:2020, SNI 1726:2019 | SNI 2847:2019 | SNI 1726 official and free |
| Brazil | NBR 6120:2019, 6123:2023, 8681, 15421:2023 | NBR 6118:2023 | sold by ABNT |
| China | GB 55001-2021 and GB 55002-2021 over GB 50009-2012 and GB/T 50011-2010 (2024 edition) | GB 55008-2021 over GB/T 50010-2010 (2024 edition) | the general codes are official and free |
| Pakistan, Philippines, Bangladesh, Saudi Arabia | BCP 2021, NSCP 2015, BNBC 2020, SBC 2024 | ACI-based chapters of the same codes | mixed |
| Europe | EN with more national annexes; the second generation from 2028 | EN 1992-1-1 | first generation in legal repositories; several annexes free |
| Türkiye | TS 498, TBDY 2018 (in Stabileo) | TS 500:2000 | TBDY official and free |
| Russia, Central Asia, Vietnam | SP 20.13330, SP 14.13330 (base 2018 text with OSR-2015 maps); SP RK 2.03-30-2017*; TCVN 2737:2023, TCVN 9386-1:2025 | SP 63.13330; TCVN 5574:2018 (a transcription of SP 63) | Russian legal databases; Kazakh text free; Vietnamese 2025 seismic annex sold |
| Korea, Japan | KDS 41 12 00 and 41 17 00; Building Standard Law, its Enforcement Order and MLIT notifications | KDS 14 20; AIJ RC standard 2024 | Korea and the Japanese law official and free; AIJ sold |
| Iran, Egypt | Standard 2800, 5th edition (mandatory for new public contracts from June 2026), Topic 6; ECP 201-2012 | Topic 9; ECP 203-2020 | Iran official and free; Egypt sold by HBRC |
| Canada, Australia, New Zealand | NBC 2020 Part 4 (2025 edition adopted by mid-2027); AS/NZS 1170.0–3 and AS 1170.4 through NCC 2025; NZS 1170.5 through B1/VM1 Second Edition | CSA A23.3:19 (2024 edition revises φ); AS 3600; NZS 3101 | NBC free from the NRC; NCC free, AS sold; New Zealand-only standards free |

Steel (AISC 360 and 341, EN 1993 including 1-8 for connections, CIRSOC 301), timber (NDS, EN 1995) and masonry
(TMS 402, EN 1996) follow the concrete design sheets.

## Contributing

Companies, universities and independent engineers can bring their country's codes. Start with
[METHOD.md](METHOD.md#contributing-a-code): it says what to document for each code (inputs, outputs, procedures,
checks, limits and sources) and how the review works.
