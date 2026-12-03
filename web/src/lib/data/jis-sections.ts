/**
 * jis-sections.ts — Japanese hot-rolled sections to JIS G 3192: H sections (wide, medium and
 * narrow series), I-beams and channels.
 *
 * Sources: JFE Steel's H-section catalogue (D1J-101) for the H series, cross-checked against Tokyo
 * Steel's catalogue and Nippon Steel's handbook and catalogue (K004); Tokyo Steel's catalogue for
 * the I-beams and channels, the channels cross-checked against the Nippon Steel handbook. Sizes the
 * producers mark as outside JIS G 3192, and the manufacturers' own extra-thick sizes, are left out.
 *
 * The JIS tables do not print the flange slope. Fitted against every row with the thickness at
 * the middle of the outstand, the I-beams slope at 8° (0.1405) and the channels at 5° (0.0875), to
 * within 0.4 % on A, Iy and Iz.
 *
 * Units: dimensions mm, area cm², inertia cm⁴, mass kg/m.
 */
import type { SteelProfile } from './steel-profiles';

export const JIS_H: SteelProfile[] = [
  { family: 'JISH', name: 'H-100x50x5x7', h: 100, b: 50, a: 11.85, iy: 187, iz: 14.8, weight: 9.3, tw: 5, tf: 7, r: 8 },
  { family: 'JISH', name: 'H-100x100x6x8', h: 100, b: 100, a: 21.59, iy: 378, iz: 134, weight: 16.9, tw: 6, tf: 8, r: 8 },
  { family: 'JISH', name: 'H-125x60x6x8', h: 125, b: 60, a: 16.69, iy: 409, iz: 29.1, weight: 13.1, tw: 6, tf: 8, r: 8 },
  { family: 'JISH', name: 'H-125x125x6.5x9', h: 125, b: 125, a: 30, iy: 839, iz: 293, weight: 23.6, tw: 6.5, tf: 9, r: 8 },
  { family: 'JISH', name: 'H-148x100x6x9', h: 148, b: 100, a: 26.35, iy: 1000, iz: 150, weight: 20.7, tw: 6, tf: 9, r: 8 },
  { family: 'JISH', name: 'H-150x75x5x7', h: 150, b: 75, a: 17.85, iy: 666, iz: 49.5, weight: 14, tw: 5, tf: 7, r: 8 },
  { family: 'JISH', name: 'H-150x150x7x10', h: 150, b: 150, a: 39.65, iy: 1620, iz: 563, weight: 31.1, tw: 7, tf: 10, r: 8 },
  { family: 'JISH', name: 'H-175x90x5x8', h: 175, b: 90, a: 22.9, iy: 1210, iz: 97.5, weight: 18, tw: 5, tf: 8, r: 8 },
  { family: 'JISH', name: 'H-175x175x7.5x11', h: 175, b: 175, a: 51.43, iy: 2900, iz: 984, weight: 40.4, tw: 7.5, tf: 11, r: 13 },
  { family: 'JISH', name: 'H-194x150x6x9', h: 194, b: 150, a: 38.11, iy: 2630, iz: 507, weight: 29.9, tw: 6, tf: 9, r: 8 },
  { family: 'JISH', name: 'H-198x99x4.5x7', h: 198, b: 99, a: 22.69, iy: 1540, iz: 113, weight: 17.8, tw: 4.5, tf: 7, r: 8 },
  { family: 'JISH', name: 'H-200x100x5.5x8', h: 200, b: 100, a: 26.67, iy: 1810, iz: 134, weight: 20.9, tw: 5.5, tf: 8, r: 8 },
  { family: 'JISH', name: 'H-200x200x8x12', h: 200, b: 200, a: 63.53, iy: 4720, iz: 1600, weight: 49.9, tw: 8, tf: 12, r: 13 },
  { family: 'JISH', name: 'H-244x175x7x11', h: 244, b: 175, a: 55.49, iy: 6040, iz: 984, weight: 43.6, tw: 7, tf: 11, r: 13 },
  { family: 'JISH', name: 'H-248x124x5x8', h: 248, b: 124, a: 31.99, iy: 3450, iz: 255, weight: 25.1, tw: 5, tf: 8, r: 8 },
  { family: 'JISH', name: 'H-250x125x6x9', h: 250, b: 125, a: 36.97, iy: 3960, iz: 294, weight: 29, tw: 6, tf: 9, r: 8 },
  { family: 'JISH', name: 'H-250x250x9x14', h: 250, b: 250, a: 91.43, iy: 10700, iz: 3650, weight: 71.8, tw: 9, tf: 14, r: 13 },
  { family: 'JISH', name: 'H-294x200x8x12', h: 294, b: 200, a: 71.05, iy: 11100, iz: 1600, weight: 55.8, tw: 8, tf: 12, r: 13 },
  { family: 'JISH', name: 'H-298x149x5.5x8', h: 298, b: 149, a: 40.8, iy: 6320, iz: 442, weight: 32, tw: 5.5, tf: 8, r: 13 },
  { family: 'JISH', name: 'H-300x150x6.5x9', h: 300, b: 150, a: 46.78, iy: 7210, iz: 508, weight: 36.7, tw: 6.5, tf: 9, r: 13 },
  { family: 'JISH', name: 'H-300x300x10x15', h: 300, b: 300, a: 118.5, iy: 20200, iz: 6750, weight: 93, tw: 10, tf: 15, r: 13 },
  { family: 'JISH', name: 'H-340x250x9x14', h: 340, b: 250, a: 99.53, iy: 21200, iz: 3650, weight: 78.1, tw: 9, tf: 14, r: 13 },
  { family: 'JISH', name: 'H-344x348x10x16', h: 344, b: 348, a: 144, iy: 32800, iz: 11240, weight: 113, tw: 10, tf: 16, r: 13 },
  { family: 'JISH', name: 'H-346x174x6x9', h: 346, b: 174, a: 52.45, iy: 11000, iz: 791, weight: 41.2, tw: 6, tf: 9, r: 13 },
  { family: 'JISH', name: 'H-350x175x7x11', h: 350, b: 175, a: 62.91, iy: 13500, iz: 984, weight: 49.4, tw: 7, tf: 11, r: 13 },
  { family: 'JISH', name: 'H-350x350x12x19', h: 350, b: 350, a: 171.9, iy: 39800, iz: 13600, weight: 135, tw: 12, tf: 19, r: 13 },
  { family: 'JISH', name: 'H-390x300x10x16', h: 390, b: 300, a: 133.3, iy: 37900, iz: 7200, weight: 105, tw: 10, tf: 16, r: 13 },
  { family: 'JISH', name: 'H-396x199x7x11', h: 396, b: 199, a: 71.41, iy: 19800, iz: 1450, weight: 56.1, tw: 7, tf: 11, r: 13 },
  { family: 'JISH', name: 'H-400x200x8x13', h: 400, b: 200, a: 83.37, iy: 23500, iz: 1740, weight: 65.4, tw: 8, tf: 13, r: 13 },
  { family: 'JISH', name: 'H-400x400x13x21', h: 400, b: 400, a: 218.7, iy: 66600, iz: 22400, weight: 172, tw: 13, tf: 21, r: 22 },
  { family: 'JISH', name: 'H-414x405x18x28', h: 414, b: 405, a: 295.4, iy: 92800, iz: 31000, weight: 232, tw: 18, tf: 28, r: 22 },
  { family: 'JISH', name: 'H-428x407x20x35', h: 428, b: 407, a: 360.7, iy: 119000, iz: 39400, weight: 283, tw: 20, tf: 35, r: 22 },
  { family: 'JISH', name: 'H-440x300x11x18', h: 440, b: 300, a: 153.9, iy: 54700, iz: 8110, weight: 121, tw: 11, tf: 18, r: 13 },
  { family: 'JISH', name: 'H-446x199x8x12', h: 446, b: 199, a: 82.97, iy: 28100, iz: 1580, weight: 65.1, tw: 8, tf: 12, r: 13 },
  { family: 'JISH', name: 'H-450x200x9x14', h: 450, b: 200, a: 95.43, iy: 32900, iz: 1870, weight: 74.9, tw: 9, tf: 14, r: 13 },
  { family: 'JISH', name: 'H-458x417x30x50', h: 458, b: 417, a: 528.6, iy: 187000, iz: 60500, weight: 415, tw: 30, tf: 50, r: 22 },
  { family: 'JISH', name: 'H-482x300x11x15', h: 482, b: 300, a: 141.2, iy: 58300, iz: 6760, weight: 111, tw: 11, tf: 15, r: 13 },
  { family: 'JISH', name: 'H-488x300x11x18', h: 488, b: 300, a: 159.2, iy: 68900, iz: 8110, weight: 125, tw: 11, tf: 18, r: 13 },
  { family: 'JISH', name: 'H-496x199x9x14', h: 496, b: 199, a: 99.29, iy: 40800, iz: 1840, weight: 77.9, tw: 9, tf: 14, r: 13 },
  { family: 'JISH', name: 'H-498x432x45x70', h: 498, b: 432, a: 770.1, iy: 298000, iz: 94400, weight: 605, tw: 45, tf: 70, r: 22 },
  { family: 'JISH', name: 'H-500x200x10x16', h: 500, b: 200, a: 112.3, iy: 46800, iz: 2140, weight: 88.2, tw: 10, tf: 16, r: 13 },
  { family: 'JISH', name: 'H-582x300x12x17', h: 582, b: 300, a: 169.2, iy: 98900, iz: 7660, weight: 133, tw: 12, tf: 17, r: 13 },
  { family: 'JISH', name: 'H-588x300x12x20', h: 588, b: 300, a: 187.2, iy: 114000, iz: 9010, weight: 147, tw: 12, tf: 20, r: 13 },
  { family: 'JISH', name: 'H-594x302x14x23', h: 594, b: 302, a: 217.1, iy: 134000, iz: 10600, weight: 170, tw: 14, tf: 23, r: 13 },
  { family: 'JISH', name: 'H-596x199x10x15', h: 596, b: 199, a: 117.8, iy: 66600, iz: 1980, weight: 92.5, tw: 10, tf: 15, r: 13 },
  { family: 'JISH', name: 'H-600x200x11x17', h: 600, b: 200, a: 131.7, iy: 75600, iz: 2270, weight: 103, tw: 11, tf: 17, r: 13 },
  { family: 'JISH', name: 'H-692x300x13x20', h: 692, b: 300, a: 207.5, iy: 168000, iz: 9020, weight: 163, tw: 13, tf: 20, r: 18 },
  { family: 'JISH', name: 'H-700x300x13x24', h: 700, b: 300, a: 231.5, iy: 197000, iz: 10800, weight: 182, tw: 13, tf: 24, r: 18 },
  { family: 'JISH', name: 'H-792x300x14x22', h: 792, b: 300, a: 239.5, iy: 248000, iz: 9920, weight: 188, tw: 14, tf: 22, r: 18 },
  { family: 'JISH', name: 'H-800x300x14x26', h: 800, b: 300, a: 263.5, iy: 286000, iz: 11700, weight: 207, tw: 14, tf: 26, r: 18 },
  { family: 'JISH', name: 'H-890x299x15x23', h: 890, b: 299, a: 266.9, iy: 339000, iz: 10300, weight: 210, tw: 15, tf: 23, r: 18 },
  { family: 'JISH', name: 'H-900x300x16x28', h: 900, b: 300, a: 305.8, iy: 404000, iz: 12600, weight: 240, tw: 16, tf: 28, r: 18 },
  { family: 'JISH', name: 'H-912x302x18x34', h: 912, b: 302, a: 360.1, iy: 491000, iz: 15700, weight: 283, tw: 18, tf: 34, r: 18 },
  { family: 'JISH', name: 'H-918x303x19x37', h: 918, b: 303, a: 387.4, iy: 535000, iz: 17200, weight: 304, tw: 19, tf: 37, r: 18 },
];

