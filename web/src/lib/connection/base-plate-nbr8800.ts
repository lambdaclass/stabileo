/**
 * A column base by ABNT NBR 8800:2024 6.7: contact pressure on the concrete (6.6.5), the plate, the
 * anchors in tension and the shear carried by friction under the plate, for the cases C1 to C3
 * (axial compression) and T1 to T3 (axial tension). `N` along the column depth, `B` along its
 * flanges; mm, MPa, kN, kN·m. Shear beyond the friction goes to the anchors through washers welded
 * to the plate (6.7.2.5). The anchors are ASTM A36 rods detailed by Tabela 18, which is what
 * excludes their pull-out from the concrete. With a moment about the weak axis too, which those cases
 * do not have, the forces are those of `base-equilibrium.ts`, and the plate and the anchors keep the
 * same expressions.
 */
import type { BasePlateCheck, BasePlateInput } from './base-plate';
import { anchorPoints, plateForces, reachPast } from './base-equilibrium';

const GA1 = 1.1, GA2 = 1.35, GC = 1.4, FRICTION = 0.45;

/** Tabela 18: anchor diameter, edge distance a1, spacing a2, washer thickness ta, anchorage h1 and least fck. */
export const NBR_ANCHORS: ReadonlyArray<{ d: number; a1: number; a2: number; ta: number; h1: number; fck: number }> = Object.freeze([
  { d: 19, a1: 40, a2: 80, ta: 6.3, h1: 450, fck: 20 }, { d: 22, a1: 45, a2: 90, ta: 6.3, h1: 465, fck: 20 },
  { d: 25, a1: 50, a2: 100, ta: 8, h1: 465, fck: 25 }, { d: 32, a1: 65, a2: 130, ta: 9.5, h1: 525, fck: 25 },
  { d: 38, a1: 80, a2: 160, ta: 9.5, h1: 610, fck: 25 }, { d: 44, a1: 90, a2: 180, ta: 12.5, h1: 700, fck: 25 },
  { d: 50, a1: 100, a2: 200, ta: 16, h1: 850, fck: 30 },
]);

export const nbrAnchorRow = (d: number) => NBR_ANCHORS.find((r) => r.d >= d) ?? NBR_ANCHORS[NBR_ANCHORS.length - 1]!;

export interface NbrBasePlate { checks: Array<BasePlateCheck & { id: 'bearing' | 'plate' | 'anchorTension' | 'friction' | 'anchorShear' }>; anchorTensionKN: number; bearingLengthMm: number; kase: 'C1' | 'C2' | 'C3' | 'T1' | 'T2' | 'T3' | 'two axes' }

/** 6.7.2.5: one anchor's shear through a washer welded to the plate, N, bent over the plate's depth beside its tension `Ft`. */
export function weldedWasherShear(anchor: { diameter: number; Fu: number }, tp: number, fy: number, Ft: number, sRd: number): number {
  const db = anchor.diameter, Fv = (0.45 * anchor.Fu * Math.PI * db * db) / 4 / GA2;
  const alpha = (1.45 * (tp + 0.5 * nbrAnchorRow(db).ta) * (anchor.Fu / GA2)) / (db * (fy / GA1)), k = 1 + alpha * alpha, pull = 0.533 * Ft;
  const inside = k * Fv * Fv - pull * pull;
  return inside <= 0 ? 0 : Math.min(Math.max(0, (Math.sqrt(inside) - alpha * pull) / k), 5 * db * db * sRd);
}

