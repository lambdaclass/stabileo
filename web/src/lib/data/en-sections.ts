/**
 * en-sections.ts — the European rolled sections of EN 10365:2017 beyond IPE, HEA, HEB and HEM:
 * the IPE A, AA, O and V and HE AA and C variants, the deep IPE 750 x, HEA and HEB 650 to 1000,
 * the heavy HE, HL and HD series, the European HP bearing piles, the British UBP piles, the
 * parallel-flange UPE channels, and the UPN sizes the DIN table did not carry.
 *
 * Source: ArcelorMittal, "Sections and merchant bars" sales programme V2026-2 (spreadsheet,
 * sections.arcelormittal.com, read 2026-12-03). Cross-checked row by row against the Orange Book
 * (orangebook.arcelormittal.com nodes 6, 16, 26, 136, 200, 210, 253 and 265, data by the SCI),
 * bauforumstahl's Digitale Stahlbautabellen and the Stahlwerk Thüringen product catalogue, the
 * last an independent mill. h, b, tw, tf and r give the outline; A, Iy, Iz and IT are checked
 * against it in `world-sections.test.ts`.
 *
 * Where the sales programme gives a root radius other than the standard one (IPE 750 x, HL 920,
 * HD 360 and 400, HP 305 to 400, UBP) its Iy and IT follow the new radius but its A still follows
 * the old, so those rows carry the radius the Orange Book and bauforumstahl share, with their A, Iy,
 * Iz and IT. HLZ is left out: the sources disagree on its geometry. Sections the producer rolls to
 * its own specification rather than to EN 10365 (most heavy HE, HL, HD and HP) are included; the
 * file does not mark them, since every value was still checked in two or more sources.
 *
 * The current tables give HL 1100 a 30 mm root radius with Iy and Iz to match but the area of the
 * old 20 mm one, in all three sources; HL 1100 A, B, M and R carry the 2008 sales programme's
 * radius, A, Iy, Iz and IT, which agree with each other, and HL 1100 x 548 and x 607, which that
 * edition does not list, are left out.
 *
 * Units: dimensions mm, area cm², inertia cm⁴, mass kg/m.
 */
import type { SteelProfile } from './steel-profiles';

export const EN_IPE_DEEP: SteelProfile[] = [
  { family: 'IPE', name: 'IPE 750 x 134', h: 750, b: 264, a: 170.6, iy: 150700, iz: 4788, weight: 134, tw: 12, tf: 15.5, r: 17, j: 119.6 },
  { family: 'IPE', name: 'IPE 750 x 147', h: 753, b: 265, a: 187.5, iy: 166100, iz: 5289, weight: 147, tw: 13.2, tf: 17, r: 17, j: 157.1 },
  { family: 'IPE', name: 'IPE 750 x 173', h: 762, b: 267, a: 221.3, iy: 205800, iz: 6873, weight: 173, tw: 14.4, tf: 21.6, r: 17, j: 270.4 },
  { family: 'IPE', name: 'IPE 750 x 196', h: 770, b: 268, a: 250.8, iy: 240300, iz: 8175, weight: 196, tw: 15.6, tf: 25.4, r: 17, j: 405.9 },
  { family: 'IPE', name: 'IPE 750 x 220', h: 779, b: 266, a: 280.7, iy: 278200, iz: 9440, weight: 220, tw: 16.5, tf: 30, r: 17, j: 607.1 },
];

export const EN_IPEV: SteelProfile[] = [
  { family: 'IPEV', name: 'IPE V 400', h: 408, b: 182, a: 107, iy: 30130, iz: 1766, weight: 84, tw: 10.6, tf: 17.5, r: 21, j: 99.58 },
  { family: 'IPEV', name: 'IPE V 450', h: 460, b: 194, a: 132, iy: 46200, iz: 2396, weight: 104, tw: 12.4, tf: 19.6, r: 21, j: 148.8 },
  { family: 'IPEV', name: 'IPE V 500', h: 514, b: 204, a: 164.1, iy: 70710, iz: 3271, weight: 129, tw: 14.2, tf: 23, r: 21, j: 241.5 },
  { family: 'IPEV', name: 'IPE V 550', h: 566, b: 216, a: 202, iy: 102340, iz: 4264, weight: 159, tw: 17.1, tf: 25.2, r: 24, j: 372.4 },
  { family: 'IPEV', name: 'IPE V 600', h: 618, b: 228, a: 233.8, iy: 141580, iz: 5569, weight: 184, tw: 18, tf: 28, r: 24, j: 505.8 },
];

export const EN_IPEO: SteelProfile[] = [
  { family: 'IPEO', name: 'IPE O 180', h: 182, b: 92, a: 27.1, iy: 1505, iz: 117.2, weight: 21.3, tw: 6, tf: 9, r: 9, j: 6.647 },
  { family: 'IPEO', name: 'IPE O 200', h: 202, b: 102, a: 32, iy: 2211, iz: 168.8, weight: 25.1, tw: 6.2, tf: 9.5, r: 12, j: 9.357 },
  { family: 'IPEO', name: 'IPE O 220', h: 222, b: 112, a: 37.4, iy: 3134, iz: 239.8, weight: 29.4, tw: 6.6, tf: 10.2, r: 12, j: 12.16 },
  { family: 'IPEO', name: 'IPE O 240', h: 242, b: 122, a: 43.7, iy: 4369, iz: 328.5, weight: 34.3, tw: 7, tf: 10.8, r: 15, j: 17.09 },
  { family: 'IPEO', name: 'IPE O 270', h: 274, b: 136, a: 53.8, iy: 6947, iz: 513.4, weight: 42.3, tw: 7.5, tf: 12.2, r: 15, j: 24.98 },
  { family: 'IPEO', name: 'IPE O 300', h: 304, b: 152, a: 62.8, iy: 9994, iz: 745.7, weight: 49.3, tw: 8, tf: 12.7, r: 15, j: 30.97 },
  { family: 'IPEO', name: 'IPE O 330', h: 334, b: 162, a: 72.6, iy: 13910, iz: 960.3, weight: 57, tw: 8.5, tf: 13.5, r: 18, j: 42.2 },
  { family: 'IPEO', name: 'IPE O 360', h: 364, b: 172, a: 84.1, iy: 19040, iz: 1251, weight: 66, tw: 9.2, tf: 14.7, r: 18, j: 55.74 },
  { family: 'IPEO', name: 'IPE O 400', h: 404, b: 182, a: 96.4, iy: 26740, iz: 1564, weight: 75.7, tw: 9.7, tf: 15.5, r: 21, j: 73.34 },
  { family: 'IPEO', name: 'IPE O 450', h: 456, b: 192, a: 117.7, iy: 40920, iz: 2085, weight: 92.4, tw: 11, tf: 17.6, r: 21, j: 108.9 },
  { family: 'IPEO', name: 'IPE O 500', h: 506, b: 202, a: 136.7, iy: 57770, iz: 2621, weight: 107, tw: 12, tf: 19, r: 21, j: 142.7 },
  { family: 'IPEO', name: 'IPE O 550', h: 556, b: 212, a: 156.1, iy: 79150, iz: 3224, weight: 123, tw: 12.7, tf: 20.2, r: 24, j: 187.1 },
  { family: 'IPEO', name: 'IPE O 600', h: 610, b: 224, a: 196.8, iy: 118300, iz: 4520, weight: 154, tw: 15, tf: 24, r: 24, j: 316.3 },
];

