/**
 * A bounded 3D bank: small crane sheds solved for every wheel position along the rail (every 0.25 m,
 * the second crane every metre), against the positions the enumeration draws (`cranePatterns` on the
 * model's own runway beams). Vertical wheel loads only, trolley on the low rail. Per member: the
 * largest axial force and end moments, and for runway beams the largest moment inside the span.
 * Run on demand: npx vitest run --config vitest.measure.config.ts crane-bank-3d.
 */
import { it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { cranePatterns, craneStations, leastWheelLoadKn, type CraneInput, type Runway } from '../crane-loads';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { solveCombinations3DParallel } from '../../engine/solver-service';
import { criticalDiagramStations3D, evaluateDiagramAt } from '../../engine/diagrams-3d';
import type { AnalysisResults3D } from '../../engine/types-3d';

const Z = (n: { z?: number }) => n.z ?? 0;
const CRANE: CraneInput = { capacityT: 10, wheelLoadKn: 80, leastWheelLoadKn: 25, trolleyT: 2, wheelBaseM: 3, operation: 'cab' };
const LIGHT = leastWheelLoadKn(CRANE);

type Variant = { label: string; input: Record<string, unknown>; edit?: () => void; twoCranes?: boolean };

/** The model's runway lines, from its runway beams by their ends and the generator's role. */
function runwaysOf(topology: { nodes: Array<{ x: number; y: number; z: number }>; members: Array<{ a: number; b: number; role?: string }> }, width: number, spans: number) {
  const K = (x: number, y: number, z: number) => `${x.toFixed(3)}:${y.toFixed(3)}:${z.toFixed(3)}`;
  const role = new Map(topology.members.map((g) => [[K(topology.nodes[g.a]!.x, topology.nodes[g.a]!.y, topology.nodes[g.a]!.z), K(topology.nodes[g.b]!.x, topology.nodes[g.b]!.y, topology.nodes[g.b]!.z)].sort().join('|'), g.role]));
  const m = modelStore.model;
  const out: Runway[] = [];
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    if (role.get([K(a.x, a.y, Z(a)), K(b.x, b.y, Z(b))].sort().join('|')) !== 'craneBeam') continue;
    const [lo, hi] = a.y <= b.y ? [a, b] : [b, a];
    const spanW = width / spans, span = Math.min(spans, Math.floor(lo.x / spanW) + 1);
    const side = lo.x - (span - 1) * spanW < spanW / 2 ? 'low' as const : 'high' as const;
    out.push({ elementId: e.id, y0: lo.y, y1: hi.y, x: lo.x, nodeAtY0: lo.id, nodeAtY1: hi.id, span, side, railAboveM: 0 });
  }
  return out;
}

/** A wheel's load on the runway beam under it: a point load on the beam, down. */
function wheelLoads(runways: Runway[], span: number, wheelsY: readonly number[], caseId: number) {
  const loads: Array<{ type: 'pointOnElement3d'; data: Record<string, unknown> }> = [];
  for (const side of ['low', 'high'] as const) {
    const line = runways.filter((r) => r.span === span && r.side === side).sort((p, q) => p.y0 - q.y0);
    const w = side === 'low' ? CRANE.wheelLoadKn : LIGHT;
    for (const y of wheelsY) {
      const r = line.find((x) => y >= x.y0 - 1e-9 && y <= x.y1 + 1e-9) ?? line.at(-1)!;
      const el = modelStore.elements.get(r.elementId)!;
      const fromI = modelStore.nodes.get(el.nodeI)!.y <= modelStore.nodes.get(el.nodeJ)!.y;
      const along = Math.min(Math.max(fromI ? y - r.y0 : r.y1 - y, 0), r.y1 - r.y0);
      loads.push({ type: 'pointOnElement3d', data: { id: 0, elementId: r.elementId, a: along, py: 0, pz: 0, px: 0, frame: 'global', fz: -w, caseId } as never });
    }
  }
  return loads;
}

/** Each member's demands in one solve: axial force, end moments, and a runway beam's largest moment inside its span. */
function demands(res: AnalysisResults3D, runwayIds: Set<number>) {
  const out = new Map<number, { n: number; m: number }>();
  for (const f of res.elementForces) {
    let m = Math.max(Math.abs(f.myStart), Math.abs(f.myEnd), Math.abs(f.mzStart), Math.abs(f.mzEnd));
    if (runwayIds.has(f.elementId)) for (const st of criticalDiagramStations3D(f)) m = Math.max(m, Math.abs(evaluateDiagramAt(f, 'momentY', st.t, st.right)), Math.abs(evaluateDiagramAt(f, 'momentZ', st.t, st.right)));
    out.set(f.elementId, { n: Math.max(Math.abs(f.nStart), Math.abs(f.nEnd)), m });
  }
  return out;
}

