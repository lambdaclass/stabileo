/**
 * The reference shed (two 30 m spans, 50 m long, 11 frames at 5 m, latticed columns, a 15 t crane
 * per span on rails at 8 m, Buenos Aires, V = 45 m/s, exposure C, enclosed, zone 0, roof dead load
 * 0.25 kN/m² and live load 0.96 kN/m²), at clear heights of 10 and 11 m. It reconstructs, from what
 * a screen recording shows, a shed the AI built; the recording's own model was not kept, so its
 * numbers are not chased. Run on demand: STABILEO_BENCH=1 npx vitest run bench-video-shed.
 *
 * It reports the model's size, the solve's time, the equilibrium of every case and combination
 * (loads applied, self-weight included, against the reactions, forces and moments about the
 * origin), the worst uplift with its combination and factors, and how many supports are in tension
 * in that combination and in some combination of the envelope.
 */
import { describe, it, expect } from 'vitest';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { staticsCheck } from '../../engine/statics-check';

const SITE = { place: 'Buenos Aires', wind_speed_m_s: 45, exposure: 'C', enclosure: 'enclosed', seismic_zone: 0 };
type R6 = { fx: number; fy: number; fz: number; mx: number; my: number; mz: number };
const add = (a: R6, b: R6, k = 1): R6 => ({ fx: a.fx + k * b.fx, fy: a.fy + k * b.fy, fz: a.fz + k * b.fz, mx: a.mx + k * b.mx, my: a.my + k * b.my, mz: a.mz + k * b.mz });
const zero: R6 = { fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 };

describe.skipIf(!process.env.STABILEO_BENCH)('the reference shed', () => {
  for (const clear of [10, 11]) {
    it(`at a clear height of ${clear} m solves, balances and says where it lifts`, async () => {
      await initSolver();
      uiStore.analysisMode = 'pro';
      const { spec } = parseShed({ span_m: 30, spans: 2, bay_m: 5, frames: 11, clear_height_m: clear, columns: { kind: 'lattice' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 2 }, dead_load: 0.25, live_load: 0.96, interpretation: 'reference shed', crane: { rail_height_m: 8, capacity_t: 15 }, site: SITE });
      modelStore.clear();
      const t0 = performance.now();
      placeGenerated(spec, '2026-12-17T00:00:00Z');
      const placed = performance.now();
      const solved = await runGlobalSolve();
      const t1 = performance.now();
      expect(solved).toMatchObject({ ok: true });
      const caseTypes = new Map(modelStore.model.loadCases.map((c) => [c.id, c.type]));
      const rows = staticsCheck({ model: modelStore.model as never, reactionsByCase: new Map([...resultsStore.perCase3D].map(([id, r]) => [id, r.reactions])), includeSelfWeight: true, caseTypes: caseTypes as never });
      const appliedOf = new Map(rows.map((r) => [r.caseId!, r.applied as R6]));
      const worstCase = Math.max(...rows.map((r) => r.worstRelative));
      // Combinations: the loads are linear in the factors; the reactions come from each combination solved whole.
      let worstCombo = 0;
      for (const c of modelStore.combinations) {
        const res = resultsStore.perCombo3D.get(c.id);
        if (!res) continue;
        const applied = c.factors.reduce((t, f) => add(t, appliedOf.get(f.caseId) ?? zero, f.factor), zero);
        const reactions = res.reactions.reduce((t, x) => {
          const n = modelStore.nodes.get(x.nodeId)!;
          const z = (n as { z?: number }).z ?? 0;
          return add(t, { fx: x.fx, fy: x.fy, fz: x.fz, mx: x.mx + n.y * x.fz - z * x.fy, my: x.my + z * x.fx - n.x * x.fz, mz: x.mz + n.x * x.fy - n.y * x.fx });
        }, zero);
        const scale = Math.max(1, ...Object.values(applied).map(Math.abs));
        const diff = Math.max(...(Object.keys(applied) as Array<keyof R6>).map((k) => Math.abs(applied[k] + reactions[k])));
        worstCombo = Math.max(worstCombo, diff / scale);
      }
      let worst: { nodeId: number; fz: number; key: number } | null = null;
      const everLifted = new Set<number>();
      for (const [key, r] of resultsStore.perCombo3D) for (const re of r.reactions) {
        if (re.fz < -0.5) everLifted.add(re.nodeId);
        if (!worst || re.fz < worst.fz) worst = { nodeId: re.nodeId, fz: re.fz, key };
      }
      const combo = modelStore.combinations.find((c) => c.id === worst!.key)!;
      const inWorst = resultsStore.perCombo3D.get(worst!.key)!.reactions.filter((re) => re.fz < -0.5).length;
      const node = modelStore.nodes.get(worst!.nodeId)!;
      console.log(JSON.stringify({
        clear, nodes: modelStore.nodes.size, members: modelStore.elements.size, supports: modelStore.supports.size,
        cases: modelStore.model.loadCases.length, combinations: modelStore.combinations.length,
        placeMs: Math.round(placed - t0), solveMs: Math.round(t1 - placed),
        equilibrium: { worstCase, worstCombination: worstCombo },
        uplift: { kn: +(-worst!.fz).toFixed(1), node: worst!.nodeId, at: [node.x, node.y], combination: combo.name, factors: combo.factors.map((f) => [f.factor, modelStore.model.loadCases.find((c) => c.id === f.caseId)?.name]), inThatCombination: inWorst, inSomeCombination: everLifted.size },
      }));
      expect(worstCase).toBeLessThan(1e-6);
      expect(worstCombo).toBeLessThan(1e-6);
    }, 3_600_000);
  }
});