export const EN_IPEA: SteelProfile[] = [
  { family: 'IPEA', name: 'IPE A 80', h: 78, b: 46, a: 6.4, iy: 64.37, iz: 6.852, weight: 5, tw: 3.3, tf: 4.2, r: 5, j: 0.392 },
  { family: 'IPEA', name: 'IPE A 100', h: 98, b: 55, a: 8.8, iy: 141.1, iz: 13.12, weight: 6.9, tw: 3.6, tf: 4.7, r: 7, j: 0.726 },
  { family: 'IPEA', name: 'IPE A 120', h: 117.6, b: 64, a: 11, iy: 257.3, iz: 22.38, weight: 8.7, tw: 3.8, tf: 5.1, r: 7, j: 0.996 },
  { family: 'IPEA', name: 'IPE A 140', h: 137.4, b: 73, a: 13.4, iy: 434.8, iz: 36.42, weight: 10.5, tw: 3.8, tf: 5.6, r: 7, j: 1.338 },
  { family: 'IPEA', name: 'IPE A 160', h: 157, b: 82, a: 16.2, iy: 689.2, iz: 54.42, weight: 12.7, tw: 4, tf: 5.9, r: 9, j: 1.934 },
  { family: 'IPEA', name: 'IPE A 180', h: 177, b: 91, a: 19.6, iy: 1062, iz: 81.88, weight: 15.4, tw: 4.3, tf: 6.5, r: 9, j: 2.673 },
  { family: 'IPEA', name: 'IPE A 200', h: 197, b: 100, a: 23.5, iy: 1591, iz: 117.1, weight: 18.4, tw: 4.5, tf: 7, r: 12, j: 4.135 },
  { family: 'IPEA', name: 'IPE A 220', h: 217, b: 110, a: 28.3, iy: 2316, iz: 171.4, weight: 22.2, tw: 5, tf: 7.7, r: 12, j: 5.679 },
  { family: 'IPEA', name: 'IPE A 240', h: 237, b: 120, a: 33.3, iy: 3290, iz: 240.1, weight: 26.2, tw: 5.2, tf: 8.3, r: 15, j: 8.503 },
  { family: 'IPEA', name: 'IPE A 270', h: 267, b: 135, a: 39.2, iy: 4917, iz: 357.9, weight: 30.7, tw: 5.5, tf: 8.7, r: 15, j: 10.41 },
  { family: 'IPEA', name: 'IPE A 300', h: 297, b: 150, a: 46.5, iy: 7173, iz: 518.9, weight: 36.5, tw: 6.1, tf: 9.2, r: 15, j: 13.34 },
  { family: 'IPEA', name: 'IPE A 330', h: 327, b: 160, a: 54.7, iy: 10230, iz: 685.1, weight: 43, tw: 6.5, tf: 10, r: 18, j: 19.63 },
  { family: 'IPEA', name: 'IPE A 360', h: 357.6, b: 170, a: 64, iy: 14510, iz: 944.2, weight: 50.2, tw: 6.6, tf: 11.5, r: 18, j: 27.36 },
  { family: 'IPEA', name: 'IPE A 400', h: 397, b: 180, a: 73.1, iy: 20290, iz: 1170, weight: 57.4, tw: 7, tf: 12, r: 21, j: 36.16 },
  { family: 'IPEA', name: 'IPE A 450', h: 447, b: 190, a: 85.6, iy: 29750, iz: 1502, weight: 67.2, tw: 7.6, tf: 13.1, r: 21, j: 47.13 },
  { family: 'IPEA', name: 'IPE A 500', h: 497, b: 200, a: 101.1, iy: 42930, iz: 1939, weight: 79.4, tw: 8.4, tf: 14.5, r: 21, j: 64.28 },
  { family: 'IPEA', name: 'IPE A 550', h: 547, b: 210, a: 117.3, iy: 59970, iz: 2432, weight: 92.1, tw: 9, tf: 15.7, r: 24, j: 89.29 },
  { family: 'IPEA', name: 'IPE A 600', h: 597, b: 220, a: 137, iy: 82910, iz: 3116, weight: 108, tw: 9.8, tf: 17.5, r: 24, j: 122.1 },
];

export const EN_IPEAA: SteelProfile[] = [
  { family: 'IPEAA', name: 'IPE AA 80', h: 78, b: 46, a: 6.3, iy: 64.09, iz: 6.85, weight: 4.9, tw: 3.2, tf: 4.2, r: 5, j: 0.383 },
  { family: 'IPEAA', name: 'IPE AA 100', h: 97.6, b: 55, a: 8.6, iy: 135.8, iz: 12.56, weight: 6.7, tw: 3.6, tf: 4.5, r: 7, j: 0.672 },
  { family: 'IPEAA', name: 'IPE AA 120', h: 117, b: 64, a: 10.7, iy: 244.1, iz: 21.07, weight: 8.4, tw: 3.8, tf: 4.8, r: 7, j: 0.889 },
  { family: 'IPEAA', name: 'IPE AA 140', h: 136.6, b: 73, a: 12.8, iy: 407.4, iz: 33.83, weight: 10.1, tw: 3.8, tf: 5.2, r: 7, j: 1.153 },
  { family: 'IPEAA', name: 'IPE AA 160', h: 156.4, b: 82, a: 15.7, iy: 659, iz: 51.66, weight: 12.3, tw: 4, tf: 5.6, r: 9, j: 1.749 },
  { family: 'IPEAA', name: 'IPE AA 180', h: 176.4, b: 91, a: 19, iy: 1020, iz: 78.11, weight: 14.9, tw: 4.3, tf: 6.2, r: 9, j: 2.431 },
  { family: 'IPEAA', name: 'IPE AA 200', h: 196.4, b: 100, a: 22.9, iy: 1533, iz: 112.1, weight: 18, tw: 4.5, tf: 6.7, r: 12, j: 3.808 },
  { family: 'IPEAA', name: 'IPE AA 220', h: 216.4, b: 110, a: 27, iy: 2218, iz: 164.7, weight: 21.2, tw: 4.7, tf: 7.4, r: 12, j: 5.056 },
  { family: 'IPEAA', name: 'IPE AA 240', h: 236.4, b: 120, a: 31.7, iy: 3153, iz: 231.3, weight: 24.9, tw: 4.8, tf: 8, r: 15, j: 7.608 },
];

