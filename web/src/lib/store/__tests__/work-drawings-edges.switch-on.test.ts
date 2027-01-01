/**
 * The formwork and the setting-out plans with the members flush on the floor's edge: columns,
 * beams and walls drawn where they stand, not on the nodes they are modelled from. The project has
 * no levels of its own, so they come from the members.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { initSolver } from '../../engine/wasm-solver';
import { createPlate, preparePlatesForAnalysis } from '../physical-plates';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { recognizePhysicalElements } from '../physical';
import { setEdgesFlush } from '../placement';
import { planContext, workDrawings } from '../work-drawings';

beforeAll(async () => { await initSolver(); });

type XY = { x: number; y: number };
const box = (ps: readonly XY[]) => [Math.min(...ps.map((p) => p.x)), Math.min(...ps.map((p) => p.y)), Math.max(...ps.map((p) => p.x)), Math.max(...ps.map((p) => p.y))].map((v) => Math.round(v) + 0);

/** One bay of 6 × 4 m on 20 × 60 columns, two of them turned a quarter, with 20 × 50 beams, a slab and a wall along the back. */
function building(): void {
  uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear();
  const conc = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 });
  const col = modelStore.addSection({ name: '20×60', a: 0.12, iy: 0.0036, iz: 0.0004, j: 0.001, b: 0.2, h: 0.6, shape: 'rect' } as never);
  const bm = modelStore.addSection({ name: '20×50', a: 0.1, iy: 0.002, iz: 0.0003, j: 0.001, b: 0.2, h: 0.5, shape: 'rect' } as never);
  const xy: Array<[number, number]> = [[0, 0], [6, 0], [6, 4], [0, 4]];
  const base = xy.map(([x, y]) => modelStore.addNode(x, y, 0)), top = xy.map(([x, y]) => modelStore.addNode(x, y, 3));
  base.forEach((n, i) => {
    const c = modelStore.addElement(n, top[i]!, 'frame');
    modelStore.updateElementSection(c, col); modelStore.updateElementMaterial(c, conc);
    if (i % 2) modelStore.updateElement(c, { rollAngle: 90 } as never);
    modelStore.addSupport(n, 'fixed3d' as never);
  });
  top.forEach((n, i) => { const e = modelStore.addElement(n, top[(i + 1) % 4]!, 'frame'); modelStore.updateElementSection(e, bm); modelStore.updateElementMaterial(e, conc); });
  createPlate({ outline: top, materialId: conc, thickness: 0.15 });
  createPlate({ outline: [base[3]!, base[2]!, top[2]!, top[3]!], materialId: conc, thickness: 0.2 });
  recognizePhysicalElements();
}

function drawn() {
  meshBeforeAnalysis.value = true;
  preparePlatesForAnalysis();
  const out = workDrawings(null, new Set(['formwork', 'setout'] as const), planContext('es', 'A3' as never));
  expect(out.get('formwork')!.map((d) => d.key), 'a plan to a floor, none to a row of the wall\'s mesh').toHaveLength(1);
  const solid = (kind: 'formwork' | 'setout') => out.get(kind)![0]!.primitives.flatMap((p) => (p.kind === 'polyline' && p.layer === 'FW-OUTLINE' && (kind === 'setout' || p.fill) ? [box(p.points)] : []));
  const beams = out.get('formwork')![0]!.primitives.flatMap((p) => (p.kind === 'line' && p.layer === 'FW-HIDDEN' ? [p.a, p.b] : []));
  return { formwork: solid('formwork'), setout: solid('setout'), beams: box(beams) };
}

const CORNERS = [[0, 0, 600, 200], [5800, 0, 6000, 600], [5400, 3800, 6000, 4000], [0, 3400, 200, 4000]];
const sorted = (b: number[][]) => [...b].sort((p, q) => p[0]! - q[0]! || p[1]! - q[1]! || p[2]! - q[2]!);

describe('the plans of a floor with its members on the edge', () => {
  it('draw every column, beam and wall inside the slab, flush with its edges', () => {
    building();
    setEdgesFlush(true);
    const p = drawn();
    expect(sorted(p.setout)).toEqual(sorted(CORNERS));
    expect(sorted(p.formwork)).toEqual(sorted([...CORNERS, [0, 3800, 6000, 4000]]));
    expect(p.beams).toEqual([0, 0, 6000, 4000]);
  });

  it('draw them on their axes where nothing moves them, each column turned as the solver turns it', () => {
    building();
    const p = drawn();
    expect(sorted(p.setout)).toEqual(sorted([[-300, -100, 300, 100], [5900, -300, 6100, 300], [5700, 3900, 6300, 4100], [-100, 3700, 100, 4300]]));
    expect(p.beams).toEqual([-100, -100, 6100, 4100]);
  });

  it('draw a beam in several pieces from where its first stands to where its last does, whichever way each was drawn', () => {
    for (const reversed of [false, true]) {
      building();
      const m = modelStore.model, front = [...m.elements.values()].find((e) => e.nodeI === 5 && e.nodeJ === 6)!, { sectionId, materialId } = front;
      modelStore.removeElement(front.id);
      const mid = modelStore.addNode(3, 0, 3);
      const piece = (from: number, to: number, i: number, j: number) => {
        const e = modelStore.addElement(reversed ? to : from, reversed ? from : to, 'frame');
        modelStore.updateElementSection(e, sectionId); modelStore.updateElementMaterial(e, materialId);
        const at = (y: number) => ({ x: 0, y, z: 0 });
        modelStore.updateElement(e, { offset: { frame: 'global', i: at(reversed ? j : i), j: at(reversed ? i : j) } } as never);
      };
      piece(5, mid, 0.3, 0.15); piece(mid, 6, 0.15, 0);
      recognizePhysicalElements();
      const lines = workDrawings(null, new Set(['formwork'] as const), planContext('es', 'A3' as never)).get('formwork')![0]!.primitives
        .flatMap((p) => (p.kind === 'line' && p.layer === 'FW-HIDDEN' && Math.max(p.a.y, p.b.y) < 1000 && Math.abs(p.a.x - p.b.x) > 3000 ? [p.a.x < p.b.x ? [p.a, p.b] : [p.b, p.a]] : []));
      expect(lines, `reversed ${reversed}`).toHaveLength(2);
      const axis = [0, 1].map((k) => (lines[0]![k]!.y + lines[1]![k]!.y) / 2);
      expect(axis[0], `reversed ${reversed}`).toBeCloseTo(300, 6);
      expect(axis[1], `reversed ${reversed}`).toBeCloseTo(0, 6);
    }
  });
});
