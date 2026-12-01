import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { modelStore, type Load } from '../model.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import { indexLoadsByTarget } from '../../model/loads/load-target-index';
import { shellAreaLoads } from '../physical-plates';

beforeAll(async () => { await new Promise((r) => setTimeout(r, 0)); });
beforeEach(() => { modelStore.clear(); historyStore.clear(); });

const plain = (loads: readonly Load[]) => JSON.parse(JSON.stringify(loads)) as Load[];

function loadedModel() {
  const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(4, 0, 0), modelStore.addNode(4, 4, 0), modelStore.addNode(0, 4, 0), modelStore.addNode(8, 0, 0)];
  const e1 = modelStore.addElement(n[0]!, n[1]!), e2 = modelStore.addElement(n[1]!, n[4]!);
  const q1 = modelStore.addQuad([n[0]!, n[1]!, n[2]!, n[3]!], 1, 0.2);
  const add = (load: Load) => modelStore.addLoadEntry(load);
  add({ type: 'surface3d', data: { id: 0, quadId: q1, q: -3, caseId: 1 } } as Load);
  add({ type: 'distributed3d', data: { id: 0, elementId: e1, qYI: 0, qYJ: 0, qZI: -2, qZJ: -2, caseId: 1 } } as Load);
  add({ type: 'nodal3d', data: { id: 0, nodeId: n[2]!, fx: 0, fy: 0, fz: -5, mx: 0, my: 0, mz: 0, caseId: 1 } } as Load);
  add({ type: 'surface3d', data: { id: 0, quadId: 7, q: -1, on: 'plate', caseId: 2 } } as Load);
  add({ type: 'pointOnElement3d', data: { id: 0, elementId: e2, a: 1, py: 0, pz: -4, caseId: 1 } } as Load);
  add({ type: 'surface3d', data: { id: 0, quadId: q1, q: -2, caseId: 2 } } as Load);
  add({ type: 'nodal3d', data: { id: 0, nodeId: n[4]!, fx: 1, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, caseId: 1 } } as Load);
  return { n, e1, e2, q1 };
}