export const EN_HE: SteelProfile[] = [
  { family: 'HE', name: 'HE 600 x 337', h: 632, b: 310, a: 429.2, iy: 283160, iz: 22930, weight: 337, tw: 25.5, tf: 46, r: 27, j: 2440 },
  { family: 'HE', name: 'HE 600 x 399', h: 648, b: 315, a: 508.5, iy: 344640, iz: 28280, weight: 399, tw: 30, tf: 54, r: 27, j: 3933 },
  { family: 'HE', name: 'HE 650 x 343', h: 680, b: 309, a: 437.5, iy: 333710, iz: 22710, weight: 343, tw: 25, tf: 46, r: 27, j: 2435 },
  { family: 'HE', name: 'HE 650 x 407', h: 696, b: 314, a: 518.8, iy: 405420, iz: 28010, weight: 407, tw: 29.5, tf: 54, r: 27, j: 3930 },
  { family: 'HE', name: 'HE 700 x 352', h: 728, b: 308, a: 448.6, iy: 389680, iz: 22500, weight: 352, tw: 25, tf: 46, r: 27, j: 2453 },
  { family: 'HE', name: 'HE 700 x 418', h: 744, b: 313, a: 531.9, iy: 472500, iz: 27760, weight: 418, tw: 29.5, tf: 54, r: 27, j: 3961 },
  { family: 'HE', name: 'HE 800 x 373', h: 826, b: 308, a: 474.6, iy: 523900, iz: 22520, weight: 373, tw: 25, tf: 46, r: 30, j: 2553 },
  { family: 'HE', name: 'HE 800 x 444', h: 842, b: 313, a: 566, iy: 634470, iz: 27800, weight: 444, tw: 30, tf: 54, r: 30, j: 4154 },
  { family: 'HE', name: 'HE 900 x 391', h: 922, b: 307, a: 497.7, iy: 674340, iz: 22320, weight: 391, tw: 25, tf: 46, r: 30, j: 2596 },
  { family: 'HE', name: 'HE 900 x 466', h: 938, b: 312, a: 593.7, iy: 814940, iz: 27550, weight: 466, tw: 30, tf: 54, r: 30, j: 4230 },
  { family: 'HE', name: 'HE 1000 x 249', h: 980, b: 300, a: 316.8, iy: 481070, iz: 11750, weight: 249, tw: 16.5, tf: 26, r: 30, j: 581.9 },
  { family: 'HE', name: 'HE 1000 x 393', h: 1016, b: 303, a: 500.2, iy: 807680, iz: 20490, weight: 393, tw: 24.4, tf: 43.9, r: 30, j: 2329 },
  { family: 'HE', name: 'HE 1000 x 415', h: 1020, b: 304, a: 528.7, iy: 853120, iz: 21700, weight: 415, tw: 26, tf: 46, r: 30, j: 2703 },
  { family: 'HE', name: 'HE 1000 x 438', h: 1026, b: 305, a: 556, iy: 909170, iz: 23350, weight: 438, tw: 26.9, tf: 49, r: 30, j: 3181 },
  { family: 'HE', name: 'HE 1000 x 494', h: 1036, b: 309, a: 629.1, iy: 1027950, iz: 26820, weight: 494, tw: 31, tf: 54, r: 30, j: 4395 },
  { family: 'HE', name: 'HE 1000 x 584', h: 1056, b: 314, a: 743.7, iy: 1246070, iz: 33430, weight: 584, tw: 36, tf: 64, r: 30, j: 7153 },
];

export const EN_HEB_DEEP: SteelProfile[] = [
  { family: 'HEB', name: 'HEB 650', h: 650, b: 300, a: 286.3, iy: 210610, iz: 13980, weight: 225, tw: 16, tf: 31, r: 27, j: 749.2 },
  { family: 'HEB', name: 'HEB 700', h: 700, b: 300, a: 306.4, iy: 256880, iz: 14440, weight: 241, tw: 17, tf: 32, r: 27, j: 838.8 },
  { family: 'HEB', name: 'HEB 800', h: 800, b: 300, a: 334.2, iy: 359080, iz: 14900, weight: 262, tw: 17.5, tf: 33, r: 30, j: 958.7 },
  { family: 'HEB', name: 'HEB 900', h: 900, b: 300, a: 371.3, iy: 494060, iz: 15810, weight: 291, tw: 18.5, tf: 35, r: 30, j: 1150 },
  { family: 'HEB', name: 'HEB 1000', h: 1000, b: 300, a: 400, iy: 644740, iz: 16270, weight: 314, tw: 19, tf: 36, r: 30, j: 1267 },
];

export const EN_HEA_DEEP: SteelProfile[] = [
  { family: 'HEA', name: 'HEA 650', h: 640, b: 300, a: 241.6, iy: 175170, iz: 11720, weight: 190, tw: 13.5, tf: 26, r: 27, j: 457.6 },
  { family: 'HEA', name: 'HEA 700', h: 690, b: 300, a: 260.5, iy: 215300, iz: 12170, weight: 204, tw: 14.5, tf: 27, r: 27, j: 521.5 },
  { family: 'HEA', name: 'HEA 800', h: 790, b: 300, a: 285.8, iy: 303440, iz: 12630, weight: 224, tw: 15, tf: 28, r: 30, j: 608.6 },
  { family: 'HEA', name: 'HEA 900', h: 890, b: 300, a: 320.5, iy: 422070, iz: 13540, weight: 252, tw: 16, tf: 30, r: 30, j: 749 },
  { family: 'HEA', name: 'HEA 1000', h: 990, b: 300, a: 346.8, iy: 553840, iz: 14000, weight: 272, tw: 16.5, tf: 31, r: 30, j: 834.8 },
];

export const EN_HEAA: SteelProfile[] = [
  { family: 'HEAA', name: 'HE 100 AA', h: 91, b: 100, a: 15.6, iy: 236.5, iz: 92.06, weight: 12.2, tw: 4.2, tf: 5.5, r: 12, j: 2.325 },
  { family: 'HEAA', name: 'HE 120 AA', h: 109, b: 120, a: 18.6, iy: 413.3, iz: 158.8, weight: 14.6, tw: 4.2, tf: 5.5, r: 12, j: 2.591 },
  { family: 'HEAA', name: 'HE 140 AA', h: 128, b: 140, a: 23, iy: 719.4, iz: 274.8, weight: 18.1, tw: 4.3, tf: 6, r: 12, j: 3.433 },
  { family: 'HEAA', name: 'HE 160 AA', h: 148, b: 160, a: 30.4, iy: 1282, iz: 478.7, weight: 23.8, tw: 4.5, tf: 7, r: 15, j: 6.431 },
  { family: 'HEAA', name: 'HE 180 AA', h: 167, b: 180, a: 36.5, iy: 1966, iz: 729.9, weight: 28.7, tw: 5, tf: 7.5, r: 15, j: 8.314 },
  { family: 'HEAA', name: 'HE 200 AA', h: 186, b: 200, a: 44.1, iy: 2944, iz: 1068, weight: 34.6, tw: 5.5, tf: 8, r: 18, j: 12.52 },
  { family: 'HEAA', name: 'HE 220 AA', h: 205, b: 220, a: 51.5, iy: 4170, iz: 1510, weight: 40.4, tw: 6, tf: 8.5, r: 18, j: 15.54 },
  { family: 'HEAA', name: 'HE 240 AA', h: 224, b: 240, a: 60.4, iy: 5835, iz: 2077, weight: 47.4, tw: 6.5, tf: 9, r: 21, j: 22.14 },
  { family: 'HEAA', name: 'HE 260 AA', h: 244, b: 260, a: 69, iy: 7980, iz: 2788, weight: 54.1, tw: 6.5, tf: 9.5, r: 24, j: 30.09 },
  { family: 'HEAA', name: 'HE 280 AA', h: 264, b: 280, a: 78, iy: 10550, iz: 3664, weight: 61.2, tw: 7, tf: 10, r: 24, j: 35.49 },
  { family: 'HEAA', name: 'HE 300 AA', h: 283, b: 300, a: 88.9, iy: 13800, iz: 4733, weight: 69.8, tw: 7.5, tf: 10.5, r: 27, j: 47.8 },
  { family: 'HEAA', name: 'HE 320 AA', h: 301, b: 300, a: 94.6, iy: 16440, iz: 4959, weight: 74.2, tw: 8, tf: 11, r: 27, j: 53.58 },
  { family: 'HEAA', name: 'HE 340 AA', h: 320, b: 300, a: 100.5, iy: 19550, iz: 5184, weight: 78.9, tw: 8.5, tf: 11.5, r: 27, j: 60.01 },
  { family: 'HEAA', name: 'HE 360 AA', h: 339, b: 300, a: 106.6, iy: 23030, iz: 5410, weight: 83.7, tw: 9, tf: 12, r: 27, j: 67.13 },
  { family: 'HEAA', name: 'HE 400 AA', h: 378, b: 300, a: 117.7, iy: 31250, iz: 5861, weight: 92.4, tw: 9.5, tf: 13, r: 27, j: 81.31 },
  { family: 'HEAA', name: 'HE 450 AA', h: 425, b: 300, a: 127.1, iy: 41880, iz: 6087, weight: 99.7, tw: 10, tf: 13.5, r: 27, j: 91.39 },
  { family: 'HEAA', name: 'HE 500 AA', h: 472, b: 300, a: 136.9, iy: 54640, iz: 6313, weight: 107, tw: 10.5, tf: 14, r: 27, j: 102.6 },
  { family: 'HEAA', name: 'HE 550 AA', h: 522, b: 300, a: 152.8, iy: 72870, iz: 6766, weight: 120, tw: 11.5, tf: 15, r: 27, j: 126.6 },
  { family: 'HEAA', name: 'HE 600 AA', h: 571, b: 300, a: 164.1, iy: 91870, iz: 6993, weight: 129, tw: 12, tf: 15.5, r: 27, j: 141.7 },
  { family: 'HEAA', name: 'HE 650 AA', h: 620, b: 300, a: 175.8, iy: 113940, iz: 7220, weight: 138, tw: 12.5, tf: 16, r: 27, j: 158.4 },
  { family: 'HEAA', name: 'HE 700 AA', h: 670, b: 300, a: 190.9, iy: 142720, iz: 7673, weight: 150, tw: 13, tf: 17, r: 27, j: 186.3 },
  { family: 'HEAA', name: 'HE 800 AA', h: 770, b: 300, a: 218.5, iy: 208880, iz: 8133, weight: 172, tw: 14, tf: 18, r: 30, j: 243 },
  { family: 'HEAA', name: 'HE 900 AA', h: 870, b: 300, a: 252.2, iy: 301140, iz: 9041, weight: 198, tw: 15, tf: 20, r: 30, j: 321.8 },
  { family: 'HEAA', name: 'HE 1000 AA', h: 970, b: 300, a: 282.2, iy: 406450, iz: 9500, weight: 222, tw: 16, tf: 21, r: 30, j: 387 },
];

