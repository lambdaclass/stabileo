/**
 * The demands the steel sheet reads from a member whose load changes along the span, against a reference
 * worked out here from the loads alone.
 *
 * A two-way panel loads each of its beams with two linear stretches that fade to zero at the beam's
 * ends. Where a load fades to zero at a cut the shear is stationary, and the root finder hands that
 * turning point back as a peak of the moment, one ulp from the cut. With one load its value is the
 * cut's to the last bit and it is dropped. With the dead and the live load added it differs in the
 * last digits, and reading the stations threw `solver.diagramExtremaUnavailable`: no steel member of
 * the model got a verdict.
 *
 * Getting rows back is not enough to call that fixed. A fix that swallows the exception and keeps the
 * eleven regular stations loses every peak that falls between them: 2.9 % of the moment under a point
 * load at 2.7 m, and the shear on its far side. One that drops the peaks of the curve it could not
 * read and keeps the cuts loses 1.8 % under a short heavy stretch. So each case below says where the
 * governing moment and shear are and how large, and the stations and the sheet's rows are held to it.
 *
 * The reference integrates the load stretch by stretch in closed form (resultant and first moment of
 * each stretch) from explicit end conditions. It imports nothing from the product. For the simply
 * supported beams the end shear comes from M(0) = M(L) = 0. For the frame it starts from the solver's
 * end forces, so there it is independent only of how the interior is rebuilt, and it is closed against
 * the solver's forces at the far end. The reference is itself held to handbook formulas and to a
 * trapezoid integration that uses no closed form.
 *
 * Loads and forces: q and P positive downwards, kN/m and kN; V positive when the left part pushes up;
 * M positive with tension below.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { steelDemandBasis } from '../../store/steel-demand-basis';
import { initSolver } from '../../engine/wasm-solver';
import { computeStationDemands } from '../../engine/verification-service';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { checkerFor } from '../checkers';
import { STEEL_SHEET_CODE_LIST, type SteelSheetCode } from '../codes';

// ── Reference ────────────────────────────────────────────────────────────────────────────────────────────────

interface Stretch { a: number; b: number; qI: number; qJ: number }
interface Point { a: number; p: number }
interface Span { L: number; segs: Stretch[]; pts: Point[]; V0: number; M0: number }
interface Peak { x: number; value: number; side?: 'left' | 'right'; stationary?: boolean }

/** Of one stretch up to x: its resultant, and the moment of that resultant about x. */
function resultant(g: Stretch, x: number): [force: number, moment: number] {
  const span = g.b - g.a, s = Math.min(Math.max(x - g.a, 0), span), k = (g.qJ - g.qI) / span;
  const force = g.qI * s + k * s * s / 2;
  return [force, force * (x - g.a) - (g.qI * s * s / 2 + k * s * s * s / 3)];
}
const shearAt = (m: Span, x: number, right = false) => m.V0
  - m.segs.reduce((t, g) => t + resultant(g, x)[0], 0)
  - m.pts.reduce((t, p) => t + (p.a < x || (right && p.a === x) ? p.p : 0), 0);
const momentAt = (m: Span, x: number) => m.M0 + m.V0 * x
  - m.segs.reduce((t, g) => t + resultant(g, x)[1], 0)
  - m.pts.reduce((t, p) => t + (p.a < x ? p.p * (x - p.a) : 0), 0);
/** Pinned at both ends: M(0) = 0 and M(L) = 0 give the end shear. */
function simplySupported(L: number, segs: Stretch[], pts: Point[]): Span {
  const free: Span = { L, segs, pts, V0: 0, M0: 0 };
  return { ...free, V0: -momentAt(free, L) / L };
}
const breaksOf = (m: Span) => [...new Set([0, m.L, ...m.segs.flatMap((g) => [g.a, g.b]), ...m.pts.map((p) => p.a)])]
  .filter((x) => x >= 0 && x <= m.L).sort((a, b) => a - b);