async function solvePositions(positions: Array<Array<{ span: number; wheels: readonly number[] }>>, runways: Runway[]) {
  const m = modelStore.model;
  const runwayIds = new Set(runways.map((r) => r.elementId));
  const cases = positions.map((_, k) => ({ id: 800000 + k, name: `p${k}`, type: 'L' }));
  let id = 9_000_000;
  const loads = positions.flatMap((p, k) => p.flatMap((c) => wheelLoads(runways, c.span, c.wheels, 800000 + k))).map((l) => ({ ...l, data: { ...l.data, id: id++ } as Record<string, unknown> & { id: number } }));
  // The point loads carry fz in the global frame: written as the store writes a global point load.
  const fixed = loads.map((l) => { const d = l.data as Record<string, unknown>; return { type: l.type, data: { id: d.id, elementId: d.elementId, a: d.a, py: 0, pz: d.fz, frame: 'global', caseId: d.caseId } }; });
  const combos = cases.map((c, k) => ({ id: 900000 + k, name: c.name, factors: [{ caseId: c.id, factor: 1 }] }));
  const best = new Map<number, { n: number; m: number }>();
  for (let k = 0; k < combos.length; k += 60) {
    const chunk = combos.slice(k, k + 60), named = new Set(chunk.map((c) => c.factors[0]!.caseId));
    const analysis = { nodes: m.nodes, elements: m.elements, supports: m.supports, loads: fixed.filter((l) => named.has(l.data.caseId as number)), loadCases: cases.filter((c) => named.has(c.id)), materials: m.materials, sections: m.sections, analysis: m.analysis, groups: m.groups, plates: m.plates, quads: m.quads, constraints: m.constraints, connectors: m.connectors };
    const r = await solveCombinations3DParallel(analysis as never, analysis.loadCases as never, chunk as never, false, false);
    if (!r || typeof r === 'string') throw new Error(String(r));
    for (const c of chunk) {
      const res = r.perCombo.get(c.id) as AnalysisResults3D;
      expect(res.nonlinear?.converged ?? true).toBe(true);
      for (const [eid, d] of demands(res, runwayIds)) {
        const b = best.get(eid) ?? { n: 0, m: 0 };
        best.set(eid, { n: Math.max(b.n, d.n), m: Math.max(b.m, d.m) });
      }
    }
  }
  return best;
}

