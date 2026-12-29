import shared from '../../../../../engine/tests/benchmarks/mander_1988.json';
import paperData from '../../../../../research/benchmarks/mander-1988/reference-results/paper-data.json';
import replayData from '../../../../../research/benchmarks/mander-1988/results/stabileo_results.json';

export const benchmark = shared;
export const paper = paperData;
export const replay = replayData;

const EQ = paper.equations;
export const STEEL = shared.steel;
export const EPS_SP = shared.spallingStrain;
export const POINTS = 40;

export type Shape = 'circular' | 'rectangular';
export type Transverse = 'spiral' | 'hoops';
export type Variant = 'confined' | 'unconfined';
export const SHAPES: Shape[] = ['circular', 'rectangular'];
export const VARIANTS: Variant[] = ['confined', 'unconfined'];
export const HOOP_DIAMETERS = [8, 10, 12];
export const RANGES = { spacing: [50, 200], fco: [20, 50], fyh: [280, 500], axialRatio: [0, 0.5] } as const;

export type Params = { shape: Shape; transverse: Transverse; spacing: number; hoopDiameter: number; fco: number; fyh: number; axialRatio: number };

type CircularInput = { shape: 'circular'; diameter: number; cover: number; bars: number; barDiameter: number; hoopDiameter: number; spacing: number; transverse: string; fco: number; fyh: number; axialRatio: number };
type RectangularInput = { shape: 'rectangular'; width: number; depth: number; cover: number; barsX: number; barsY: number; barDiameter: number; hoopDiameter: number; spacing: number; fco: number; fyh: number; axialRatio: number };
export type ColumnInput = CircularInput | RectangularInput;

const caseInput = (shape: Shape) => shared.cases[shape].input as ColumnInput;

export function defaults(shape: Shape = 'circular'): Params {
  const c = caseInput(shape);
  return { shape, transverse: c.shape === 'circular' && c.transverse === 'hoops' ? 'hoops' : 'spiral', spacing: c.spacing, hoopDiameter: c.hoopDiameter, fco: c.fco, fyh: c.fyh, axialRatio: c.axialRatio };
}

export const isDefault = (p: Params) => {
  const d = defaults(p.shape);
  return (p.shape === 'rectangular' || p.transverse === d.transverse) && p.spacing === d.spacing && p.hoopDiameter === d.hoopDiameter && p.fco === d.fco && p.fyh === d.fyh && p.axialRatio === d.axialRatio;
};

export function columnInput(p: Params): ColumnInput {
  const base = caseInput(p.shape);
  const common = { spacing: p.spacing, hoopDiameter: p.hoopDiameter, fco: p.fco, fyh: p.fyh, axialRatio: p.axialRatio };
  return base.shape === 'circular' ? { ...base, ...common, transverse: p.transverse } : { ...base, ...common };
}

/** a0, a1, a2 of the compressive meridian tau/f'co = a0 + a1 s + a2 s^2 that is Eq. 29, and its apex. */
export function compressiveMeridian() {
  const a = -EQ.eq29.a;
  const b = EQ.eq29.b;
  const c = EQ.eq29.c;
  const r2 = Math.SQRT2;
  const a2 = (-9 * r2) / (b * b * c);
  const a1 = -r2 - (2 * a2 * a) / 3;
  const a0 = ((a1 + r2) ** 2 - (4 * b * b * a2 * a2) / 9) / (4 * a2);
  const apex = (-a1 - Math.sqrt(a1 * a1 - 4 * a2 * a0)) / (2 * a2);
  return { a0, a1, a2, apex };
}

const MERIDIAN = compressiveMeridian();