export const EN_HEC: SteelProfile[] = [
  { family: 'HEC', name: 'HE 100 C', h: 110, b: 103, a: 39.3, iy: 758.6, iz: 274.3, weight: 30.9, tw: 9, tf: 15, r: 12, j: 29.1 },
  { family: 'HEC', name: 'HE 120 C', h: 130, b: 123, a: 49.9, iy: 1388, iz: 497.6, weight: 39.2, tw: 9.5, tf: 16, r: 12, j: 40.72 },
  { family: 'HEC', name: 'HE 140 C', h: 150, b: 143, a: 61.5, iy: 2329, iz: 830.2, weight: 48.2, tw: 10, tf: 17, r: 12, j: 55.37 },
  { family: 'HEC', name: 'HE 160 C', h: 170, b: 163, a: 75.4, iy: 3704, iz: 1302, weight: 59.2, tw: 11, tf: 18, r: 15, j: 78.69 },
  { family: 'HEC', name: 'HE 180 C', h: 190, b: 183, a: 89, iy: 5543, iz: 1944, weight: 69.8, tw: 11.5, tf: 19, r: 15, j: 101.4 },
  { family: 'HEC', name: 'HE 200 C', h: 210, b: 203, a: 104.4, iy: 8029, iz: 2794, weight: 81.9, tw: 12, tf: 20, r: 18, j: 134.7 },
  { family: 'HEC', name: 'HE 220 C', h: 230, b: 223, a: 119.9, iy: 11170, iz: 3887, weight: 94.1, tw: 12.5, tf: 21, r: 18, j: 167.8 },
  { family: 'HEC', name: 'HE 240 C', h: 255, b: 244, a: 152.2, iy: 17320, iz: 5942, weight: 119, tw: 14, tf: 24.5, r: 21, j: 289.4 },
  { family: 'HEC', name: 'HE 260 C', h: 275, b: 264, a: 168.4, iy: 22590, iz: 7680, weight: 132, tw: 14, tf: 25, r: 24, j: 339.5 },
  { family: 'HEC', name: 'HE 280 C', h: 295, b: 284, a: 185.2, iy: 28800, iz: 9750, weight: 145, tw: 14.5, tf: 25.5, r: 24, j: 384.8 },
  { family: 'HEC', name: 'HE 300 C', h: 320, b: 305, a: 225.1, iy: 40950, iz: 13730, weight: 177, tw: 16, tf: 29, r: 27, j: 604 },
  { family: 'HEC', name: 'HE 320 C', h: 340, b: 305, a: 236.9, iy: 48710, iz: 14440, weight: 186, tw: 16, tf: 30.5, r: 27, j: 688 },
];

