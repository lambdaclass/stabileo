// Standard European steel profile database
// Properties from Euronorm / manufacturer catalogs
// All dimensions in mm, areas in cm², moments of inertia in cm⁴, weight in kg/m
//
// ─── Root radii (`r`) ───────────────────────────────────────────────
// IPE, HEA and HEB carry a root radius, which is what makes a canonical
// polygon of the profile reproduce the published A and I. Without it a
// sharp-cornered outline is 2.4-6.0 % light on area and 2.9-5.7 % light on Iy,
// because the four root fillets are missing.
//
// Source: eurocodepy (https://github.com/pcachim/eurocodepy),
// `src/eurocodepy/data/i_profiles_euro.json`, MIT licence,
// Copyright 2026 Paulo Cachim. MIT permits redistribution with attribution,
// which this notice provides. Values converted cm -> mm.
//
// Validated: with these radii the canonical polygon reproduces the published
// A, Iy and Iz of all 56 profiles to within 0.41 %, consistent with the
// 3-significant-figure rounding of the published tables. See
// engine/src/section/catalogue.rs.
//
// ─── Tapered rolled families (IPN, UPN) ────────────────────────────
// These carry no radius column because they need none: DIN 1025-1 and -5 fix
// the flange slope and both radii as rules on the profile's own dimensions
// (IPN: 14 %, r1 = tw, r2 = 0.6 tw, tf quoted at b/4; UPN: 8 %, r1 = tf,
// r2 = 0.5 tf, tf quoted at b/2 from the web's outer face). The rules live in
// engine/src/section/catalogue.rs, where the built outline is integrated and
// checked against the published A, Iy and Iz of all 33 profiles - data that
// plays no part in building it. Worst disagreement 0.44 %, i.e. table rounding.
//
// ─── Equal-leg angles (L): root radii AND corrected inertias ───────
// Root radii are the EN 10056-1 tabulated values, toe radius r2 = r1/2.
//
// All ten `iy`/`iz` were 7.2-9.7 % HIGHER than a SHARP-cornered angle of the
// same legs and thickness can possibly have - and rolled fillets lower Ix
// slightly rather than raising it, so no angle with these dimensions has the
// listed inertia. The error was unconservative: it overstated stiffness and
// understated deflection and stress wherever an angle was used. Replaced with
// the EN 10056-1 values, which agree with the integrated canonical outline to
// better than 0.5 % (previous value in brackets):
//   L 30x30x3      1.41  (was 1.60)      L 80x80x8      72.2  (was  80.0)
//   L 40x40x4      4.47  (was 5.05)      L 90x90x9     116    (was 127)
//   L 50x50x5     11.0   (was 12.2)      L 100x100x10  177    (was 193)
//   L 60x60x6     22.8   (was 25.3)      L 120x120x12  368    (was 400)
//   L 70x70x7     42.4   (was 46.8)      L 150x150x15  898    (was 985)
//
// ─── Structural tubes ──────────────────────────────────────────────
// The European RHS/CHS tables were REPLACED by the IRAM-IAS tubes tabulated
// for CIRSOC 301-EL (see iram-tubes.ts). EN 10219-2 gives the corner radius as
// a range, which left RHS underdetermined and properties-only; IRAM-IAS fixes
// it at R = 2t, so every tube now has an exact outline. The Argentine tables
// are also larger (239 sections against 24) and carry a tabulated J.
//
// ─── CHS inertia corrections ───────────────────────────────────────
// A circular hollow section is fully defined by its outer diameter and wall
// thickness, so I = pi/4 (R^4 - Ri^4) is exact. Six entries listed an `iy`
// inconsistent with their own D and t while their areas agreed to 0.2 %,
// i.e. the geometry was right and the inertia was wrong. Corrected to the
// exact annulus value (previous value in brackets):
//   CHS 42.4x3.2    7.62  (was  8.05, -5.34 %)
//   CHS 48.3x3.2   11.59  (was 12.30, -5.81 %)
//   CHS 60.3x3.6   25.87  (was 27.00, -4.17 %)
//   CHS 76.1x4     59.06  (was 59.90, -1.41 %)
//   CHS 88.9x4     96.34  (was 97.80, -1.49 %)
//   CHS 193.7x8  2015.54  (was 2039.0, -1.15 %)
// Cross-checked against EN 10219-2 tabulated values for CHS 48.3x3.2
// (I = 11.6 cm^4), which agrees with the exact formula, not with 12.3.

export type ProfileFamily =
  | 'IPE' | 'IPEA' | 'IPEAA' | 'IPEO' | 'IPEV' | 'IPN' | 'HEB' | 'HEA' | 'IPB' | 'IPBL' | 'IPBV'
  | 'HEAA' | 'HEC' | 'HEM' | 'HE' | 'HL' | 'HD' | 'HPE' | 'UKB'
  | 'UKC' | 'UBP' | 'W' | 'HP' | 'M' | 'C' | 'MC' | 'T'
  | 'UPN' | 'UPE' | 'UKPFC' | 'L' | 'RHS' | 'SHS' | 'CHS' | 'HFCHS'
  | 'HFSHS' | 'HFRHS' | 'CFCHS' | 'CFSHS' | 'CFRHS' | 'AUUB' | 'AUUC' | 'AUTFB'
  | 'AUPFC' | 'AUEA' | 'AUUA' | 'AUWB' | 'AUWC' | 'AUCHS' | 'AUSHS' | 'AURHS'
  | 'ISMB' | 'ISJB' | 'ISLB' | 'ISWB' | 'ISSC' | 'ISHB' | 'ISMC' | 'ISJC'
  | 'ISLC' | 'ISMCP' | 'ISA' | 'NPB' | 'WPB' | 'PBP' | 'JISH' | 'JISI' | 'JISC' | 'BRW' | 'BRHP' | 'BRCS' | 'BRCVS' | 'BRVS' | 'BRCE' | 'BRCVE' | 'BRVE'
  | 'BRU' | 'BRUE' | 'BRCHS' | 'MXPC' | 'ECC' | 'ECG' | 'ECTUB' | 'CLTUB' | 'CLCHS' | 'BDL' | 'VNH'
  | 'ECCHS' | 'ECGI' | 'COC' | 'COTUB' | 'COCHS' | 'PEL' | 'PHL'
  | 'STKR' | 'STK' | 'ISSHS' | 'ISRHS' | 'ISCHS'
  | 'AISCW' | 'AISCWT' | 'AISCHP' | 'AISCM' | 'AISCMT' | 'AISCS' | 'AISCST'
  | 'AISCC' | 'AISCMC' | 'AISCL' | 'AISCHSS' | 'AISCHSSR' | 'AISCPIPE'
  | 'GBH' | 'GBHK' | 'GBI' | 'GBC' | 'GBPC' | 'GBL' | 'GBSHS' | 'GBRHS' | 'GBCHS'
  | 'RD'
  | 'IRAMPC' | 'IRAMPU' | 'PKC';

