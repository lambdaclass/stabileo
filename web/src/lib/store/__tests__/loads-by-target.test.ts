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
  it('keeps the load list and its index when a bulk edit leaves every load in place, and rebuilds them when it does not', () => {
    const m = loadedModel();
    const free = modelStore.addNode(20, 20, 0);
    const loads = modelStore.loads, index = modelStore.loadsByTarget();
    modelStore.bulkMutate(() => modelStore.removeNodes([free]));
    expect(modelStore.nodes.has(free)).toBe(false);
    expect(modelStore.loads).toBe(loads);
    expect(modelStore.loadsByTarget()).toBe(index);
    modelStore.bulkMutate(() => modelStore.updateLoad(loads[0]!.data.id, { q: -8 }));
    expect(modelStore.loads).not.toBe(loads);
    expect(shellAreaLoads().get(`q${m.q1}`)![0]).toMatchObject({ q: -8 });
    const edited = modelStore.loads;
    modelStore.bulkMutate(() => modelStore.addLoadEntries([]));
    expect(modelStore.loads).toBe(edited);
    const loadsNow = modelStore.loads;
    const swapped = [loadsNow[1]!, loadsNow[0]!, ...loadsNow.slice(2)];
    modelStore.bulkMutate(() => modelStore.replaceLoads(swapped));
    expect(modelStore.loads).not.toBe(loadsNow);
    expect(modelStore.loads.map((l) => l.data.id)).toEqual(swapped.map((l) => l.data.id));
    expect(plain([...modelStore.loadsByTarget().of.quad.get(m.q1)!])).toEqual(plain(indexLoadsByTarget(modelStore.loads).of.quad.get(m.q1)!));

    const before = modelStore.loads;
    const last = before[before.length - 1]!;
    modelStore.bulkMutate(() => { modelStore.removeLoad(last.data.id); modelStore.addLoadEntry(plain([last])[0]!); });
    expect(modelStore.loads).not.toBe(before);
    expect(modelStore.loads).toHaveLength(before.length);
    expect(modelStore.loadsByTarget().of.node.get(m.n[4]!)!.map((l) => l.data.id)).toEqual(indexLoadsByTarget(modelStore.loads).of.node.get(m.n[4]!)!.map((l) => l.data.id));
    expect(modelStore.loadsByTarget().of.node.get(m.n[4]!)![0]).toBe(modelStore.loads[modelStore.loads.length - 1]);
  });

  it('lists each target\'s loads in the order of the load list, and nothing for an unknown type', () => {
    const { n, e1, e2, q1 } = loadedModel();
    const loads = modelStore.loads;
    const index = indexLoadsByTarget([...loads, { type: 'unknown', data: { id: 99, nodeId: n[0] } } as unknown as Load]);
    const ids = (xs: readonly Load[] | undefined) => (xs ?? []).map((l) => l.data.id);
    const of = (pred: (l: Load) => boolean) => loads.filter(pred).map((l) => l.data.id);
    expect(ids(index.of.quad.get(q1))).toEqual(of((l) => l.type === 'surface3d' && l.data.quadId === q1));
    expect(ids(index.of.plate.get(7))).toEqual(of((l) => l.type === 'surface3d' && l.data.quadId === 7));
    expect(index.of.quad.has(7)).toBe(false);
    expect(index.of.plate.has(q1)).toBe(false);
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

  it('a quad and a plate with the same number keep their loads apart, in the index, the area loads and on delete', () => {
    const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(4, 0, 0), modelStore.addNode(4, 4, 0), modelStore.addNode(0, 4, 0)];
    const quad = modelStore.addQuad([n[0]!, n[1]!, n[2]!, n[3]!], 1, 0.2);
    const made = modelStore.addPlate([n[0]!, n[1]!, n[2]!], 1, 0.2);
    // New shells never share a number; a project saved before they were numbered together can.
    const saved = JSON.parse(JSON.stringify(modelStore.snapshot())) as { plates: Array<[number, { id: number }]> };
    saved.plates = saved.plates.map(([id, p]) => (id === made ? [quad, { ...p, id: quad }] : [id, p]));
    modelStore.restore(saved as never);
    const plate = quad;
    expect(modelStore.plates.get(plate)?.nodes).toHaveLength(3);
    const build = () => {
      modelStore.addLoadEntry({ type: 'surface3d', data: { id: 0, quadId: quad, q: -3, caseId: 1 } } as Load);
      modelStore.addLoadEntry({ type: 'surface3d', data: { id: 0, quadId: plate, on: 'plate', q: -5, caseId: 1 } } as Load);
      modelStore.addLoadEntry({ type: 'thermalQuad3d', data: { id: 0, quadId: quad, dtUniform: 10, dtGradient: 0, caseId: 1 } } as Load);
      modelStore.addLoadEntry({ type: 'thermalQuad3d', data: { id: 0, quadId: plate, on: 'plate', dtUniform: 20, dtGradient: 0, caseId: 1 } } as Load);
    };
    build();
    const loads = plain(modelStore.loads);
    const onQuad = loads.filter((l) => !(l.data as { on?: string }).on), onPlate = loads.filter((l) => (l.data as { on?: string }).on === 'plate');
    expect(onQuad.map((l) => l.type)).toEqual(['surface3d', 'thermalQuad3d']);
    expect(onPlate.map((l) => l.type)).toEqual(['surface3d', 'thermalQuad3d']);
    const index = modelStore.loadsByTarget();
    expect(index.of.quad.get(quad)!.map((l) => l.data.id)).toEqual(onQuad.map((l) => l.data.id));
    expect(index.of.plate.get(plate)!.map((l) => l.data.id)).toEqual(onPlate.map((l) => l.data.id));
    expect(Object.fromEntries(shellAreaLoads())).toEqual({ [`q${quad}`]: [{ id: onQuad[0]!.data.id, caseId: 1, q: -3 }], [`p${plate}`]: [{ id: onPlate[0]!.data.id, caseId: 1, q: -5 }] });

    modelStore.removeShells({ quads: [quad] });
    expect(plain(modelStore.loads)).toEqual(onPlate);
    expect(modelStore.loadsByTarget().on('quad', [quad])).toBe(false);
    expect(modelStore.loadsByTarget().on('plate', [plate])).toBe(true);
    expect(Object.fromEntries(shellAreaLoads())).toEqual({ [`p${plate}`]: [{ id: onPlate[0]!.data.id, caseId: 1, q: -5 }] });
    expect(modelStore.plates.has(plate)).toBe(true);

    modelStore.clear();
    const m = [modelStore.addNode(0, 0, 0), modelStore.addNode(4, 0, 0), modelStore.addNode(4, 4, 0), modelStore.addNode(0, 4, 0)];
    expect(modelStore.addQuad([m[0]!, m[1]!, m[2]!, m[3]!], 1, 0.2)).toBe(quad);
    const again1 = modelStore.addPlate([m[0]!, m[1]!, m[2]!], 1, 0.2);
    const resaved = JSON.parse(JSON.stringify(modelStore.snapshot())) as { plates: Array<[number, { id: number }]> };
    resaved.plates = resaved.plates.map(([id, p]) => (id === again1 ? [plate, { ...p, id: plate }] : [id, p]));
    modelStore.restore(resaved as never);
    build();
    const again = plain(modelStore.loads);
    const keptOnQuad = again.filter((l) => !(l.data as { on?: string }).on);
    expect(keptOnQuad.length).toBe(2);
    modelStore.removeShells({ plates: [plate] });
    expect(plain(modelStore.loads)).toEqual(keptOnQuad);
    expect(modelStore.loadsByTarget().on('plate', [plate])).toBe(false);
    expect(modelStore.loadsByTarget().on('quad', [quad])).toBe(true);
    expect(Object.fromEntries(shellAreaLoads())).toEqual({ [`q${quad}`]: [{ id: keptOnQuad[0]!.data.id, caseId: 1, q: -3 }] });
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
    modelStore.updateLoadCaseId(id, 4);
    expect(shellAreaLoads().get(`q${m.q1}`)![0]!.caseId).toBe(4);
    modelStore.bulkMutate(() => modelStore.updateLoadCaseId(id, 5));
    expect(shellAreaLoads().get(`q${m.q1}`)![0]!.caseId).toBe(5);
    expect(Object.fromEntries(shellAreaLoads())).toEqual(reference());
    modelStore.batch(() => {
      modelStore.addLoadEntry({ type: 'surface3d', data: { id: 0, quadId: m.q1, q: -4, caseId: 3 } } as Load);
      expect(shellAreaLoads().get(`q${m.q1}`)!.map((x) => x.caseId)).toEqual([5, 2, 3]);
    });
    expect(Object.fromEntries(shellAreaLoads())).toEqual(reference());
  });

  it('a load moved to another shell with the list length unchanged is seen by the index, the area loads and a delete', () => {
    for (const inBatch of [false, true]) {
      modelStore.clear();
      const m = loadedModel();
      const q2 = modelStore.addQuad([m.n[1]!, m.n[4]!, m.n[2]!, m.n[3]!], 1, 0.2);
      const on = (q: number, caseId: number) => modelStore.loads.find((l) => l.type === 'surface3d' && l.data.quadId === q && l.data.caseId === caseId)!.data.id;
      const kept = on(m.q1, 1), moved = on(m.q1, 2);
      expect(modelStore.loadsByTarget().of.quad.get(m.q1)!.map((l) => l.data.id)).toEqual([kept, moved]);
      expect(shellAreaLoads().get(`q${m.q1}`)!.map((x) => x.id)).toEqual([kept, moved]);
      expect(shellAreaLoads().has(`q${q2}`)).toBe(false);
      const length = modelStore.loads.length;
      const retarget = () => modelStore.replaceLoads(plain(modelStore.loads).map((l) => (l.data.id === moved ? { ...l, data: { ...l.data, quadId: q2 } } as Load : l)));
      if (inBatch) modelStore.batch(retarget);
      else retarget();
      expect(modelStore.loads.length).toBe(length);
      expect(modelStore.loadsByTarget().of.quad.get(m.q1)!.map((l) => l.data.id), String(inBatch)).toEqual([kept]);
      expect(modelStore.loadsByTarget().of.quad.get(q2)!.map((l) => l.data.id)).toEqual([moved]);
      expect(shellAreaLoads().get(`q${m.q1}`)!.map((x) => x.id)).toEqual([kept]);
      expect(shellAreaLoads().get(`q${q2}`)).toEqual([{ id: moved, caseId: 2, q: -2 }]);
      modelStore.removeShells({ quads: [q2] });
      expect(modelStore.loads.map((l) => l.data.id).filter((id) => id === moved || id === kept)).toEqual([kept]);
    }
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
    const storeListEdit = /modelStore(\.model)?\.loads(\.(splice|push|pop|shift|unshift)\(|\[[^\]]+\]\.data\.\w+\s*=[^=])/;
    const targetWrite = /\.data\.(nodeId|elementId|quadId|on)\s*=[^=]/;
    const sources = files.map((f) => [f, readFileSync(f, 'utf8')] as const);
    const hitsOf = (pattern: RegExp) => sources.filter(([, text]) => pattern.test(text)).flatMap(([f, text]) => text.split('\n').map((line, i) => [line, `${relative(root, f)}:${i + 1}`] as const).filter(([line]) => pattern.test(line)).map(([, at]) => at));
    expect(hitsOf(inPlace)).toEqual([]);
    expect(hitsOf(storeListEdit)).toEqual([]);
    expect(hitsOf(targetWrite)).toEqual([]);
  }, 60_000);
});