export const EN_HL: SteelProfile[] = [
  { family: 'HL', name: 'HL 920 x 344', h: 927, b: 418, a: 437.2, iy: 645000, iz: 39010, weight: 344, tw: 19.3, tf: 32, r: 19, j: 1159 },
  { family: 'HL', name: 'HL 920 x 368', h: 931, b: 419, a: 465.6, iy: 692200, iz: 42120, weight: 368, tw: 20.3, tf: 34.3, r: 19, j: 1408 },
  { family: 'HL', name: 'HL 920 x 390', h: 936, b: 420, a: 494.3, iy: 741700, iz: 45270, weight: 390, tw: 21.3, tf: 36.6, r: 19, j: 1691 },
  { family: 'HL', name: 'HL 920 x 420', h: 943, b: 422, a: 534.1, iy: 813300, iz: 50070, weight: 420, tw: 22.5, tf: 39.9, r: 19, j: 2151 },
  { family: 'HL', name: 'HL 920 x 449', h: 948, b: 423, a: 571.4, iy: 874700, iz: 53970, weight: 449, tw: 24, tf: 42.7, r: 19, j: 2627 },
  { family: 'HL', name: 'HL 920 x 491', h: 957, b: 422, a: 623.3, iy: 966300, iz: 59000, weight: 491, tw: 25.9, tf: 47, r: 19, j: 3441 },
  { family: 'HL', name: 'HL 920 x 537', h: 965, b: 425, a: 682.5, iy: 1066000, iz: 65550, weight: 537, tw: 28.4, tf: 51.1, r: 19, j: 4447 },
  { family: 'HL', name: 'HL 920 x 588', h: 975, b: 427, a: 748.1, iy: 1181000, iz: 72760, weight: 588, tw: 31, tf: 55.9, r: 19, j: 5807 },
  { family: 'HL', name: 'HL 1000 AA', h: 982, b: 400, a: 377.6, iy: 620310, iz: 28960, weight: 296, tw: 16.5, tf: 27.1, r: 30, j: 763.6 },
  { family: 'HL', name: 'HL 920 x 656', h: 987, b: 431, a: 835.3, iy: 1335000, iz: 83040, weight: 656, tw: 34.5, tf: 62, r: 19, j: 7950 },
  { family: 'HL', name: 'HL 1000 A', h: 990, b: 400, a: 408.8, iy: 696440, iz: 33120, weight: 321, tw: 16.5, tf: 31, r: 30, j: 1033 },
  { family: 'HL', name: 'HL 920 x 725', h: 999, b: 434, a: 922.9, iy: 1492000, iz: 93200, weight: 725, tw: 38.1, tf: 68.1, r: 19, j: 10570 },
  { family: 'HL', name: 'HL 1000 B', h: 1000, b: 400, a: 472.8, iy: 813730, iz: 38580, weight: 371, tw: 19, tf: 36.1, r: 30, j: 1588 },
  { family: 'HL', name: 'HL 1000 M', h: 1008, b: 402, a: 525.1, iy: 910470, iz: 43400, weight: 412, tw: 21.1, tf: 40, r: 30, j: 2144 },
  { family: 'HL', name: 'HL 920 x 787', h: 1011, b: 437, a: 1002, iy: 1646000, iz: 103300, weight: 787, tw: 40.9, tf: 73.9, r: 19, j: 13430 },
  { family: 'HL', name: 'HL 1000 x 443', h: 1012, b: 402, a: 563.7, iy: 966510, iz: 45490, weight: 443, tw: 23.6, tf: 41.9, r: 30, j: 2543 },
  { family: 'HL', name: 'HL 1000 x 483', h: 1020, b: 404, a: 615.1, iy: 1067480, iz: 50710, weight: 483, tw: 25.4, tf: 46, r: 30, j: 3306 },
  { family: 'HL', name: 'HL 1000 x 539', h: 1030, b: 407, a: 687.2, iy: 1202530, iz: 57630, weight: 539, tw: 28.4, tf: 51.1, r: 30, j: 4529 },
  { family: 'HL', name: 'HL 1000 x 554', h: 1032, b: 408, a: 705.8, iy: 1232370, iz: 59090, weight: 554, tw: 29.5, tf: 52, r: 30, j: 4834 },
  { family: 'HL', name: 'HL 1000 x 591', h: 1040, b: 409, a: 752.7, iy: 1331030, iz: 64010, weight: 591, tw: 31, tf: 55.9, r: 30, j: 5895 },
  { family: 'HL', name: 'HL 920 x 970', h: 1043, b: 446, a: 1236.6, iy: 2100000, iz: 133900, weight: 970, tw: 50, tf: 89.9, r: 19, j: 24320 },
  { family: 'HL', name: 'HL 1000 x 642', h: 1048, b: 412, a: 817.6, iy: 1450580, iz: 70280, weight: 642, tw: 34, tf: 60, r: 30, j: 7381 },
  { family: 'HL', name: 'HL 920 x 1077', h: 1061, b: 451, a: 1371.5, iy: 2377000, iz: 152700, weight: 1077, tw: 55, tf: 99.1, r: 19, j: 32600 },
  { family: 'HL', name: 'HL 1000 x 748', h: 1068, b: 417, a: 953.4, iy: 1731940, iz: 85110, weight: 748, tw: 39, tf: 70, r: 30, j: 11550 },
  { family: 'HL', name: 'HL 920 x 1194', h: 1081, b: 457, a: 1521.5, iy: 2694000, iz: 175000, weight: 1194, tw: 60.5, tf: 109, r: 19, j: 43530 },
  { family: 'HL', name: 'HL 1100 A', h: 1090, b: 400, a: 436.5, iy: 867400, iz: 33120, weight: 343, tw: 18, tf: 31, r: 20, j: 1037 },
  { family: 'HL', name: 'HL 1000 x 883', h: 1092, b: 424, a: 1125.3, iy: 2096410, iz: 104970, weight: 883, tw: 45.5, tf: 82, r: 30, j: 18510 },
  { family: 'HL', name: 'HL 920 x 1269', h: 1093, b: 461, a: 1616.5, iy: 2900000, iz: 189900, weight: 1269, tw: 64, tf: 115.1, r: 19, j: 51450 },
  { family: 'HL', name: 'HL 920 x 1377', h: 1093, b: 473, a: 1753.7, iy: 3034000, iz: 206300, weight: 1377, tw: 76.7, tf: 115.1, r: 19, j: 59640 },
  { family: 'HL', name: 'HL 1100 B', h: 1100, b: 400, a: 497, iy: 1005000, iz: 38480, weight: 390, tw: 20, tf: 36, r: 20, j: 1564 },
  { family: 'HL', name: 'HL 1100 M', h: 1108, b: 402, a: 551.2, iy: 1126000, iz: 43410, weight: 433, tw: 22, tf: 40, r: 20, j: 2130 },
  { family: 'HL', name: 'HL 1000 x 976', h: 1108, b: 428, a: 1241.4, iy: 2348680, iz: 118520, weight: 976, tw: 50, tf: 89.9, r: 30, j: 24410 },
  { family: 'HL', name: 'HL 1100 R', h: 1118, b: 405, a: 635.2, iy: 1294000, iz: 49980, weight: 499, tw: 26, tf: 45, r: 20, j: 3135 },
];

