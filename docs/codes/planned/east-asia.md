# China, Korea and Japan: the codes Stabileo plans

None of these codes is implemented yet. No value reaches the three-source weight yet; values marked "to confirm"
in the 2026-11 map were not read in an official text or a faithful copy.

## In force on 29 November 2026

| Country | Codes | Notes |
|---|---|---|
| China | Mandatory general codes GB 55001-2021 (structures), GB 55002-2021 (seismic), GB 55008-2021 (concrete) over the recommended standards GB 50009-2012 (loads), GB/T 50011-2010 (2024 edition), GB/T 50010-2010 (2024 edition), GB 50017; zoning map GB 18306-2015 with Amendment 1 (in force from 27 February 2026) | Where a standard prints an older value, the general code wins: γG ≥ 1.3, γEh = 1.4, offices 2.5 kN/m² |
| Korea | KDS 41 12 00:2022 (loads), KDS 41 17 00:2022 (seismic), KDS 14 20 (concrete), KDS 41 30 10 (steel) | The numbering changed in 2022; KDS 41 17 00 still points its combinations to the old KDS 41 10 15 |
| Japan | Building Standard Law, its Enforcement Order and the MLIT notifications (loads, seismic routes, CARLS); AIJ Recommendations for Loads 2015 and the AIJ RC standard 2024 | The law and notifications carry the binding values; the AIJ books are sold |

## How they work

| Code | Mother | Main differences |
|---|---|---|
| GB 55002 and GB/T 50011 | its own | Three hazard levels; members designed for the frequent earthquake (63 % in 50 years) with load factor 1.4 and resistance divided by γRE (0.75 to 0.85); no R factor; ductility grades 1 to 4 set the strong column factor (1.7 to 1.2) and axial limits (0.65 to 0.90); a minimum shear coefficient at every storey |
| GB 55008 and GB/T 50010 | its own | Strength on 150 mm cubes (C30 is about a 24–25 MPa cylinder); γc 1.4, γs 1.1; block α1·fc over 0.8·xn; balanced depth 0.518 for HRB400 |
| KDS 41 17 00 | ASCE 7-16 | Special RC frame R 8, Ω0 3, Cd 5.5; the deltas are the hazard (zone factor × 2.0), Korean site factors, drift limits by grade (0.010, 0.015, 0.020) and TL = 5 s |
| KDS 14 20 | ACI 318 | φ 0.85 in tension, β1 0.80 at normal strengths and εcu 0.0033 (all to confirm) |
| Japanese Order and notifications | its own | No load or resistance factors: allowable stress at Co = 0.2 (concrete Fc/3 long-term, twice short-term); above 31 m an ultimate storey strength Qun = Ds·Fes·Qud at Co = 1.0, with Ds 0.30 to 0.55 for concrete. Ds is not 1/R |

## Numbers that matter

**Spectra at a common site** (475-year PGA about 0.20 g, stiff soil):

| Code | Plateau (g) | Sa at 1 s (g) |
|---|---|---|
| China, design level | 0.45 | 0.197 |
| China, frequent level (used for members) | 0.16 | 0.070 |
| ASCE 7, site C | 0.72 | 0.36 |
| EN 1998-1, type 1, ground B | 0.60 | 0.30 |
| Japan, Co = 0.2 / Co = 1.0 | 0.20 / 1.00 | 0.18 / 0.91 |

The Chinese values at 1 s assume site class II and design group 2, so Tg = 0.40 s; another site or group moves
only that corner. The site class changes only the corner period, never the plateau. Korea's highest zone has a 500-year PGA
of 0.11 g and cannot reach this site.

**Strength asked of members:**
- China about 0.17 W on design strengths;
- Japan 0.20 W at first yield and 0.30 W at mechanism for the most ductile concrete frame;
- ASCE about 0.10 W on nominal strength, relying on overstrength.

**Drift.** China's limit for concrete frames, 1/550 under the frequent earthquake, is about 0.005 of elastic drift
at the design level. That is five to six times stricter than ASCE, Korea or Japan (about 0.025 to 0.029) and twice
EN.

The 1/550 limit, the strong-column factors (1.7 to 1.2) and the axial limits (0.65 to 0.90) come from GB/T 50011,
the recommended standard: the general code GB 55002 carries γEh, γRE, αmax and the minimum storey shear, and none
of the three. A profile has to cite them to GB/T 50011.

**Live loads.**
- **Japan:** three values per room. Offices are 2.9 kN/m² for slabs, 1.8 for frames and 0.8 for the seismic mass.
- **China:** half of all floor live load goes in the seismic mass. Offices went from 2.0 to 2.5 kN/m² in 2022.

**Concrete.**
- **China's flexure** is close to EN once read on cylinder strength.
- **China's concrete shear term** is generous: 0.7·ft, about 1.0 MPa at design level, with no size effect in beams.
- **China's punching** is stricter: 480 kN, against 577 kN in EN and 594 kN in ACI for the same slab.
- **Japan** writes prescriptive minimums into the law: column steel 0.8 %, tie ratio 0.2 %, ties at 100 or 150 mm,
  covers 20 to 60 mm.

## Rules others could borrow

- **China:**
  - a minimum shear coefficient at every storey;
  - an elastoplastic drift check under the rare earthquake;
  - axial limits by seismic grade;
  - a minimum basic wind pressure of 0.30 kN/m².
- **Korea:**
  - performance objectives tied to return periods;
  - site-factor adjustments for deep stiff and unknown soft soils;
  - drift limits graded by importance.
- **Japan:**
  - the Ai distribution of shear over height;
  - the ultimate lateral strength check with numeric stiffness and eccentricity penalties;
  - three live-load values per room;
  - a basement seismic coefficient that decreases with depth.

## What an implementer has to build

| Code | Profile on | Engine |
|---|---|---|
| GB 55001, 55002, 55008 and the GB/T standards beneath | new general-code profile, with a validator that refuses any GB/T value below the general code | frequent-earthquake path with γRE and storey minimum shear; partial-factor concrete on cube strength |
| KDS 41 17 00 | ASCE 7-16, shared with Indonesia and Pakistan | small: Korean hazard, site factors and drift grades |
| KDS 14 20 | the planned ACI 318 | φ table, η and β1 by strength |
| Japanese Order and notifications | new allowable-stress family | Ci = Z·Rt·Ai·Co, route selector, a storey pushover for Qun |
| AIJ RC 2024 | allowable-stress concrete module | needs the AIJ text |

Suggested order by access: Korea's seismic code first, then Japan's loads and seismic force, then China once clean
copies of the 2024 standards are obtained, and Japanese concrete member design last.

## Free and official sources

| Country | What is free | Where |
|---|---|---|
| Japan | Building Standard Law and Enforcement Order; MLIT notifications | e-Gov; mlit.go.jp |
| Korea | Every KDS | kcsc.re.kr |
| China | GB 55001, 55002, 55008 (MOHURD); GB 18306 (SAMR viewer); GB 50011 2016 text (IISEE) | MOHURD; openstd.samr.gov.cn; iisee.kenken.go.jp |

No free full text of the 2024 GB/T editions was found. Paid translations count only as third-party sources.

See [RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
