import type { EngineMessage } from '../../../../codes/message';
import type { SteelDesignParams } from '../../argentina/cirsoc301';
import { angleGeometry, doubleAngle, legLimit, legLoss } from './angle';
import { GAMMA_A1, chiOf, effectiveWidth, kcOf, line, note, round, type EdgeKind, type NbrSection, type Steps } from './section';

export interface CompressionStrength { Nrd: number; Ne: number; chi: number; lambda0: number; Aef: number; Ag: number; slenderness: number; clause: string }
export type Refusal = { refused: EngineMessage; clause: string };

const PI2 = Math.PI ** 2;
const RECOMMENDED = 200;

/** The lower root of flexural-torsional buckling about an axis of symmetry (5.3.5.2-b). */
export function flexuralTorsional(Ney: number, Nez: number, H: number): number {
  const s = Ney + Nez;
  return s / (2 * H) * (1 - Math.sqrt(Math.max(0, 1 - 4 * Ney * Nez * H / (s * s))));
}

/** The lowest root of the cubic of 5.3.5.3. */
export function asymmetricBuckling(Nex: number, Ney: number, Nez: number, x2: number, y2: number): number {
  const f = (n: number) => (n - Nex) * (n - Ney) * (n - Nez) - n * n * (n - Ney) * x2 - n * n * (n - Nex) * y2;
  let lo = 0, hi = Math.min(Nex, Ney, Nez);
  for (let i = 0; i < 200 && hi - lo > 1e-12 * hi; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0) lo = mid; else hi = mid;
  }
  return lo;
}

interface PlateElement { name: 'flange' | 'web' | 'stem' | 'wall'; b: number; t: number; lim: number; kind: EdgeKind; count: number }

/** The plates of Table 4 a section is made of. */
export function plateElements(s: NbrSection): PlateElement[] {
  const r = Math.sqrt(s.E / s.fy);
  const flangeLim = s.welded ? 0.64 * Math.sqrt(s.E * kcOf(s) / s.fy) : 0.56 * r;
  switch (s.family) {
    case 'I': return [{ name: 'flange', b: s.bf / 2, t: s.tf, lim: flangeLim, kind: 'AL', count: 4 }, { name: 'web', b: s.h, t: s.tw, lim: 1.49 * r, kind: 'AA', count: 1 }];
    case 'U': return [{ name: 'flange', b: s.bf, t: s.tf, lim: flangeLim, kind: 'AL', count: 2 }, { name: 'web', b: s.h, t: s.tw, lim: 1.49 * r, kind: 'AA', count: 1 }];
    case 'T': return [{ name: 'flange', b: s.bf / 2, t: s.tf, lim: flangeLim, kind: 'AL', count: 2 }, { name: 'stem', b: s.d, t: s.tw, lim: 0.75 * r, kind: 'AL', count: 1 }];
    case 'RHS': return [s.bf, s.d].map((b) => ({ name: 'wall', b: Math.max(0, b - 4 * s.tf), t: s.tf, lim: 1.4 * r, kind: 'tube', count: 2 }));
    case 'box': return [{ name: 'flange', b: s.bf - 2 * s.tw, t: s.tf, lim: 1.49 * r, kind: 'AA', count: 2 }, { name: 'web', b: s.h, t: s.tw, lim: 1.49 * r, kind: 'AA', count: 2 }];
    case 'CHS': case 'rod': case 'solid': return [];
  }
}

function strength(Ag: number, fy: number, Ne: number, slenderness: number, clause: string, loss: (chi: number, steps: Steps) => number, steps: Steps): CompressionStrength {
  const lambda0 = Math.sqrt(Ag * fy / Ne), chi = chiOf(lambda0);
  steps.push(line('λ0', '√(Ag·fy/Ne)', lambda0), line('χ', lambda0 <= 1.5 ? '0.658^(λ0²)' : '0.877/λ0²', chi));
  const Aef = Ag - loss(chi, steps);
  const Nrd = chi * Aef * fy / GAMMA_A1 / 1e3;
  steps.push(line('Nc,Rd', `χ·Aef·fy/γa1 = ${round(chi)}·${round(Aef, 0)}·${fy}/1.10`, Nrd, 'kN', 1));
  steps.push(note('c.slenderness', { value: round(slenderness, 1), limit: RECOMMENDED }));
  return { Nrd, Ne: Ne / 1e3, chi, lambda0, Aef, Ag, slenderness, clause };
}

function plateLoss(s: NbrSection): (chi: number, steps: Steps) => number {
  return (chi, steps) => {
    if (s.family === 'CHS') {
      const dt = s.d / s.tw, k = dt <= 0.11 * s.E / s.fy ? 1 : 0.038 * s.E / (dt * s.fy) + 2 / 3;
      steps.push(line('Aef/Ag', dt <= 0.11 * s.E / s.fy ? `D/t = ${round(dt, 1)} ≤ 0.11·E/fy` : '0.038·E/(fy·D/t) + 2/3', k));
      return s.A * (1 - k);
    }
    let lost = 0;
    for (const e of plateElements(s)) {
      const bef = effectiveWidth(e.b, e.t, e.lim, e.kind, chi);
      if (bef >= e.b) continue;
      lost += e.count * (e.b - bef) * e.t;
      steps.push(note(`c.${e.name}`, { bt: round(e.b / e.t, 1), lim: round(e.lim / Math.sqrt(chi), 1), b: round(e.b, 1), bef: round(bef, 1) }));
    }
    if (lost === 0) steps.push(note('c.full'));
    return lost;
  };
}

