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
import { writeFileSync } from 'node:fs';

const Z = (n: { z?: number }) => n.z ?? 0;
const COMBO = process.env.SWAY_COMBO ?? '';

it('the governing combination with and without bracing under the runway lines', async () => {
  await initSolver();
  uiStore.analysisMode = 'pro';
  const rows: Array<Record<string, unknown>> = [];
  for (const columns of ['lattice', 'solid'] as const) {
    for (const bracing of [undefined, 'interior', 'exterior', 'both'] as const) {
      modelStore.clear();
      const input = { ...REFERENCE_SHED, clear_height_m: 10, columns: { kind: columns } };
      const { spec, topology } = parseShed(input);
      if (bracing) (spec.params as Record<string, unknown>).craneLineBracing = bracing;
      placeGenerated(spec, '2026-12-18T00:00:00Z');
      const m = modelStore.model;
      const combo = m.combinations.find((c) => c.name === COMBO);
      expect(combo, `${columns} ${bracing ?? 'none'}: the governing combination exists by name`).toBeDefined();
      if (!combo) continue;
      const named = new Set(combo.factors.map((f) => f.caseId));
      const analysis = { nodes: m.nodes, elements: m.elements, supports: m.supports, loads: m.loads, loadCases: m.loadCases, materials: m.materials, sections: m.sections, analysis: m.analysis, groups: m.groups, plates: m.plates, quads: m.quads, constraints: m.constraints, connectors: m.connectors };
      const r = await solveCombinations3DParallel(analysis as never, m.loadCases.filter((c) => named.has(c.id)) as never, [combo] as never, false, false);
      expect(r && typeof r !== 'string', `${columns} ${bracing ?? 'none'}: solved (${String(r).slice(0, 200)})`).toBe(true);
      if (!r || typeof r === 'string') continue;
      const res = r.perCombo.get(combo.id) as AnalysisResults3D;
      const disp = new Map(res.displacements.map((d) => [d.nodeId, d]));
      const sway = res.displacements.reduce((w, d) => (Math.hypot(d.ux, d.uy) > w.m ? { m: Math.hypot(d.ux, d.uy), id: d.nodeId } : w), { m: 0, id: -1 });
      const at = (x: number, y: number, z: number) => { const n = [...m.nodes.values()].reduce((b, n) => (Math.hypot(n.x - x, n.y - y, Z(n) - z) < Math.hypot(b.x - x, b.y - y, Z(b) - z) ? n : b)); return { at: [n.x, n.y, Z(n)], uyMm: (disp.get(n.id)?.uy ?? 0) * 1000 }; };
      // Runway beams by the generator's role, matched to the analysed members by their two ends.
      const K = (x: number, y: number, z: number) => `${x.toFixed(3)}:${y.toFixed(3)}:${z.toFixed(3)}`;
      const ends = (a: { x: number; y: number; z?: number }, b: { x: number; y: number; z?: number }) => [K(a.x, a.y, a.z ?? 0), K(b.x, b.y, b.z ?? 0)].sort().join('|');
      const generated = new Set(topology.members.filter((g) => g.role === 'craneBeam').map((g) => ends(topology.nodes[g.a]!, topology.nodes[g.b]!)));
      const runway = [...m.elements.values()].filter((e) => generated.has(ends(m.nodes.get(e.nodeI)!, m.nodes.get(e.nodeJ)!)));
      expect(runway.length, `${columns} ${bracing}: every generated runway beam is analysed`).toBe(generated.size);
      // A runway beam spans one bay along Y between two frames, level, at the rail seat.
      for (const e of runway) {
        const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
        expect(Math.abs(a.x - b.x) + Math.abs(Z(a) - Z(b)), `runway ${e.id} level and along Y`).toBeLessThan(1e-6);
        expect(Math.abs(Math.abs(a.y - b.y) - REFERENCE_SHED.bay_m), `runway ${e.id} spans one bay`).toBeLessThan(1e-6);
      }
      // The crane's cases name the stations they stand on: each must be a frame of the model.
      const frames = new Set([...m.nodes.values()].map((n) => n.y.toFixed(3)));
      for (const c of m.loadCases.filter((c) => (c as { alternatives?: string }).alternatives === 'crane')) {
        const at = /y = ([0-9.]+) m/.exec(c.name)?.[1];
        if (at !== undefined) expect(frames.has(Number(at).toFixed(3)), `${c.name}: its frame exists`).toBe(true);
      }
      const force = new Map(res.elementForces.map((f) => [f.elementId, f]));
      const runwayN = Math.max(...runway.map((e) => Math.max(Math.abs(force.get(e.id)?.nStart ?? 0), Math.abs(force.get(e.id)?.nEnd ?? 0))));
      const maxReactionY = Math.max(...res.reactions.map((x) => Math.abs(x.fy)));
      const baseShearY = res.reactions.reduce((t, x) => t + x.fy, 0);
      expect(res.nonlinear?.converged ?? true, `${columns} ${bracing}: the active-set loop converged`).toBe(true);
      expect(res.nonlinear?.oscillating?.length ?? 0, `${columns} ${bracing}: no member left oscillating`).toBe(0);
      const sw = m.nodes.get(sway.id)!;
      rows.push({
        columns, bracing: bracing ?? 'none', members: m.elements.size,
        maxSwayMm: sway.m * 1000, maxAt: [sw.x, sw.y, Z(sw)],
        interiorSeat: at(30.6, 0, 7.5), endFrameEaveMid: at(30, 0, 10), exteriorEave: at(0, 0, 10),
        runwayAxialMaxKn: runwayN, largestSupportReactionYKn: maxReactionY, totalBaseShearYKn: baseShearY,
        combination: { name: combo.name, factors: combo.factors.map((f) => ({ factor: f.factor, case: m.loadCases.find((c) => c.id === f.caseId)?.name })) },
        input: { ...input, craneLineBracing: bracing ?? null }, geometry: { nodes: m.nodes.size, members: m.elements.size, supports: m.supports.size, runwayBeams: runway.length },
        converged: res.nonlinear?.converged, slack: res.nonlinear?.slack.length, lifted: res.nonlinear?.lifted.length,
      });
      console.log(`[bracing] ${columns} ${bracing ?? 'none'}: ${Math.round(sway.m * 1000)} mm`);
    }
  }
  console.log(JSON.stringify(rows));
  if (process.env.BRACING_OUT) writeFileSync(process.env.BRACING_OUT, JSON.stringify({ combination: COMBO, rows }, null, 1));
  expect(rows.length).toBe(8);
}, 3 * 3_600_000);