export const EN_HD: SteelProfile[] = [
  { family: 'HD', name: 'HD 260 x 54.1', h: 244, b: 260, a: 69, iy: 7980, iz: 2788, weight: 54.1, tw: 6.5, tf: 9.5, r: 24, j: 30.09 },
  { family: 'HD', name: 'HD 260 x 68.2', h: 250, b: 260, a: 86.8, iy: 10450, iz: 3667, weight: 68.2, tw: 7.5, tf: 12.5, r: 24, j: 54.19 },
  { family: 'HD', name: 'HD 260 x 93.0', h: 260, b: 260, a: 118.4, iy: 14910, iz: 5134, weight: 93, tw: 10, tf: 17.5, r: 24, j: 126.6 },
  { family: 'HD', name: 'HD 260 x 114', h: 268, b: 262, a: 145.7, iy: 18910, iz: 6455, weight: 114, tw: 12.5, tf: 21.5, r: 24, j: 224.5 },
  { family: 'HD', name: 'HD 260 x 142', h: 278, b: 265, a: 180.3, iy: 24330, iz: 8235, weight: 142, tw: 15.5, tf: 26.5, r: 24, j: 407.3 },
  { family: 'HD', name: 'HD 260 x 172', h: 290, b: 268, a: 219.6, iy: 31300, iz: 10440, weight: 172, tw: 18, tf: 32.5, r: 24, j: 720.1 },
  { family: 'HD', name: 'HD 320 x 74.2', h: 301, b: 300, a: 94.6, iy: 16440, iz: 4959, weight: 74.2, tw: 8, tf: 11, r: 27, j: 53.58 },
  { family: 'HD', name: 'HD 260 x 225', h: 309, b: 271, a: 286.6, iy: 43750, iz: 13970, weight: 225, tw: 24, tf: 42, r: 24, j: 1533 },
  { family: 'HD', name: 'HD 320 x 97.6', h: 310, b: 300, a: 124.4, iy: 22920, iz: 6985, weight: 97.6, tw: 9, tf: 15.5, r: 27, j: 111.8 },
  { family: 'HD', name: 'HD 320 x 127', h: 320, b: 300, a: 161.3, iy: 30820, iz: 9238, weight: 127, tw: 11.5, tf: 20.5, r: 27, j: 230.4 },
  { family: 'HD', name: 'HD 320 x 158', h: 330, b: 303, a: 201.2, iy: 39640, iz: 11840, weight: 158, tw: 14.5, tf: 25.5, r: 27, j: 424.9 },
  { family: 'HD', name: 'HD 260 x 299', h: 335, b: 278, a: 380.5, iy: 64210, iz: 19770, weight: 299, tw: 31, tf: 55, r: 24, j: 3392 },
  { family: 'HD', name: 'HD 320 x 198', h: 343, b: 306, a: 252.3, iy: 51890, iz: 15310, weight: 198, tw: 18, tf: 32, r: 27, j: 808.5 },
  { family: 'HD', name: 'HD 360 x 134', h: 356, b: 369, a: 170.6, iy: 41510, iz: 15080, weight: 134, tw: 11.2, tf: 18, r: 15, j: 168.1 },
  { family: 'HD', name: 'HD 320 x 245', h: 359, b: 309, a: 312, iy: 68130, iz: 19700, weight: 245, tw: 21, tf: 40, r: 27, j: 1506 },
  { family: 'HD', name: 'HD 360 x 147', h: 360, b: 370, a: 187.9, iy: 46290, iz: 16720, weight: 147, tw: 12.3, tf: 19.8, r: 15, j: 222.6 },
  { family: 'HD', name: 'HD 360 x 162', h: 364, b: 371, a: 206.3, iy: 51540, iz: 18560, weight: 162, tw: 13.3, tf: 21.8, r: 15, j: 294.1 },
  { family: 'HD', name: 'HD 360 x 179', h: 368, b: 373, a: 228.3, iy: 57440, iz: 20680, weight: 179, tw: 15, tf: 23.9, r: 15, j: 391 },
  { family: 'HD', name: 'HD 400 x 187', h: 368, b: 391, a: 237.6, iy: 60180, iz: 23920, weight: 187, tw: 15, tf: 24, r: 15, j: 411.8 },
  { family: 'HD', name: 'HD 360 x 196', h: 372, b: 374, a: 250.3, iy: 63630, iz: 22860, weight: 196, tw: 16.4, tf: 26.2, r: 15, j: 513 },
  { family: 'HD', name: 'HD 320 x 300', h: 375, b: 313, a: 382.1, iy: 86900, iz: 24600, weight: 300, tw: 27, tf: 48, r: 27, j: 2631 },
  { family: 'HD', name: 'HD 400 x 216', h: 375, b: 394, a: 275.5, iy: 71140, iz: 28250, weight: 216, tw: 17.3, tf: 27.7, r: 15, j: 632.3 },
  { family: 'HD', name: 'HD 400 x 237', h: 380, b: 395, a: 300.9, iy: 78780, iz: 31040, weight: 237, tw: 18.9, tf: 30.2, r: 15, j: 818.3 },
  { family: 'HD', name: 'HD 400 x 262', h: 387, b: 398, a: 334.6, iy: 89410, iz: 35020, weight: 262, tw: 21.1, tf: 33.3, r: 15, j: 1104 },
  { family: 'HD', name: 'HD 400 x 287', h: 393, b: 399, a: 366.3, iy: 99710, iz: 38780, weight: 287, tw: 22.6, tf: 36.6, r: 15, j: 1449 },
  { family: 'HD', name: 'HD 400 x 314', h: 399, b: 401, a: 399.2, iy: 110200, iz: 42600, weight: 314, tw: 24.9, tf: 39.6, r: 15, j: 1849 },
  { family: 'HD', name: 'HD 400 x 347', h: 407, b: 404, a: 442, iy: 124900, iz: 48090, weight: 347, tw: 27.2, tf: 43.7, r: 15, j: 2480 },
  { family: 'HD', name: 'HD 400 x 382', h: 416, b: 406, a: 487.1, iy: 141300, iz: 53620, weight: 382, tw: 29.8, tf: 48, r: 15, j: 3284 },
  { family: 'HD', name: 'HD 400 x 421', h: 425, b: 409, a: 537.1, iy: 159600, iz: 60080, weight: 421, tw: 32.8, tf: 52.6, r: 15, j: 4337 },
  { family: 'HD', name: 'HD 400 x 463', h: 435, b: 412, a: 589.5, iy: 180200, iz: 67040, weight: 463, tw: 35.8, tf: 57.4, r: 15, j: 5648 },
  { family: 'HD', name: 'HD 400 x 509', h: 446, b: 416, a: 649, iy: 204500, iz: 75400, weight: 509, tw: 39.1, tf: 62.7, r: 15, j: 7392 },
  { family: 'HD', name: 'HD 400 x 551', h: 455, b: 418, a: 701.4, iy: 226100, iz: 82490, weight: 551, tw: 42, tf: 67.6, r: 15, j: 9249 },
  { family: 'HD', name: 'HD 400 x 592', h: 465, b: 421, a: 754.9, iy: 250200, iz: 90170, weight: 592, tw: 45, tf: 72.3, r: 15, j: 11350 },
  { family: 'HD', name: 'HD 400 x 634', h: 474, b: 424, a: 808, iy: 274200, iz: 98250, weight: 634, tw: 47.6, tf: 77.1, r: 15, j: 13760 },
  { family: 'HD', name: 'HD 400 x 677', h: 483, b: 428, a: 863.4, iy: 299500, iz: 106900, weight: 677, tw: 51.2, tf: 81.5, r: 15, j: 16450 },
  { family: 'HD', name: 'HD 400 x 744', h: 498, b: 432, a: 948.1, iy: 342100, iz: 119900, weight: 744, tw: 55.6, tf: 88.9, r: 15, j: 21370 },
  { family: 'HD', name: 'HD 400 x 818', h: 514, b: 437, a: 1043.3, iy: 392200, iz: 135500, weight: 818, tw: 60.5, tf: 97, r: 15, j: 27850 },
  { family: 'HD', name: 'HD 400 x 900', h: 531, b: 442, a: 1149.2, iy: 450200, iz: 153300, weight: 900, tw: 65.9, tf: 106, r: 15, j: 36420 },
  { family: 'HD', name: 'HD 400 x 990', h: 550, b: 448, a: 1262.4, iy: 518900, iz: 173400, weight: 990, tw: 71.9, tf: 115, r: 15, j: 46910 },
  { family: 'HD', name: 'HD 400 x 1086', h: 569, b: 454, a: 1385.8, iy: 595700, iz: 196200, weight: 1086, tw: 78, tf: 125, r: 15, j: 60500 },
  { family: 'HD', name: 'HD 400 x 1202', h: 580, b: 471, a: 1530.5, iy: 663600, iz: 228700, weight: 1202, tw: 95, tf: 130, r: 15, j: 76220 },
  { family: 'HD', name: 'HD 400 x 1299', h: 600, b: 476, a: 1654.7, iy: 754600, iz: 254400, weight: 1299, tw: 100, tf: 140, r: 15, j: 94360 },
];