/** Every place the moment or the shear can peak: the cuts, both sides, and between two cuts where V = 0 (for M) and q = 0 (for V). */
function peaks(m: Span): { M: Peak[]; V: Peak[]; maxM: Peak; maxV: Peak } {
  const xs = breaksOf(m), M: Peak[] = [], V: Peak[] = [];
  for (const x of xs) {
    M.push({ x, value: momentAt(m, x) });
    V.push({ x, value: shearAt(m, x), side: 'left' });
    if (x < m.L) V.push({ x, value: shearAt(m, x, true), side: 'right' });
  }
  for (let i = 1; i < xs.length; i++) {
    const x0 = xs[i - 1]!, w = xs[i]! - x0, on = m.segs.filter((g) => g.a <= x0 && g.b >= xs[i]!);
    const Q = on.reduce((t, g) => t + g.qI + (g.qJ - g.qI) * (x0 - g.a) / (g.b - g.a), 0);
    const K = on.reduce((t, g) => t + (g.qJ - g.qI) / (g.b - g.a), 0);
    const Vr = shearAt(m, x0, true);
    // Between the two cuts V(ξ) = Vr − Q·ξ − K·ξ²/2.
    const roots: number[] = [];
    if (K === 0) { if (Q !== 0) roots.push(Vr / Q); }
    else {
      const disc = Q * Q + 2 * K * Vr;
      if (disc >= 0) { const q = -(Q + Math.sign(Q || 1) * Math.sqrt(disc)); roots.push(q / K, q === 0 ? 0 : -2 * Vr / q); }
    }
    for (const xi of roots) if (xi > 0 && xi < w) M.push({ x: x0 + xi, value: momentAt(m, x0 + xi), stationary: true });
    if (K !== 0) { const xi = -Q / K; if (xi > 0 && xi < w) V.push({ x: x0 + xi, value: shearAt(m, x0 + xi), side: 'left', stationary: true }); }
  }
  const top = (list: Peak[]) => list.reduce((best, c) => (Math.abs(c.value) > Math.abs(best.value) ? c : best));
  return { M, V, maxM: top(M), maxV: top(V) };
}
/** The same diagrams by the trapezoid rule on q, n steps to a stretch: a check of the reference that shares none of its formulas. */
function byTrapezoids(m: Span, n = 4000): { maxM: number; maxV: number; atMaxM: number; endM: number } {
  const xs = breaksOf(m);
  let V = m.V0, M = m.M0, maxM = Math.abs(M), maxV = Math.abs(V), atMaxM = 0;
  for (let i = 1; i < xs.length; i++) {
    const x0 = xs[i - 1]!, x1 = xs[i]!, h = (x1 - x0) / n;
    const on = m.segs.filter((g) => g.a <= x0 && g.b >= x1);
    const q = (x: number) => on.reduce((t, g) => t + g.qI + (g.qJ - g.qI) * (x - g.a) / (g.b - g.a), 0);
    V -= m.pts.filter((p) => p.a === x0).reduce((t, p) => t + p.p, 0);
    maxV = Math.max(maxV, Math.abs(V));
    for (let j = 0; j < n; j++) {
      const a = x0 + j * h, next = V - (q(a) + q(a + h)) * h / 2;
      M += (V + next) * h / 2; V = next;
      if (Math.abs(M) > maxM) { maxM = Math.abs(M); atMaxM = a + h; }
      maxV = Math.max(maxV, Math.abs(V));
    }
  }
  return { maxM, maxV, atMaxM, endM: M };
}

/**
 * The largest moment on the deflected axis of a member held at its ends, under a compression N: the moment
 * bends it, the compression acts on that deflection and adds to the moment, and so on until it settles.
 */
function onDeflectedAxis(m: Span, compression: number, ei: number, n = 6000): number {
  const h = m.L / n, straight = Array.from({ length: n + 1 }, (_, i) => momentAt(m, i * h));
  let bent = straight;
  for (let pass = 0; pass < 12; pass++) {
    const turned = [0], fallen = [0];
    for (let i = 1; i <= n; i++) {
      turned.push(turned[i - 1]! + (bent[i - 1]! + bent[i]!) * h / 2);
      fallen.push(fallen[i - 1]! + turned[i - 1]! * h + (2 * bent[i - 1]! + bent[i]!) * h * h / 6);
    }
    bent = straight.map((v, i) => v + compression * (fallen[n]! * i / n - fallen[i]!) / ei);
  }
  return bent.reduce((top, v) => (Math.abs(v) > Math.abs(top) ? v : top));
}