export type SectionShape = 'I' | 'H' | 'U' | 'L' | 'RHS' | 'CHS' | 'rect' | 'generic' | 'T' | 'invL' | 'C' | 'Z';

import { IRAM_CHS, IRAM_SHS, IRAM_RHS } from './iram-tubes';
import { IRAM_W } from './iram-wf';
import { IRAM_HP, IRAM_M } from './iram-hp-m';
import { IRAM_C } from './iram-c';
import { IRAM_MC } from './iram-mc';
import { IRAM_L, IRAM_L_FORMER_NAMES } from './iram-angles';
import { IRAM_T } from './iram-tees';
import { EN_HEM } from './en-hem';
import { EC_CHS, EC_G_IPAC, EC_TUBE_LIGHT } from './ec-sections';
import { BD_L, BR_CHS, BR_U, BR_UE, CL_CHS, CL_TUBE, EC_C, EC_G, EC_TUBE, MX_PC, VN_H } from './market-sections';
import { CO_C, CO_CHS, CO_TUBE } from './co-sections';
import { PE_L, PH_L } from './market-angles';
import { EN_L_UNEQUAL } from './en-unequal-angles';
import { UK_UB, UK_UC, UK_PFC } from './uk-sections';
import {
  EN_IPE_DEEP, EN_IPEA, EN_IPEAA, EN_IPEO, EN_IPEV, EN_HEB_DEEP, EN_HEA_DEEP, EN_HEAA, EN_HEC, EN_HE,
  EN_HL, EN_HD, EN_HP, EN_UBP, EN_UPN_EXTRA, EN_UPE,
} from './en-sections';
import { EN_HF_CHS, EN_HF_SHS, EN_HF_RHS, EN_CF_CHS, EN_CF_SHS, EN_CF_RHS } from './en-hollow';
import {
  AU_UB, AU_UC, AU_TFB, AU_PFC, AU_EA, AU_UA, AU_WB, AU_WC, AU_CHS, AU_SHS, AU_RHS,
} from './au-sections';
import {
  IS_MB, IS_JB, IS_LB, IS_WB, IS_SC, IS_HB, IS_MC, IS_JC, IS_LC, IS_MCP, IS_A, IS_NPB, IS_WPB, IS_PBP,
  IS_SHS, IS_RHS, IS_CHS,
} from './is-sections';
import { JIS_H, JIS_I, JIS_C, JIS_STKR, JIS_STK } from './jis-sections';
import { BR_W, BR_HP } from './br-sections';
import { BR_CS, BR_CVS, BR_VS, BR_CE, BR_CVE, BR_VE } from './br-welded-sections';
import {
  AISC_W, AISC_WT, AISC_HP, AISC_M, AISC_MT, AISC_S, AISC_ST, AISC_C, AISC_MC, AISC_L, AISC_HSS, AISC_HSS_ROUND, AISC_PIPE,
} from './aisc-sections';
import { GB_H, GB_HK, GB_I, GB_C, GB_PC, GB_L, GB_SHS, GB_RHS, GB_CHS } from './gb-sections';
import { ROUND_BARS } from './round-bars';
import { IRAM_PC, IRAM_PU, PENTAKA_C } from './ar-cold-formed';
import { iramWideFlange, IPBV_320_305 } from './iram-i';

export interface SteelProfile {
  family: ProfileFamily;
  name: string;
  /** Total height (mm) */
  h: number;
  /** Flange width (mm) */
  b: number;
  /** Cross-sectional area (cm²) */
  a: number;
  /** Moment of inertia about Y-axis (horizontal) — Iy (cm⁴) */
  iy: number;
  /** Moment of inertia about Z-axis (vertical) — Iz (cm⁴) */
  iz: number;
  /** Weight per meter (kg/m) */
  weight: number;
  /** Web thickness (mm) — for I/H/U sections */
  tw?: number;
  /** Flange thickness (mm) — for I/H/U sections */
  tf?: number;
  /** Wall thickness (mm) — for RHS, SHS, CHS, L sections */
  t?: number;
  /**
   * Tabulated torsional constant (cm⁴), where the source publishes one.
   *
   * Present for the IRAM structural tubes. It is authoritative — it comes from
   * the table, not from Routh's polygon approximation — so it may be used as a
   * torsional constant, which nothing polygon-derived may.
   */
  j?: number;
  /** Toe radius (mm), where the producer tabulates one rather than the standard fixing it. */
  r2?: number;
  /**
   * Inner flange face slope (rise over run) of a tapered flange whose `tf` is quoted at the middle
   * of the outstand, for the families that tabulate it per row.
   */
  slope?: number;
  /**
   * Root radius (mm) — the fillet between web and flange on IPE/HEA/HEB.
   *
   * Present only where an authoritative value is available. Its absence means
   * the profile cannot yet be expressed as canonical geometry and stays
   * properties-only; it must never be guessed or back-solved from A or I.
   */
  r?: number;
  /**
   * Cold-formed open sections bent from one sheet: `t` is the sheet thickness, `r` the inside
   * bend radius, `lip` the lip depth from the outer face of the flange (0 without lips), all mm.
   * `cw` (cm⁶) and `xo` (cm, shear centre to centroid) as the mill publishes them, where it does.
   */
  lip?: number;
  cw?: number;
  xo?: number;
}

