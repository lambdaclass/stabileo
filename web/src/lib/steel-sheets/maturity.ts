/**
 * Whether a code's sheet may show a pass as verified (green): only once its checks reproduce
 * published worked examples for every chapter the sheet checks with. Until then a pass reads as
 * provisional and the member is never counted as verified.
 *
 * AISC 360-22 reproduces the AISC Design Examples v16.0 for chapters D, E, F (I-shapes, HSS, pipe,
 * tees, equal and unequal angles, bars), G and H (`engine/tests/aisc360_examples.rs`). CIRSOC
 * 301-2018 reproduces INTI-CIRSOC's examples for tension, compression and flexure with shear only,
 * none for chapter H nor for the hollow and open shapes; EN 1993-1-1 reproduces the JRC report's
 * columns, lateral-torsional buckling and beam-columns, none for tension rupture, tubes, class 4
 * sections, nor channels, tees and angles.
 */
import type { SteelSheetCode } from './codes';

const VALIDATED: Record<SteelSheetCode, boolean> = {
  'cirsoc301-2018': false,
  'aisc360-22': true,
  'en1993-1-1': false,
};

export const codeValidated = (code: SteelSheetCode): boolean => VALIDATED[code];
