import { barArea, faceLayout, groupsArea } from '../bars';
import { SECTION_NAMES, shearDepth, type BeamContext, type BeamDemand, type SectionName } from '../beam-row';
import { barsAt, mrOf, sectionOf } from '../nbr6118/beam-flexure';
import type { SkinNeed } from '../side-bars';
import { ratioOf, type BarGroup, type BeamAdopted } from '../types';
import type { TcvnMat } from './basis';
import { shearState, vrOf, type ShearState } from './shear';
import { crackingTorque, NEGLECTED, sideSteel, torsionCheck, type TorsionCheck } from './torsion';

/** The shear and the torque of a combination, or of the envelope, with the shear's own check. */
export interface ActionCase { combo: string; sh: ShearState; td: number; design: boolean; moments: Record<SectionName, { m: number; n: number }[]> }

const longest = (groups: readonly BarGroup[]) => Math.max(0, ...groups.filter((g) => g.count > 0).map((g) => g.dia));

/** The torque a sheet designs: none under the neglected share of the cracking one, nor where the user takes it as compatibility torsion. */
export const designsTorque = (d: Pick<BeamDemand, 'b' | 'h'>, c: Pick<BeamContext, 'torsion'>, t: TcvnMat, td: number): boolean =>
  c.torsion !== 'compatibility' && Math.abs(td) > NEGLECTED * crackingTorque(t, d.b, d.h) + 1e-9;

export function actionCases(d: BeamDemand, c: BeamContext, t: TcvnMat, a: BeamAdopted, hogging: boolean): ActionCase[] {
  const depth = shearDepth(d, c, a, hogging);
  const one = (combo: string, v: number, n: number, td: number, moments: ActionCase['moments']): ActionCase =>
    ({ combo, sh: shearState(t, d.b, d.h, depth, Math.abs(v), n), td: Math.abs(td), design: designsTorque(d, c, t, td), moments });
  const combos = d.combos.map((k) => one(k.combo, k.v, k.nV, k.t, { start: [{ m: k.mStart, n: k.nStart }], span: [{ m: k.mSpan, n: k.nSpan }], end: [{ m: k.mEnd, n: k.nEnd }] }));
  const covered = combos.length > 0 && d.tu.value <= Math.max(...combos.map((k) => k.td)) + 1e-6;
  const at = (s: SectionName) => { const e = sectionOf(d, s); return [{ m: e.pos.value, n: e.nPos }, { m: -e.neg.value, n: e.nNeg }]; };
  return [one(d.vu.source?.combo ?? '', d.vu.value, d.nAtV, covered ? 0 : d.tu.value, { start: at('start'), span: at('span'), end: at('end') }), ...combos];
}

/** The worst of a case's three sections (8.1.4), each with its own bars and moment under the case's greatest shear and torque. */
export function torsionOf(d: BeamDemand, c: BeamContext, t: TcvnMat, a: BeamAdopted, k: ActionCase): TorsionCheck | null {
  if (!k.design) return null;
  const sd = a.stirrups.dia;
  let worst: TorsionCheck | null = null;
  for (const s of SECTION_NAMES) {
    const bars = barsAt(a, s);
    const use = (sag: boolean) => Math.max(0, ...k.moments[s].filter((x) => (sag ? x.m > 1e-6 : x.m < -1e-6)).map((x) => ratioOf(Math.abs(x.m), sag ? mrOf(d, c, t, bars.bottom, bars.top, sd, true, x.n) : mrOf(d, c, t, bars.top, bars.bottom, sd, false, x.n))));
    const r = torsionCheck(t, {
      b: d.b, h: d.h, d: k.sh.d, td: k.td, vd: k.sh.vd, phiN: k.sh.phiN, mPos: use(true), mNeg: use(false), stirrups: a.stirrups,
      faces: { bottom: groupsArea(bars.bottom) * 1e-4, top: groupsArea(bars.top) * 1e-4, side: sideSteel(a, bars) },
    });
    if (!worst || r.ratio > worst.ratio) worst = r;
  }
  return worst;
}

/** Side bars of a web over 70 cm deep (SP 63.13330 10.4.13): at most 40 cm apart, each 0.1 % of their spacing by half the web, 20 cm of it at most. */
export function sideBarsOf(d: Pick<BeamDemand, 'b' | 'h'>, c: Pick<BeamContext, 'cover' | 'stirrupDia'>): SkinNeed | null {
  if (d.h <= 0.7 + 1e-9) return null;
  const zone = d.h - 2 * (c.cover + c.stirrupDia / 1000 + 0.01), gaps = Math.max(2, Math.ceil(zone / 0.4 - 1e-9));
  return { perSide: gaps - 1, dia: 10, area: 2 * (gaps - 1) * 0.001 * (zone / gaps) * Math.min(d.b / 2, 0.2) * 1e4 };
}

/** The stirrups that hold bars the strength needs in compression: 15·Ø and 500 mm, 10·Ø and 300 mm where a face has over 1.5 % (10.3.4). */
export function heldSpacing(d: BeamDemand, c: BeamContext, a: BeamAdopted, compressed: { top: boolean; bottom: boolean }): number {
  const one = (face: 'top' | 'bottom') => Math.min(...SECTION_NAMES.map((s) => {
    const bars = barsAt(a, s)[face].filter((g) => g.count > 0);
    if (!bars.length) return Infinity;
    const thin = Math.min(...bars.map((g) => g.dia)) / 1000;
    const dense = groupsArea(bars) * 1e-4 > 0.015 * d.b * (d.h - faceLayout(bars, d.b, c.cover, a.stirrups.dia).centroidFromFace);
    return dense ? Math.min(10 * thin, 0.3) : Math.min(15 * thin, 0.5);
  }));
  return Math.min(compressed.top ? one('top') : Infinity, compressed.bottom ? one('bottom') : Infinity);
}

export const shearRatio = (t: TcvnMat, b: number, k: ActionCase, a: BeamAdopted): number => ratioOf(k.sh.vd, vrOf(t, b, k.sh, a.stirrups));

export const legArea = (a: BeamAdopted): number => (a.stirrups.spacing > 0 ? barArea(a.stirrups.dia) / a.stirrups.spacing : 0);

/** 10.3.2: clear between a beam's top bars, m; the sheets lay both faces out with it. */
export const TOP_CLEAR = 0.03;

/** 10.3.2: clear spacing of 25 mm for the bottom bars and 30 mm for the top ones, and the thickest bar's diameter. */
export function clearFits(groups: readonly BarGroup[], b: number, cover: number, sd: number, top: boolean): boolean {
  const l = faceLayout(groups, b, cover, sd);
  const least = Math.max(top ? TOP_CLEAR : 0.025, longest(groups) / 1000);
  return l.fits && (groups.reduce((n, g) => n + g.count, 0) < 2 || l.clear.every((x) => x >= least - 1e-6));
}