// IPE profiles (European I-beams)
const IPE: SteelProfile[] = [
  { family: 'IPE', name: 'IPE 80',  h: 80,  b: 46,  a: 7.64,   iy: 80.1,    iz: 8.49,   weight: 6.0,   tw: 3.8, tf: 5.2 , r: 5 },
  { family: 'IPE', name: 'IPE 100', h: 100, b: 55,  a: 10.3,   iy: 171,     iz: 15.9,   weight: 8.1,   tw: 4.1, tf: 5.7 , r: 7 },
  { family: 'IPE', name: 'IPE 120', h: 120, b: 64,  a: 13.2,   iy: 318,     iz: 27.7,   weight: 10.4,  tw: 4.4, tf: 6.3 , r: 7 },
  { family: 'IPE', name: 'IPE 140', h: 140, b: 73,  a: 16.4,   iy: 541,     iz: 44.9,   weight: 12.9,  tw: 4.7, tf: 6.9 , r: 7 },
  { family: 'IPE', name: 'IPE 160', h: 160, b: 82,  a: 20.1,   iy: 869,     iz: 68.3,   weight: 15.8,  tw: 5.0, tf: 7.4 , r: 9 },
  { family: 'IPE', name: 'IPE 180', h: 180, b: 91,  a: 23.9,   iy: 1317,    iz: 101,    weight: 18.8,  tw: 5.3, tf: 8.0 , r: 9 },
  { family: 'IPE', name: 'IPE 200', h: 200, b: 100, a: 28.5,   iy: 1943,    iz: 142,    weight: 22.4,  tw: 5.6, tf: 8.5 , r: 12 },
  { family: 'IPE', name: 'IPE 220', h: 220, b: 110, a: 33.4,   iy: 2772,    iz: 205,    weight: 26.2,  tw: 5.9, tf: 9.2 , r: 12 },
  { family: 'IPE', name: 'IPE 240', h: 240, b: 120, a: 39.1,   iy: 3892,    iz: 284,    weight: 30.7,  tw: 6.2, tf: 9.8 , r: 15 },
  { family: 'IPE', name: 'IPE 270', h: 270, b: 135, a: 45.9,   iy: 5790,    iz: 420,    weight: 36.1,  tw: 6.6, tf: 10.2 , r: 15 },
  { family: 'IPE', name: 'IPE 300', h: 300, b: 150, a: 53.8,   iy: 8356,    iz: 604,    weight: 42.2,  tw: 7.1, tf: 10.7 , r: 15 },
  { family: 'IPE', name: 'IPE 330', h: 330, b: 160, a: 62.6,   iy: 11770,   iz: 788,    weight: 49.1,  tw: 7.5, tf: 11.5 , r: 18 },
  { family: 'IPE', name: 'IPE 360', h: 360, b: 170, a: 72.7,   iy: 16270,   iz: 1043,   weight: 57.1,  tw: 8.0, tf: 12.7 , r: 18 },
  { family: 'IPE', name: 'IPE 400', h: 400, b: 180, a: 84.5,   iy: 23130,   iz: 1318,   weight: 66.3,  tw: 8.6, tf: 13.5 , r: 21 },
  { family: 'IPE', name: 'IPE 450', h: 450, b: 190, a: 98.8,   iy: 33740,   iz: 1676,   weight: 77.6,  tw: 9.4, tf: 14.6 , r: 21 },
  { family: 'IPE', name: 'IPE 500', h: 500, b: 200, a: 116,    iy: 48200,   iz: 2142,   weight: 90.7,  tw: 10.2, tf: 16.0 , r: 21 },
  { family: 'IPE', name: 'IPE 550', h: 550, b: 210, a: 134,    iy: 67120,   iz: 2668,   weight: 106,   tw: 11.1, tf: 17.2 , r: 24 },
  { family: 'IPE', name: 'IPE 600', h: 600, b: 220, a: 156,    iy: 92080,   iz: 3387,   weight: 122,   tw: 12.0, tf: 19.0 , r: 24 },
];

// IPN profiles (European standard I-beams with tapered flanges, DIN 1025-1)
const IPN: SteelProfile[] = [
  { family: 'IPN', name: 'IPN 80',  h: 80,  b: 42,  a: 7.57,  iy: 77.8,    iz: 6.29,   weight: 5.94,  tw: 3.9, tf: 5.9 },
  { family: 'IPN', name: 'IPN 100', h: 100, b: 50,  a: 10.6,  iy: 171,     iz: 12.2,   weight: 8.34,  tw: 4.5, tf: 6.8 },
  { family: 'IPN', name: 'IPN 120', h: 120, b: 58,  a: 14.2,  iy: 328,     iz: 21.5,   weight: 11.1,  tw: 5.1, tf: 7.7 },
  { family: 'IPN', name: 'IPN 140', h: 140, b: 66,  a: 18.2,  iy: 573,     iz: 35.2,   weight: 14.3,  tw: 5.7, tf: 8.6 },
  { family: 'IPN', name: 'IPN 160', h: 160, b: 74,  a: 22.8,  iy: 935,     iz: 54.7,   weight: 17.9,  tw: 6.3, tf: 9.5 },
  { family: 'IPN', name: 'IPN 180', h: 180, b: 82,  a: 27.9,  iy: 1450,    iz: 81.3,   weight: 21.9,  tw: 6.9, tf: 10.4 },
  { family: 'IPN', name: 'IPN 200', h: 200, b: 90,  a: 33.4,  iy: 2140,    iz: 117,    weight: 26.2,  tw: 7.5, tf: 11.3 },
  { family: 'IPN', name: 'IPN 220', h: 220, b: 98,  a: 39.5,  iy: 3060,    iz: 162,    weight: 31.1,  tw: 8.1, tf: 12.2 },
  { family: 'IPN', name: 'IPN 240', h: 240, b: 106, a: 46.1,  iy: 4250,    iz: 221,    weight: 36.2,  tw: 8.7, tf: 13.1 },
  { family: 'IPN', name: 'IPN 260', h: 260, b: 113, a: 53.3,  iy: 5740,    iz: 288,    weight: 41.9,  tw: 9.4, tf: 14.1 },
  { family: 'IPN', name: 'IPN 280', h: 280, b: 119, a: 61.0,  iy: 7590,    iz: 364,    weight: 47.9,  tw: 10.1, tf: 15.2 },
  { family: 'IPN', name: 'IPN 300', h: 300, b: 125, a: 69.0,  iy: 9800,    iz: 451,    weight: 54.2,  tw: 10.8, tf: 16.2 },
  { family: 'IPN', name: 'IPN 320', h: 320, b: 131, a: 77.7,  iy: 12510,   iz: 555,    weight: 61.0,  tw: 11.5, tf: 17.3 },
  { family: 'IPN', name: 'IPN 340', h: 340, b: 137, a: 86.7,  iy: 15700,   iz: 674,    weight: 68.0,  tw: 12.2, tf: 18.3 },
  { family: 'IPN', name: 'IPN 360', h: 360, b: 143, a: 97.0,  iy: 19610,   iz: 818,    weight: 76.1,  tw: 13.0, tf: 19.5 },
  { family: 'IPN', name: 'IPN 380', h: 380, b: 149, a: 107,   iy: 24010,   iz: 975,    weight: 84.0,  tw: 13.7, tf: 20.5 },
  { family: 'IPN', name: 'IPN 400', h: 400, b: 155, a: 118,   iy: 29210,   iz: 1160,   weight: 92.4,  tw: 14.4, tf: 21.6 },
  { family: 'IPN', name: 'IPN 425', h: 425, b: 163, a: 132,   iy: 36970,   iz: 1440,   weight: 104,   tw: 15.3, tf: 23.0 },
  { family: 'IPN', name: 'IPN 450', h: 450, b: 170, a: 147,   iy: 45850,   iz: 1730,   weight: 115,   tw: 16.2, tf: 24.3 },
  { family: 'IPN', name: 'IPN 475', h: 475, b: 178, a: 163,   iy: 56480,   iz: 2090,   weight: 128,   tw: 17.1, tf: 25.6 },
  { family: 'IPN', name: 'IPN 500', h: 500, b: 185, a: 179,   iy: 68740,   iz: 2480,   weight: 141,   tw: 18.0, tf: 27.0 },
  { family: 'IPN', name: 'IPN 550', h: 550, b: 200, a: 212,   iy: 99180,   iz: 3490,   weight: 166,   tw: 19.0, tf: 30.0 },
  { family: 'IPN', name: 'IPN 600', h: 600, b: 215, a: 254,   iy: 139000,  iz: 4670,   weight: 199,   tw: 21.6, tf: 32.4 },
];