// ── Loads as the cases below write them ──────────────────────────────────────────────────────────────────────

/** Loads of one load case on the beam: gravity stretches and point loads, and stretches across it (local y). */
interface CaseLoads { z?: Stretch[]; pz?: Point[]; y?: Stretch[] }
const FACTORS = { D: 1.2, L: 1.6 } as const;
const LENGTH = 6;
/** Two linear stretches from zero at the ends to `left` and `right` where they meet, at `a`. */
const meeting = (a: number, left: number, right = left): Stretch[] => [{ a: 0, b: a, qI: 0, qJ: left }, { a, b: LENGTH, qI: right, qJ: 0 }];
const uniform = (q: number): Stretch[] => [{ a: 0, b: LENGTH, qI: q, qJ: q }];
const scaled = (g: Stretch[], f: number): Stretch[] => g.map((s) => ({ ...s, qI: s.qI * f, qJ: s.qJ * f }));
/** What 1.2 D + 1.6 L puts on the beam, by superposition. */
function factored(D: CaseLoads, L: CaseLoads, plane: 'z' | 'y'): { segs: Stretch[]; pts: Point[] } {
  const of = (c: CaseLoads) => (plane === 'z' ? c.z : c.y) ?? [];
  const pts = plane === 'z' ? [...(D.pz ?? []).map((p) => ({ a: p.a, p: p.p * FACTORS.D })), ...(L.pz ?? []).map((p) => ({ a: p.a, p: p.p * FACTORS.L }))] : [];
  return { segs: [...scaled(of(D), FACTORS.D), ...scaled(of(L), FACTORS.L)], pts };
}

// ── The product, layer by layer ──────────────────────────────────────────────────────────────────────────────

function reset() {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); steelSheets.clear();
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
}
const caseOf = (type: 'D' | 'L') => modelStore.model.loadCases.find((c) => c.type === type)!.id;
const sectionOf = (name: string) => { const p = profileByName(name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
function put(element: number, type: 'D' | 'L', loads: CaseLoads): number[] {
  const c = caseOf(type), ids: number[] = [];
  for (const g of loads.z ?? []) ids.push(modelStore.addDistributedLoad3D(element, 0, 0, -g.qI, -g.qJ, g.a, g.b, c, { frame: 'global' }));
  for (const g of loads.y ?? []) ids.push(modelStore.addDistributedLoad3D(element, g.qI, g.qJ, 0, 0, g.a, g.b, c, { frame: 'global' }));
  for (const p of loads.pz ?? []) ids.push(modelStore.addPointLoadOnElement3D(element, p.a, 0, -p.p, c, { frame: 'global' } as never));
  return ids;
}
interface EndForces { length: number; nStart: number; vzStart: number; vzEnd: number; myStart: number; myEnd: number; vyStart: number; mzStart: number }
function solve(): (element: number) => EndForces {
  modelStore.model.combinations = [];
  modelStore.addCombination('1.2 D + 1.6 L', [{ caseId: caseOf('D'), factor: FACTORS.D }, { caseId: caseOf('L'), factor: FACTORS.L }]);
  const run = modelStore.solveCombinations3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(String(run));
  resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
  const forces = [...run.perCombo.values()][0]!.elementForces as unknown as Array<EndForces & { elementId: number }>;
  return (element) => forces.find((f) => f.elementId === element)!;
}
/** A 6 m IPE 300 along X, pinned at both ends and held against twist at the first. */
function simpleBeam(D: CaseLoads, L: CaseLoads) {
  reset();
  const steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 370 } as never);
  const section = sectionOf('IPE 300');
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(LENGTH, 0, 0);
  modelStore.addSupport(a, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
  modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } } as never);
  const element = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(element, steel); modelStore.updateElementSection(element, section);
  put(element, 'D', D); put(element, 'L', L);
  return { element, ends: solve()(element) };
}
/** One storey, 6 × 6 m, 4 m high: HEB 200 columns fixed at the base, IPE 300 beams, each beam with the loads given. */
function portal(D: CaseLoads, L: CaseLoads) {
  reset();
  const steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 370 } as never);
  const column = sectionOf('HEB 200'), beam = sectionOf('IPE 300');
  const plan = [[0, 0], [6, 0], [6, 6], [0, 6]] as const;
  const base = plan.map(([x, y]) => modelStore.addNode(x, y, 0)), top = plan.map(([x, y]) => modelStore.addNode(x, y, 4));
  base.forEach((n, i) => { const e = modelStore.addElement(n, top[i]!, 'frame'); modelStore.updateElementSection(e, column); modelStore.updateElementMaterial(e, steel); modelStore.addSupport(n, 'fixed3d' as never); });
  const loadIds: number[] = [];
  const beams = top.map((n, i) => { const e = modelStore.addElement(n, top[(i + 1) % 4]!, 'frame'); modelStore.updateElementSection(e, beam); modelStore.updateElementMaterial(e, steel); loadIds.push(...put(e, 'D', D), ...put(e, 'L', L)); return e; });
  return { beams, loadIds, ends: solve() };
}
interface Station { x: number; t: number; vz: number; my: number; vy: number; mz: number }
/** The stations the steel design reads for the member, as `store/steel-check.ts` asks for them. */
function stationsOf(element: number): Station[] {
  const { perCombo, combinations } = steelDemandBasis();
  const model = { elements: modelStore.elements, nodes: modelStore.nodes, sections: modelStore.sections, materials: modelStore.materials, supports: modelStore.supports, designData: modelStore.designData };
  return computeStationDemands(perCombo, combinations, model as never).stations.get(element)!.comboResults[0]!.stations as unknown as Station[];
}
const rowsOf = (code: SteelSheetCode, element: number) => checkerFor(code).check([element]).get(element)!.rows;