export function compressionStrength(p: SteelDesignParams, s: NbrSection, steps: Steps): CompressionStrength | Refusal {
  const clause = '5.3.2';
  if (s.family === 'CHS' && s.d / s.tw > 0.45 * s.E / s.fy) return { refused: note('refuse.tubeWall', { dt: round(s.d / s.tw, 1), lim: round(0.45 * s.E / s.fy, 1) }), clause: '5.3.4.3' };
  const Lx = (p.Kx ?? 1) * p.L * 1e3, Ly = (p.Ky ?? 1) * p.L * 1e3, Lz = (p.Kz ?? 1) * (p.Lz ?? p.L) * 1e3;
  if (!(Lx > 0 && Ly > 0 && Lz > 0)) return { refused: note('refuse.length'), clause };
  const Nex = PI2 * s.E * s.Ix / Lx ** 2, Ney = PI2 * s.E * s.Iy / Ly ** 2;
  const r02 = (s.Ix + s.Iy) / s.A + s.offset ** 2;
  const Nez = (PI2 * s.E * s.Cw / Lz ** 2 + s.G * s.J) / r02, H = 1 - s.offset ** 2 / r02;
  steps.push(line('Nex', `π²·E·Ix/Lx², Lx = ${round(Lx / 1e3, 2)} m`, Nex / 1e3, 'kN', 1), line('Ney', `π²·E·Iy/Ly², Ly = ${round(Ly / 1e3, 2)} m`, Ney / 1e3, 'kN', 1));
  const slenderness = Math.max(Lx / Math.sqrt(s.Ix / s.A), Ly / Math.sqrt(s.Iy / s.A));
  let Ne = Math.min(Nex, Ney), at = '5.3.5.1';
  const closed = s.family === 'RHS' || s.family === 'CHS' || s.family === 'box' || s.family === 'rod';
  if (!closed) {
    steps.push(line('Nez', `[π²·E·Cw/Lz² + G·J]/r0², Lz = ${round(Lz / 1e3, 2)} m`, Nez / 1e3, 'kN', 1));
    if (s.family === 'U' || s.family === 'T') {
      at = '5.3.5.2';
      const channel = s.family === 'U', combined = flexuralTorsional(channel ? Nex : Ney, Nez, H);
      steps.push(line(channel ? 'Nexz' : 'Neyz', `H = 1 − (${channel ? 'x0' : 'y0'}/r0)² = ${round(H)}`, combined / 1e3, 'kN', 1));
      Ne = Math.min(channel ? Ney : Nex, combined);
    } else Ne = Math.min(Ne, Nez);
  }
  steps.push(line('Ne', at, Ne / 1e3, 'kN', 1));
  return strength(s.A, s.fy, Ne, slenderness, clause, plateLoss(s), steps);
}

/** Lx1,eq/rx1 of 5.3.5.4.2 (planar trusses) or 5.3.5.4.3 (space trusses). */
export function equivalentSlenderness(lr: number, space: boolean): number {
  if (space) return lr <= 75 ? 60 + 0.8 * lr : 45 + lr;
  return lr <= 80 ? 72 + 0.75 * lr : 32 + 1.25 * lr;
}