// HEB profiles (European wide-flange H-beams)
const HEB: SteelProfile[] = [
  { family: 'HEB', name: 'HEB 100', h: 100, b: 100, a: 26.0,  iy: 450,     iz: 167,    weight: 20.4,  tw: 6.0, tf: 10.0 , r: 12 },
  { family: 'HEB', name: 'HEB 120', h: 120, b: 120, a: 34.0,  iy: 864,     iz: 318,    weight: 26.7,  tw: 6.5, tf: 11.0 , r: 12 },
  { family: 'HEB', name: 'HEB 140', h: 140, b: 140, a: 43.0,  iy: 1509,    iz: 550,    weight: 33.7,  tw: 7.0, tf: 12.0 , r: 12 },
  { family: 'HEB', name: 'HEB 160', h: 160, b: 160, a: 54.3,  iy: 2492,    iz: 889,    weight: 42.6,  tw: 8.0, tf: 13.0 , r: 15 },
  { family: 'HEB', name: 'HEB 180', h: 180, b: 180, a: 65.3,  iy: 3831,    iz: 1363,   weight: 51.2,  tw: 8.5, tf: 14.0 , r: 15 },
  { family: 'HEB', name: 'HEB 200', h: 200, b: 200, a: 78.1,  iy: 5696,    iz: 2003,   weight: 61.3,  tw: 9.0, tf: 15.0 , r: 18 },
  { family: 'HEB', name: 'HEB 220', h: 220, b: 220, a: 91.0,  iy: 8091,    iz: 2843,   weight: 71.5,  tw: 9.5, tf: 16.0 , r: 18 },
  { family: 'HEB', name: 'HEB 240', h: 240, b: 240, a: 106,   iy: 11260,   iz: 3923,   weight: 83.2,  tw: 10.0, tf: 17.0 , r: 21 },
  { family: 'HEB', name: 'HEB 260', h: 260, b: 260, a: 118,   iy: 14920,   iz: 5135,   weight: 93.0,  tw: 10.0, tf: 17.5 , r: 24 },
  { family: 'HEB', name: 'HEB 280', h: 280, b: 280, a: 131,   iy: 19270,   iz: 6595,   weight: 103,   tw: 10.5, tf: 18.0 , r: 24 },
  { family: 'HEB', name: 'HEB 300', h: 300, b: 300, a: 149,   iy: 25170,   iz: 8563,   weight: 117,   tw: 11.0, tf: 19.0 , r: 27 },
  { family: 'HEB', name: 'HEB 320', h: 320, b: 300, a: 161,   iy: 30820,   iz: 9239,   weight: 127,   tw: 11.5, tf: 20.5 , r: 27 },
  { family: 'HEB', name: 'HEB 340', h: 340, b: 300, a: 171,   iy: 36660,   iz: 9690,   weight: 134,   tw: 12.0, tf: 21.5 , r: 27 },
  { family: 'HEB', name: 'HEB 360', h: 360, b: 300, a: 181,   iy: 43190,   iz: 10140,  weight: 142,   tw: 12.5, tf: 22.5 , r: 27 },
  { family: 'HEB', name: 'HEB 400', h: 400, b: 300, a: 198,   iy: 57680,   iz: 10820,  weight: 155,   tw: 13.5, tf: 24.0 , r: 27 },
  { family: 'HEB', name: 'HEB 450', h: 450, b: 300, a: 218,   iy: 79890,   iz: 11720,  weight: 171,   tw: 14.0, tf: 26.0 , r: 27 },
  { family: 'HEB', name: 'HEB 500', h: 500, b: 300, a: 239,   iy: 107200,  iz: 12620,  weight: 187,   tw: 14.5, tf: 28.0 , r: 27 },
  { family: 'HEB', name: 'HEB 550', h: 550, b: 300, a: 254,   iy: 136700,  iz: 13080,  weight: 199,   tw: 15.0, tf: 29.0 , r: 27 },
  { family: 'HEB', name: 'HEB 600', h: 600, b: 300, a: 270,   iy: 171000,  iz: 13530,  weight: 212,   tw: 15.5, tf: 30.0 , r: 27 },
];

