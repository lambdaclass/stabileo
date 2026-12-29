import shared from '../../../../../engine/tests/benchmarks/billah_1991.json';

/** The WASM entry point the page uses: a 3D P-Delta solve, JSON in and out. */
export type Engine = { solve_pdelta_3d(json: string, maxIter: number, tolerance: number): string };
type Displacement = { nodeId: number; ux: number; uy: number; uz: number };
type PDelta = { converged: boolean; isStable: boolean; results: { displacements: Displacement[] } };

const trusses = new Set(shared.trusses);
const ids = shared.nodes.map((n) => n[0]);
const index = new Map(ids.map((id, k) => [id, k]));
const mass = new Float64Array(ids.length);
for (const [id, m] of shared.masses) mass[index.get(id)!] = m;

/** The same bridge as engine/tests/benchmarks/billah_1991.rs (Variant::BRIDGE): dead load, prestrain, `extra` nodal forces (kN), girder J times `jScale`. */
export function wire(jScale: number, extra: { nodeId: number; f: [number, number, number] }[] = []) {
  const flags = shared.supportTypes as Record<string, boolean[]>;
  return {
    nodes: Object.fromEntries(shared.nodes.map(([id, x, y, z]) => [id, { id, x, y, z }])),
    materials: { 1: { id: 1, e: shared.material.e, nu: shared.material.nu } },
    sections: Object.fromEntries(Object.entries(shared.sections).map(([role, s]) => [s.id, { id: s.id, a: s.a, iy: s.iy, iz: s.iz, j: role === 'girder' ? s.j * jScale : s.j }])),
    elements: Object.fromEntries(shared.elements.map(([id, role, i, j]) => [id, {
      id, type: trusses.has(role as string) ? 'truss' : 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId: (shared.sections as Record<string, { id: number }>)[role as string].id,
    }])),
    supports: Object.fromEntries(shared.supports.map(([nodeId, type], k) => {
      const f = flags[type as string];
      return [k + 1, { nodeId, rx: f[0], ry: f[1], rz: f[2], rrx: f[3], rry: f[4], rrz: f[5] }];
    })),
    loads: [
      ...shared.deadLoad.map(([nodeId, fz]) => ({ type: 'nodal', data: { nodeId, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0 } })),
      ...shared.prestrain.dtUniform.map(([elementId, dt]) => ({ type: 'thermal', data: { elementId, dtUniform: dt, dtGradientY: 0, dtGradientZ: 0, alpha: shared.prestrain.alpha } })),
      ...extra.map(({ nodeId, f }) => ({ type: 'nodal', data: { nodeId, fx: f[0], fy: f[1], fz: f[2], mx: 0, my: 0, mz: 0 } })),
    ],
  };
}

function displacements(engine: Engine, jScale: number, extra: { nodeId: number; f: [number, number, number] }[]): Float64Array {
  const it = shared.inverseIteration;
  const r = JSON.parse(engine.solve_pdelta_3d(JSON.stringify(wire(jScale, extra)), it.maxIter, it.tolerance)) as PDelta;
  if (!r.converged || !r.isStable) throw new Error('P-Delta did not converge to a stable state');
  const u = new Float64Array(3 * ids.length);
  for (const d of r.results.displacements) {
    const k = index.get(d.nodeId);
    if (k === undefined) continue;
    u[3 * k] = d.ux;
    u[3 * k + 1] = d.uy;
    u[3 * k + 2] = d.uz;
  }
  if (!u.every(Number.isFinite)) throw new Error('bridge solve failed');
  return u;
}

const xyz = shared.nodes.map(([, x, y, z]) => [x, y, z] as const);
const mirrorOf = (fx: number, fy: number) => xyz.map(([x, y, z]) => {
  const k = xyz.findIndex(([a, b, c]) => Math.abs(a - fx * x) < 1e-6 && Math.abs(b - fy * y) < 1e-6 && Math.abs(c - z) < 1e-6);
  if (k < 0) throw new Error('the model is not symmetric');
  return k;
});
let mirrors: { x: number[]; y: number[] } | null = null;