function invariants(s1: number, s2: number, s3: number): [number, number, number] {
  const q = Math.sqrt((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2);
  return [(s1 + s2 + s3) / 3, q / 3, q > 0 ? (2 * s1 - s2 - s3) / (Math.SQRT2 * q) : 1];
}

function williamWarnke(tc: number, tt: number, cosTheta: number): number {
  const c2 = cosTheta * cosTheta;
  const d = tc * tc - tt * tt;
  return (2 * tc * d * cosTheta + tc * (2 * tt - tc) * Math.sqrt(4 * d * c2 + 5 * tt * tt - 4 * tt * tc)) / (4 * d * c2 + (tc - 2 * tt) ** 2);
}

/** f'cc/f'co on the five-parameter surface for the confining stress ratios p1 <= p2 (Fig. 4; Eq. 29 when equal). */
export function strengthRatio(p1: number, p2: number): number {
  const { a0, a1, a2, apex } = MERIDIAN;
  const { b0, b1 } = shared.surface;
  let lo = p2;
  let hi = 6;
  for (let k = 0; k < 100; k++) {
    const y = 0.5 * (lo + hi);
    const [s, tau, cth] = invariants(-p1, -p2, -y);
    const d = apex - s;
    if (tau > williamWarnke(a0 + a1 * s + a2 * s * s, b0 * d + b1 * d * d, cth)) hi = y;
    else lo = y;
  }
  return 0.5 * (lo + hi);
}

function outside(s1: number, s2: number, s3: number): boolean {
  const { a0, a1, a2, apex } = MERIDIAN;
  const { b0, b1 } = shared.surface;
  const [s, tau, cth] = invariants(s1, s2, s3);
  const d = apex - s;
  return tau > williamWarnke(a0 + a1 * s + a2 * s * s, b0 * d + b1 * d * d, cth);
}

/** The uniaxial tensile strength and the equal biaxial compressive strength the surface implies, over f'co. */
export function surfaceStrengths(): { tension: number; biaxial: number } {
  const edge = (state: (v: number) => [number, number, number], hi: number) => {
    let [lo, up] = [0, hi];
    for (let k = 0; k < 100; k++) {
      const mid = 0.5 * (lo + up);
      if (outside(...state(mid))) up = mid;
      else lo = mid;
    }
    return 0.5 * (lo + up);
  };
  return { tension: edge((v) => [v, 0, 0], 1), biaxial: edge((v) => [0, -v, -v], 3) };
}

export const eq29 = (p: number) => EQ.eq29.a + EQ.eq29.b * Math.sqrt(1 + EQ.eq29.c * p) - EQ.eq29.d * p;

export function curveConstants(fco: number, fcc: number) {
  const ec = EQ.ecCoefficient * Math.sqrt(fco);
  const epsCC = EQ.epsCo * (1 + EQ.peakStrainFactor * (fcc / fco - 1));
  return { ec, epsCC, r: ec / (ec - fcc / epsCC) };
}

const popovics = (fcc: number, epsCC: number, r: number, eps: number) => {
  const x = eps / epsCC;
  return (fcc * x * r) / (r - 1 + x ** r);
};

function simpson(f: (x: number) => number, a: number, b: number, n = 2000): number {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let k = 1; k < n; k++) s += (k % 2 ? 4 : 2) * f(a + k * h);
  return (h / 3) * s;
}

function steelWork(eps: number): number {
  const ey = STEEL.fy / STEEL.es;
  if (eps <= ey) return 0.5 * STEEL.es * eps * eps;
  const d = eps - ey;
  return 0.5 * STEEL.fy * ey + STEEL.fy * d + 0.5 * STEEL.hardening * STEEL.es * d * d;
}

/** Eq. 60 per unit core volume, solved for the strain at first hoop fracture. */
export function ultimateStrain(fco: number, fcc: number, rhoS: number, rhoCC: number): number {
  const { epsCC, r } = curveConstants(fco, fcc);
  const left = rhoS * EQ.steelEnergyMJm3;
  const excess = (eps: number) => simpson((e) => popovics(fcc, epsCC, r, e), 0, eps) + rhoCC * steelWork(eps) - EQ.unconfinedEnergyCoefficient * Math.sqrt(fco) - left;
  let lo = 0;
  let hi = 0.2;
  for (let k = 0; k < 60; k++) {
    const mid = 0.5 * (lo + hi);
    if (excess(mid) > 0) hi = mid;
    else lo = mid;
  }
  return 0.5 * (lo + hi);
}

export type Confinement = {
  ke: number; rhoS: number; rhoCC: number; pressures: [number, number]; ratio: number; fcc: number; ec: number; epsCC: number; r: number; epsCU: number;
  grossArea: number; bars: number; axialLoad: number; ds?: number; bc?: number; dc?: number; wx?: number; wy?: number; rhoX?: number; rhoY?: number;
};