it('the enumeration against every wheel position, member by member, on small crane sheds', async () => {
  await initSolver();
  uiStore.analysisMode = 'pro';
  const base = { span_m: 12, bay_m: 5, frames: 5, clear_height_m: 7, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, dead_load: 0.25, live_load: 0.96, interpretation: 'bank', crane: { rail_height_m: 5.5, capacity_t: 10, wheel_load_kn: 80, least_wheel_load_kn: 25, trolley_t: 2, wheel_base_m: 3 } };
  const heavier = (pred: (x: number, y: number) => boolean, name: string) => () => {
    const m = modelStore.model;
    const section = [...m.sections.values()].find((s) => s.name === name) ?? null;
    const sid = section ? section.id : modelStore.addSection({ name, a: 0.0118, iy: 1.6e-4, iz: 5.7e-5, j: 1e-6 } as never);
    for (const e of m.elements.values()) {
      const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
      if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && pred(a.x, a.y)) modelStore.updateElement(e.id, { sectionId: sid });
    }
  };
  const variants: Variant[] = [
    { label: 'equal bays (end bays braced)', input: base },
    { label: 'a longer bay: frames from y = 10 moved 1.5 m', input: base, edit: () => { for (const n of [...modelStore.nodes.values()]) if (n.y > 9.99) modelStore.updateNode(n.id, n.x, n.y + 1.5, n.z); } },
    { label: 'stiffer columns at the frame y = 10', input: base, edit: heavier((_, y) => Math.abs(y - 10) < 1e-6, 'BANK HEAVY') },
    { label: 'two cranes, two spans, positions independent', input: { ...base, spans: 2, frames: 4 }, twoCranes: true },
  ];
  const report: Array<Record<string, unknown>> = [];
  for (const v of variants) {
    modelStore.clear();
    const { spec, topology } = parseShed(v.input);
    placeGenerated(spec, '2026-12-18T00:00:00Z');
    const spans = (v.input.spans as number) ?? 1, width = spans * 12;
    // The runway beams found by the generator's geometry before an edit moves their nodes; their ends read after it.
    const found = runwaysOf(topology, width, spans);
    v.edit?.();
    const runways = found.map((r) => {
      const a = modelStore.nodes.get(r.nodeAtY0)!, b = modelStore.nodes.get(r.nodeAtY1)!;
      return { ...r, y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) };
    });
    const lo = Math.min(...runways.map((r) => r.y0)), hi = Math.max(...runways.map((r) => r.y1));
    const frames = [...new Set(runways.flatMap((r) => [r.y0, r.y1]).map((y) => +y.toFixed(6)))].sort((a, b) => a - b);
    const plan = cranePatterns({ ...CRANE, code: 'cirsoc' }, runways, craneStations(frames));
    const drawn = [...new Map(plan.patterns.map((p) => [p.wheelsY.join(','), p.wheelsY])).values()];
    const along = (step: number) => { const out: number[][] = []; for (let a = lo; a <= hi - 3 + 1e-9; a += step) out.push([a, a + 3]); return out; };
    let exhaustive: Array<Array<{ span: number; wheels: readonly number[] }>>;
    let enumerated: Array<Array<{ span: number; wheels: readonly number[] }>>;
    if (!v.twoCranes) {
      exhaustive = along(0.25).map((w) => [{ span: 1, wheels: w }]);
      enumerated = drawn.map((w) => [{ span: 1, wheels: w }]);
    } else {
      const grid = along(1);
      exhaustive = grid.flatMap((w1) => grid.map((w2) => [{ span: 1, wheels: w1 }, { span: 2, wheels: w2 }]));
      enumerated = [...drawn.map((w) => [{ span: 1, wheels: w }, { span: 2, wheels: w }]), ...drawn.map((w) => [{ span: 1, wheels: w }]), ...drawn.map((w) => [{ span: 2, wheels: w }])];
    }
    const t0 = performance.now();
    const all = await solvePositions(exhaustive, runways), got = await solvePositions(enumerated, runways);
    const short: Array<Record<string, unknown>> = [];
    const runwayIds = new Set(runways.map((r) => r.elementId));
    for (const [eid, d] of all) {
      const g = got.get(eid) ?? { n: 0, m: 0 };
      const e = modelStore.elements.get(eid)!, a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      const kind = runwayIds.has(eid) ? 'runway beam' : Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 ? 'column' : 'other';
      for (const q of ['n', 'm'] as const) {
        if (d[q] < 1) continue;
        const ratio = g[q] / d[q];
        if (ratio < 0.98) short.push({ element: eid, kind, quantity: q, at: [a.x, a.y, Z(a), b.x, b.y, Z(b)], exhaustive: +d[q].toFixed(2), enumerated: +g[q].toFixed(2), ratio: +ratio.toFixed(3) });
      }
    }
    const byKind: Record<string, { members: number; short: number; worst: number }> = {};
    for (const s of short) { const k = `${s.kind} ${s.quantity}`; const b = byKind[k] ?? { members: 0, short: 0, worst: 1 }; b.short++; b.worst = Math.min(b.worst, s.ratio as number); byKind[k] = b; }
    const globalMax = (q: 'n' | 'm', kind: string) => {
      const ids = [...all.keys()].filter((eid) => { const e = modelStore.elements.get(eid)!, a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return kind === 'runway beam' ? runwayIds.has(eid) : Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6; });
      const ex = Math.max(...ids.map((i) => all.get(i)![q])), en = Math.max(...ids.map((i) => got.get(i)?.[q] ?? 0));
      return { exhaustive: +ex.toFixed(2), enumerated: +en.toFixed(2), ratio: +(en / ex).toFixed(4) };
    };
    report.push({
      variant: v.label, positions: { exhaustive: exhaustive.length, enumerated: enumerated.length }, stations: craneStations(frames), seconds: Math.round((performance.now() - t0) / 1000),
      setMaxima: { columnAxial: globalMax('n', 'column'), columnMoment: globalMax('m', 'column'), runwayMoment: globalMax('m', 'runway beam') },
      membersShort: short.length, byKind, worstShort: short.sort((p, q) => (p.ratio as number) - (q.ratio as number)).slice(0, 6),
    });
    console.log(`[bank3d] ${v.label}: ${short.length} member demands below 98 %`);
  }
  console.log(JSON.stringify(report));
  if (process.env.BANK3D_OUT) writeFileSync(process.env.BANK3D_OUT, JSON.stringify(report, null, 1));
  expect(report.length).toBe(variants.length);
}, 3 * 3_600_000);