export function angleCompression(p: SteelDesignParams, steps: Steps): CompressionStrength | Refusal {
  const g = p.angle && angleGeometry(p.angle);
  if (!g) return { refused: note('refuse.angleData'), clause: '5.3.2' };
  const cond = p.angle!.endCondition, E = p.E, fy = p.Fy, L = p.L * 1e3;
  if (!cond) return { refused: note('refuse.angleEnds'), clause: '5.3.5.4' };
  const loss = (chi: number, st: Steps) => {
    const lost = legLoss(g, fy, E, chi) * g.strengthArea / g.A;
    st.push(lost > 0 ? note('c.legs', { bt: round(g.bl / g.t, 1), lim: round(legLimit(fy, E) / Math.sqrt(chi), 1), lost: round(lost, 0) }) : note('c.full'));
    return lost;
  };
  if (cond === 'concentric') {
    const k = Math.max(p.Kx ?? 1, p.Ky ?? 1) * L, G = p.G ?? 77000;
    const r02 = (g.Iw + g.Iz) / g.A + g.shearCentre[0] ** 2 + g.shearCentre[1] ** 2;
    const Nw = PI2 * E * g.Iw / k ** 2, Nz = PI2 * E * g.Iz / k ** 2, Nt = G * g.J / r02;
    const equal = g.bl - g.bs <= 1e-9 * g.bl;
    const Ne = equal ? Math.min(Nz, flexuralTorsional(Nw, Nt, 1 - (g.shearCentre[0] ** 2 + g.shearCentre[1] ** 2) / r02))
      : asymmetricBuckling(Nw, Nz, Nt, g.shearCentre[0] ** 2 / r02, g.shearCentre[1] ** 2 / r02);
    steps.push(line('Ne', equal ? '5.3.5.2' : '5.3.5.3', Ne / 1e3, 'kN', 1));
    return strength(g.strengthArea, fy, Ne * g.strengthArea / g.A, k / Math.sqrt(g.Iz / g.A), '5.3.2', loss, steps);
  }
  const m = /^e5([ab])(Long|Short)$/.exec(cond);
  if (!m) return { refused: note('refuse.angleEnds'), clause: '5.3.5.4' };
  const space = m[1] === 'b', long = m[2] === 'Long', ratio = g.bl / g.bs, wall = 0.71 * Math.sqrt(E / fy);
  const clause = space ? '5.3.5.4.3' : '5.3.5.4.2';
  if (ratio > 1.7) return { refused: note('refuse.angleRatio', { ratio: round(ratio, 2) }), clause: '5.3.5.4.1' };
  if (g.bl / g.t > wall) return { refused: note('refuse.angleWall', { bt: round(g.bl / g.t, 1), lim: round(wall, 1) }), clause: '5.3.5.4.1' };
  const rx1 = Math.sqrt((long ? g.iParLong : g.iParShort) / g.A), lr = L / rx1;
  let eq = equivalentSlenderness(lr, space);
  if (!long && ratio > 1) eq = Math.max(eq + (space ? 6 : 4) * (ratio * ratio - 1), (space ? 0.82 : 0.95) * L / Math.sqrt(g.Iz / g.A));
  steps.push(line('Lx1,eq/rx1', `Lx1/rx1 = ${round(lr, 1)} (${clause})`, eq, '', 1));
  if (eq > 200) return { refused: note('refuse.angleSlender', { value: round(eq, 1) }), clause: '5.3.5.4.1' };
  return strength(g.strengthArea, fy, PI2 * E * g.strengthArea / eq ** 2, L / Math.sqrt(g.Iz / g.A), clause, loss, steps);
}

export function doubleAngleCompression(p: SteelDesignParams, steps: Steps): CompressionStrength | Refusal {
  const a = p.angle && doubleAngle(p.angle);
  if (!a) return { refused: note('refuse.angleData'), clause: '5.3.6' };
  const l = (p.angle!.connectorSpacing ?? 0) * 1e3, kind = p.angle!.connector;
  if (!(l > 0)) return { refused: note('refuse.connectorSpacing'), clause: '5.3.6.1' };
  if (kind !== 'snugBolts' && kind !== 'welded') return { refused: note('refuse.connectorKind'), clause: '5.3.6.3' };
  const E = p.E, fy = p.Fy, lx = (p.Kx ?? 1) * p.L * 1e3 / a.rx, lo = (p.Ky ?? 1) * p.L * 1e3 / a.ry, local = l / a.rmin;
  if (local > 0.75 * Math.max(lx, lo) * (1 + 1e-9)) return { refused: note('refuse.connectorFar', { value: round(local, 1), lim: round(0.75 * Math.max(lx, lo), 1) }), clause: '5.3.6.1' };
  const shear = kind === 'snugBolts' ? local : local <= 40 ? 0 : 0.5 * local;
  const ly = Math.hypot(lo, shear);
  steps.push(line('(L/r)m', kind === 'snugBolts' ? '√[(L/r)0² + (ℓ/rmin)²]' : local <= 40 ? '(L/r)0, ℓ/rmin ≤ 40' : '√[(L/r)0² + (0.50·ℓ/rmin)²]', ly, '', 1));
  const y0 = a.yc - a.g.t / 2, r02 = a.rx ** 2 + a.ry ** 2 + y0 ** 2;
  const Nex = PI2 * E * a.A / lx ** 2, Ney = PI2 * E * a.A / ly ** 2, Nez = (p.G ?? 77000) * a.J / r02;
  const combined = flexuralTorsional(Ney, Nez, 1 - y0 ** 2 / r02);
  steps.push(line('Nex', 'π²·E·Ix/Lx²', Nex / 1e3, 'kN', 1), line('Neyz', '5.3.5.2-b', combined / 1e3, 'kN', 1));
  const area = 2 * a.g.strengthArea;
  const loss = (chi: number, st: Steps) => {
    const lost = 2 * legLoss(a.g, fy, E, chi) * a.g.strengthArea / a.g.A;
    st.push(lost > 0 ? note('c.legs', { bt: round(a.g.bl / a.g.t, 1), lim: round(legLimit(fy, E) / Math.sqrt(chi), 1), lost: round(lost, 0) }) : note('c.full'));
    return lost;
  };
  return strength(area, fy, Math.min(Nex, combined) * area / a.A, Math.max(lx, ly), '5.3.6', loss, steps);
}
