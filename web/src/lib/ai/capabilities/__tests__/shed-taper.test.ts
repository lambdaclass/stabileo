import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { runGlobalSolve } from '../../../engine/live-calc';
import { initSolver } from '../../../engine/wasm-solver';
import { setWorkingCountry } from '../../../store/working-country';
import { generatedAssumptions } from '../../assumptions';
import { placeGenerated } from '../../generated-place';
import { compactSnapshotForAi } from '../../build-model';
import { outcomeFromToolCall } from '../build-model';
import { roofParts } from '../changes/roofs';
import { memberRuns } from '../changes/runs';

type Rows = Array<[number, Record<string, any>]>;
interface Snap { nodes: Rows; elements: Rows; sections: Rows; supports: Rows }
beforeAll(async () => { await initSolver(); }, 60_000);

const SHED = { span_m: 24, bay_m: 6, frames: 3, clear_height_m: 7, interpretation: 'x' };
const call = (tool: string, input: object) => {
  const o = outcomeFromToolCall(tool, input as never, undefined, true);
  if (o?.kind !== 'generated') throw new Error(`${tool} answered ${o?.kind}`);
  return o;
};
function place(input: object, tool = 'create_shed'): Snap {
  uiStore.analysisMode = 'pro';
  setWorkingCountry('US');
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  placeGenerated(call(tool, input).spec, '2026-12-25T00:00:00Z');
  return { ...(compactSnapshotForAi(modelStore.snapshot() as never) as object), analysisMode: 'pro' } as never;
}
const point = (s: Snap, id: number) => { const [, n] = s.nodes.find(([k]) => k === id)!; return [n.x, n.y, n.z ?? 0] as const; };
const depth = (s: Snap, id: number) => Math.round(s.sections.find(([k]) => k === id)![1].h * 1000);
/** The depths a run has at each of its nodes, mm. */
const profile = (s: Snap, ids: Iterable<number>) => memberRuns(s as never, [...ids], true).map((r) => r.members.map((m) => {
  const e = s.elements.find(([id]) => id === m.id)![1], ends = [depth(s, e.sectionId), depth(s, e.variableSection?.sectionJ ?? e.sectionId)];
  return m.flipped ? ends.reverse() : ends;
}));
const columnsOf = (s: Snap) => s.elements.filter(([, e]) => { const a = point(s, e.nodeI), b = point(s, e.nodeJ); return a[0] === b[0] && a[1] === b[1]; }).map(([id]) => id);