/** The torsional class: antisymmetric along the span and across the deck (the one-node torsional mode is its lowest). */
function symmetrize(v: Float64Array): Float64Array {
  mirrors ??= { x: mirrorOf(-1, 1), y: mirrorOf(1, -1) };
  const { x: mx, y: my } = mirrors;
  const out = new Float64Array(v.length);
  for (let k = 0; k < ids.length; k++) {
    const kx = mx[k], ky = my[k], kxy = my[mx[k]];
    for (let d = 0; d < 3; d++) {
      const fx = (d === 0 ? -1 : 1) * -1;
      const fy = (d === 1 ? -1 : 1) * -1;
      out[3 * k + d] = (v[3 * k + d] + fx * v[3 * kx + d] + fy * v[3 * ky + d] + fx * fy * v[3 * kxy + d]) / 4;
    }
  }
  return out;
}

/** Inertia forces M v with the lateral (y) inertia left out, as in the native test's torsional runs. */
const weighted = (v: Float64Array) => v.map((x, k) => (k % 3 === 1 ? 0 : x * mass[Math.floor(k / 3)]));

export type Torsion = { hz: number; shape: number[]; iterations: number };

/** Deck rotation (rad) at a quarter of the main span: (uz right - uz left) / B. */
export function quarterRotation(shape: ArrayLike<number>): number {
  const g = shared.geometry;
  const at = (y: number) => {
    const k = xyz.findIndex(([x, yy, z]) => Math.abs(x + g.span / 4) < g.panel / 2 && Math.abs(yy - y) < 1e-6 && z === 0);
    if (k < 0) throw new Error('no girder node at the quarter span');
    return shape[3 * k + 2];
  };
  return (at(g.halfWidth) - at(-g.halfWidth)) / (2 * g.halfWidth);
}

/**
 * The one-node torsional mode (1-NT) by inverse iteration, every stiffness solve a P-Delta solve about the dead load:
 * u = K^-1 M phi as the response to M phi (scaled down) minus the dead response, then the Rayleigh quotient.
 * Starts from `start` (a previous shape) and stops when the frequency changes by less than `tolerance`.
 */
export function torsion(engine: Engine, jScale: number, start: ArrayLike<number>, opts: { tolerance?: number; maxIterations?: number; onIteration?: (hz: number, k: number) => void } = {}): Torsion {
  const { tolerance = 1e-7, maxIterations = 30 } = opts;
  const scale = shared.inverseIteration.scale;
  const dead = displacements(engine, jScale, []);
  let phi = symmetrize(Float64Array.from(start));
  let hz = NaN;
  for (let it = 1; it <= maxIterations; it++) {
    const mv = weighted(phi);
    const extra = ids.flatMap((nodeId, k) => {
      const f: [number, number, number] = [mv[3 * k] * scale, mv[3 * k + 1] * scale, mv[3 * k + 2] * scale];
      return f.some((v) => v !== 0) ? [{ nodeId, f }] : [];
    });
    const loaded = displacements(engine, jScale, extra);
    const u = symmetrize(loaded.map((v, k) => (v - dead[k]) / scale));
    const mu = weighted(u);
    let num = 0, den = 0;
    for (let k = 0; k < u.length; k++) {
      num += u[k] * mv[k];
      den += u[k] * mu[k];
    }
    const next = Math.sqrt(num / den) / (2 * Math.PI);
    const top = u.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    phi = u.map((v) => v / top);
    opts.onIteration?.(next, it);
    if (Math.abs(next - hz) < tolerance * next) {
      hz = next;
      return { hz, shape: normalized(phi), iterations: it };
    }
    hz = next;
  }
  return { hz, shape: normalized(phi), iterations: maxIterations };
}

const normalized = (phi: Float64Array) => {
  const tw = quarterRotation(phi);
  if (!(Math.abs(tw) > 1e-9)) throw new Error('the mode does not twist the deck');
  return Array.from(phi, (v) => v / tw);
};
