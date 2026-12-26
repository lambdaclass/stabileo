import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../../store';
import { runGlobalSolve } from '../../../../engine/live-calc';
import { initSolver } from '../../../../engine/wasm-solver';
import { setWorkingCountry } from '../../../../store/working-country';
import { compactSnapshotForAi } from '../../../build-model';
import { placeGenerated } from '../../../generated-place';
import { outcomeFromToolCall } from '../../build-model';
import { columnParts } from '../columns';
import { roofParts } from '../roofs';
import { memberRuns } from '../runs';

type Rows = Array<[number, Record<string, any>]>;
interface Snap { nodes: Rows; elements: Rows; sections: Rows; materials: Rows; supports: Rows; loads: Array<{ type: string; data: Record<string, any> }> }

const SITE = { place: 'Salt Lake City, Utah', wind_speed_m_s: 47, exposure: 'C', ground_snow_kn_m2: 2, sds_g: 0.9, sd1_g: 0.4, s1_g: 0.45, tl_s: 8 };
const SHED = { span_m: 24, bay_m: 6, frames: 3, clear_height_m: 7, columns: { kind: 'solid' } };
const now = () => ({ ...compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>), analysisMode: '3d' }) as unknown as Snap;

function build(input: Record<string, unknown>): void {
  uiStore.analysisMode = 'pro';
  setWorkingCountry('US');
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  const o = outcomeFromToolCall('create_shed', { ...input, interpretation: 'x' }, undefined, true);
  if (o?.kind !== 'generated') throw new Error(`create_shed answered ${o?.kind}`);
  placeGenerated(o.spec, '2026-12-25T00:00:00Z');
  // What is read here is each case's: its combinations only take time.
  modelStore.model.combinations = [];
}
function edit(...changes: unknown[]) {
  const o = outcomeFromToolCall('edit_model', { changes, interpretation: 'x' }, now() as never, true);
  if (o?.kind !== 'snapshot') throw new Error(`edit_model answered ${o?.kind}: ${JSON.stringify(o).slice(0, 400)}`);
  modelStore.restore(o.snapshot as never);
  return { snap: o.snapshot as unknown as Snap, summary: o.changeSummary! };
}
/** The resultant of every case's reactions, and its moment about the origin. */
const resultants = async () => {
  resultsStore.clear();
  const r = await runGlobalSolve();
  expect(r, JSON.stringify((r as { error?: unknown }).error ?? '')).toMatchObject({ ok: true });
  return new Map([...resultsStore.perCase3D].map(([id, c]) => [id, c.reactions.reduce((s, x) => {
    const n = modelStore.nodes.get(x.nodeId)!, z = n.z ?? 0;
    return [s[0]! + x.fx, s[1]! + x.fy, s[2]! + x.fz, s[3]! + n.y * x.fz - z * x.fy + x.mx, s[4]! + z * x.fx - n.x * x.fz + x.my, s[5]! + n.x * x.fy - n.y * x.fx + x.mz];
  }, [0, 0, 0, 0, 0, 0])]));
};
/** What the steel of a model weighs, a tapered member by the mean of its area along it. */
const weight = (s: Snap) => s.elements.reduce((sum, [, e]) => {
  const p = (id: number) => { const n = s.nodes.find(([k]) => k === id)![1]; return [n.x, n.y, n.z ?? 0]; }, a = p(e.nodeI), b = p(e.nodeJ), area = (id: number) => s.sections.find(([k]) => k === id)![1].a;
  return sum + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * s.materials.find(([k]) => k === e.materialId)![1].rho * (area(e.sectionId) + area(e.variableSection?.sectionJ ?? e.sectionId)) / 2;
}, 0);
const lonely = (s: Snap) => { const used = new Set(s.elements.flatMap(([, e]) => [e.nodeI, e.nodeJ])); return s.nodes.filter(([id]) => !used.has(id)).map(([id]) => id); };
const nameOf = (s: Snap, id: number) => String(s.sections.find(([k]) => k === id)![1].name);

beforeAll(async () => { await initSolver(); }, 60_000);

const TAPER = { taper: { stations: [{ at: 0, section: { shape: 'I', h: 0.7, b: 0.25, tw: 0.008, tf: 0.014 } }, { at: 1, h: 0.4 }] } };
describe('the trusses of a shed asked for as solid-web beams', () => {
  it.each([
    ['one constant section', { section: 'IPE 500' }, {}],
    ['a depth that changes from the eave to the ridge', TAPER, {}],
    ['three rolled profiles in steps', { stepped: ['IPE 500', 'IPE 400', 'IPE 300'] }, {}],
    ['on latticed columns', { section: 'IPE 500' }, { columns: { kind: 'lattice' } }],
    ['over two spans', TAPER, { spans: 2 }],
    ['in place of parallel chords', TAPER, { truss: { kind: 'parallelChord', depth_m: 1.5 } }],
    ['of one slope', TAPER, { truss: { kind: 'trapezoidal', monopitch: true } }],
    ['of one slope with parallel chords', { section: 'IPE 500' }, { truss: { kind: 'parallelChord', depth_m: 1.5, monopitch: true } }],
  ])('%s: every load stays, where it was, and the building solves', async (_n, data, over: { columns?: object; spans?: number; truss?: object }) => {
    build({ ...SHED, ...over, site: SITE });
    const before = await resultants(), was = now(), had = roofParts(was as never, true).trusses.length;
    expect(had).toBeGreaterThanOrEqual(3);
    const { snap, summary } = edit({ do: 'replace', what: 'member', where: { part: 'truss' }, data });
    const after = roofParts(snap as never, true);
    expect(after.trusses).toEqual([]);
    expect(lonely(snap)).toEqual([]);
    expect(new Set(snap.supports.map(([, s]) => s.nodeId)).size).toBe(snap.supports.length);
    const runs = memberRuns(snap as never, after.rafters, true);
    expect(runs.length % (over.truss && 'monopitch' in over.truss ? SHED.frames : 2)).toBe(0);
    const heads = columnParts(snap as never, true).all;
    expect([...heads].map((id) => nameOf(snap, snap.elements.find(([k]) => k === id)![1].sectionId)).filter((n) => n.startsWith('L '))).toEqual(over.columns ? expect.any(Array) : []);
    const seismic = new Set(modelStore.model.loadCases.filter((c) => c.type === 'E').map((c) => c.id)), depth = 3.7;
    const now_ = await resultants(), dead = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
    for (const [id, r] of before) {
      const q = now_.get(id)!;
      if (id === dead) { expect(q[2]! - r[2]!, 'the steel put in less the steel taken out').toBeCloseTo(weight(snap) - weight(was), 2); continue; }
      const scale = Math.max(1, ...r.slice(0, 3).map(Math.abs));
      r.slice(0, 3).forEach((v, k) => expect(Math.abs(q[k]! - v) / scale, `${summary}: case ${id}, force ${'xyz'[k]}: ${q[k]} for ${v}`).toBeLessThan(1e-6));
      if (seismic.has(id)) {
        const raised = Math.max(...r.slice(3).map((v, k) => Math.abs(q[k + 3]! - v)));
        expect(raised, `case ${id}: the force of the bottom chord acts on the beam now`).toBeLessThan(depth * Math.hypot(r[0]!, r[1]!));
        continue;
      }
      r.slice(3).forEach((v, k) => expect(Math.abs(q[k + 3]! - v) / (scale * 30), `case ${id}, moment ${'xyz'[k]}: ${q[k + 3]} for ${v}`).toBeLessThan(1e-3));
    }
  });
});