// HEA profiles (European wide-flange H-beams, light series)
const HEA: SteelProfile[] = [
  { family: 'HEA', name: 'HEA 100', h: 96,  b: 100, a: 21.2,  iy: 349,     iz: 134,    weight: 16.7,  tw: 5.0, tf: 8.0 , r: 12 },
  { family: 'HEA', name: 'HEA 120', h: 114, b: 120, a: 25.3,  iy: 606,     iz: 231,    weight: 19.9,  tw: 5.0, tf: 8.0 , r: 12 },
  { family: 'HEA', name: 'HEA 140', h: 133, b: 140, a: 31.4,  iy: 1033,    iz: 389,    weight: 24.7,  tw: 5.5, tf: 8.5 , r: 12 },
  { family: 'HEA', name: 'HEA 160', h: 152, b: 160, a: 38.8,  iy: 1673,    iz: 616,    weight: 30.4,  tw: 6.0, tf: 9.0 , r: 15 },
  { family: 'HEA', name: 'HEA 180', h: 171, b: 180, a: 45.3,  iy: 2510,    iz: 925,    weight: 35.5,  tw: 6.0, tf: 9.5 , r: 15 },
  { family: 'HEA', name: 'HEA 200', h: 190, b: 200, a: 53.8,  iy: 3692,    iz: 1336,   weight: 42.3,  tw: 6.5, tf: 10.0 , r: 18 },
  { family: 'HEA', name: 'HEA 220', h: 210, b: 220, a: 64.3,  iy: 5410,    iz: 1955,   weight: 50.5,  tw: 7.0, tf: 11.0 , r: 18 },
  { family: 'HEA', name: 'HEA 240', h: 230, b: 240, a: 76.8,  iy: 7763,    iz: 2769,   weight: 60.3,  tw: 7.5, tf: 12.0 , r: 21 },
  { family: 'HEA', name: 'HEA 260', h: 250, b: 260, a: 86.8,  iy: 10450,   iz: 3668,   weight: 68.2,  tw: 7.5, tf: 12.5 , r: 24 },
  { family: 'HEA', name: 'HEA 280', h: 270, b: 280, a: 97.3,  iy: 13670,   iz: 4763,   weight: 76.4,  tw: 8.0, tf: 13.0 , r: 24 },
  { family: 'HEA', name: 'HEA 300', h: 290, b: 300, a: 113,   iy: 18260,   iz: 6310,   weight: 88.3,  tw: 8.5, tf: 14.0 , r: 27 },
  { family: 'HEA', name: 'HEA 320', h: 310, b: 300, a: 124,   iy: 22930,   iz: 6985,   weight: 97.6,  tw: 9.0, tf: 15.5 , r: 27 },
  { family: 'HEA', name: 'HEA 340', h: 330, b: 300, a: 133,   iy: 27690,   iz: 7436,   weight: 105,   tw: 9.5, tf: 16.5 , r: 27 },
  { family: 'HEA', name: 'HEA 360', h: 350, b: 300, a: 143,   iy: 33090,   iz: 7887,   weight: 112,   tw: 10.0, tf: 17.5 , r: 27 },
  { family: 'HEA', name: 'HEA 400', h: 390, b: 300, a: 159,   iy: 45070,   iz: 8564,   weight: 125,   tw: 11.0, tf: 19.0 , r: 27 },
  { family: 'HEA', name: 'HEA 450', h: 440, b: 300, a: 178,   iy: 63720,   iz: 9465,   weight: 140,   tw: 11.5, tf: 21.0 , r: 27 },
  { family: 'HEA', name: 'HEA 500', h: 490, b: 300, a: 198,   iy: 86970,   iz: 10370,  weight: 155,   tw: 12.0, tf: 23.0 , r: 27 },
  { family: 'HEA', name: 'HEA 550', h: 540, b: 300, a: 212,   iy: 111900,  iz: 10820,  weight: 166,   tw: 12.5, tf: 24.0 , r: 27 },
  { family: 'HEA', name: 'HEA 600', h: 590, b: 300, a: 226,   iy: 141200,  iz: 11270,  weight: 178,   tw: 13.0, tf: 25.0 , r: 27 },
];

// UPN profiles (European U-channels)
const UPN: SteelProfile[] = [
  { family: 'UPN', name: 'UPN 80',  h: 80,  b: 45,  a: 11.0,  iy: 106,     iz: 19.4,   weight: 8.64,  tw: 6.0, tf: 8.0 },
  { family: 'UPN', name: 'UPN 100', h: 100, b: 50,  a: 13.5,  iy: 206,     iz: 29.3,   weight: 10.6,  tw: 6.0, tf: 8.5 },
  { family: 'UPN', name: 'UPN 120', h: 120, b: 55,  a: 17.0,  iy: 364,     iz: 43.2,   weight: 13.4,  tw: 7.0, tf: 9.0 },
  { family: 'UPN', name: 'UPN 140', h: 140, b: 60,  a: 20.4,  iy: 605,     iz: 62.7,   weight: 16.0,  tw: 7.0, tf: 10.0 },
  { family: 'UPN', name: 'UPN 160', h: 160, b: 65,  a: 24.0,  iy: 925,     iz: 85.3,   weight: 18.8,  tw: 7.5, tf: 10.5 },
  { family: 'UPN', name: 'UPN 180', h: 180, b: 70,  a: 28.0,  iy: 1350,    iz: 114,    weight: 22.0,  tw: 8.0, tf: 11.0 },
  { family: 'UPN', name: 'UPN 200', h: 200, b: 75,  a: 32.2,  iy: 1910,    iz: 148,    weight: 25.3,  tw: 8.5, tf: 11.5 },
  { family: 'UPN', name: 'UPN 220', h: 220, b: 80,  a: 37.4,  iy: 2690,    iz: 197,    weight: 29.4,  tw: 9.0, tf: 12.5 },
  { family: 'UPN', name: 'UPN 240', h: 240, b: 85,  a: 42.3,  iy: 3600,    iz: 248,    weight: 33.2,  tw: 9.5, tf: 13.0 },
  { family: 'UPN', name: 'UPN 260', h: 260, b: 90,  a: 48.3,  iy: 4820,    iz: 317,    weight: 37.9,  tw: 10.0, tf: 14.0 },
  { family: 'UPN', name: 'UPN 280', h: 280, b: 95,  a: 53.3,  iy: 6280,    iz: 399,    weight: 41.8,  tw: 10.0, tf: 15.0 },
  { family: 'UPN', name: 'UPN 300', h: 300, b: 100, a: 58.8,  iy: 8030,    iz: 495,    weight: 46.2,  tw: 10.0, tf: 16.0 },
];

// L profiles (Equal-leg angles)
const L: SteelProfile[] = [
  { family: 'L', name: 'L 30x30x3',  h: 30,  b: 30,  a: 1.74,  iy: 1.41,   iz: 1.41,   weight: 1.36, t: 3, r: 5 },
  { family: 'L', name: 'L 40x40x4',  h: 40,  b: 40,  a: 3.08,  iy: 4.47,   iz: 4.47,   weight: 2.42, t: 4, r: 6 },
  { family: 'L', name: 'L 50x50x5',  h: 50,  b: 50,  a: 4.80,  iy: 11.0,   iz: 11.0,   weight: 3.77, t: 5, r: 7 },
  { family: 'L', name: 'L 60x60x6',  h: 60,  b: 60,  a: 6.91,  iy: 22.8,   iz: 22.8,   weight: 5.42, t: 6, r: 8 },
  { family: 'L', name: 'L 70x70x7',  h: 70,  b: 70,  a: 9.40,  iy: 42.4,   iz: 42.4,   weight: 7.38, t: 7, r: 9 },
  { family: 'L', name: 'L 80x80x8',  h: 80,  b: 80,  a: 12.3,  iy: 72.2,   iz: 72.2,   weight: 9.63, t: 8, r: 10 },
  { family: 'L', name: 'L 90x90x9',  h: 90,  b: 90,  a: 15.5,  iy: 116,    iz: 116,    weight: 12.2, t: 9, r: 11 },
  { family: 'L', name: 'L 100x100x10', h: 100, b: 100, a: 19.2, iy: 177,   iz: 177,    weight: 15.0, t: 10, r: 12 },
  { family: 'L', name: 'L 120x120x12', h: 120, b: 120, a: 27.5, iy: 368,   iz: 368,    weight: 21.6, t: 12, r: 13 },
  { family: 'L', name: 'L 150x150x15', h: 150, b: 150, a: 43.0, iy: 898,   iz: 898,    weight: 33.8, t: 15, r: 16 },
];