/** `Pu` is positive in compression and negative in tension. */
export function checkBasePlateNbr(i: BasePlateInput): NbrBasePlate {
  const { N: lx, B: ly, t, Fy } = i.plate, { d, bf } = i.column, fck = i.concrete.fc;
  const A1 = lx * ly, a1 = i.anchors.edge, a = lx / 2 - a1, nb = i.anchors.count;
  const sRd = Math.min(0.85 * Math.sqrt(Math.max(i.concrete.A2 ?? A1, A1) / A1), 1.7) * fck / GC;
  const tauRd = Math.min((0.2 * fck) / GC, 4);
  const P = i.Pu * 1000, M = Math.abs(i.Mu ?? 0) * 1e6, f = Fy / GA1;
  const m = (lx - 0.95 * d) / 2, n = (ly - 0.8 * bf) / 2, n0 = Math.sqrt(d * bf) / 4;
  const e = P === 0 ? Infinity : M / Math.abs(P);
  const checks: NbrBasePlate['checks'] = [];
  const row = (id: 'bearing' | 'plate' | 'anchorTension' | 'friction' | 'anchorShear', key: string, demand: number, capacity: number, unit: string) =>
    checks.push({ id, key, demand, capacity, ratio: capacity > 0 ? demand / capacity : demand > 0 ? Infinity : 0, unit });

  const pull = (Ft: number) => Math.sqrt((2 * nb * Ft * Math.max(0, m - a1)) / (ly * f));
  const reach = (lc: number, compressed: number) => {
    if (lc < m) return Math.max(Math.sqrt(Math.max(0, lc * (2 * m - lc))), n);
    const X = Math.min(1, ((4 * d * bf) / (d + bf) ** 2) * (compressed / (A1 * sRd)));
    return Math.max(m, n, Math.min(1, (2 * Math.sqrt(X)) / (1 + Math.sqrt(1 - X))) * n0);
  };

  let Ft = 0, lc = 0, sSd = 0, tReq: number, kase: NbrBasePlate['kase'];
  if (i.Mw) {
    kase = 'two axes';
    const held = plateForces(lx, ly, anchorPoints(nb, a, ly - 2 * a1), sRd, i.Pu, M / 1000, Math.abs(i.Mw) * 1000);
    if (!held) {
      row('bearing', '6.6.5', Infinity, sRd, 'MPa');
      return { checks, anchorTensionKN: Infinity, bearingLengthMm: NaN, kase };
    }
    sSd = held.pressure;
    lc = held.area / ly;
    Ft = Math.max(...held.pulls) * 1000;
    const pressed = Math.max(reachPast(held.region, 0, 0.475 * d, ly), reachPast(held.region, 1, 0.4 * bf, lx), held.area > A1 / 2 ? n0 : 0);
    tReq = Math.max(pressed * Math.sqrt((2 * sSd) / f), pull(Ft));
  } else if (P > 0 && e <= (lx - P / (sRd * ly)) / 2) {
    kase = M === 0 ? 'C1' : 'C2';
    lc = lx - 2 * e;
    sSd = P / (lc * ly);
    tReq = reach(lc, P) * Math.sqrt((2 * sSd) / f);
  } else if (P < 0 && e <= a) {
    kase = M === 0 ? 'T1' : 'T2';
    Ft = (-P + M / a) / nb;
    tReq = pull(Ft);
  } else {
    kase = P < 0 ? 'T3' : 'C3';
    const arm = lx / 2 + a, moment = P < 0 ? -P * (e - a) : M + P * a;
    const root = arm * arm - (2 * moment) / (sRd * ly);
    if (root < 0 || (P > 0 && P > sRd * A1)) {
      row('bearing', '6.6.5', Math.max(moment / (ly * arm * arm / 2), P / A1), sRd, 'MPa');
      return { checks, anchorTensionKN: Infinity, bearingLengthMm: NaN, kase };
    }
    lc = arm - Math.sqrt(root);
    sSd = sRd;
    Ft = Math.max(0, (2 * (sRd * lc * ly - P)) / nb);
    tReq = Math.max(reach(lc, Math.max(P, 0)) * Math.sqrt((2 * sRd) / f), pull(Ft));
  }
  if (lc > 0) row('bearing', '6.6.5', sSd, sRd, 'MPa');
  row('plate', '6.7.2.2', tReq, t, 'mm');
  if (Ft > 0) row('anchorTension', '6.7.2.2', Ft / 1000, (0.75 * Math.PI * i.anchors.diameter ** 2 * i.anchors.Fu) / 4 / GA2 / 1000, 'kN');
  if (i.Vu) {
    const V = Math.abs(i.Vu), friction = Math.min((FRICTION * sSd * lc * ly) / GA2, tauRd * A1) / 1000;
    if (V <= friction) row('friction', '6.7.2.2', V, friction, 'kN');
    else row('anchorShear', '6.7.2.5', V / nb, weldedWasherShear(i.anchors, t, Fy, Ft, sRd) / 1000, 'kN');
  }
  return { checks, anchorTensionKN: (Ft * nb) / 2000, bearingLengthMm: lc, kase };
}
