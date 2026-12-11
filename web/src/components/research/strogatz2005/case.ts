import shared from '../../../../../engine/tests/benchmarks/strogatz_2005.json';
import validation from '../../../../../research/benchmarks/strogatz-2005/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const CROWDS = [0.5, 0.9, 1.1, 1.5, 2];
const B = shared.bridge;
const W = shared.walkers;
const E = 200000;
export const massPerMetre = (2 * B.modalMass) / B.span;
export const lateralEI = ((2 * B.frequency * B.span * B.span) / Math.PI) ** 2 * massPerMetre;

/** Port of the native deck: a simply supported beam bending sideways, EI in kN m², mass as a density in kg/m³ on a unit area. */
export function deckInput(n = B.elements) {
  const iz = lateralEI / 1000 / (E * 1000);
  return {
    solver: {
      nodes: Object.fromEntries(Array.from({ length: n + 1 }, (_, k) => [k + 1, { id: k + 1, x: (B.span * k) / n, z: 0 }])),
      materials: { 1: { id: 1, e: E, nu: 0.3 } },
      sections: { 1: { id: 1, a: 1, iz } },
      elements: Object.fromEntries(Array.from({ length: n }, (_, k) => [k + 1, { id: k + 1, type: 'frame', nodeI: k + 1, nodeJ: k + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
      supports: { 1: { id: 1, nodeId: 1, type: 'pinned' }, 2: { id: 2, nodeId: n + 1, type: 'rollerX' } },
      loads: [],
    },
    densities: { 1: massPerMetre },
  };
}

export type Bridge = { omega: number; frequency: number; modalMass: number; shape: number[] };

/** The deck's first lateral mode from the engine: Ω, and the modal mass (kg) for unit midspan amplitude. */
export async function bridgeMode(): Promise<Bridge> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  const out = JSON.parse(wasm.solve_modal_2d(JSON.stringify(deckInput()), 3)) as { modes: { omega: number; frequency: number; effectiveMassY: number; participationY: number; displacements: { nodeId: number; uz: number }[] }[] };
  const m = out.modes[0];
  const modalMass = (1000 * m.effectiveMassY) / m.participationY ** 2;
  if (!Number.isFinite(modalMass)) throw new Error('modal analysis failed');
  const shape = [...m.displacements].sort((a, b) => a.nodeId - b.nodeId).map((d) => d.uz);
  return { omega: m.omega, frequency: m.frequency, modalMass, shape };
}

export type Crowd = { m: number; omega: number; eps: number; f: number; beta: number; wbar: number; delta: number };

export const crowdFor = (b: Bridge): Crowd => ({ m: b.modalMass, omega: b.omega, eps: W.dampingRatio * b.omega, f: W.force, beta: W.coupling, wbar: b.omega, delta: W.spreadOverOmega * b.omega });

/** N_c = 8 M Ω (ε/Ω)(Δ/Ω) / (F β), the small-damping formula at ω̄ = Ω. */
export const criticalFormula = (c: Crowd) => (8 * c.m * c.omega * (c.eps / c.omega) * (c.delta / c.omega)) / (c.f * c.beta);

export type Trace = { t: number[]; y: number[]; z: number[]; peak: number; order: number };

/** The native reduced model (Ott–Antonsen, Lorentzian walkers) by RK4, at a coarser step than the native test's, sampled every `every` seconds. */
export function reduced(c: Crowd, n: number, tEnd = 1500, dt = 0.01, every = 5): Trace {
  const k = (n * c.f) / c.m;
  const rhs = (s: number[]) => {
    const acc = -c.omega * c.omega * s[0] - 2 * c.eps * s[1] + k * s[2];
    const [zr, zi] = [s[2], s[3]];
    const lin = [-c.delta * zr - c.wbar * zi, c.wbar * zr - c.delta * zi];
    const [qr, qi] = [1 + zr * zr - zi * zi, 2 * zr * zi];
    const h = -0.5 * c.beta * acc;
    return [s[1], acc, lin[0] - h * qi, lin[1] + h * qr];
  };
  let s = [1e-3, 0, 0, 0];
  const out: Trace = { t: [], y: [], z: [], peak: 0, order: 0 };
  let next = 0;
  let windowPeak = 0;
  for (let t = 0; t < tEnd; t += dt) {
    const k1 = rhs(s);
    const k2 = rhs(s.map((v, i) => v + 0.5 * dt * k1[i]));
    const k3 = rhs(s.map((v, i) => v + 0.5 * dt * k2[i]));
    const k4 = rhs(s.map((v, i) => v + dt * k3[i]));
    s = s.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    windowPeak = Math.max(windowPeak, Math.abs(s[0]));
    if (t >= next) { out.t.push(t); out.y.push(windowPeak); out.z.push(Math.hypot(s[2], s[3])); windowPeak = 0; next += every; }
  }
  const tail = out.y.slice(-Math.ceil(out.y.length / 6));
  out.peak = Math.max(...tail);
  out.order = Math.hypot(s[2], s[3]);
  return out;
}

/** The native full model, at a coarser step than the native test's: N walkers at Lorentzian quantile frequencies, evenly spread phases. */
export function full(c: Crowd, n: number, tEnd = 1500, dt = 0.01, every = 5): Trace {
  const w = Array.from({ length: n }, (_, i) => c.wbar + c.delta * Math.tan(Math.PI * ((i + 0.5) / n - 0.5)));
  let th = Array.from({ length: n }, (_, i) => 2 * Math.PI * ((i * 0.61803398875) % 1));
  let [y, v] = [1e-3, 0];
  const accel = (yy: number, vv: number, ph: number[]) => -c.omega * c.omega * yy - 2 * c.eps * vv + (c.f / c.m) * ph.reduce((s, p) => s + Math.cos(p), 0);
  const out: Trace = { t: [], y: [], z: [], peak: 0, order: 0 };
  let next = 0;
  let windowPeak = 0;
  for (let t = 0; t < tEnd; t += dt) {
    const stage = (yy: number, vv: number, ph: number[]) => { const a = accel(yy, vv, ph); return { v: vv, a, d: ph.map((p, i) => w[i] - c.beta * a * Math.cos(p)) }; };
    const s1 = stage(y, v, th);
    const s2 = stage(y + 0.5 * dt * s1.v, v + 0.5 * dt * s1.a, th.map((p, i) => p + 0.5 * dt * s1.d[i]));
    const s3 = stage(y + 0.5 * dt * s2.v, v + 0.5 * dt * s2.a, th.map((p, i) => p + 0.5 * dt * s2.d[i]));
    const s4 = stage(y + dt * s3.v, v + dt * s3.a, th.map((p, i) => p + dt * s3.d[i]));
    y += (dt / 6) * (s1.v + 2 * s2.v + 2 * s3.v + s4.v);
    v += (dt / 6) * (s1.a + 2 * s2.a + 2 * s3.a + s4.a);
    th = th.map((p, i) => p + (dt / 6) * (s1.d[i] + 2 * s2.d[i] + 2 * s3.d[i] + s4.d[i]));
    windowPeak = Math.max(windowPeak, Math.abs(y));
    if (t >= next) {
      const [re, im] = th.reduce((a, p) => [a[0] + Math.cos(p), a[1] + Math.sin(p)], [0, 0]);
      out.t.push(t); out.y.push(windowPeak); out.z.push(Math.hypot(re, im) / n); windowPeak = 0; next += every;
    }
  }
  const tail = out.y.slice(-Math.ceil(out.y.length / 6));
  out.peak = Math.max(...tail);
  out.order = out.z.slice(-Math.ceil(out.z.length / 6)).reduce((s, v2) => s + v2, 0) / Math.ceil(out.z.length / 6);
  return out;
}

export const native = validation.observations;

/** The deck in Basic 2D with the synchronised crowd's force at midspan (N F |Z|), for a modal or harmonic analysis there. */
export function editorModel(forceKn: number, label: string, loadCase: string, n = 16) {
  const d = deckInput(n);
  const s = d.solver;
  return {
    m: '2d', dp: 'xy', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: Object.values(s.nodes).map((p) => [p.id, p.x, 0]),
    mt: [[1, label, E, 0.3, (massPerMetre * 9.81) / 1000]],
    sc: [[1, 'Deck, lateral', 1, s.sections[1].iz]],
    e: Object.values(s.elements).map((e) => [e.id, 0, e.nodeI, e.nodeJ, 1, 1]),
    s: [[1, 1, 'pinned'], [2, n + 1, 'rollerX']],
    l: [{ type: 'nodal', data: { id: 1, nodeId: n / 2 + 1, fx: 0, fy: forceKn, mz: 0, caseId: 1 } }],
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [n + 2, 2, 2, n + 1, 3, 2, 2, 1],
    _: { autoSolve: true },
  };
}