export const JIS_I: SteelProfile[] = [
  { family: 'JISI', name: 'I-100x75x5x8', h: 100, b: 75, a: 16.43, iy: 281, iz: 47.3, weight: 12.9, tw: 5, tf: 8, r: 7, r2: 3.5, slope: 0.1405 },
  { family: 'JISI', name: 'I-125x75x5.5x9.5', h: 125, b: 75, a: 20.45, iy: 538, iz: 57.5, weight: 16.1, tw: 5.5, tf: 9.5, r: 9, r2: 4.5, slope: 0.1405 },
  { family: 'JISI', name: 'I-150x75x5.5x9.5', h: 150, b: 75, a: 21.83, iy: 819, iz: 57.5, weight: 17.1, tw: 5.5, tf: 9.5, r: 9, r2: 4.5, slope: 0.1405 },
  { family: 'JISI', name: 'I-150x125x8.5x14', h: 150, b: 125, a: 46.15, iy: 1760, iz: 385, weight: 36.2, tw: 8.5, tf: 14, r: 13, r2: 6.5, slope: 0.1405 },
  { family: 'JISI', name: 'I-180x100x6x10', h: 180, b: 100, a: 30.06, iy: 1670, iz: 138, weight: 23.6, tw: 6, tf: 10, r: 10, r2: 5, slope: 0.1405 },
  { family: 'JISI', name: 'I-200x100x7x10', h: 200, b: 100, a: 33.06, iy: 2170, iz: 138, weight: 26, tw: 7, tf: 10, r: 10, r2: 5, slope: 0.1405 },
  { family: 'JISI', name: 'I-200x150x9x16', h: 200, b: 150, a: 64.16, iy: 4460, iz: 753, weight: 50.4, tw: 9, tf: 16, r: 15, r2: 7.5, slope: 0.1405 },
  { family: 'JISI', name: 'I-250x125x7.5x12.5', h: 250, b: 125, a: 48.79, iy: 5180, iz: 337, weight: 38.3, tw: 7.5, tf: 12.5, r: 12, r2: 6, slope: 0.1405 },
  { family: 'JISI', name: 'I-250x125x10x19', h: 250, b: 125, a: 70.73, iy: 7310, iz: 538, weight: 55.5, tw: 10, tf: 19, r: 21, r2: 10.5, slope: 0.1405 },
  { family: 'JISI', name: 'I-300x150x8x13', h: 300, b: 150, a: 61.58, iy: 9480, iz: 588, weight: 48.3, tw: 8, tf: 13, r: 12, r2: 6, slope: 0.1405 },
  { family: 'JISI', name: 'I-300x150x10x18.5', h: 300, b: 150, a: 83.47, iy: 12700, iz: 886, weight: 65.5, tw: 10, tf: 18.5, r: 19, r2: 9.5, slope: 0.1405 },
  { family: 'JISI', name: 'I-300x150x11.5x22', h: 300, b: 150, a: 97.88, iy: 14700, iz: 1080, weight: 76.8, tw: 11.5, tf: 22, r: 23, r2: 11.5, slope: 0.1405 },
  { family: 'JISI', name: 'I-350x150x9x15', h: 350, b: 150, a: 74.58, iy: 15200, iz: 702, weight: 58.5, tw: 9, tf: 15, r: 13, r2: 6.5, slope: 0.1405 },
  { family: 'JISI', name: 'I-350x150x12x24', h: 350, b: 150, a: 111.1, iy: 22400, iz: 1180, weight: 87.2, tw: 12, tf: 24, r: 25, r2: 12.5, slope: 0.1405 },
];

