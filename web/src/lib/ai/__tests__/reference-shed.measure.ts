/**
 * The reference shed, rebuilt with every parameter below so it can be run again: two 30 m spans,
 * 50 m long, 11 frames at 5 m, latticed columns, a 15 t crane per span on rails at 8 m, Buenos Aires,
 * V = 45 m/s, exposure C, enclosed, zone 0, roof dead load 0.25 kN/m² and live load 0.96 kN/m², at
 * clear heights of 10 and 11 m. A screen recording showed a shed like it; that model was not kept, so
 * the recording's figure (HISTORY) is reported beside, never asserted. Run on demand:
 * npx vitest run --config vitest.measure.config.ts reference-shed.
 *
 * The combinations are solved in chunks, each with the cases its combinations name, and only what
 * is checked is kept, so the run's memory does not grow with their number. Checked, and failing the
 * run when not so: the cases and combinations solved are exactly the model's; every factor names a
 * case; every result is finite; no load goes unaccounted; the self-weight is the members' own; every
 * case and combination is in equilibrium, forces against a force scale and moments against that scale
 * times the model's size. Reported: counts by family, the time and memory, the equilibrium errors
 * unrounded, and the governing reactions, displacements and member forces with where they are.
 */
import { describe, it, expect } from 'vitest';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { craneCaseCount, stationPositions } from '../crane-loads';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { solveCombinations3DParallel } from '../../engine/solver-service';
import { staticsCheck } from '../../engine/statics-check';
import { criticalDiagramStations3D, evaluateDiagramAt, type Diagram3DKind } from '../../engine/diagrams-3d';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { REFERENCE_SHED } from './reference-shed-input';

/** What the screen recording showed, for the record: its model is not available. */
export const HISTORY = { recordingUpliftKn: 239.7 };
const CHUNK = 250;

type R6 = { fx: number; fy: number; fz: number; mx: number; my: number; mz: number };
const KEYS = ['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const;
const zero = (): R6 => ({ fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 });
const add = (a: R6, b: R6, k = 1): R6 => ({ fx: a.fx + k * b.fx, fy: a.fy + k * b.fy, fz: a.fz + k * b.fz, mx: a.mx + k * b.mx, my: a.my + k * b.my, mz: a.mz + k * b.mz });
const Z = (n: { z?: number }) => n.z ?? 0;

/** Every number finite, nested arrays and objects included; a null where a number goes is what NaN or ±Inf crossed JSON as. */
function finite(r: AnalysisResults3D): boolean {
  const ok = (v: unknown): boolean => v === null ? false : typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) ? v.every(ok) : typeof v === 'object' ? Object.values(v as object).every(ok) : true;
  return r.reactions.every(ok) && r.displacements.every(ok) && r.elementForces.every(ok);
}

