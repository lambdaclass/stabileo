import { describe, expect, it } from 'vitest';
import type { BenchModel } from '../model';
import { buildingCriteria } from '../criteria';
import { scoreModel, unsupportedLoads } from '../score';
import { parseRecorded, summarizeRuns, type RunResult } from '../runner';

/** A one-storey frame on a grid: columns at every crossing, beams column to column, a slab per panel. */
function frame(xs: number[], ys: number[], opts: { dropColumn?: [number, number]; upperColumnAt?: [number, number] } = {}): BenchModel {
  const nodes = new Map<number, { x: number; y: number; z: number }>();
  let id = 1;
  const at = new Map<string, number>();
  const node = (x: number, y: number, z: number) => {
    const k = `${x}:${y}:${z}`;
    if (!at.has(k)) { at.set(k, id); nodes.set(id++, { x, y, z }); }
    return at.get(k)!;
  };
  const elements: BenchModel['elements'] = [];
  const groups: BenchModel['groups'] = [];
  const shells: BenchModel['shells'] = [];
  let eid = 1, sid = 1;
  const member = (kind: string, a: number, b: number) => { elements.push({ id: eid, nodeI: a, nodeJ: b, type: 'frame' }); groups.push({ kind, elements: [eid++], shells: [] }); };
  const supports: BenchModel['supports'] = [];
  for (const x of xs) for (const y of ys) {
    if (opts.dropColumn && x === xs[opts.dropColumn[0]] && y === ys[opts.dropColumn[1]]) continue;
    const base = node(x, y, 0);
    supports.push({ nodeId: base, type: 'fixed3d' });
    member('column', base, node(x, y, 3));
  }
  for (const y of ys) for (let i = 1; i < xs.length; i++) member('beam', node(xs[i - 1]!, y, 3), node(xs[i]!, y, 3));
  for (const x of xs) for (let j = 1; j < ys.length; j++) member('beam', node(x, ys[j - 1]!, 3), node(x, ys[j]!, 3));
  const slab = (z: number) => {
    for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
      shells.push({ id: sid, nodes: [node(xs[i - 1]!, ys[j - 1]!, z), node(xs[i]!, ys[j - 1]!, z), node(xs[i]!, ys[j]!, z), node(xs[i - 1]!, ys[j]!, z)] });
      groups.push({ kind: 'slab', typology: 'solid', elements: [], shells: [sid++] });
    }
  };
  slab(3);
  if (opts.upperColumnAt) {
    const [i, j] = opts.upperColumnAt;
    member('column', node(xs[i]!, ys[j]!, 3), node(xs[i]!, ys[j]!, 6));
  }
  return { nodes, elements, shells, supports, loaded: { nodes: [], elements: [], shells: shells.map((s) => s.id) }, loadCount: shells.length, groups };
}

describe('building criteria', () => {
  it('a grid of columns with beams from column to column and 5 m panels passes every criterion', () => {
    const c = buildingCriteria(frame([0, 5, 10], [0, 5]));
    expect(c).toMatchObject({ columns: 6, beamEnds: c.beams * 2, beamEndsOnColumns: c.beams * 2, beamFreeEnds: 0, spansOverReference: 0, narrowSlabs: 0, columnsOnBeams: 0, roofCoverage: 1 });
    const s = scoreModel(frame([0, 5, 10], [0, 5]), {}, { building: true });
    expect(s.parts.criteria.findings).toEqual([]);
  });

  it('flags narrow slabs between close beams and long spans', () => {
    const c = buildingCriteria(frame([0, 4, 5.2, 14], [0, 5]));
    expect(c.narrowSlabs).toBe(1);
    expect(c.spansOverLong).toBe(2);
    const s = scoreModel(frame([0, 4, 5.2, 14], [0, 5]), {}, { building: true });
    expect(s.parts.criteria.findings).toEqual(expect.arrayContaining(['1 slabs narrower than 2 m', '2 spans over 8 m']));
  });

  it('counts beams on beams and columns on beams where a column is left out below', () => {
    const c = buildingCriteria(frame([0, 5, 10], [0, 5, 10], { dropColumn: [1, 1], upperColumnAt: [1, 1] }));
    expect(c.columnsOnBeams).toBe(1);
    expect(c.beamOnBeam).toBe(4);
  });
});

describe('the score', () => {
  it('finds loads that do not reach a support', () => {
    const m = frame([0, 5], [0, 5]);
    m.nodes.set(999, { x: 20, y: 20, z: 3 });
    m.loaded.nodes.push(999);
    expect(unsupportedLoads(m).nodes).toEqual([999]);
    expect(scoreModel(m).parts.loadPath.findings).toEqual(['1 loaded parts do not reach a support']);
  });

  it('weighs a mechanism, an unsolved model and failing checks down; parts that do not apply weigh nothing', () => {
    const m = frame([0, 5], [0, 5]);
    const clean = scoreModel(m, { solved: true, mechanismModes: 0, review: { items: [{ key: 'steel-ok', status: 'ok' }] } }, { building: true });
    expect(clean.total).toBe(100);
    const bad = scoreModel(m, { solved: false, mechanismModes: 2, review: { items: [{ key: 'steel-ok', status: 'fail' }, { key: 'sanity-equilibrium', status: 'fail' }] } }, { building: true });
    expect(bad.parts.stability.score).toBe(0);
    expect(bad.parts.loadPath.findings).toContain("the engine's sanity review fails: sanity-equilibrium");
    expect(bad.total).toBeLessThan(clean.total);
    expect(scoreModel(m, {}, { building: false }).parts.criteria.weight).toBe(0);
  });

  it('marks a missing stair, an open roof and a storey count that does not match', () => {
    const m = frame([0, 5], [0, 5]);
    m.groups.push({ kind: 'beam', elements: [m.elements.length + 1], shells: [] });
    m.elements.push({ id: m.elements.length + 1, nodeI: 1000, nodeJ: 1001, type: 'frame' });
    m.nodes.set(1000, { x: 0, y: 0, z: 6 });
    m.nodes.set(1001, { x: 5, y: 0, z: 6 });
    const s = scoreModel(m, {}, { building: true, storeys: 2 });
    expect(s.parts.completeness.findings).toEqual(expect.arrayContaining([expect.stringMatching(/^roof not closed/), '1 slab levels for 2 storeys']));
  });
});

describe('recorded runs', () => {
  it('refuses a run without an id, a mode or calls', () => {
    expect(() => parseRecorded({ id: 'x', mode: 'pro' })).toThrow(/calls/);
    expect(() => parseRecorded({ id: 'x', mode: 'edu', calls: [] })).toThrow(/mode/);
    expect(parseRecorded({ id: 'x', mode: 'pro', calls: [{ name: 'create_shed', input: {} }] }).id).toBe('x');
  });

  it('summarizes runs by variant', () => {
    const r = (variant: string, total: number, calls: number): RunResult => ({ id: 'a', variant, calls, inputTokens: 100, outputTokens: 10, toolCallChars: 5, errors: [], score: { total } as never, valid: true, placed: true, solved: true, scope: { complete: true, missing: [] }, metric: 2, abstained: false, pass: true });
    expect(summarizeRuns([r('B', 50, 3), r('A', 80, 1), r('A', 60, 2)])).toEqual([
      { variant: 'A', runs: 2, meanScore: 70, meanCalls: 1.5, inputTokens: 200, outputTokens: 20, errors: 0 },
      { variant: 'B', runs: 1, meanScore: 50, meanCalls: 3, inputTokens: 100, outputTokens: 10, errors: 0 },
    ]);
  });
});
