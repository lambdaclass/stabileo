import { describe, it, expect, beforeEach } from 'vitest';
import { readStaad } from '../staad/read';
import { installLinked, diffWithModel, applyChanges } from '../update';
import { findLink, readLinks } from '../link';
import { toJSONModel } from '../to-json-model';
import { historyStore, modelStore, resultsStore } from '../../store';
import { loadFixture } from '../../templates/load-fixture';
import { renumber } from '../../model/edit/renumber';
import type { ExchangeModel } from '../exchange';

const FRAME = `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 0 4 0; 3 6 4 0; 4 6 0 0; 5 6 4 5; 6 6 0 5
MEMBER INCIDENCES
1 1 2; 2 2 3; 3 4 3; 4 3 5; 5 6 5
DEFINE MATERIAL START
ISOTROPIC S355
E 2.1e+08
POISSON 0.3
DENSITY 78.5
TYPE STEEL
END DEFINE MATERIAL
MEMBER PROPERTY EUROPEAN
1 3 5 TABLE ST HE300B
2 4 TABLE ST IPE300
CONSTANTS
MATERIAL S355 ALL
BETA 90 MEMB 1 3
BETA 30 MEMB 4
MEMBER RELEASE
2 START MZ
4 END MY MZ
SUPPORTS
1 FIXED
4 PINNED
6 FIXED BUT KFY 1000
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
MEMBER LOAD
2 UNI GY -10
2 CON Y -5 2
4 TRAP GY -2 -4 1 4
JOINT LOAD
2 FX 7
LOAD 2 LOADTYPE Wind TITLE WIND
MEMBER LOAD
1 UNI GX 3
LOAD COMB 3 ULS
1 1.2 2 1.6
PERFORM ANALYSIS
FINISH
`;

const TARGET = { program: 'staad', document: 'C:\\models\\frame.std' };
const fresh = (): ExchangeModel => readStaad(FRAME).model;
const clone = (x: ExchangeModel): ExchangeModel => JSON.parse(JSON.stringify(x));
const keys = (x: ExchangeModel) => diffWithModel(x, TARGET).diff.changes.map((c) => `${c.op} ${c.key}${c.fields ? ` ${c.fields.join(',')}` : ''}`).sort();

/** The same edits made upstream: a heavier beam, a moved node, a new member, one gone, a stiffer spring, more wind, a new combination. */
function edited(): ExchangeModel {
  const x = clone(fresh());
  x.sections.push({ ...x.sections.find((s) => s.catalogue === 'IPE 300')!, id: 'IPE360', name: 'IPE 360', catalogue: 'IPE 360', a: 7.27e-3, iy: 1.627e-4, iz: 1.043e-5 });
  x.members.find((m) => m.id === '2')!.section = 'IPE360';
  x.nodes.find((n) => n.id === '5')!.z = 5.5;
  x.nodes.push({ id: '7', x: 0, y: -5, z: 4 });
  x.supports.push({ node: '7', fixed: { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true } });
  x.members.push({ id: '6', i: '5', j: '7', section: 'IPE360', material: x.members[0].material, kind: 'frame' });
  x.members = x.members.filter((m) => m.id !== '5');
  x.loads = x.loads.filter((l) => !('member' in l && l.member === '5'));
  x.supports.find((s) => s.node === '6')!.springs = { ty: 2000 };
  for (const l of x.loads) if (l.case === 'L2' && l.kind === 'memberLine') { l.q1 = [4, 0, 0]; l.q2 = [4, 0, 0]; }
  x.combinations.push({ id: 'C4', name: 'SLS', factors: [{ case: 'L1', factor: 1 }, { case: 'L2', factor: 1 }] });
  return x;
}

function reactions(): Array<Array<string | number>> {
  resultsStore.clear();
  const b = modelStore.solveCombinations3D(true, false, true);
  if (!b || typeof b === 'string') throw new Error(String(b));
  const coord = new Map([...modelStore.nodes.values()].map((n) => [n.id, `${n.x.toFixed(3)},${n.y.toFixed(3)},${(n.z ?? 0).toFixed(3)}`]));
  const names = new Map(modelStore.model.combinations.map((c) => [c.id, c.name]));
  return [...b.perCombo.entries()].flatMap(([id, r]) => r.reactions.map((q) => [`${names.get(id)}@${coord.get(q.nodeId)}`, q.fx, q.fy, q.fz, q.mx, q.my, q.mz]))
    .sort((a, c) => String(a[0]).localeCompare(String(c[0]))).map((row) => [row[0], ...row.slice(1).map((v) => Math.round(Number(v) * 1000) / 1000 + 0)]);
}