export const EN_HP: SteelProfile[] = [
  { family: 'HPE', name: 'HP 200 x 43', h: 200, b: 205, a: 54.1, iy: 3887, iz: 1293, weight: 42.5, tw: 9, tf: 9, r: 10, j: 16.34 },
  { family: 'HPE', name: 'HP 200 x 53', h: 204, b: 207, a: 68.4, iy: 4977, iz: 1673, weight: 53.5, tw: 11.3, tf: 11.3, r: 10, j: 31.94 },
  { family: 'HPE', name: 'HP 220 x 57', h: 210, b: 224.5, a: 72.9, iy: 5729, iz: 2079, weight: 57.2, tw: 11, tf: 11, r: 18, j: 37.61 },
  { family: 'HPE', name: 'HP 260 x 75', h: 249, b: 265, a: 95.5, iy: 10640, iz: 3732, weight: 75, tw: 12, tf: 12, r: 24, j: 64.28 },
  { family: 'HPE', name: 'HP 260 x 87', h: 253, b: 267, a: 111, iy: 12580, iz: 4455, weight: 87.3, tw: 14, tf: 14, r: 24, j: 96.57 },
  { family: 'HPE', name: 'HP 305 x 79', h: 299.3, b: 306.4, a: 100, iy: 16400, iz: 5330, weight: 78.9, tw: 11, tf: 11.1, r: 15.2, j: 46.9 },
  { family: 'HPE', name: 'HP 305 x 88', h: 301.7, b: 307.8, a: 112, iy: 18400, iz: 5980, weight: 88.5, tw: 12.4, tf: 12.3, r: 15.2, j: 64.2 },
  { family: 'HPE', name: 'HP 320 x 88', h: 303, b: 304, a: 112.7, iy: 18740, iz: 5633, weight: 88.5, tw: 12, tf: 12, r: 27, j: 78.74 },
  { family: 'HPE', name: 'HP 305 x 95', h: 303.7, b: 308.7, a: 121, iy: 20000, iz: 6530, weight: 94.9, tw: 13.3, tf: 13.3, r: 15.2, j: 80 },
  { family: 'HPE', name: 'HP 320 x 103', h: 307, b: 306, a: 131, iy: 22050, iz: 6704, weight: 103, tw: 14, tf: 14, r: 27, j: 116.8 },
  { family: 'HPE', name: 'HP 305 x 110', h: 307.9, b: 310.7, a: 140, iy: 23600, iz: 7710, weight: 110, tw: 15.3, tf: 15.4, r: 15.2, j: 122 },
  { family: 'HPE', name: 'HP 320 x 117', h: 311, b: 308, a: 149.5, iy: 25470, iz: 7814, weight: 117, tw: 16, tf: 16, r: 27, j: 166.9 },
  { family: 'HPE', name: 'HP 305 x 126', h: 312.3, b: 312.9, a: 161, iy: 27400, iz: 9000, weight: 126, tw: 17.5, tf: 17.6, r: 15.2, j: 182 },
  { family: 'HPE', name: 'HP 305 x 149', h: 318.5, b: 316, a: 190, iy: 33100, iz: 10900, weight: 149, tw: 20.6, tf: 20.7, r: 15.2, j: 295 },
  { family: 'HPE', name: 'HP 320 x 147', h: 319, b: 312, a: 186.9, iy: 32670, iz: 10160, weight: 147, tw: 20, tf: 20, r: 27, j: 309.6 },
  { family: 'HPE', name: 'HP 305 x 180', h: 326.7, b: 319.7, a: 229, iy: 41000, iz: 13600, weight: 180, tw: 24.8, tf: 24.8, r: 15.2, j: 510 },
  { family: 'HPE', name: 'HP 305 x 186', h: 328.3, b: 320.9, a: 237, iy: 42600, iz: 14100, weight: 186, tw: 25.5, tf: 25.6, r: 15.2, j: 560 },
  { family: 'HPE', name: 'HP 320 x 184', h: 329, b: 317, a: 234.5, iy: 42340, iz: 13330, weight: 184, tw: 25, tf: 25, r: 27, j: 586.4 },
  { family: 'HPE', name: 'HP 305 x 223', h: 337.9, b: 325.7, a: 284, iy: 52700, iz: 17600, weight: 223, tw: 30.3, tf: 30.4, r: 15.2, j: 943 },
  { family: 'HPE', name: 'HP 360 x 109', h: 346.4, b: 371, a: 139, iy: 30600, iz: 11000, weight: 109, tw: 12.8, tf: 12.9, r: 15.2, j: 84.6 },
  { family: 'HPE', name: 'HP 400 x 122', h: 348, b: 390, a: 155.9, iy: 34770, iz: 13850, weight: 122, tw: 14, tf: 14, r: 15, j: 111.4 },
  { family: 'HPE', name: 'HP 360 x 133', h: 352, b: 373.8, a: 169, iy: 38000, iz: 13700, weight: 133, tw: 15.6, tf: 15.7, r: 15.2, j: 151 },
  { family: 'HPE', name: 'HP 400 x 140', h: 352, b: 392, a: 178.6, iy: 40270, iz: 16080, weight: 140, tw: 16, tf: 16, r: 15, j: 165.3 },
  { family: 'HPE', name: 'HP 400 x 158', h: 356, b: 394, a: 201.4, iy: 45940, iz: 18370, weight: 158, tw: 18, tf: 18, r: 15, j: 234.8 },
  { family: 'HPE', name: 'HP 360 x 152', h: 356.4, b: 376, a: 194, iy: 44000, iz: 15900, weight: 152, tw: 17.8, tf: 17.9, r: 15.2, j: 223 },
  { family: 'HPE', name: 'HP 400 x 176', h: 360, b: 396, a: 224.3, iy: 51770, iz: 20720, weight: 176, tw: 20, tf: 20, r: 15, j: 321.6 },
  { family: 'HPE', name: 'HP 360 x 174', h: 361.4, b: 378.5, a: 222, iy: 51000, iz: 18500, weight: 174, tw: 20.3, tf: 20.4, r: 15.2, j: 330 },
  { family: 'HPE', name: 'HP 360 x 180', h: 362.9, b: 378.8, a: 230, iy: 53000, iz: 19100, weight: 180, tw: 21.1, tf: 21.1, r: 15.2, j: 367 },
  { family: 'HPE', name: 'HP 400 x 194', h: 364, b: 398, a: 247.5, iy: 57760, iz: 23150, weight: 194, tw: 22, tf: 22, r: 15, j: 428.1 },
  { family: 'HPE', name: 'HP 400 x 213', h: 368, b: 400, a: 270.7, iy: 63920, iz: 25640, weight: 213, tw: 24, tf: 24, r: 15, j: 556.2 },
  { family: 'HPE', name: 'HP 400 x 231', h: 372, b: 402, a: 294.2, iy: 70260, iz: 28200, weight: 231, tw: 26, tf: 26, r: 15, j: 708 },
];