// RHS profiles (Rectangular Hollow Sections)

// CHS profiles (Circular Hollow Sections)

/** All profiles indexed by family */
export const PROFILE_FAMILIES: Record<ProfileFamily, SteelProfile[]> = {
  IPE: [...IPE, ...EN_IPE_DEEP], IPEA: EN_IPEA, IPEAA: EN_IPEAA, IPEO: EN_IPEO, IPEV: EN_IPEV, IPN,
  HEB: [...HEB, ...EN_HEB_DEEP], HEA: [...HEA, ...EN_HEA_DEEP], HEAA: EN_HEAA, HEC: EN_HEC, HEM: EN_HEM, HE: EN_HE,
  HL: EN_HL, HD: EN_HD, HPE: EN_HP, UKB: UK_UB, UKC: UK_UC, UBP: EN_UBP,
  UPN: [...UPN, ...EN_UPN_EXTRA], UPE: EN_UPE, UKPFC: UK_PFC, L: [...L, ...IRAM_L, ...EN_L_UNEQUAL],
  W: IRAM_W, HP: IRAM_HP, M: IRAM_M, C: IRAM_C, MC: IRAM_MC, T: IRAM_T,
  RHS: IRAM_RHS, SHS: IRAM_SHS, CHS: IRAM_CHS,
  HFCHS: EN_HF_CHS, HFSHS: EN_HF_SHS, HFRHS: EN_HF_RHS, CFCHS: EN_CF_CHS, CFSHS: EN_CF_SHS, CFRHS: EN_CF_RHS,
  AUUB: AU_UB, AUUC: AU_UC, AUTFB: AU_TFB, AUPFC: AU_PFC, AUEA: AU_EA, AUUA: AU_UA, AUWB: AU_WB, AUWC: AU_WC,
  AUCHS: AU_CHS, AUSHS: AU_SHS, AURHS: AU_RHS,
  ISMB: IS_MB, ISJB: IS_JB, ISLB: IS_LB, ISWB: IS_WB, ISSC: IS_SC, ISHB: IS_HB, NPB: IS_NPB, WPB: IS_WPB, PBP: IS_PBP,
  ISMC: IS_MC, ISJC: IS_JC, ISLC: IS_LC, ISMCP: IS_MCP, ISA: IS_A,
  JISH: JIS_H, JISI: JIS_I, JISC: JIS_C, BRW: BR_W, BRHP: BR_HP,
  BRCS: BR_CS, BRCVS: BR_CVS, BRVS: BR_VS, BRCE: BR_CE, BRCVE: BR_CVE, BRVE: BR_VE,
  BRU: BR_U, BRUE: BR_UE, BRCHS: BR_CHS, MXPC: MX_PC, ECC: EC_C, ECG: EC_G, ECTUB: [...EC_TUBE_LIGHT, ...EC_TUBE], ECCHS: EC_CHS, ECGI: EC_G_IPAC, CLTUB: CL_TUBE, CLCHS: CL_CHS, BDL: BD_L, VNH: VN_H,
  COC: CO_C, COTUB: CO_TUBE, COCHS: CO_CHS, PEL: PE_L, PHL: PH_L,
  STKR: JIS_STKR, STK: JIS_STK, ISSHS: IS_SHS, ISRHS: IS_RHS, ISCHS: IS_CHS,
  AISCW: AISC_W, AISCWT: AISC_WT, AISCHP: AISC_HP, AISCM: AISC_M, AISCMT: AISC_MT, AISCS: AISC_S, AISCST: AISC_ST, AISCC: AISC_C, AISCMC: AISC_MC, AISCL: AISC_L, AISCHSS: AISC_HSS, AISCHSSR: AISC_HSS_ROUND, AISCPIPE: AISC_PIPE,
  GBH: GB_H, GBHK: GB_HK, GBI: GB_I, GBC: GB_C, GBPC: GB_PC, GBL: GB_L, GBSHS: GB_SHS, GBRHS: GB_RHS, GBCHS: GB_CHS,
  RD: ROUND_BARS,
  IRAMPC: IRAM_PC, IRAMPU: IRAM_PU, PKC: PENTAKA_C,
  IPB: iramWideFlange([...HEB, ...EN_HEB_DEEP], 'IPB', 'IPB'),
  IPBL: iramWideFlange([...HEA, ...EN_HEA_DEEP], 'IPBL', 'IPBl'),
  IPBV: [...iramWideFlange(EN_HEM.slice(0, 11), 'IPBV', 'IPBv'), IPBV_320_305, ...iramWideFlange(EN_HEM.slice(11), 'IPBV', 'IPBv')],
};

/** All families available */
export const FAMILY_LIST: ProfileFamily[] = [
  'IPN', 'IPE', 'IPEA', 'IPEAA', 'IPEO', 'IPEV', 'HEB', 'HEA', 'HEAA', 'HEC', 'HEM', 'IPB', 'IPBL', 'IPBV', 'HE', 'HL', 'HD', 'HPE', 'UKB', 'UKC', 'UBP',
  'AUUB', 'AUUC', 'AUTFB', 'AUWB', 'AUWC', 'ISMB', 'ISJB', 'ISLB', 'ISWB', 'ISSC', 'ISHB', 'NPB', 'WPB', 'PBP',
  'JISH', 'JISI', 'GBH', 'GBHK', 'GBI', 'W', 'HP', 'M', 'BRW', 'BRHP', 'BRCS', 'BRCVS', 'BRVS', 'BRCE', 'BRCVE', 'BRVE', 'VNH', 'AISCW', 'AISCHP', 'AISCM', 'AISCS',
  'UPN', 'UPE', 'UKPFC', 'AUPFC', 'ISMC', 'ISJC', 'ISLC', 'ISMCP', 'JISC', 'GBC', 'GBPC', 'C', 'MC', 'AISCC', 'AISCMC',
  'T', 'AISCWT', 'AISCMT', 'AISCST', 'L', 'AUEA', 'AUUA', 'ISA', 'GBL', 'AISCL', 'BDL', 'PEL', 'PHL',
  'RHS', 'SHS', 'CHS', 'HFRHS', 'HFSHS', 'HFCHS', 'CFRHS', 'CFSHS', 'CFCHS', 'AURHS', 'AUSHS', 'AUCHS',
  'ISRHS', 'ISSHS', 'ISCHS', 'STKR', 'STK', 'GBRHS', 'GBSHS', 'GBCHS', 'AISCHSS', 'AISCHSSR', 'AISCPIPE', 'BRCHS', 'ECTUB', 'ECCHS', 'CLTUB', 'CLCHS', 'COTUB', 'COCHS',
  'RD',
  'IRAMPC', 'IRAMPU', 'PKC', 'BRUE', 'BRU', 'MXPC', 'ECG', 'ECGI', 'ECC', 'COC',
];