/** Everything the paper derives from the transverse steel (mm, MPa), as research/benchmarks/mander-1988/model.py computes it. */
export function confinement(c: ColumnInput): Confinement {
  const { fco, fyh, hoopDiameter: dh, barDiameter: db, spacing: s } = c;
  const ah = (Math.PI * dh * dh) / 4;
  const ab = (Math.PI * db * db) / 4;
  const clear = s - dh;
  let ke: number, rhoS: number, rhoCC: number, pressures: [number, number], gross: number, bars: number;
  let extra: Partial<Confinement>;
  if (c.shape === 'circular') {
    const ds = c.diameter - 2 * c.cover - dh;
    rhoCC = (c.bars * ab) / ((Math.PI * ds * ds) / 4);
    const arch = 1 - clear / (2 * ds);
    ke = (c.transverse === 'spiral' ? arch : arch * arch) / (1 - rhoCC);
    rhoS = (4 * ah) / (ds * s);
    const fl = 0.5 * ke * rhoS * fyh;
    pressures = [fl, fl];
    gross = (Math.PI * c.diameter ** 2) / 4;
    bars = c.bars;
    extra = { ds };
  } else {
    const bc = c.width - 2 * c.cover - dh;
    const dc = c.depth - 2 * c.cover - dh;
    const inset = c.cover + dh + db / 2;
    const wx = (c.width - 2 * inset) / (c.barsX - 1) - db;
    const wy = (c.depth - 2 * inset) / (c.barsY - 1) - db;
    bars = 2 * c.barsX + 2 * (c.barsY - 2);
    rhoCC = (bars * ab) / (bc * dc);
    const arches = (2 * (c.barsX - 1) * wx * wx + 2 * (c.barsY - 1) * wy * wy) / 6;
    ke = ((1 - arches / (bc * dc)) * (1 - clear / (2 * bc)) * (1 - clear / (2 * dc))) / (1 - rhoCC);
    const rhoX = (c.barsY * ah) / (s * dc);
    const rhoY = (c.barsX * ah) / (s * bc);
    rhoS = rhoX + rhoY;
    const lx = ke * rhoX * fyh;
    const ly = ke * rhoY * fyh;
    pressures = lx <= ly ? [lx, ly] : [ly, lx];
    gross = c.width * c.depth;
    extra = { bc, dc, wx, wy, rhoX, rhoY };
  }
  const ratio = strengthRatio(pressures[0] / fco, pressures[1] / fco);
  const fcc = ratio * fco;
  const { ec, epsCC, r } = curveConstants(fco, fcc);
  return { ke, rhoS, rhoCC, pressures, ratio, fcc, ec, epsCC, r, epsCU: ultimateStrain(fco, fcc, rhoS, rhoCC), grossArea: gross, bars, axialLoad: (c.axialRatio * fco * gross) / 1000, ...extra };
}

/** A fibre [y, z, area, material] in m and m^2 (0 core, 1 cover, 2 steel) and the quad the viewer draws for it, [z, y] corners. */
export type Section = { fibers: [number, number, number, number][]; quads: [number, number][][] };