// ── What is held ─────────────────────────────────────────────────────────────────────────────────────────────

/** Relative to the larger of the value and 1: the forces here are tens of kN and kNm. */
const TOL = 1e-6;
/** How far a station may sit from the place it stands for, m: a stationary point a hair from a cut is that cut's. */
const TOL_X = 1e-6;
const close = (a: number, b: number) => Math.abs(Math.abs(a) - Math.abs(b)) <= TOL * Math.max(1, Math.abs(b));
const largest = (stations: Station[], of: (s: Station) => number) => stations.reduce((best, s) => (Math.abs(of(s)) > Math.abs(of(best)) ? s : best));
const describePeak = (p: Peak) => `${p.value.toFixed(6)} at x = ${p.x.toFixed(6)} m${p.side === 'right' ? ' (right of the cut)' : ''}`;

/**
 * The stations carry every peak of the reference, where it is, and nothing larger than its largest. Moments
 * are compared by size. Shears keep their sign, taken from the first station, so that at a jump the value
 * on each side has to be there.
 */
function expectStations(stations: Station[], ref: Span, moment: (s: Station) => number, shear: (s: Station) => number) {
  const { M, V, maxM, maxV } = peaks(ref);
  const top = largest(stations, moment);
  expect(close(moment(top), maxM.value), `largest moment read ${moment(top)} at x = ${top.x} m; the governing one is ${describePeak(maxM)}`).toBe(true);
  expect(close(shear(largest(stations, shear)), maxV.value), `largest shear read ${shear(largest(stations, shear))}; the governing one is ${describePeak(maxV)}`).toBe(true);
  const first = stations.reduce((a, s) => (s.x < a.x ? s : a));
  const sign = Math.sign(shear(first)) * Math.sign(shearAt(ref, 0, true)) || 1;
  const sameShear = (s: Station, p: Peak) => Math.abs(sign * shear(s) - p.value) <= TOL * Math.max(1, Math.abs(p.value));
  const missing: string[] = [];
  for (const p of M) if (!stations.some((s) => Math.abs(s.x - p.x) <= TOL_X && close(moment(s), p.value))) missing.push(`M ${describePeak(p)}`);
  for (const p of V) if (!stations.some((s) => Math.abs(s.x - p.x) <= TOL_X && sameShear(s, p))) missing.push(`V ${describePeak(p)}`);
  expect(missing, 'peaks of the reference with no station that carries them').toEqual([]);
}
/** The codes that amplify the moment inside their own interaction: their bending row reads the straight axis. */
const OWN_FACTOR = new Set<SteelSheetCode>(['en1993-1-1', 'is800-2007', 'ce2021-steel', 'ntc2018-steel']);
/** IPE 300, E = 200 GPa, kNm². */
const EI = () => 200000 * 1000 * modelStore.sections.get(modelStore.elements.get([...modelStore.elements.keys()].at(-1)!)!.sectionId)!.iy!;
const governing = (code: SteelSheetCode, ref: Span, compression: number) => (OWN_FACTOR.has(code) ? peaks(ref).maxM.value : onDeflectedAxis(ref, compression, EI()));
/** CIRSOC 301 puts the member's largest moment against F.2 and its largest shear against G.2. */
function expectSheetDemands(element: number, ref: Span, compression = 0) {
  const { maxM, maxV } = peaks(ref);
  const rows = rowsOf('cirsoc301-2018', element);
  const flexure = rows.find((r) => r.clause === 'F.2'), shear = rows.find((r) => r.clause === 'G.2');
  expect(flexure?.demand, `F.2 against the governing moment ${describePeak(maxM)}; rows: ${rows.map((r) => `${r.clause} ${r.demand}`).join(' | ')}`).toBeDefined();
  expect(close(flexure!.demand!, governing('cirsoc301-2018', ref, compression)), `F.2 reads ${flexure!.demand}; the governing moment is ${describePeak(maxM)}`).toBe(true);
  expect(close(shear!.demand!, maxV.value), `G.2 reads ${shear?.demand}; the governing shear is ${describePeak(maxV)}`).toBe(true);
}