describe('a model read from a program, then read again', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('remembers every entity it came from, in the model and in a saved copy', () => {
    const x = fresh();
    installLinked(x, TARGET);
    const found = findLink(modelStore.model, TARGET.program, TARGET.document)!;
    expect(Object.keys(found.link.nodes).sort()).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(Object.keys(found.link.members).sort()).toEqual(['1', '2', '3', '4', '5']);
    expect(Object.keys(found.link.cases).sort()).toEqual(['L1', 'L2']);
    expect(Object.keys(found.link.combinations)).toEqual(['C3']);
    const snap = JSON.parse(JSON.stringify(modelStore.snapshot()));
    modelStore.clear();
    expect(readLinks(modelStore.model)).toHaveLength(0);
    modelStore.restore(snap);
    expect(findLink(modelStore.model, TARGET.program, TARGET.document)!.link).toEqual(found.link);
  });

  it('finds nothing to change when the program sends the same model', () => {
    installLinked(fresh(), TARGET);
    expect(keys(fresh())).toEqual([]);
  });

  it('lists each upstream edit once, and nothing else', () => {
    installLinked(fresh(), TARGET);
    expect(keys(edited())).toEqual([
      'add combination:C4',
      'add member:6',
      'add node:7',
      'add support:7',
      'change loads:L2 1→1',
      'change member:2 section',
      'change node:5 position',
      'change support:6',
      'remove member:5',
    ]);
  });

  it('applied in full, leaves the model the program would have given from scratch', () => {
    installLinked(fresh(), TARGET);
    const x = edited();
    const { diff } = diffWithModel(x, TARGET);
    const out = applyChanges(x, diff, new Set(diff.changes.map((c) => c.key)), TARGET);
    expect(out.skipped).toEqual([]);
    expect(keys(x)).toEqual([]);
    const updated = reactions();
    modelStore.clear();
    loadFixture(toJSONModel(x).json, modelStore.fixtureApi() as never);
    expect(updated).toEqual(reactions());
  });

  it('applies only what was accepted, and the rest is still listed', () => {
    installLinked(fresh(), TARGET);
    const x = edited();
    const { diff } = diffWithModel(x, TARGET);
    applyChanges(x, diff, new Set(['member:2']), TARGET);
    expect(keys(x)).not.toContain('change member:2 section');
    expect(keys(x)).toContain('remove member:5');
    expect(keys(x)).toHaveLength(8);
  });

  it('brings the new nodes a new member stands on, even when only the member was ticked', () => {
    installLinked(fresh(), TARGET);
    const x = edited();
    const { diff } = diffWithModel(x, TARGET);
    applyChanges(x, diff, new Set(['member:6']), TARGET);
    expect(keys(x)).not.toContain('add node:7');
    expect(keys(x)).not.toContain('add member:6');
  });

  it('never touches what was drawn in Stabileo, nor the loads put on it', () => {
    installLinked(fresh(), TARGET);
    const ids = findLink(modelStore.model, TARGET.program, TARGET.document)!.link;
    const own = modelStore.addElement(ids.nodes['1'], ids.nodes['3'], 'truss');
    modelStore.addNodalLoad3D(ids.nodes['3'], 0, 0, -1, 0, 0, 0, ids.cases['L2']);
    modelStore.addDistributedLoad3D(own, 0, 0, -2, -2, undefined, undefined, ids.cases['L2']);
    const x = edited();
    const { diff } = diffWithModel(x, TARGET);
    applyChanges(x, diff, new Set(diff.changes.map((c) => c.key)), TARGET);
    expect(modelStore.elements.has(own)).toBe(true);
    const onOwn = modelStore.loads.filter((l) => (l.data as { elementId?: number }).elementId === own);
    expect(onOwn).toHaveLength(1);
  });

  it('gives back the model it replaced with one undo', () => {
    const n1 = modelStore.addNode(0, 0, 0), n2 = modelStore.addNode(5, 0, 0);
    modelStore.addElement(n1, n2);
    historyStore.clear();
    const model = () => { const { solvedWith: _s, ...rest } = JSON.parse(JSON.stringify(modelStore.snapshot())); return rest; };
    const before = model();
    installLinked(fresh(), TARGET);
    expect(model()).not.toEqual(before);
    historyStore.undo();
    expect(model()).toEqual(before);
  });

  it('is one undo step', () => {
    installLinked(fresh(), TARGET);
    historyStore.clear();
    const before = JSON.stringify(modelStore.snapshot());
    const x = edited();
    const { diff } = diffWithModel(x, TARGET);
    applyChanges(x, diff, new Set(diff.changes.map((c) => c.key)), TARGET);
    historyStore.undo();
    const structure = (s: Record<string, unknown>) => { const { loadCases: _c, combinations: _k, ...rest } = s; return rest; };
    expect(structure(JSON.parse(JSON.stringify(modelStore.snapshot())))).toEqual(structure(JSON.parse(before)));
  });

  it('pairs by place a model that was built without a link, and links it', () => {
    loadFixture(toJSONModel(fresh()).json, modelStore.fixtureApi() as never);
    expect(readLinks(modelStore.model)).toHaveLength(0);
    expect(keys(fresh())).toEqual([]);
    const { diff } = diffWithModel(edited(), TARGET);
    applyChanges(edited(), diff, new Set(diff.changes.map((c) => c.key)), TARGET);
    expect(findLink(modelStore.model, TARGET.program, TARGET.document)).not.toBeNull();
    expect(keys(edited())).toEqual([]);
  });

  it('keeps its links when the model is renumbered', () => {
    installLinked(fresh(), TARGET);
    modelStore.removeElement(findLink(modelStore.model, TARGET.program, TARGET.document)!.link.members['1']);
    const r = renumber({ nodes: true, members: true, order: 'xyz' });
    expect('refused' in r).toBe(false);
    const x = fresh();
    expect(keys(x)).toEqual(['add loads:L2 0→1', 'add member:1']);
  });
});