export const EN_UBP: SteelProfile[] = [
  { family: 'UBP', name: 'UBP 203 x 203 x 45', h: 200.2, b: 205.9, a: 57.2, iy: 4097, iz: 1383, weight: 44.9, tw: 9.5, tf: 9.5, r: 10, j: 19.15 },
  { family: 'UBP', name: 'UBP 203 x 203 x 54', h: 204, b: 207.7, a: 68.7, iy: 5024, iz: 1705, weight: 53.9, tw: 11.3, tf: 11.4, r: 10, j: 32.56 },
  { family: 'UBP', name: 'UBP 254 x 254 x 63', h: 247.1, b: 256.6, a: 80.2, iy: 8860, iz: 3020, weight: 63, tw: 10.6, tf: 10.7, r: 12.7, j: 34.3 },
  { family: 'UBP', name: 'UBP 254 x 254 x 71', h: 249.7, b: 258, a: 90.4, iy: 10100, iz: 3440, weight: 71, tw: 12, tf: 12, r: 12.7, j: 48.4 },
  { family: 'UBP', name: 'UBP 254 x 254 x 85', h: 254.3, b: 260.4, a: 108, iy: 12300, iz: 4220, weight: 85.1, tw: 14.4, tf: 14.3, r: 12.7, j: 81.8 },
  { family: 'UBP', name: 'UBP 305 x 305 x 79', h: 299.3, b: 306.4, a: 100, iy: 16400, iz: 5330, weight: 78.9, tw: 11, tf: 11.1, r: 15.2, j: 46.9 },
  { family: 'UBP', name: 'UBP 305 x 305 x 88', h: 301.7, b: 307.8, a: 112, iy: 18400, iz: 5980, weight: 88, tw: 12.4, tf: 12.3, r: 15.2, j: 64.2 },
  { family: 'UBP', name: 'UBP 305 x 305 x 95', h: 303.7, b: 308.7, a: 121, iy: 20000, iz: 6530, weight: 94.9, tw: 13.3, tf: 13.3, r: 15.2, j: 80 },
  { family: 'UBP', name: 'UBP 305 x 305 x 110', h: 307.9, b: 310.7, a: 140, iy: 23600, iz: 7710, weight: 110, tw: 15.3, tf: 15.4, r: 15.2, j: 122 },
  { family: 'UBP', name: 'UBP 305 x 305 x 126', h: 312.3, b: 312.9, a: 161, iy: 27400, iz: 9000, weight: 126, tw: 17.5, tf: 17.6, r: 15.2, j: 182 },
  { family: 'UBP', name: 'UBP 305 x 305 x 149', h: 318.5, b: 316, a: 190, iy: 33100, iz: 10900, weight: 149, tw: 20.6, tf: 20.7, r: 15.2, j: 295 },
  { family: 'UBP', name: 'UBP 305 x 305 x 186', h: 328.3, b: 320.9, a: 237, iy: 42600, iz: 14100, weight: 186, tw: 25.5, tf: 25.6, r: 15.2, j: 560 },
  { family: 'UBP', name: 'UBP 305 x 305 x 223', h: 337.9, b: 325.7, a: 284, iy: 52700, iz: 17600, weight: 223, tw: 30.3, tf: 30.4, r: 15.2, j: 943 },
  { family: 'UBP', name: 'UBP 356 x 368 x 109', h: 346.4, b: 371, a: 139, iy: 30600, iz: 11000, weight: 109, tw: 12.8, tf: 12.9, r: 15.2, j: 84.6 },
  { family: 'UBP', name: 'UBP 356 x 368 x 133', h: 352, b: 373.8, a: 169, iy: 38000, iz: 13700, weight: 133, tw: 15.6, tf: 15.7, r: 15.2, j: 151 },
  { family: 'UBP', name: 'UBP 356 x 368 x 152', h: 356.4, b: 376, a: 194, iy: 44000, iz: 15900, weight: 152, tw: 17.8, tf: 17.9, r: 15.2, j: 223 },
  { family: 'UBP', name: 'UBP 356 x 368 x 174', h: 361.4, b: 378.5, a: 222, iy: 51000, iz: 18500, weight: 174, tw: 20.3, tf: 20.4, r: 15.2, j: 330 },
];

export const EN_UPE: SteelProfile[] = [
  { family: 'UPE', name: 'UPE 80', h: 80, b: 50, a: 10.1, iy: 107, iz: 25.5, weight: 7.9, tw: 4, tf: 7, r: 10, j: 1.47 },
  { family: 'UPE', name: 'UPE 100', h: 100, b: 55, a: 12.5, iy: 207, iz: 38.3, weight: 9.8, tw: 4.5, tf: 7.5, r: 10, j: 2.01 },
  { family: 'UPE', name: 'UPE 120', h: 120, b: 60, a: 15.4, iy: 364, iz: 55.5, weight: 12.1, tw: 5, tf: 8, r: 12, j: 2.9 },
  { family: 'UPE', name: 'UPE 140', h: 140, b: 65, a: 18.4, iy: 600, iz: 78.8, weight: 14.5, tw: 5, tf: 9, r: 12, j: 4.05 },
  { family: 'UPE', name: 'UPE 160', h: 160, b: 70, a: 21.7, iy: 911, iz: 107, weight: 17, tw: 5.5, tf: 9.5, r: 12, j: 5.2 },
  { family: 'UPE', name: 'UPE 180', h: 180, b: 75, a: 25.1, iy: 1350, iz: 144, weight: 19.7, tw: 5.5, tf: 10.5, r: 12, j: 6.99 },
  { family: 'UPE', name: 'UPE 200', h: 200, b: 80, a: 29, iy: 1910, iz: 187, weight: 22.8, tw: 6, tf: 11, r: 13, j: 8.89 },
  { family: 'UPE', name: 'UPE 220', h: 220, b: 85, a: 33.9, iy: 2680, iz: 247, weight: 26.6, tw: 6.5, tf: 12, r: 13, j: 12.1 },
  { family: 'UPE', name: 'UPE 240', h: 240, b: 90, a: 38.5, iy: 3600, iz: 311, weight: 30.2, tw: 7, tf: 12.5, r: 15, j: 15.1 },
  { family: 'UPE', name: 'UPE 270', h: 270, b: 95, a: 44.8, iy: 5250, iz: 401, weight: 35.2, tw: 7.5, tf: 13.5, r: 15, j: 19.9 },
  { family: 'UPE', name: 'UPE 300', h: 300, b: 100, a: 56.6, iy: 7820, iz: 538, weight: 44.4, tw: 9.5, tf: 15, r: 15, j: 31.5 },
  { family: 'UPE', name: 'UPE 330', h: 330, b: 105, a: 67.8, iy: 11010, iz: 681, weight: 53.2, tw: 11, tf: 16, r: 18, j: 45.2 },
  { family: 'UPE', name: 'UPE 360', h: 360, b: 110, a: 77.9, iy: 14830, iz: 844, weight: 61.2, tw: 12, tf: 17, r: 18, j: 58.5 },
  { family: 'UPE', name: 'UPE 400', h: 400, b: 115, a: 91.9, iy: 20980, iz: 1045, weight: 72.2, tw: 13.5, tf: 18, r: 18, j: 79.1 },
];

export const EN_UPN_EXTRA: SteelProfile[] = [
  { family: 'UPN', name: 'UPN 30x15', h: 30, b: 15, a: 2.21, iy: 2.53, iz: 0.38, weight: 1.74, tw: 4, tf: 4.5, r: 4.5 },
  { family: 'UPN', name: 'UPN 40x20', h: 40, b: 20, a: 3.66, iy: 7.58, iz: 1.14, weight: 2.87, tw: 5, tf: 5.5, r: 5.5 },
  { family: 'UPN', name: 'UPN 40', h: 40, b: 35, a: 6.21, iy: 14.1, iz: 6.68, weight: 4.87, tw: 5, tf: 7, r: 7 },
  { family: 'UPN', name: 'UPN 50x25', h: 50, b: 25, a: 4.92, iy: 16.8, iz: 2.49, weight: 3.86, tw: 5, tf: 6, r: 6 },
  { family: 'UPN', name: 'UPN 50', h: 50, b: 38, a: 7.1, iy: 26.4, iz: 9.12, weight: 5.6, tw: 5, tf: 7, r: 7, j: 1.12 },
  { family: 'UPN', name: 'UPN 60', h: 60, b: 30, a: 6.46, iy: 31.6, iz: 4.51, weight: 5.07, tw: 6, tf: 6, r: 6 },
  { family: 'UPN', name: 'UPN 65', h: 65, b: 42, a: 9, iy: 57.5, iz: 14.1, weight: 7.1, tw: 5.5, tf: 7.5, r: 7.5, j: 1.61 },
  { family: 'UPN', name: 'UPN 320', h: 320, b: 100, a: 75.8, iy: 10870, iz: 597, weight: 59.5, tw: 14, tf: 17.5, r: 17.5, j: 66.7 },
  { family: 'UPN', name: 'UPN 350', h: 350, b: 100, a: 77.3, iy: 12840, iz: 570, weight: 60.6, tw: 14, tf: 16, r: 16, j: 61.2 },
  { family: 'UPN', name: 'UPN 380', h: 380, b: 102, a: 80.4, iy: 15760, iz: 615, weight: 63.1, tw: 13.5, tf: 16, r: 16, j: 59.1 },
  { family: 'UPN', name: 'UPN 400', h: 400, b: 110, a: 91.5, iy: 20350, iz: 846, weight: 71.8, tw: 14, tf: 18, r: 18, j: 81.6 },
];