// ── The cases ────────────────────────────────────────────────────────────────────────────────────────────────

/** A place off the eleven regular stations: between those at 2.4 and 3.0 m. */
const OFF = 2.7;
/** Peaks that make the shear vanish where the stretches meet at `a`: qL·a² = qR·(L − a)². */
const balanced = (a: number, k: number): Stretch[] => meeting(a, k * (LENGTH - a) ** 2 / 3, k * a ** 2 / 3);
const balancedSteps = (a: number, k: number): Stretch[] => [{ a: 0, b: a, qI: k * (LENGTH - a) ** 2 / 9, qJ: k * (LENGTH - a) ** 2 / 9 }, { a, b: LENGTH, qI: k * a ** 2 / 9, qJ: k * a ** 2 / 9 }];

/** A short stretch that fades to zero: a heavy load on a small footprint. */
const patch = (a: number, b: number, q: number): Stretch[] => [{ a, b, qI: q, qJ: 0 }];

interface Case { name: string; D: CaseLoads; L: CaseLoads }
const PANEL: Case = { name: 'the panel load: two triangles meeting at midspan, D 1.5 and L 2.5 kN/m²', D: { z: meeting(3, 4.5) }, L: { z: meeting(3, 7.5) } };
const UNIFORM: Case = { name: 'control: uniform load of the same resultant', D: { z: uniform(2.25) }, L: { z: uniform(3.75) } };
const GRAVITY: Case[] = [
  UNIFORM,
  PANEL,
  { name: 'the panel load with 10 % more on the left: the moment peaks left of the meeting', D: { z: meeting(3, 4.95, 4.5) }, L: { z: meeting(3, 8.25, 7.5) } },
  { name: 'the panel load with 10 % more on the right: the moment peaks right of the meeting', D: { z: meeting(3, 4.5, 4.95) }, L: { z: meeting(3, 7.5, 8.25) } },
  { name: 'one part in a million more on the left: the peak a hair from the meeting', D: { z: meeting(3, 4.5 * (1 + 1e-6), 4.5) }, L: { z: meeting(3, 7.5 * (1 + 1e-6), 7.5) } },
  { name: 'one part in a million more on the right', D: { z: meeting(3, 4.5, 4.5 * (1 + 1e-6)) }, L: { z: meeting(3, 7.5, 7.5 * (1 + 1e-6)) } },
  { name: 'a point load where the triangles meet: the shear jumps there and is read on both sides', D: { z: meeting(3, 4.5) }, L: { z: meeting(3, 7.5), pz: [{ a: 3, p: 10 }] } },
  { name: `a point load at ${OFF} m on top of the panel load: the moment peaks under it, off the regular stations, with a jump in shear`, D: { z: meeting(3, 4.5), pz: [{ a: OFF, p: 20 }] }, L: { z: meeting(3, 7.5) } },
  { name: 'a short heavy stretch from 2.5 to 2.9 m on top of the panel load: the moment peaks inside it, between two cuts', D: { z: [...meeting(3, 4.5), ...patch(2.5, 2.9, 45)] }, L: { z: [...meeting(3, 7.5), ...patch(2.5, 2.9, 75)] } },
  { name: 'one triangle over the whole span, fading to zero at the far end: the moment peaks at L·(1 − 1/√3)', D: { z: [{ a: 0, b: LENGTH, qI: 4.5, qJ: 0 }] }, L: { z: [{ a: 0, b: LENGTH, qI: 7.5, qJ: 0 }] } },
  { name: `triangles meeting at ${OFF} m with the moment peaking where they meet`, D: { z: balanced(OFF, 1.5) }, L: { z: balanced(OFF, 2.5) } },
  { name: `two uniform stretches meeting at ${OFF} m with the moment peaking where they meet`, D: { z: balancedSteps(OFF, 1.5) }, L: { z: balancedSteps(OFF, 2.5) } },
];
/** A beam with the panel load across it (wind on a wall panel, local y) and a point load off the regular stations (a secondary beam). */
const ACROSS: Case = { name: `panel load across the beam and a point load at ${OFF} m`, D: { y: meeting(3, 4.5), pz: [{ a: OFF, p: 20 }] }, L: { y: meeting(3, 7.5) } };