describe('the reference shed', () => {
  // A small shed first (one span, three frames): the same checks in minutes, to try the measure itself.
  const runs = [
    { label: 'small shed', input: { ...REFERENCE_SHED, span_m: 12, spans: 1, frames: 3, clear_height_m: 8 }, cranes: 1, frames: 3 },
    ...[10, 11].map((clear) => ({ label: `${clear} m`, input: { ...REFERENCE_SHED, clear_height_m: clear }, cranes: 2, frames: 11 })),
  ];
  for (const run of runs) {
    const clear = run.label;
    it(`the reference shed at ${run.label} solves every case and combination, balances and says where it lifts`, async () => {
      await initSolver();
      uiStore.analysisMode = 'pro';
      const input = run.input;
      const { spec, topology } = parseShed(input);
      modelStore.clear();
      const t0 = performance.now();
      placeGenerated(spec, '2026-12-17T00:00:00Z');
      const placed = performance.now();
      const m = modelStore.model;
      const cases = m.loadCases, combos = m.combinations;
      const caseIds = new Set(cases.map((c) => c.id));
      const typeOf = new Map(cases.map((c) => [c.id, c.type]));
      const byType: Record<string, number> = {};
      for (const c of cases) byType[c.type] = (byType[c.type] ?? 0) + 1;
      // The crane's count from the enumeration's own formula over the wheel positions at its frames.
      const crane = craneCaseCount(run.cranes, stationPositions(run.frames));
      expect(byType.L).toBe(crane.column + crane.runway);

      // Every factor names a case of the model, finite and not zero; the crane enters at 1,0 or 1,6.
      const family = new Map<string, number>();
      for (const c of combos) {
        for (const f of c.factors) {
          expect(caseIds.has(f.caseId), `${c.name}: case ${f.caseId}`).toBe(true);
          expect(Number.isFinite(f.factor) && f.factor !== 0).toBe(true);
          if (typeOf.get(f.caseId) === 'L') expect([1, 1.6]).toContain(Math.abs(f.factor));
        }
        const k = c.factors.map((f) => `${Math.abs(f.factor)}${typeOf.get(f.caseId)}`).sort().join(' + ');
        family.set(k, (family.get(k) ?? 0) + 1);
      }

      // Chunks: the combinations of a few crane cases at a time, with the cases they name.
      const order = [...combos].sort((a, b) => {
        const k = (c: typeof a) => c.factors.find((f) => typeOf.get(f.caseId) === 'L')?.caseId ?? -1;
        return k(a) - k(b);
      });
      const analysis = { nodes: m.nodes, elements: m.elements, supports: m.supports, loads: m.loads, loadCases: cases, materials: m.materials, sections: m.sections, analysis: m.analysis, groups: m.groups, plates: m.plates, quads: m.quads, constraints: m.constraints, connectors: m.connectors };
      const solvedCases = new Set<number>(), solvedCombos = new Set<number>();
      const appliedOf = new Map<number, R6>();
      const box = [...m.nodes.values()];
      const size = Math.hypot(Math.max(...box.map((n) => n.x)) - Math.min(...box.map((n) => n.x)), Math.max(...box.map((n) => n.y)) - Math.min(...box.map((n) => n.y)), Math.max(...box.map(Z)) - Math.min(...box.map(Z)));
      const worst = { case: { force: 0, moment: 0 }, combination: { force: 0, moment: 0, forceId: -1, momentId: -1 } };
      const balance = (applied: R6, reactions: R6, scale: number) => ({
        force: Math.max(...KEYS.slice(0, 3).map((k) => Math.abs(applied[k] + reactions[k]))) / scale,
        moment: Math.max(...KEYS.slice(3).map((k) => Math.abs(applied[k] + reactions[k]))) / (scale * size),
      });
      const reactionSum = (r: AnalysisResults3D) => r.reactions.reduce((t, x) => {
        const n = m.nodes.get(x.nodeId)!;
        return add(t, { fx: x.fx, fy: x.fy, fz: x.fz, mx: x.mx + n.y * x.fz - Z(n) * x.fy, my: x.my + Z(n) * x.fx - n.x * x.fz, mz: x.mz + n.x * x.fy - n.y * x.fx });
      }, zero());
      const scaleOf = (a: R6) => Math.max(1, Math.abs(a.fx), Math.abs(a.fy), Math.abs(a.fz));
      let uplift: { kn: number; nodeId: number; combo: number; inThat: number } | null = null;
      let bearing: { kn: number; nodeId: number; combo: number } | null = null;
      let sway: { m: number; nodeId: number; combo: number } | null = null;
      const lifted = new Set<number>();
      const forces = new Map<string, { n: number; my: number; mz: number; nAt: number; myAt: number; mzAt: number }>();
      const sectionOf = (el: number) => m.sections.get(m.elements.get(el)!.sectionId)?.name ?? '?';
      let deadFz = 0, peakRss = 0, peakAt = 0, solveMs = 0;
      // The runway beams by the generator's role, in the order it created the members, not by a profile another member may share.
      const elementIds = [...m.elements.keys()].sort((a, b) => a - b);
      expect(elementIds.length).toBe(topology.members.length);
      const runwayIds = new Set(elementIds.filter((_, k) => topology.members[k]!.role === 'craneBeam'));
      expect(runwayIds.size).toBeGreaterThan(0);
      // Each magnitude's own peak over every critical station (ends, cuts, interior extrema), with its combination and what acts with it there.
      type Peak = { value: number; elementId: number; t: number; combo: number; with: Record<string, number> };
      const PEAKS = ['my', 'mz', 'moment', 'vy', 'vz', 'shear', 'n', 't'] as const;
      const runwayPeaks: Partial<Record<(typeof PEAKS)[number], Peak>> = {};
      let stations = 0, interior = 0;
      for (let k = 0; k < order.length; k += CHUNK) {
        const chunk = order.slice(k, k + CHUNK);
        const named = new Set(chunk.flatMap((c) => c.factors.map((f) => f.caseId)));
        const t = performance.now();
        const r = await solveCombinations3DParallel(analysis as never, cases.filter((c) => named.has(c.id)), chunk, false, false);
        solveMs += performance.now() - t;
        if (!r || typeof r === 'string') throw new Error(`chunk at ${k}: ${String(r)}`);
        const rows = staticsCheck({ model: m as never, reactionsByCase: new Map([...r.perCase].filter(([id]) => !solvedCases.has(id)).map(([id, x]) => [id, x.reactions])), includeSelfWeight: true, caseTypes: typeOf as never });
        for (const row of rows) {
          expect(row.uncovered, `case ${row.caseId}`).toEqual([]);
          appliedOf.set(row.caseId!, row.applied as R6);
          const b = balance(row.applied as R6, reactionSum(r.perCase.get(row.caseId!)!), scaleOf(row.applied as R6));
          worst.case.force = Math.max(worst.case.force, b.force); worst.case.moment = Math.max(worst.case.moment, b.moment);
          if (typeOf.get(row.caseId!) === 'D') { expect(row.selfWeightIncluded).toBe(true); deadFz = (row.applied as R6).fz; }
        }
        for (const [id, res] of r.perCase) { expect(finite(res), `case ${id}`).toBe(true); solvedCases.add(id); }
        for (const c of chunk) {
          const res = r.perCombo.get(c.id);
          expect(res, `combination ${c.name}`).toBeDefined();
          expect(finite(res!), `combination ${c.name}`).toBe(true);
          solvedCombos.add(c.id);
          const applied = c.factors.reduce((s, f) => {
            const a = appliedOf.get(f.caseId);
            if (!a) throw new Error(`combination ${c.name}: case ${f.caseId} has no applied loads`);
            return add(s, a, f.factor);
          }, zero());
          const b = balance(applied, reactionSum(res!), scaleOf(applied));
          if (b.force > worst.combination.force) { worst.combination.force = b.force; worst.combination.forceId = c.id; }
          if (b.moment > worst.combination.moment) { worst.combination.moment = b.moment; worst.combination.momentId = c.id; }
          const tension = res!.reactions.filter((x) => x.fz < -0.5);
          for (const x of tension) lifted.add(x.nodeId);
          for (const x of res!.reactions) {
            if (!uplift || x.fz < -uplift.kn) uplift = { kn: -x.fz, nodeId: x.nodeId, combo: c.id, inThat: tension.length };
            if (!bearing || x.fz > bearing.kn) bearing = { kn: x.fz, nodeId: x.nodeId, combo: c.id };
          }
          for (const d of res!.displacements) {
            const h = Math.hypot(d.ux, d.uy);
            if (!sway || h > sway.m) sway = { m: h, nodeId: d.nodeId, combo: c.id };
          }
          // The runway beams' largest moment and shear inside the span, where the wheels stand, with what acts with them there.
          for (const f of res!.elementForces) {
            if (!runwayIds.has(f.elementId)) continue;
            for (const st of criticalDiagramStations3D(f)) {
              stations++; if (st.t > 0 && st.t < 1) interior++;
              const at = (k: Diagram3DKind) => evaluateDiagramAt(f, k, st.t, st.right);
              const v = { n: at('axial'), my: at('momentY'), mz: at('momentZ'), vy: at('shearY'), vz: at('shearZ'), t: at('torsion') };
              const values = { my: Math.abs(v.my), mz: Math.abs(v.mz), moment: Math.hypot(v.my, v.mz), vy: Math.abs(v.vy), vz: Math.abs(v.vz), shear: Math.hypot(v.vy, v.vz), n: Math.abs(v.n), t: Math.abs(v.t) };
              for (const k of PEAKS) if (!runwayPeaks[k] || values[k] > runwayPeaks[k]!.value) runwayPeaks[k] = { value: values[k], elementId: f.elementId, t: st.t, combo: c.id, with: v };
            }
          }
          for (const f of res!.elementForces) {
            const key = sectionOf(f.elementId);
            const g = forces.get(key) ?? { n: 0, my: 0, mz: 0, nAt: -1, myAt: -1, mzAt: -1 };
            const n = Math.max(Math.abs(f.nStart), Math.abs(f.nEnd)), my = Math.max(Math.abs(f.myStart), Math.abs(f.myEnd)), mz = Math.max(Math.abs(f.mzStart), Math.abs(f.mzEnd));
            if (n > g.n) { g.n = n; g.nAt = c.id; }
            if (my > g.my) { g.my = my; g.myAt = c.id; }
            if (mz > g.mz) { g.mz = mz; g.mzAt = c.id; }
            forces.set(key, g);
          }
        }
        const rss = process.memoryUsage().rss;
        if (rss > peakRss) { peakRss = rss; peakAt = Math.min(k + CHUNK, order.length); }
        const done = Math.min(k + CHUNK, order.length), spent = performance.now() - t0;
        console.log(`[reference ${clear}] ${done}/${order.length} combinations, ${Math.round(spent / 1000)} s, ${Math.round(process.memoryUsage().rss / 2 ** 20)} MB, about ${Math.round((spent / done) * (order.length - done) / 1000)} s left`);
      }
      const t1 = performance.now();
      expect([...solvedCases].sort((a, b) => a - b)).toEqual([...caseIds].sort((a, b) => a - b));
      expect([...solvedCombos].sort((a, b) => a - b)).toEqual(combos.map((c) => c.id).sort((a, b) => a - b));
      // The members' own weight, from their sections and materials, against what the dead case carried.
      let own = 0;
      for (const e of m.elements.values()) {
        const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
        own += m.sections.get(e.sectionId)!.a * m.materials.get(e.materialId)!.rho * Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
      }
      // The roof's dead load as drawn, kN, to tell the self-weight from it in the dead case.
      const dead = cases.find((c) => c.type === 'D')!.id;
      let roof = 0;
      for (const l of m.loads) {
        const d = l.data as unknown as { caseId?: number; elementId?: number; qZI?: number; qZJ?: number; a?: number; b?: number };
        if (d.caseId !== dead || d.elementId === undefined) continue;
        const e = m.elements.get(d.elementId)!, a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
        const L = Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
        roof += (-((d.qZI ?? 0) + (d.qZJ ?? d.qZI ?? 0)) / 2) * ((d.b ?? L) - (d.a ?? 0));
      }
      const selfWeight = { members: own, carried: -deadFz - roof, roof };
      expect(Math.abs(selfWeight.carried - own) / own).toBeLessThan(1e-6);
      const name = (id: number) => combos.find((c) => c.id === id)?.name ?? String(id);
      const where = (id: number) => { const n = m.nodes.get(id)!; return [n.x, n.y, Z(n)]; };
      const u = uplift as unknown as NonNullable<typeof uplift>, be = bearing as unknown as NonNullable<typeof bearing>, sw = sway as unknown as NonNullable<typeof sway>;
      console.log(JSON.stringify({
        input, history: HISTORY,
        model: { nodes: m.nodes.size, members: m.elements.size, supports: m.supports.size, cases: byType, combinations: combos.length, families: Object.fromEntries([...family].sort((a, b) => b[1] - a[1])) },
        time: { placeMs: Math.round(placed - t0), solveMs: Math.round(solveMs), totalMs: Math.round(t1 - t0), chunk: CHUNK, peakRssMb: Math.round(peakRss / 2 ** 20), peakAfterCombinations: peakAt },
        selfWeight,
        equilibrium: { worstCase: worst.case, worstCombination: { force: worst.combination.force, forceIn: name(worst.combination.forceId), moment: worst.combination.moment, momentIn: name(worst.combination.momentId) }, size },
        uplift: { kn: u.kn, node: u.nodeId, at: where(u.nodeId), support: m.supports.size && [...m.supports.values()].some((s) => s.nodeId === u.nodeId), combination: name(u.combo), supportsInTensionThere: u.inThat, supportsInTensionInSome: lifted.size },
        bearing: { kn: be.kn, node: be.nodeId, at: where(be.nodeId), combination: name(be.combo) },
        sway: { mm: sw.m * 1000, node: sw.nodeId, at: where(sw.nodeId), combination: name(sw.combo) },
        // My, Mz, Vy, Vz, N and T peak at the stations read (ends, cuts, each diagram's own extrema): exact. Their resultants
        // are read only there, and the resultant's own peak may fall between: those two are sampled, not proven maxima.
        runwayBeam: { members: runwayIds.size, stations, interiorStations: interior, peaks: Object.fromEntries(Object.entries(runwayPeaks).map(([k, p]) => [k, { ...p!, combination: name(p!.combo), ...(k === 'moment' || k === 'shear' ? { sampled: true } : {}) }])) },
        memberForces: Object.fromEntries([...forces].map(([k, g]) => [k, { n: g.n, my: g.my, mz: g.mz, nAt: name(g.nAt), myAt: name(g.myAt), mzAt: name(g.mzAt) }])),
      }));
      expect([...m.supports.values()].some((s) => s.nodeId === u.nodeId)).toBe(true);
      expect(worst.case.force).toBeLessThan(1e-6);
      expect(worst.case.moment).toBeLessThan(1e-6);
      expect(worst.combination.force).toBeLessThan(1e-6);
      expect(worst.combination.moment).toBeLessThan(1e-6);
    }, 24 * 3_600_000);
  }
});
