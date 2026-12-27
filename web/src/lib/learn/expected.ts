/**
 * What the workbook prints as the app's result, as the app shows it: kN, m, mm, kN·m, Hz.
 * `__tests__/learn-results.test.ts` solves each plane and space model and compares it with these
 * and with a hand formula; `e2e/learn.spec.ts` reads the PRO ones on screen.
 */
export const EXPECTED = {
  simpleBeam: { r1: 43.3333, r3: 36.6667, mLoad: 66.6667, uzLoad: 11.1275 },
  continuousBeam: { mDead: 45, mLive: 67.5, mCombined: 162, vCombined: 135 },
  truss: { r: 30, bottom: 30, top: 40, endDiagonal: 42.4264, innerDiagonal: 14.1421, hanger: 20 },
  portal: { rx1: 2.5775, rz1: 39.6734, my1: 7.3703, rx4: 22.5775, rz4: 50.3266, my4: 40.67, b2: 1.006, lambda: 172 },
  settlement: { rEnd: 2.7182, rMiddle: 5.4364, m: 16.3093, n: 496.7875 },
  influence: { ordinate: 2.5, tandem: 485 },
  spaceFrame: { fz: 10, torsion: 20, my: 30, uz: 116.5057 },
  vibration: { f1: 25.98, period: 0.038 },
  shed: { vertical: 441.193, rafter: '3.93', rafterFixed: '0.97', column: '0.98' },
  building: { vertical: 1390.12, corner: 167.8, middle: 359.5, beam: '0.94' },
} as const;
