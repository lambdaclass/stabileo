/**
 * A column base plate on concrete — CIRSOC 301-2018 §J.8 and §J.9, with the plate and the anchors
 * worked the usual way (the plate cantilevers from the column's footprint; under a large moment
 * the anchors on the far side take the tension).
 *
 *   Bearing (J.8): φc = 0,60, Pp = 0,85·f'c·A1·√(A2/A1) ≤ 1,7·f'c·A1; the stress limit
 *   fp = φc·0,85·f'c·√(A2/A1), ≤ φc·1,7·f'c.
 *   Plate, compression only: l = max(m, n, λn') with m = (N − 0,95d)/2, n = (B − 0,8bf)/2,
 *   λn' = √(d·bf)/4 (λ = 1); t ≥ l·√(2Pu/(0,9·Fy·B·N)).
 *   With a moment, l is measured on the part pressed: e = M/P against ecrit = N/2 − P/(2·qmax); beyond it the anchors at f from the
 *   centre take T = qmax·Y − P, Y = (f + N/2) − √((f + N/2)² − 2P(e + f)/qmax); the plate is
 *   checked on the bearing side for fp and on the anchor side for T over x = f − d/2 + tf/2,
 *   longer for an anchor beyond the tips of the flanges, each on its share of B.
 *   Lifted (P < 0) with 1000·M ≤ |P|·f, no part of the plate bears: each line of anchors takes
 *   |P|/2 ± 1000·M/(2f). Beyond that it bears on one edge, with the same Y and T. The plate
 *   bends over x for the line pulled most.
 *   With a moment about the weak axis too, the pressure keeps to the part beyond a slanted line and the
 *   anchors share the pull by their distance from it (`base-equilibrium.ts`): a criterion of ours that
 *   is the one above when that moment is nil.
 *   Anchors (J.9 → Tabla J.3.2, threaded parts): φ = 0,75, Fnt = 0,75·Fu, Fnv = 0,40·Fu; those
 *   pulled and sheared at once, J.3.7: F'nt = 1,3·Fnt − (Fnt/(φ·Fnv))·fv ≤ Fnt.
 *   Anchors in the concrete (CIRSOC 201 Cap. 17, `anchor-concrete.ts`): the steel, the breakout, the
 *   pullout of the head, the side face, and under shear the breakout and the pryout. The breakout
 *   is that of the anchors pulled, with its eccentricity (17.6.2.3), and of each line alone. Tension and shear together
 *   (17.8): where each passes 0,2 of what governs it, in the steel or in the concrete, their ratios add
 *   up to 1,2 at most.
 *
 * N along the column depth, B along its flanges; mm, MPa, kN, kN·m.
 */
import { breakoutOf, breakoutShear, pryout, pullout, sideFace, steelShear, steelTension, type AnchorGroup } from './anchor-concrete';
import { anchorPoints, plateForces, reachPast } from './base-equilibrium';

export interface BasePlateInput {
  column: { d: number; bf: number; tf: number };
  plate: { N: number; B: number; t: number; Fy: number };
  concrete: { fc: number; /** Area of the support under the plate, mm²; absent, the plate's own (J.8: √(A2/A1) = 1 unless a larger support is described). */ A2?: number };
  anchors: { count: number; diameter: number; Fu: number; /** Distance of the anchor line from the plate edge, mm. */ edge: number; hef?: number; spacing?: number; Fy?: number; /** Side of the square plate under the nut of each anchor, mm; absent, the nut alone. */ headPlate?: number; /** From the outer anchors to the edge of the concrete, mm; absent, far from it. */ concreteEdge?: number };
  /** Compression; negative, the base is lifted. */
  Pu: number; Mu?: number; /** About the column's weak axis, kN·m. */ Mw?: number; Vu?: number;
}

export interface BasePlateCheck { key: string; demand: number; capacity: number; ratio: number; unit: string }

const area = (d: number) => (Math.PI * d * d) / 4;