function CASES_FOR_REFERENCE(): Array<[string, Span]> {
  return GRAVITY.map((c) => { const f = factored(c.D, c.L, 'z'); return [c.name, simplySupported(LENGTH, f.segs, f.pts)] as [string, Span]; });
}

// ── The reference, checked ───────────────────────────────────────────────────────────────────────────────────

describe('the reference the cases are held to', () => {
  const w = FACTORS.D * 4.5 + FACTORS.L * 7.5;
  it('two triangles meeting at midspan: M = w·L²/12 at L/2, V = w·L/4 at the ends', () => {
    const { maxM, maxV } = peaks(simplySupported(LENGTH, meeting(3, w), []));
    expect(maxM.value).toBeCloseTo(w * LENGTH ** 2 / 12, 9); expect(maxM.x).toBeCloseTo(3, 9);
    expect(Math.abs(maxV.value)).toBeCloseTo(w * LENGTH / 4, 9);
    expect(w * LENGTH / 4).toBeCloseTo(26.1, 9);
  });
  it('a uniform load: M = q·L²/8 at L/2, V = q·L/2', () => {
    const { maxM, maxV } = peaks(simplySupported(LENGTH, uniform(8.7), []));
    expect(maxM.value).toBeCloseTo(8.7 * 36 / 8, 9); expect(maxM.x).toBeCloseTo(3, 9); expect(Math.abs(maxV.value)).toBeCloseTo(26.1, 9);
  });
  it('a load growing from zero to q: M = q·L²/(9·√3) at L/√3', () => {
    const { maxM, maxV } = peaks(simplySupported(LENGTH, [{ a: 0, b: LENGTH, qI: 0, qJ: 10 }], []));
    expect(maxM.value).toBeCloseTo(10 * 36 / (9 * Math.sqrt(3)), 9); expect(maxM.x).toBeCloseTo(LENGTH / Math.sqrt(3), 9); expect(maxM.stationary).toBe(true);
    expect(maxV.value).toBeCloseTo(-20, 9); expect(maxV.x).toBe(LENGTH);
  });
  it('a point load at a: M = P·a·b/L under it, and the shear jumps from P·b/L to −P·a/L', () => {
    const { maxM, V } = peaks(simplySupported(LENGTH, [], [{ a: 2.7, p: 20 }]));
    expect(maxM.value).toBeCloseTo(20 * 2.7 * 3.3 / 6, 9); expect(maxM.x).toBe(2.7);
    expect(V.filter((p) => p.x === 2.7).map((p) => [p.side, Math.round(p.value * 1e9) / 1e9])).toEqual([['left', 11], ['right', -9]]);
  });
  it('a uniform load and a compression: M = q·(sec(kL/2) − 1)/k²', () => {
    for (const share of [0.01, 0.2]) {
      const ei = 1000, compression = share * Math.PI ** 2 * ei / 36, k = Math.sqrt(compression / ei);
      expect(onDeflectedAxis(simplySupported(LENGTH, uniform(8.7), []), compression, ei)).toBeCloseTo(8.7 * (1 / Math.cos(k * 3) - 1) / k ** 2, 5);
    }
  });
  it.each(CASES_FOR_REFERENCE())('%s: the trapezoid rule on the load gives the same peaks', (_name, span) => {
    const exact = peaks(span), numeric = byTrapezoids(span);
    expect(numeric.maxM).toBeCloseTo(Math.abs(exact.maxM.value), 4);
    expect(numeric.maxV).toBeCloseTo(Math.abs(exact.maxV.value), 6);
    expect(Math.abs(numeric.atMaxM - exact.maxM.x)).toBeLessThan(0.02);
    expect(numeric.endM).toBeCloseTo(0, 4);
  });
});