describe('the loads-by-target index', () => {
  it('lists each target\'s loads in the order of the load list, and nothing for an unknown type', () => {
    const { n, e1, e2, q1 } = loadedModel();
    const loads = modelStore.loads;
    const index = indexLoadsByTarget([...loads, { type: 'unknown', data: { id: 99, nodeId: n[0] } } as unknown as Load]);
    const ids = (xs: readonly Load[] | undefined) => (xs ?? []).map((l) => l.data.id);
    const of = (pred: (l: Load) => boolean) => loads.filter(pred).map((l) => l.data.id);
    expect(ids(index.of.shell.get(q1))).toEqual(of((l) => l.type === 'surface3d' && l.data.quadId === q1));
    expect(ids(index.of.shell.get(7))).toEqual(of((l) => l.type === 'surface3d' && l.data.quadId === 7));
    expect(ids(index.of.member.get(e1))).toEqual(of((l) => 'elementId' in l.data && l.data.elementId === e1));
    expect(ids(index.of.member.get(e2))).toEqual(of((l) => 'elementId' in l.data && l.data.elementId === e2));
    expect([...index.of.node.keys()]).toEqual([n[2], n[4]]);
    expect(index.of.node.has(n[0]!)).toBe(false);
    expect(index.on('member', [e2])).toBe(true);
    expect(index.on('member', [q1 + 100])).toBe(false);
    expect(index.on('node', [n[0]!, n[1]!])).toBe(false);
  });

  it('removing nodes, members and shells leaves the same loads in the same order as filtering the whole list', () => {
    const cases: Array<[string, (m: ReturnType<typeof loadedModel>) => void, (m: ReturnType<typeof loadedModel>) => (l: Load) => boolean]> = [
      ['unloaded node', (m) => modelStore.removeNodes([m.n[3]!]), () => () => true],
      ['loaded node', (m) => modelStore.removeNodes([m.n[2]!]), (m) => (l) => !('nodeId' in l.data && l.data.nodeId === m.n[2])],
      ['loaded member', (m) => modelStore.removeElement(m.e2), (m) => (l) => !('elementId' in l.data && l.data.elementId === m.e2)],
      ['quad', (m) => modelStore.removeShells({ quads: [m.q1] }), (m) => (l) => !(l.type === 'surface3d' && l.data.quadId === m.q1 && !l.data.on)],
      ['plate on 7', () => modelStore.removeShells({ plates: [7] }), () => (l) => !(l.type === 'surface3d' && l.data.quadId === 7 && l.data.on === 'plate')],
    ];
    for (const [name, act, keep] of cases) {
      modelStore.clear();
      const m = loadedModel();
      const expected = plain(modelStore.loads).filter(keep(m));
      act(m);
      expect(plain(modelStore.loads), name).toEqual(expected);
    }
  });

  it('a split member carries its loads, and a split of an unloaded member leaves the list as it was', () => {
    const m = loadedModel();
    const before = plain(modelStore.loads);
    const free = modelStore.addElement(m.n[2]!, m.n[3]!);
    const list = modelStore.loads;
    modelStore.splitMember(free, [0.5]);
    expect(modelStore.loads).toBe(list);
    expect(plain(modelStore.loads)).toEqual(before);
    modelStore.splitMember(m.e2, [0.5]);
    const after = plain(modelStore.loads);
    expect(after.filter((l) => l.type === 'pointOnElement3d').length).toBe(1);
    expect(after.some((l) => 'elementId' in l.data && l.data.elementId === m.e2 && l.type === 'pointOnElement3d')).toBe(false);
    expect(after.filter((l) => l.type !== 'pointOnElement3d')).toEqual(before.filter((l) => l.type !== 'pointOnElement3d'));
  });

  it('the shell area loads follow every edit of the load list', () => {
    const m = loadedModel();
    const reference = () => {
      const out = new Map<string, Array<{ id: number; caseId: number; q: number }>>();
      for (const l of modelStore.loads) {
        if (l.type !== 'surface3d') continue;
        const key = `${l.data.on === 'plate' ? 'p' : 'q'}${l.data.quadId}`;
        (out.get(key) ?? out.set(key, []).get(key)!).push({ id: l.data.id, caseId: l.data.caseId ?? 1, q: l.data.q });
      }
      return Object.fromEntries(out);
    };
    expect(Object.fromEntries(shellAreaLoads())).toEqual(reference());
    const id = modelStore.loads.find((l) => l.type === 'surface3d' && l.data.quadId === m.q1)!.data.id;
    modelStore.updateLoad(id, { q: -9 });
    expect(Object.fromEntries(shellAreaLoads())).toEqual(reference());
    expect(shellAreaLoads().get(`q${m.q1}`)![0]!.q).toBe(-9);
    modelStore.batch(() => {
      modelStore.addLoadEntry({ type: 'surface3d', data: { id: 0, quadId: m.q1, q: -4, caseId: 3 } } as Load);
      expect(shellAreaLoads().get(`q${m.q1}`)!.map((x) => x.caseId)).toEqual([1, 2, 3]);
    });
    expect(Object.fromEntries(shellAreaLoads())).toEqual(reference());
  });

  it('nothing outside the store rewrites a load in place without changing the list (the index is keyed on the list)', () => {
    const root = join(__dirname, '../../..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) { if (f !== '__tests__' && f !== 'wasm') walk(p); }
        else if (/\.(ts|svelte)$/.test(f) && !/\.test\.ts$/.test(f)) files.push(p);
      }
    };
    walk(root);
    const inPlace = /(modelStore|model)(\.model)?\.loads(\[[^\]]+\]\s*=[^=]|\.(sort|reverse|fill|copyWithin)\()/;
    const hits = files.flatMap((f) => readFileSync(f, 'utf8').split('\n').map((line, i) => [line, `${relative(root, f)}:${i + 1}`] as const).filter(([line]) => inPlace.test(line)).map(([, at]) => at));
    expect(hits).toEqual([]);
  });
});