/** All profiles flat list */
export const ALL_PROFILES: SteelProfile[] = [
  ...IPE, ...IPN, ...HEB, ...HEA, ...EN_HEM, ...UK_UB, ...UK_UC, ...UK_PFC, ...IRAM_W, ...IRAM_HP, ...IRAM_M, ...UPN, ...IRAM_C, ...IRAM_L, ...IRAM_MC, ...IRAM_T, ...L, ...EN_L_UNEQUAL, ...IRAM_RHS, ...IRAM_SHS, ...IRAM_CHS,
  ...EN_IPE_DEEP, ...EN_HEB_DEEP, ...EN_HEA_DEEP, ...EN_UPN_EXTRA,
  ...(['IPEA', 'IPEAA', 'IPEO', 'IPEV', 'HEAA', 'HEC', 'HE', 'HL', 'HD', 'HPE', 'UBP', 'UPE',
    'HFCHS', 'HFSHS', 'HFRHS', 'CFCHS', 'CFSHS', 'CFRHS',
    'AUUB', 'AUUC', 'AUTFB', 'AUPFC', 'AUEA', 'AUUA', 'AUWB', 'AUWC', 'AUCHS', 'AUSHS', 'AURHS',
    'ISMB', 'ISJB', 'ISLB', 'ISWB', 'ISSC', 'ISHB', 'ISMC', 'ISJC', 'ISLC', 'ISMCP', 'ISA', 'NPB', 'WPB', 'PBP',
    'JISH', 'JISI', 'JISC', 'BRW', 'BRHP', 'BRCS', 'BRCVS', 'BRVS', 'BRCE', 'BRCVE', 'BRVE',
    'BRU', 'BRUE', 'BRCHS', 'MXPC', 'ECC', 'ECG', 'ECGI', 'ECTUB', 'ECCHS', 'CLTUB', 'CLCHS', 'BDL', 'VNH', 'COC', 'COTUB', 'COCHS', 'PEL', 'PHL', 'STKR', 'STK', 'ISSHS', 'ISRHS', 'ISCHS',
    'AISCW', 'AISCWT', 'AISCHP', 'AISCM', 'AISCMT', 'AISCS', 'AISCST', 'AISCC', 'AISCMC', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE',
    'GBH', 'GBHK', 'GBI', 'GBC', 'GBPC', 'GBL', 'GBSHS', 'GBRHS', 'GBCHS', 'RD',
    'IRAMPC', 'IRAMPU', 'PKC', 'IPB', 'IPBL', 'IPBV'] as const).flatMap((f) => PROFILE_FAMILIES[f]),
];

/**
 * Rows an IRAM-IAS standard adopts unchanged and under the same name, with the standard that does:
 * the IPN, IPE and UPN of the CIRSOC 301-EL tables. The IPE above 600 are European only.
 */
export const IRAM_EDITIONS: ReadonlyMap<string, string> = new Map([
  ...IPN.map((p) => [p.name, 'IRAM-IAS U 500-511'] as const),
  ...IPE.map((p) => [p.name, 'IRAM-IAS U 500-215-5'] as const),
  ...[...UPN, ...EN_UPN_EXTRA].map((p) => [p.name, 'IRAM-IAS U 500-509-2'] as const),
]);

/** Map from ProfileFamily to SectionShape */
export function familyToShape(family: ProfileFamily): SectionShape {
  switch (family) {
    case 'IPE': return 'I';
    case 'IPN': return 'I';
    case 'HEB': return 'H';
    case 'HEM': return 'H';
    case 'HEA': return 'I';
    case 'IPB': case 'IPBV': return 'H';
    case 'IPBL': return 'I';
    case 'IPEA': case 'IPEAA': case 'IPEO': case 'IPEV': case 'HEAA': case 'HE': case 'HL': case 'UKB':
    case 'AUUB': case 'AUTFB': case 'AUWB': case 'ISMB': case 'ISJB': case 'ISLB': case 'ISWB': case 'ISSC':
    case 'NPB': case 'JISI': case 'BRW': case 'BRCVS': case 'BRVS': case 'BRCVE': case 'BRVE': case 'VNH': case 'AISCW': case 'AISCM': case 'AISCS': case 'GBH': case 'GBI':
      return 'I';
    case 'HEC': case 'HD': case 'HPE': case 'UBP': case 'AUUC': case 'AUWC':
    case 'ISHB': case 'WPB': case 'PBP': case 'JISH': case 'BRHP': case 'BRCS': case 'BRCE': case 'AISCHP': case 'GBHK':
      return 'H';
    case 'UPE': case 'AUPFC': case 'ISMC': case 'ISJC': case 'ISLC': case 'ISMCP': case 'JISC':
    case 'AISCC': case 'AISCMC': case 'GBC': case 'GBPC':
      return 'U';
    case 'AUEA': case 'AUUA': case 'ISA': case 'AISCL': case 'GBL': case 'BDL': case 'PEL': case 'PHL': return 'L';
    case 'AISCWT': case 'AISCMT': case 'AISCST': return 'T';
    case 'HFRHS': case 'HFSHS': case 'CFRHS': case 'CFSHS': case 'AURHS': case 'AUSHS':
    case 'STKR': case 'ISSHS': case 'ISRHS': case 'AISCHSS': case 'GBSHS': case 'GBRHS': case 'ECTUB': case 'CLTUB': case 'COTUB':
      return 'RHS';
    case 'HFCHS': case 'CFCHS': case 'AUCHS': case 'STK': case 'ISCHS':
    case 'AISCHSSR': case 'AISCPIPE': case 'GBCHS': case 'BRCHS': case 'CLCHS': case 'COCHS': case 'ECCHS':
      return 'CHS';
    // A solid round bar is a CHS whose wall reaches its centre (`section/solid-circle.ts`).
    case 'RD': return 'CHS';
    case 'UKC': return 'H';
    case 'IRAMPC': case 'PKC': case 'BRUE': case 'MXPC': case 'ECG': case 'ECGI': case 'COC': return 'C';
    case 'IRAMPU': case 'BRU': case 'ECC': return 'U';
    case 'W': return 'I';
    case 'HP': return 'H';
    case 'M': return 'I';
    case 'UPN': return 'U';
    case 'UKPFC': return 'U';
    case 'C': return 'U';
    case 'MC': return 'U';
    case 'T': return 'T';
    case 'L': return 'L';
    case 'RHS': return 'RHS';
    case 'SHS': return 'RHS';
    case 'CHS': return 'CHS';
  }
}