describe('a simply supported beam: the stations and the rows carry the governing moment and shear', () => {
  beforeAll(async () => { await initSolver(); }, 60_000);
  afterAll(() => { uiStore.analysisMode = '3d'; });

  it.each(GRAVITY)('$name', ({ D, L }) => {
    const f = factored(D, L, 'z'), ref = simplySupported(LENGTH, f.segs, f.pts);
    const { element, ends } = simpleBeam(D, L);
    // The solver: the end shear statics gives.
    expect(close(ends.vzStart, ref.V0), `end shear ${ends.vzStart} against ${ref.V0}`).toBe(true);
    // The stations.
    expectStations(stationsOf(element), ref, (s) => s.my, (s) => s.vz);
    // The sheet.
    expectSheetDemands(element, ref);
  });

  it(`${ACROSS.name}: both planes are read`, () => {
    const fz = factored(ACROSS.D, ACROSS.L, 'z'), fy = factored(ACROSS.D, ACROSS.L, 'y');
    const vertical = simplySupported(LENGTH, fz.segs, fz.pts), across = simplySupported(LENGTH, fy.segs, fy.pts);
    const { element, ends } = simpleBeam(ACROSS.D, ACROSS.L);
    expect(close(ends.vzStart, vertical.V0)).toBe(true);
    expect(close(ends.vyStart, across.V0)).toBe(true);
    const stations = stationsOf(element);
    expectStations(stations, vertical, (s) => s.my, (s) => s.vz);
    expectStations(stations, across, (s) => s.mz, (s) => s.vy);
    // Under the point load, off the regular stations: P·a·b/L.
    expect(peaks(vertical).maxM.value).toBeCloseTo(FACTORS.D * 20 * OFF * (LENGTH - OFF) / LENGTH, 9);
    const rows = rowsOf('cirsoc301-2018', element);
    expect(rows.some((r) => r.demand !== undefined && close(r.demand, peaks(vertical).maxM.value)), `no row carries the moment under the point load; rows: ${rows.map((r) => `${r.clause} ${r.demand}`).join(' | ')}`).toBe(true);
  });
});