export function section(c: ColumnInput, conf: Confinement): Section {
  const mesh = shared.mesh;
  const fibers: Section['fibers'] = [];
  const quads: Section['quads'] = [];
  const keep = 1 - conf.rhoCC;
  const db = c.barDiameter;
  const ab = ((Math.PI * db * db) / 4) * 1e-6;
  let bars: [number, number][];
  if (c.shape === 'circular') {
    const big = c.diameter / 2000;
    const rc = conf.ds! / 2000;
    const n = mesh.sectors;
    const radii = Array.from({ length: mesh.coreRings + 1 }, (_, k) => (rc * k) / mesh.coreRings);
    for (let k = 1; k <= mesh.coverRings; k++) radii.push(rc + ((big - rc) * k) / mesh.coverRings);
    for (let j = 0; j < radii.length - 1; j++) {
      const core = j < mesh.coreRings;
      const [r1, r2] = [radii[j], radii[j + 1]];
      for (let k = 0; k < n; k++) {
        const t1 = (2 * Math.PI * k) / n;
        const t2 = (2 * Math.PI * (k + 1)) / n;
        const dt = t2 - t1;
        const area = 0.5 * dt * (r2 * r2 - r1 * r1);
        const rcent = (((2 / 3) * (r2 ** 3 - r1 ** 3)) / (r2 * r2 - r1 * r1)) * (Math.sin(dt / 2) / (dt / 2));
        const tm = 0.5 * (t1 + t2);
        fibers.push([rcent * Math.sin(tm), rcent * Math.cos(tm), area * (core ? keep : 1), core ? 0 : 1]);
        quads.push([[r1 * Math.cos(t1), r1 * Math.sin(t1)], [r2 * Math.cos(t1), r2 * Math.sin(t1)], [r2 * Math.cos(t2), r2 * Math.sin(t2)], [r1 * Math.cos(t2), r1 * Math.sin(t2)]]);
      }
    }
    const rb = (c.diameter / 2 - c.cover - c.hoopDiameter - db / 2) / 1000;
    bars = Array.from({ length: c.bars }, (_, k) => {
      const t = (Math.PI * (2 * k + 1)) / c.bars;
      return [rb * Math.cos(t), rb * Math.sin(t)];
    });
  } else {
    const [b, h] = [c.width / 1000, c.depth / 1000];
    const [bc, dc] = [conf.bc! / 1000, conf.dc! / 1000];
    const { coreColumns: nx, coreRows: ny, coverLayers: nl } = mesh;
    const breaks = (outer: number, inner: number, n: number) => [
      ...Array.from({ length: nl }, (_, k) => -outer / 2 + (((outer - inner) / 2) * k) / nl),
      ...Array.from({ length: n + 1 }, (_, k) => -inner / 2 + (inner * k) / n),
      ...Array.from({ length: nl }, (_, k) => inner / 2 + (((outer - inner) / 2) * (k + 1)) / nl),
    ];
    const xs = breaks(b, bc, nx);
    const ys = breaks(h, dc, ny);
    for (let j = 0; j < ys.length - 1; j++) {
      for (let i = 0; i < xs.length - 1; i++) {
        const core = i >= nl && i < nl + nx && j >= nl && j < nl + ny;
        const area = (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
        fibers.push([0.5 * (ys[j] + ys[j + 1]), 0.5 * (xs[i] + xs[i + 1]), area * (core ? keep : 1), core ? 0 : 1]);
        quads.push([[xs[i], ys[j]], [xs[i + 1], ys[j]], [xs[i + 1], ys[j + 1]], [xs[i], ys[j + 1]]]);
      }
    }
    const inset = (c.cover + c.hoopDiameter + db / 2) / 1000;
    const px = Array.from({ length: c.barsX }, (_, k) => -b / 2 + inset + ((b - 2 * inset) * k) / (c.barsX - 1));
    const py = Array.from({ length: c.barsY }, (_, k) => -h / 2 + inset + ((h - 2 * inset) * k) / (c.barsY - 1));
    bars = [...[py[0], py[py.length - 1]].flatMap((y) => px.map((x) => [x, y] as [number, number])), ...[px[0], px[px.length - 1]].flatMap((x) => py.slice(1, -1).map((y) => [x, y] as [number, number]))];
  }
  const half = Math.sqrt(ab) / 2;
  for (const [z, y] of bars) {
    fibers.push([y, z, ab, 2]);
    quads.push([[z - half, y - half], [z + half, y - half], [z + half, y + half], [z - half, y + half]]);
  }
  return { fibers, quads };
}

export type Material = Record<string, number | string>;

export function materials(c: ColumnInput, conf: Confinement, variant: Variant): Material[] {
  const cover: Material = { type: 'concrete_mander', fco: c.fco, fcc: c.fco, eps_co: EQ.epsCo, eps_sp: EPS_SP };
  const core: Material = variant === 'confined' ? { type: 'concrete_mander', fco: c.fco, fcc: conf.fcc, eps_co: EQ.epsCo } : cover;
  return [core, cover, { type: 'steel_bilinear', e: STEEL.es, fy: STEEL.fy, hardening_ratio: STEEL.hardening }];
}

/** Stress (MPa, compression negative) of the paper's curve for a fibre material, as the engine's concrete_mander evaluates it (no tension). */
export function concreteStress(m: Material, eps: number): number {
  if (eps >= 0) return 0;
  const e = -eps;
  const fco = m.fco as number;
  const fcc = m.fcc as number;
  const eco = m.eps_co as number;
  const { epsCC, r } = curveConstants(fco, fcc);
  if (typeof m.eps_cu === 'number' && e > m.eps_cu) return 0;
  if (typeof m.eps_sp === 'number') {
    const sp = m.eps_sp;
    if (e >= sp) return 0;
    if (e > 2 * eco) return (-popovics(fcc, epsCC, r, 2 * eco) * (sp - e)) / (sp - 2 * eco);
  }
  return -popovics(fcc, epsCC, r, e);
}

/** Bilinear steel loaded straight from zero (what one engine increment gives a fibre). */
export function steelStress(eps: number): number {
  const ey = STEEL.fy / STEEL.es;
  const a = Math.abs(eps);
  return Math.sign(eps) * (a <= ey ? STEEL.es * a : STEEL.fy + STEEL.hardening * STEEL.es * (a - ey));
}

function initialStiffness(fibers: Section['fibers'], fco: number, power: number): number {
  const ec = EQ.ecCoefficient * Math.sqrt(fco);
  return 1000 * fibers.reduce((s, f) => s + f[2] * f[0] ** power * (f[3] === 2 ? STEEL.es : ec), 0);
}

/** The column as the page and the native test give it to the engine. */
export type Column = {
  input: ColumnInput; conf: Confinement; section: Section; mats: Record<Variant, Material[]>;
  rotationalSpring: number; axialSpring: number; initialEA: number; initialEI: number;
};

export function column(p: Params): Column {
  const input = columnInput(p);
  const conf = confinement(input);
  const sec = section(input, conf);
  const ea = initialStiffness(sec.fibers, input.fco, 0);
  const ei = initialStiffness(sec.fibers, input.fco, 2);
  return {
    input, conf, section: sec, mats: { confined: materials(input, conf, 'confined'), unconfined: materials(input, conf, 'unconfined') },
    rotationalSpring: (shared.springFactor * ei) / shared.length, axialSpring: (shared.axialFactor * ea) / shared.length, initialEA: ea, initialEI: ei,
  };
}

export type Wasm = { solve_fiber_nonlinear_2d(json: string): string };

let engine: Promise<Wasm> | null = null;
export async function wasm(): Promise<Wasm> {
  engine ??= (async () => {
    const solver = await import('../../../lib/engine/wasm-solver');
    await solver.initSolver();
    return (await import('../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
  })().catch((error) => {
    engine = null;
    throw error;
  });
  return engine;
}

/** Curvature (1/m, top compressed when positive), centroidal strain, and the section's moment (kN m) and axial force (kN, tension positive). */
export type State = { phi: number; eps0: number; moment: number; axial: number };

const LOADS = '"__LOADS__"';

/** One fibre element between springs, the axial force and end moments applied in one increment, as engine/tests/benchmarks/mander_1988.rs builds it. */
export function sectionInput(col: Column, variant: Variant): string {
  const l = shared.length;
  const k = col.rotationalSpring;
  return JSON.stringify({
    solver: {
      nodes: { 1: { id: 1, x: 0, z: 0 }, 2: { id: 2, x: l, z: 0 } },
      materials: { 1: { id: 1, e: col.conf.ec, nu: 0.2 } },
      sections: { 1: { id: 1, a: col.conf.grossArea * 1e-6, iz: 1e-3 } },
      elements: { 1: { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false } },
      supports: { 1: { id: 1, nodeId: 1, type: 'pinned', kz: k }, 2: { id: 2, nodeId: 2, type: 'rollerX', kx: col.axialSpring, kz: k } },
      loads: '__LOADS__',
    },
    fiberSections: { 1: { fibers: col.section.fibers.map(([y, z, area, m]) => ({ y, z, area, materialIdx: m })), materials: col.mats[variant] } },
    nIntegrationPoints: 3,
    maxIter: 100,
    tolerance: 1e-12,
    nIncrements: 1,
  });
}

type Raw = { converged: boolean; history: unknown[]; stopReason: string | null; results: { displacements: { nodeId: number; ux: number; ry: number }[]; elementForces: { nStart: number; nEnd: number; mStart: number; mEnd: number }[] } };

/** No centroidal strain carries the axial load at the curvature asked for. */
export class AxialLimit extends Error {}

export class SectionSolver {
  private readonly input: string;

  constructor(private readonly w: Wasm, readonly col: Column, readonly variant: Variant) {
    this.input = sectionInput(col, variant);
  }

  solve(force: number, moment: number): State {
    const loads = JSON.stringify([
      { type: 'nodal', data: { nodeId: 1, fx: 0, fz: 0, my: -moment } },
      { type: 'nodal', data: { nodeId: 2, fx: -force, fz: 0, my: moment } },
    ]);
    const out = JSON.parse(this.w.solve_fiber_nonlinear_2d(this.input.replace(LOADS, loads))) as Raw;
    if (!out.converged || out.history.length !== 1) throw new Error(out.stopReason ?? 'not converged in one increment');
    const d = (id: number) => out.results.displacements.find((x) => x.nodeId === id)!;
    const ef = out.results.elementForces[0];
    const l = shared.length;
    return { phi: (d(2).ry - d(1).ry) / l, eps0: (d(2).ux - d(1).ux) / l, moment: -0.5 * (ef.mStart + ef.mEnd), axial: 0.5 * (ef.nStart + ef.nEnd) };
  }

  private springs(): [number, number] {
    return [this.col.axialSpring * shared.length + this.col.initialEA, (this.col.rotationalSpring * shared.length) / 2 + this.col.initialEI];
  }

  /**
   * Broyden iterations on the applied force and moment until the residual of the state vanishes. Where
   * they stall (a fibre crossing a kink of its law), the Jacobian is measured by finite differences and
   * the iterations start again from the best point so far.
   */
  private drive(guess: [number, number], jac: number[][], residual: (s: State) => [number, number], tol: [number, number]): { x: [number, number]; s: State } {
    let x = guess;
    let s = this.solve(x[0], x[1]);
    let r = residual(s);
    const size = (v: [number, number]) => Math.max(Math.abs(v[0]) / tol[0], Math.abs(v[1]) / tol[1]);
    let best = { x, s, r };
    for (let round = 0; round < 3; round++) {
      for (let it = 0; it < 30; it++) {
        if (size(r) <= 1) return { x, s };
        const det = jac[0][0] * jac[1][1] - jac[0][1] * jac[1][0];
        const dx: [number, number] = [-(jac[1][1] * r[0] - jac[0][1] * r[1]) / det, -(jac[0][0] * r[1] - jac[1][0] * r[0]) / det];
        x = [x[0] + dx[0], x[1] + dx[1]];
        s = this.solve(x[0], x[1]);
        const next = residual(s);
        const norm = dx[0] * dx[0] + dx[1] * dx[1];
        for (let i = 0; i < 2; i++) {
          const jdx = jac[i][0] * dx[0] + jac[i][1] * dx[1];
          for (let j = 0; j < 2; j++) jac[i][j] += ((next[i] - r[i] - jdx) * dx[j]) / norm;
        }
        r = next;
        if (size(r) < size(best.r)) best = { x, s, r };
      }
      ({ x, s, r } = best);
      const h: [number, number] = [1e-7 * Math.max(Math.abs(x[0]), 1), 1e-7 * Math.max(Math.abs(x[1]), 1)];
      const r0 = residual(this.solve(x[0] + h[0], x[1]));
      const r1 = residual(this.solve(x[0], x[1] + h[1]));
      jac = [[(r0[0] - r[0]) / h[0], (r1[0] - r[0]) / h[1]], [(r0[1] - r[1]) / h[0], (r1[1] - r[1]) / h[1]]];
    }
    throw new Error('no applied force and moment give this state');
  }

  /** The section carrying the column's axial load at a prescribed curvature. */
  atCurvature(phi: number, guess: [number, number]) {
    const p = this.col.conf.axialLoad;
    const [ka, kr] = this.springs();
    const squash = (this.col.input.fco * this.col.conf.grossArea) / 1000;
    return this.drive(guess, [[-this.col.initialEA / ka, 0], [0, 1 / kr]], (s) => [s.axial + p, s.phi - phi], [1e-10 * squash, 1e-12 * Math.max(Math.abs(phi), 1e-6)]);
  }

  /** The section at a prescribed centroidal strain and curvature (a well-posed state for any section). */
  atStrains(eps0: number, phi: number, guess: [number, number]) {
    const [ka, kr] = this.springs();
    return this.drive(guess, [[-1 / ka, 0], [0, 1 / kr]], (s) => [s.eps0 - eps0, s.phi - phi], [1e-14 + 1e-12 * Math.abs(eps0), 1e-12 * Math.max(Math.abs(phi), 1e-6)]);
  }

  /**
   * The same state as atCurvature, found the slow and sure way where Broyden's method on the loads does
   * not converge: the centroidal strain nearest the guess that carries the axial load, searched outwards
   * for a sign change and refined by the Illinois method, every trial strain solved by the engine.
   */
  atCurvatureBracketed(phi: number, eps0: number, guess: [number, number]) {
    const p = this.col.conf.axialLoad;
    const tol = 1e-10 * (this.col.input.fco * this.col.conf.grossArea) / 1000;
    let x = guess;
    const at = (e: number) => {
      const r = this.atStrains(e, phi, x);
      x = r.x;
      return { e, f: r.s.axial + p, r };
    };
    const mid = at(eps0);
    if (Math.abs(mid.f) <= tol) return mid.r;
    let [left, right]: (typeof mid | null)[] = [mid, mid];
    let bracket: [typeof mid, typeof mid] | null = null;
    const tryAt = (e: number) => {
      try {
        return at(e);
      } catch {
        return null;
      }
    };
    for (let h = 1e-6; h < 0.01 && !bracket && (left || right); h *= 1.6) {
      if (right) {
        const r = tryAt(eps0 + h);
        if (r && r.f * right.f <= 0) bracket = [right, r];
        right = r;
      }
      if (left && !bracket) {
        const l = tryAt(eps0 - h);
        if (l && l.f * left.f <= 0) bracket = [l, left];
        left = l;
      }
    }
    if (!bracket) throw new AxialLimit();
    let [a, b] = bracket;
    let [fa, fb] = [a.f, b.f];
    for (let it = 0; it < 100; it++) {
      const c = at((a.e * fb - b.e * fa) / (fb - fa));
      if (Math.abs(c.f) <= tol || Math.abs(c.e - a.e) < 1e-13 || Math.abs(c.e - b.e) < 1e-13) return c.r;
      if (c.f * fb < 0) [a, fa] = [b, fb];
      else fa /= 2;
      [b, fb] = [c, c.f];
    }
    throw new Error('the centroidal strain does not converge');
  }

  /** atCurvature, with the bracketed search when it fails. */
  stateAt(phi: number, eps0: number, guess: [number, number]) {
    try {
      return this.atCurvature(phi, guess);
    } catch {
      return this.atCurvatureBracketed(phi, eps0, guess);
    }
  }

  startGuess(): [number, number] {
    return [this.col.conf.axialLoad * (1 + (this.col.axialSpring * shared.length) / this.col.initialEA), 0];
  }

  rotationalShare(): number {
    return (this.col.rotationalSpring * shared.length) / 2;
  }
}

/** The fibre whose strain ends a curve: the core edge at eps_cu (confined) or the outer face at eps_sp (unconfined). */
export function limit(col: Column, variant: Variant): { y: number; strain: number } {
  const c = col.input;
  if (variant === 'confined') return { y: (c.shape === 'circular' ? col.conf.ds! : col.conf.dc!) / 2000, strain: -col.conf.epsCU };
  return { y: (c.shape === 'circular' ? c.diameter : c.depth) / 2000, strain: -EPS_SP };
}

export const lowestBar = (col: Column) => Math.min(...col.section.fibers.filter((f) => f[3] === 2).map((f) => f[0]));

export type Curve = { points: State[]; end: 'limit' | 'axial' | 'failed'; phiY: number | null; reason?: string };

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

type Found = { phi: number; x: [number, number]; s: State };

/**
 * The moment-curvature curve of one column, every state solved by the engine. Curvatures grow by half
 * until the controlling fibre passes its strain (eps_cu at the core edge, or eps_sp at the outer face
 * without confinement); the Illinois method then finds where it reaches it. Where no centroidal strain
 * carries the axial load any more, bisection finds the largest curvature that still does. The curve is
 * then solved at forty curvatures up to the end, spaced as (k/40)^1.5. `stopped` abandons the run.
 */
export async function curve(w: Wasm, col: Column, variant: Variant, stopped: () => boolean = () => false): Promise<Curve | null> {
  const solver = new SectionSolver(w, col, variant);
  const lim = limit(col, variant);
  const gap = (s: State) => s.eps0 - s.phi * lim.y - lim.strain;
  const kr = solver.rotationalShare();
  const solve = (phi: number, from: Found) => ({ phi, ...solver.stateAt(phi, from.s.eps0, [from.x[0], from.x[1] + (phi - from.phi) * kr]) });
  let end = 'limit' as Curve['end'];
  let reason = '';
  const fail = (e: unknown, where: string) => {
    end = e instanceof AxialLimit ? 'axial' : 'failed';
    reason = `${where}: ${e}`;
  };
  let good: Found = { phi: 0, x: solver.startGuess(), s: { phi: 0, eps0: 0, moment: 0, axial: 0 } };
  let past: Found | null = null;
  let refused: number | null = null;
  for (let phi = 2e-3, k = 0; k < 40 && !past && refused === null; k++, phi *= 1.5) {
    try {
      const f = solve(phi, good);
      if (gap(f.s) <= 0) past = f;
      else good = f;
    } catch (e) {
      fail(e, `scan ${phi}`);
      refused = phi;
    }
    await pause();
    if (stopped()) return null;
  }
  if (past) {
    let [a, b] = [good, past];
    let [fa, fb] = [gap(a.s), gap(b.s)];
    for (let it = 0; it < 60 && Math.abs(fb) > 1e-9 * Math.abs(lim.strain); it++) {
      let c: Found;
      try {
        c = solve((a.phi * fb - b.phi * fa) / (fb - fa), a);
      } catch (e) {
        fail(e, `limit ${b.phi}`);
        break;
      }
      const fc = gap(c.s);
      if (fc > 0) good = c;
      if (fc * fb < 0) [a, fa] = [b, fb];
      else fa /= 2;
      [b, fb] = [c, fc];
    }
    if (end === 'limit') good = b;
  } else if (refused !== null && end === 'axial') {
    let hi = refused;
    for (let it = 0; it < 12; it++) {
      const mid = 0.5 * (good.phi + hi);
      try {
        good = solve(mid, good);
      } catch {
        hi = mid;
      }
    }
  }
  const phiEnd = good.phi;
  const points: State[] = [];
  const found: Found[] = [];
  let from: Found = { phi: 0, x: solver.startGuess(), s: { phi: 0, eps0: 0, moment: 0, axial: 0 } };
  for (let k = 1; k <= POINTS && phiEnd > 0; k++) {
    const target = phiEnd * (k / POINTS) ** 1.5;
    try {
      from = solve(target, from);
      points.push(from.s);
      found.push(from);
    } catch (e) {
      fail(e, `curve ${target}`);
      break;
    }
    if (k % 4 === 0) {
      await pause();
      if (stopped()) return null;
    }
  }
  return { points, end, phiY: firstYield(col, found, solve), reason };
}

/** The curvature at which the lowest bar reaches the yield strain under the axial load: the Illinois method between the computed states that bracket it. */
function firstYield(col: Column, found: Found[], solve: (phi: number, from: Found) => Found): number | null {
  const y = lowestBar(col);
  const ey = STEEL.fy / STEEL.es;
  const g = (s: State) => s.eps0 - s.phi * y - ey;
  const k = found.findIndex((f) => g(f.s) >= 0);
  if (k < 0) return null;
  const a = k > 0 ? found[k - 1] : null;
  const b = found[k];
  let [pa, ga] = a ? [a.phi, g(a.s)] : [0, -ey - col.conf.axialLoad / col.initialEA];
  let [pb, gb] = [b.phi, g(b.s)];
  let from = a ?? b;
  for (let it = 0; it < 100; it++) {
    const c = (pa * gb - pb * ga) / (gb - ga);
    try {
      from = solve(c, from);
    } catch {
      return c;
    }
    const gc = g(from.s);
    if (Math.abs(gc) <= 1e-13 || Math.abs(pb - pa) <= 1e-15 * pb) return c;
    if (gc * gb < 0) [pa, ga] = [pb, gb];
    else ga /= 2;
    [pb, gb] = [c, gc];
  }
  return pb;
}

export type Run = { params: Params; col: Column; curves: Record<Variant, Curve> };

/** The default columns' curves from the native run (engine/tests/benchmarks/mander_1988.rs). */
export function replayRun(shape: Shape): Run {
  const params = defaults(shape);
  const col = column(params);
  const data = replay.columns[shape] as Record<Variant, { phiY: number; points: number[][] }>;
  const curves = Object.fromEntries(VARIANTS.map((v) => {
    const points = data[v].points.map(([phi, moment, eps0]) => ({ phi, moment, eps0, axial: -col.conf.axialLoad }));
    return [v, { points, end: 'limit', phiY: data[v].phiY }];
  })) as Record<Variant, Curve>;
  return { params, col, curves };
}

/** Stress over strength of every fibre at a state: concrete against f'cc (its own peak), steel against fy. */
export function fibreRatios(col: Column, variant: Variant, s: State): number[] {
  const mats = col.mats[variant];
  return col.section.fibers.map(([y, , , m]) => {
    const e = s.eps0 - s.phi * y;
    return m === 2 ? steelStress(e) / STEEL.fy : concreteStress(mats[m], e) / (mats[m].fcc as number);
  });
}

/** The viewer's quads: every fibre's corners, one value per quad. */
export function sectionGeometry(col: Column) {
  const xy: number[] = [];
  const cells: number[] = [];
  for (const q of col.section.quads) {
    const base = xy.length / 2;
    for (const [z, y] of q) xy.push(z, y);
    cells.push(base, base + 1, base + 2, base + 3);
  }
  return { xy, cells };
}

/** The confined and unconfined curves of the paper's Fig. 1 for this column, up to eps_cu and eps_sp. */
export function stressStrain(col: Column): Record<'core' | 'cover', [number, number][]> {
  const core = col.mats.confined[0];
  const cover = col.mats.confined[1];
  const n = 120;
  return {
    core: Array.from({ length: n + 1 }, (_, k) => {
      const e = (col.conf.epsCU * k) / n;
      return [e * 1000, -concreteStress(core, -e)] as [number, number];
    }),
    cover: Array.from({ length: n + 1 }, (_, k) => {
      const e = (EPS_SP * k) / n;
      return [e * 1000, -concreteStress(cover, -e)] as [number, number];
    }),
  };
}

/** The curves of Fig. 4 on our surface: f'cc/f'co against the largest ratio, one curve per smallest ratio. */
export function fig4Curves(smallest: number[]): { l1: number; points: [number, number][] }[] {
  return smallest.map((l1) => ({
    l1,
    points: Array.from({ length: 31 }, (_, k) => k / 100).filter((l2) => l2 >= l1 - 1e-12).map((l2) => [l2, strengthRatio(l1, l2)] as [number, number]),
  }));
}