/**
 * Search profiles by query string (matches against name) and optional family filter.
 */
export function searchProfiles(query: string, family?: ProfileFamily): SteelProfile[] {
  const source = family ? PROFILE_FAMILIES[family] : ALL_PROFILES;
  if (!query.trim()) return source;

  const q = query.trim().toLowerCase();
  const kq = profileKey(query, true);
  return source.filter((p) => p.name.toLowerCase().includes(q) || keyOf(p).includes(kq));
}

const KEYS = new WeakMap<SteelProfile, string>();
function keyOf(p: SteelProfile): string {
  let k = KEYS.get(p);
  if (k === undefined) KEYS.set(p, (k = profileKey(p.name)));
  return k;
}

const UK_SERIES_KEY: Record<string, string> = { ub: 'b', ukb: 'b', uc: 'c', ukc: 'c', pfc: 'pfc', ukpfc: 'pfc', ubp: 'bp' };

/** A profile name reduced to what tells two profiles apart: no spaces, no case, `x` for `×`. */
function profileKey(name: string, partial = false): string {
  const k = name.normalize('NFKC').replace(/\s+/g, '').replace(/[×*]/g, 'x').replace(/,/g, '.').toLowerCase()
    .replace(/^ipbi(?=\d)/, 'ipbl');
  // The European notation writes the series after the size: HE 200 B is the HEB 200.
  const he = k.match(/^he(\d+)(aa|[abmc])$/);
  if (he) return `he${he[2]}${he[1]}`;
  // British sizes always have an x; an Australian 100PFC has none and keeps its own key.
  const before = k.match(partial ? /^(ukpfc|ukb|ukc|ubp|ub|uc|pfc)(\d[\dx.]*)$/ : /^(ukpfc|ukb|ukc|ubp|ub|uc|pfc)(\d+x[\dx.]*)$/);
  const after = k.match(/^(\d+x[\dx.]*?)(ukpfc|ukb|ukc|ubp|ub|uc|pfc)$/);
  const series = before?.[1] ?? after?.[2];
  if (series) return `uk${UK_SERIES_KEY[series]}${before?.[2] ?? after?.[1]}`;
  return k;
}

/**
 * The catalogue profile a written name names, or null.
 *
 * Only an exact match counts once spacing, case and the HE notation are forgiven. The importers
 * used `searchProfiles(name)[0]`, a substring search: "IPE 30" came in as the IPE 300, a solid
 * "300x300" as a hollow SHS 300x300, and "HEB200", written without the space, found nothing.
 */
let BY_NAME: Map<string, SteelProfile> | null = null;

/** The catalogue profile with exactly this name, ignoring case and surrounding spaces. */
export function profileNamed(name: string): SteelProfile | undefined {
  if (!BY_NAME) {
    BY_NAME = new Map();
    for (const p of ALL_PROFILES) {
      const k = p.name.trim().toUpperCase();
      if (!BY_NAME.has(k)) BY_NAME.set(k, p);
    }
  }
  return BY_NAME.get(name.trim().toUpperCase()) ?? BY_NAME.get(currentProfileName(name).trim().toUpperCase());
}

/** The name a profile is catalogued under now, for one it was catalogued under before. */
export function currentProfileName(name: string): string {
  return IRAM_L_FORMER_NAMES.get(name.trim()) ?? name;
}

let BY_KEY: Map<string, SteelProfile> | null = null;
export function profileByName(name: string): SteelProfile | null {
  const want = profileKey(name);
  if (!want) return null;
  if (!BY_KEY) {
    BY_KEY = new Map();
    for (const p of ALL_PROFILES) if (!BY_KEY.has(keyOf(p))) BY_KEY.set(keyOf(p), p);
  }
  return BY_KEY.get(want) ?? BY_KEY.get(profileKey(currentProfileName(name))) ?? null;
}

/**
 * Convert profile to model-compatible section properties.
 * Returns values in SI units: area in m², inertias in m⁴, h and b in m.
 * iy = about Y (horizontal), iz = about Z (vertical).
 */
export function profileToSection(p: SteelProfile): { a: number; iy: number; iz: number; b: number; h: number } {
  return {
    a: p.a * 1e-4,        // cm² → m²
    iy: p.iy * 1e-8,      // cm⁴ → m⁴ — about Y (horizontal)
    iz: p.iz * 1e-8,      // cm⁴ → m⁴ — about Z (vertical)
    b: p.b * 1e-3,        // mm → m
    h: p.h * 1e-3,        // mm → m
  };
}

/**
 * Convert profile to extended section properties including shape and thickness data.
 * iy = about Y (horizontal), iz = about Z (vertical).
 */
export function profileToSectionFull(p: SteelProfile): {
  a: number; iy: number; iz: number; j?: number; b: number; h: number;
  shape: SectionShape;
  tw?: number; tf?: number; t?: number; tl?: number;
} {
  if (p.lip !== undefined && p.t !== undefined) {
    const sheet = p.t * 1e-3;
    return {
      ...profileToSection(p),
      shape: familyToShape(p.family),
      tw: sheet, tf: sheet,
      ...(p.lip > 0 ? { t: p.lip * 1e-3, tl: sheet } : {}),
      j: p.j != null ? p.j * 1e-8 : (p.a * 1e-4 * sheet * sheet) / 3,
    };
  }
  const shape = familyToShape(p.family);
  // A tube's walls are its web and its flanges: whatever reads tw and tf reads the wall.
  const wall = (shape === 'RHS' || shape === 'CHS') && p.t ? p.t * 1e-3 : undefined;
  return {
    ...profileToSection(p),
    shape,
    tw: p.tw ? p.tw * 1e-3 : wall,   // mm → m
    tf: p.tf ? p.tf * 1e-3 : wall,   // mm → m
    t: p.t ? p.t * 1e-3 : undefined,      // mm → m
    // The tabulated torsional constant, where the source publishes one. This
    // is the authoritative value the Routh prohibition exists to protect: it
    // comes from the table, not from integrating a polygon.
    j: p.j != null ? p.j * 1e-8 : undefined,   // cm⁴ → m⁴
  };
}