describe('the 6 × 6 m frame with the panel load on its four beams', () => {
  beforeAll(async () => { await initSolver(); }, 60_000);
  afterAll(() => { uiStore.analysisMode = '3d'; });

  /** The beam's diagrams from the solver's forces at its first end, closed against those at the other. */
  function frameReference(ends: EndForces, c: Case): Span {
    const f = factored(c.D, c.L, 'z');
    const closes = (m: Span) => close(shearAt(m, LENGTH), ends.vzEnd) && close(momentAt(m, LENGTH), ends.myEnd);
    const as = (sign: 1 | -1): Span => ({ L: LENGTH, ...f, V0: sign * ends.vzStart, M0: sign * ends.myStart });
    const ref = closes(as(1)) ? as(1) : as(-1);
    expect(closes(ref), `the loads do not take the forces at one end (V ${ends.vzStart}, M ${ends.myStart}) to those at the other (V ${ends.vzEnd}, M ${ends.myEnd})`).toBe(true);
    return ref;
  }

  it.each([UNIFORM, PANEL])('$name: end shear 26.1 kN, and every beam read where its moment and its shear govern', (c) => {
    const { beams, ends } = portal(c.D, c.L);
    for (const beam of beams) {
      expect(Math.abs(ends(beam).vzStart)).toBeCloseTo((FACTORS.D * 1.5 + FACTORS.L * 2.5) * 9 / 2, 6);
      const ref = frameReference(ends(beam), c);
      expectStations(stationsOf(beam), ref, (s) => s.my, (s) => s.vz);
      expectSheetDemands(beam, ref, -ends(beam).nStart);
    }
  });

  describe.each([UNIFORM, PANEL])('$name', (c) => {
    it.each(STEEL_SHEET_CODE_LIST)('%s: each beam has a row against its governing moment', (code) => {
      const { beams, ends } = portal(c.D, c.L);
      for (const beam of beams) {
        const ref = frameReference(ends(beam), c), { maxM } = peaks(ref), read = governing(code, ref, -ends(beam).nStart);
        const rows = rowsOf(code, beam);
        expect(rows.length, 'rows').toBeGreaterThan(0);
        expect(rows.some((r) => r.demand !== undefined && close(r.demand, read)), `no row carries ${read}, from ${describePeak(maxM)} on the straight axis; rows: ${rows.map((r) => `${r.clause ?? r.titleKey} ${r.demand}`).join(' | ')}`).toBe(true);
      }
    });
  });

  it('a sheet checked on one set of loads does not stand for the next: after the panel load replaces a uniform one, what shows is its check or a refusal that says so', async () => {
    const { beams, loadIds } = portal(UNIFORM.D, UNIFORM.L);
    await steelSheets.verify();
    expect(steelSheets.error).toBeNull();
    expect(steelSheets.sheet).not.toBeNull();
    expect(steelSheets.outOfDate).toBe(false);
    const before = rowsOf('cirsoc301-2018', beams[0]!).find((r) => r.clause === 'F.2')!.demand!;

    modelStore.removeLoads(loadIds);
    for (const beam of beams) { put(beam, 'D', PANEL.D); put(beam, 'L', PANEL.L); }
    const ends = solve();
    // The sheet of the uniform load is still there, marked as out of date.
    expect(steelSheets.sheet === null || steelSheets.outOfDate).toBe(true);

    let thrown: unknown = null;
    try { await steelSheets.verify(); } catch (err) { thrown = err; }
    expect(thrown, 'the check ended in an exception the sheet does not show').toBeNull();
    expect(steelSheets.busy).toBe(false);
    const current = steelSheets.sheet !== null && !steelSheets.outOfDate;
    if (current) {
      // The sheet is the new loads': the moment it checks is theirs.
      const ref = frameReference(ends(beams[0]!), PANEL), { maxM } = peaks(ref);
      const after = rowsOf('cirsoc301-2018', beams[0]!).find((r) => r.clause === 'F.2')!.demand!;
      expect(close(after, governing('cirsoc301-2018', ref, -ends(beams[0]!).nStart)), `F.2 reads ${after} after the change (it read ${before}); the governing moment is ${describePeak(maxM)}`).toBe(true);
      expect(steelSheets.error).toBeNull();
    } else {
      // No sheet of these loads: the page has to say why, and the old one may not pass for current.
      expect(steelSheets.error, 'no current sheet and no message').not.toBeNull();
    }
  }, 120_000);
});
