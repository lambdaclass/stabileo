/**
 * The reference shed's governing combination (1.0 W +Y with the cranes at the end frame) on the
 * same shed with the generator's experimental crane-line bracing: none, under the interior
 * runway lines, under the exterior ones, or both, with latticed and with solid columns.
 * Everything else identical. Run on demand: npx vitest run --config vitest.measure.config.ts reference-bracing.
 */
import { it, expect } from 'vitest';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { solveCombinations3DParallel } from '../../engine/solver-service';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { REFERENCE_SHED } from './reference-shed-input';

const Z = (n: { z?: number }) => n.z ?? 0;
const COMBO = process.env.SWAY_COMBO ?? '';

it('the governing combination with and without bracing under the runway lines', async () => {
  await initSolver();
  uiStore.analysisMode = 'pro';
  const rows: Array<Record<string, unknown>> = [];
  for (const columns of ['lattice', 'solid'] as const) {
    for (const bracing of [undefined, 'interior', 'exterior', 'both'] as const) {
      modelStore.clear();
      const { spec } = parseShed({ ...REFERENCE_SHED, clear_height_m: 10, columns: { kind: columns } });
      if (bracing) (spec.params as Record<string, unknown>).craneLineBracing = bracing;
      placeGenerated(spec, '2026-12-18T00:00:00Z');
      const m = modelStore.model;
      const combo = m.combinations.find((c) => c.name === COMBO);
      if (!combo) { rows.push({ columns, bracing: bracing ?? 'none', error: 'governing combination not found' }); continue; }
      const named = new Set(combo.factors.map((f) => f.caseId));
      const analysis = { nodes: m.nodes, elements: m.elements, supports: m.supports, loads: m.loads, loadCases: m.loadCases, materials: m.materials, sections: m.sections, analysis: m.analysis, groups: m.groups, plates: m.plates, quads: m.quads, constraints: m.constraints, connectors: m.connectors };
      const r = await solveCombinations3DParallel(analysis as never, m.loadCases.filter((c) => named.has(c.id)) as never, [combo] as never, false, false);
      if (!r || typeof r === 'string') { rows.push({ columns, bracing: bracing ?? 'none', error: String(r) }); continue; }
      const res = r.perCombo.get(combo.id) as AnalysisResults3D;
      const disp = new Map(res.displacements.map((d) => [d.nodeId, d]));
      const sway = res.displacements.reduce((w, d) => (Math.hypot(d.ux, d.uy) > w.m ? { m: Math.hypot(d.ux, d.uy), id: d.nodeId } : w), { m: 0, id: -1 });
      const at = (x: number, y: number, z: number) => { const n = [...m.nodes.values()].reduce((b, n) => (Math.hypot(n.x - x, n.y - y, Z(n) - z) < Math.hypot(b.x - x, b.y - y, Z(b) - z) ? n : b)); return { at: [n.x, n.y, Z(n)], uyMm: (disp.get(n.id)?.uy ?? 0) * 1000 }; };
      const runway = [...m.elements.values()].filter((e) => m.sections.get(e.sectionId)?.name === spec.profiles.craneBeam);
      const force = new Map(res.elementForces.map((f) => [f.elementId, f]));
      const runwayN = Math.max(...runway.map((e) => Math.max(Math.abs(force.get(e.id)?.nStart ?? 0), Math.abs(force.get(e.id)?.nEnd ?? 0))));
      const maxReactionY = Math.max(...res.reactions.map((x) => Math.abs(x.fy)));
      const sw = m.nodes.get(sway.id)!;
      rows.push({
        columns, bracing: bracing ?? 'none', members: m.elements.size,
        maxSwayMm: sway.m * 1000, maxAt: [sw.x, sw.y, Z(sw)],
        interiorSeat: at(30.6, 0, 7.5), endFrameEaveMid: at(30, 0, 10), exteriorEave: at(0, 0, 10),
        runwayAxialMaxKn: runwayN, maxBaseShearYKn: maxReactionY,
        converged: res.nonlinear?.converged, slack: res.nonlinear?.slack.length, lifted: res.nonlinear?.lifted.length,
      });
      console.log(`[bracing] ${columns} ${bracing ?? 'none'}: ${Math.round(sway.m * 1000)} mm`);
    }
  }
  console.log(JSON.stringify(rows));
  expect(rows.length).toBe(8);
}, 3 * 3_600_000);