export function checkBasePlate(i: BasePlateInput): { checks: BasePlateCheck[]; anchorTensionKN: number; bearingLengthMm: number } {
  const { N, B, t, Fy } = i.plate, { d, bf, tf } = i.column, fc = i.concrete.fc;
  const A1 = N * B, root = Math.min(2, Math.sqrt(Math.max(i.concrete.A2 ?? A1, A1) / A1));
  const fpMax = 0.6 * 0.85 * fc * root;                 // MPa
  const M = Math.abs(i.Mu ?? 0), Mw = Math.abs(i.Mw ?? 0), f = N / 2 - i.anchors.edge, nt = Math.max(1, i.anchors.count / 2), width = i.anchors.spacing ?? B - 2 * i.anchors.edge;
  const checks: BasePlateCheck[] = [];
  const row = (key: string, demand: number, capacity: number, unit: string) => checks.push({ key, demand, capacity, ratio: capacity > 0 ? demand / capacity : Infinity, unit });
  const at = anchorPoints(i.anchors.count, f, width), held = plateForces(N, B, at, fpMax, i.Pu, M * 1000, Mw * 1000);
  if (!held) { row('J.8', Infinity, fpMax, 'MPa'); return { checks, anchorTensionKN: Infinity, bearingLengthMm: NaN }; }
  const most = Math.max(...held.pulls), pulled = at.map((p, k) => ({ p, t: held.pulls[k]! })).filter((a) => a.t > 1e-9 * most);
  const reach = Math.max(reachPast(held.region, 0, 0.475 * d, B), reachPast(held.region, 1, 0.4 * bf, N), !M && !Mw ? Math.sqrt(d * bf) / 4 : 0);
  const arm = (y: number) => Math.hypot(Math.max(0, f - d / 2 + tf / 2), Math.max(0, Math.abs(y) - bf / 2));
  if (held.area) row('J.8', held.pressure, fpMax, 'MPa');
  row('placa', Math.max(reach * Math.sqrt((2 * held.pressure) / (0.9 * Fy)), ...pulled.map((a) => 2.11 * Math.sqrt((a.t * 1000 * nt * arm(a.p[1])) / (B * Fy)))), t, 'mm');
  const Ab = area(i.anchors.diameter);
  const phiRnt = 0.75 * 0.75 * i.anchors.Fu * Ab / 1000, phiRnv = 0.75 * 0.4 * i.anchors.Fu * Ab / 1000;
  const V = Math.abs(i.Vu ?? 0), ratio = (...keys: string[]) => Math.max(0, ...checks.filter((c) => keys.includes(c.key)).map((c) => c.ratio));
  if (most > 0) row('J.9 tracción', most, phiRnt * Math.max(0, Math.min(1, 1.3 - V / i.anchors.count / phiRnv)), 'kN');
  if (V) row('J.9 corte', V / i.anchors.count, phiRnv, 'kN');
  const g: AnchorGroup = { fc, perLine: nt, width, gap: 2 * f, diameter: i.anchors.diameter, Fu: i.anchors.Fu, Fy: i.anchors.Fy, hef: i.anchors.hef ?? 300, headPlate: i.anchors.headPlate, edge: i.anchors.concreteEdge };
  if (most > 0) {
    row('201 §17.6.1', most, steelTension(g), 'kN');
    const lines = [-1, 1].map((side) => pulled.filter((a) => a.p[0] * side > 0)).filter((l) => l.length && l.length < pulled.length);
    const groups = [pulled, ...lines].map((l) => ({ T: l.reduce((s, a) => s + a.t, 0), holds: breakoutOf(g, l.map((a) => a.p), l.map((a) => a.t)) }));
    const worst = groups.reduce((a, b) => (b.T / b.holds > a.T / a.holds ? b : a));
    row('201 §17.6.2', worst.T, worst.holds, 'kN');
    row('201 §17.6.3', most, pullout(g), 'kN');
    const side = sideFace(g);
    if (side !== null) row('201 §17.6.4', most, side, 'kN');
  }
  if (V) {
    row('201 §17.7.1', V / i.anchors.count, steelShear(g), 'kN');
    const edge = breakoutShear(g);
    if (edge !== null) row('201 §17.7.2', V, edge, 'kN');
    row('201 §17.7.3', V, pryout(g), 'kN');
  }
  const rN = Math.max(most / phiRnt, ratio('201 §17.6.1', '201 §17.6.2', '201 §17.6.3', '201 §17.6.4')), rV = ratio('J.9 corte', '201 §17.7.1', '201 §17.7.2', '201 §17.7.3');
  if (rN > 0.2 && rV > 0.2) row('201 §17.8.3', rN + rV, 1.2, '');
  return { checks, anchorTensionKN: most * nt, bearingLengthMm: held.area / B };
}