export const JIS_C: SteelProfile[] = [
  { family: 'JISC', name: '[-100x50x5x7.5', h: 100, b: 50, a: 11.92, iy: 188, iz: 26, weight: 9.36, tw: 5, tf: 7.5, r: 8, r2: 4, slope: 0.0875 },
  { family: 'JISC', name: '[-125x65x6x8', h: 125, b: 65, a: 17.11, iy: 424, iz: 61.8, weight: 13.4, tw: 6, tf: 8, r: 8, r2: 4, slope: 0.0875 },
  { family: 'JISC', name: '[-150x75x6.5x10', h: 150, b: 75, a: 23.71, iy: 861, iz: 117, weight: 18.6, tw: 6.5, tf: 10, r: 10, r2: 5, slope: 0.0875 },
  { family: 'JISC', name: '[-150x75x9x12.5', h: 150, b: 75, a: 30.59, iy: 1050, iz: 147, weight: 24, tw: 9, tf: 12.5, r: 15, r2: 7.5, slope: 0.0875 },
  { family: 'JISC', name: '[-180x75x7x10.5', h: 180, b: 75, a: 27.2, iy: 1380, iz: 131, weight: 21.4, tw: 7, tf: 10.5, r: 11, r2: 5.5, slope: 0.0875 },
  { family: 'JISC', name: '[-200x80x7.5x11', h: 200, b: 80, a: 31.33, iy: 1950, iz: 168, weight: 24.6, tw: 7.5, tf: 11, r: 12, r2: 6, slope: 0.0875 },
  { family: 'JISC', name: '[-200x90x8x13.5', h: 200, b: 90, a: 38.65, iy: 2490, iz: 277, weight: 30.3, tw: 8, tf: 13.5, r: 14, r2: 7, slope: 0.0875 },
  { family: 'JISC', name: '[-250x90x9x13', h: 250, b: 90, a: 44.07, iy: 4180, iz: 294, weight: 34.6, tw: 9, tf: 13, r: 14, r2: 7, slope: 0.0875 },
  { family: 'JISC', name: '[-250x90x11x14.5', h: 250, b: 90, a: 51.17, iy: 4680, iz: 329, weight: 40.2, tw: 11, tf: 14.5, r: 17, r2: 8.5, slope: 0.0875 },
  { family: 'JISC', name: '[-300x90x9x13', h: 300, b: 90, a: 48.57, iy: 6440, iz: 309, weight: 38.1, tw: 9, tf: 13, r: 14, r2: 7, slope: 0.0875 },
  { family: 'JISC', name: '[-300x90x10x15.5', h: 300, b: 90, a: 55.74, iy: 7410, iz: 360, weight: 43.8, tw: 10, tf: 15.5, r: 19, r2: 9.5, slope: 0.0875 },
  { family: 'JISC', name: '[-300x90x12x16', h: 300, b: 90, a: 61.9, iy: 7870, iz: 379, weight: 48.6, tw: 12, tf: 16, r: 19, r2: 9.5, slope: 0.0875 },
  { family: 'JISC', name: '[-380x100x10.5x16', h: 380, b: 100, a: 69.39, iy: 14500, iz: 535, weight: 54.5, tw: 10.5, tf: 16, r: 18, r2: 9, slope: 0.0875 },
  { family: 'JISC', name: '[-380x100x13x16.5', h: 380, b: 100, a: 78.96, iy: 15600, iz: 565, weight: 62, tw: 13, tf: 16.5, r: 18, r2: 9, slope: 0.0875 },
  { family: 'JISC', name: '[-380x100x13x20', h: 380, b: 100, a: 85.71, iy: 17600, iz: 655, weight: 67.3, tw: 13, tf: 20, r: 24, r2: 12, slope: 0.0875 },
];