describe('a shed asked for with members of variable section from the start', () => {
  it('its rafters go from the knee to the ridge and its columns from the base to the knee, with no step on the way, and it solves', async () => {
    const s = place({ ...SHED, truss: { kind: 'rolledPortal', taper: { h_ends: 0.7, h_middle: 0.35, b: 0.22, tw: 0.008, tf: 0.014 } }, columns: { kind: 'solid', taper: { h_base: 0.35, h_head: 0.7 } } });
    const rafters = profile(s, roofParts(s as never, true).rafters), columns = profile(s, columnsOf(s));
    expect(rafters).toHaveLength(6);
    for (const r of rafters) {
      expect([r[0]![0], r.at(-1)![1]]).toEqual([700, 350]);
      r.slice(1).forEach(([from], k) => expect(from).toBe(r[k]![1]));
      expect(r.length).toBe(8);
    }
    expect(columns).toEqual(Array(6).fill([[350, 700]]));
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    for (const c of resultsStore.perCase3D.values()) expect(c.reactions.reduce((a, r) => a + r.fz, 0)).toBeGreaterThanOrEqual(-1e-6);
  }, 60_000);

  it('a purlin bears at every panel point of a solid-web rafter, as on a truss', () => {
    const purlins = (truss: object) => { const s = place({ ...SHED, truss: { ...truss, panels_per_half: 6 }, columns: { kind: 'solid' } }); return s.elements.filter(([, e]) => { const a = point(s, e.nodeI), b = point(s, e.nodeJ); return Math.abs(a[1] - b[1]) === 6 && a[2] === b[2] && a[2] >= 7 && s.sections.find(([k]) => k === e.sectionId)![1].name.startsWith('UPN'); }).length; };
    const lines = 13, bays = 2, eaveBeams = 2;
    expect(purlins({ kind: 'trapezoidal' })).toBe(lines * bays);
    expect(purlins({ kind: 'rolledPortal' })).toBe((lines - eaveBeams) * bays);
  });

  it('{} takes starting plates: deeper than the rolled profile at the knee, shallower at the ridge and the base', () => {
    const { spec } = call('create_shed', { ...SHED, truss: { taper: {} }, columns: { taper: {} } });
    const { rafter, column } = spec.varying!;
    expect(rafter![0].h).toBeGreaterThan(0.45);
    expect(rafter![1].h).toBeLessThan(0.45);
    expect(column![0].h).toBeLessThan(column![1].h);
    expect(spec.params).toMatchObject({ columnKind: 'solid', truss: { kind: 'rolledPortal', variableSection: true } });
  });

  it('says so in its summary and in its assumptions, with the plates and without the rolled profiles they replace', () => {
    const o = call('create_shed', { ...SHED, truss: { taper: { h_ends: 0.7, h_middle: 0.35 } }, columns: { taper: { h_base: 0.3, h_head: 0.7 } } });
    const said = generatedAssumptions(o.spec, '', 'A36').map((a) => `${a.key}: ${a.value}`).join('\n');
    expect(said).toMatch(/truss: .*700 mm.*350 mm/);
    expect(said).toMatch(/columns: .*300 mm.*700 mm/);
    expect(said).not.toMatch(/profiles: .*(IPE 450|HEB)/);
  });

  it('with a crane, the column goes on varying through the bracket', () => {
    const s = place({ ...SHED, truss: { kind: 'rolledPortal' }, columns: { taper: { h_base: 0.4, h_head: 0.8 } }, crane: { rail_height_m: 5 } });
    const columns = profile(s, columnsOf(s));
    expect(columns).toHaveLength(6);
    for (const [low, high] of columns) {
      expect([low![0], high![1]]).toEqual([400, 800]);
      expect(low![1]).toBe(high![0]);
      expect(low![1]).toBeGreaterThan(600);
    }
  });

  it.each(['rolledPortal', 'trapezoidal', 'parallelChord'].flatMap((kind) => [12, 24, 30].flatMap((span_m) => [false, true].map((monopitch) => [kind, span_m, monopitch] as const))))('%s of %d m, one slope %s: a purlin every metre and a half or so', (kind, span_m, monopitch) => {
    const s = place({ ...SHED, span_m, truss: { kind, monopitch } });
    const along = s.elements.map(([, e]) => [point(s, e.nodeI), point(s, e.nodeJ)]).filter(([a, b]) => a![0] === b![0] && a![1] !== b![1] && a![2] === b![2] && a![2]! > 7);
    const x = [...new Set([0, span_m, ...along.map(([a]) => a![0]!)])].sort((p, q) => p - q), gaps = x.slice(1).map((v, k) => v - x[k]!);
    expect(Math.max(...gaps)).toBeLessThan(1.8);
    expect(Math.min(...gaps)).toBeGreaterThan(1.2);
  });

  it('a rafter on its own supports, of variable depth', () => {
    const s = place({ span_m: 18, kind: 'rolledPortal', taper: { h_ends: 0.3, h_middle: 0.6 }, interpretation: 'x' }, 'create_roof_truss');
    const all = profile(s, s.elements.map(([id]) => id));
    expect(all.map((r) => [r[0]![0], r.at(-1)![1]])).toEqual([[300, 600], [300, 600]]);
  });

  it.each([
    [{ truss: { kind: 'trapezoidal', taper: {} } }, /rolledPortal/],
    [{ columns: { kind: 'lattice', taper: {} } }, /kind "solid"/],
    [{ columns: { kind: 'concrete', taper: {} } }, /kind "solid"/],
    [{ truss: { taper: { h_eave: 0.7 } } }, /h_ends, h_middle/],
    [{ truss: { taper: { h_ends: 0.4, h_middle: 0.4 } } }, /same depth/],
    [{ truss: { taper: { h_ends: 700, h_middle: 350 } } }, /metres/],
    [{ truss: { taper: { tf: 0.4 } } }, /do not make an I/],
    [{ truss: { taper: {} }, profiles: { rafter: 'RHS 200x100x6' } }, /not an I or an H/],
  ])('%j is answered with what to give instead', (over, message) => {
    expect(() => call('create_shed', { ...SHED, ...over })).toThrow(message);
  });
});
