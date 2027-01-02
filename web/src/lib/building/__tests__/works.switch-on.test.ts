import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, tabManager, uiStore } from '../../store';
import { serializeProject, loadFile } from '../../store/file';
import { siteData, savePhase } from '../../store/site.svelte';
import { currentBuilding, startBuilding } from '../project';
import { addWall } from '../edit-architecture';
import { addBeam, addColumn } from '../edit-structure';
import { replaceBeam } from '../../model/building/edit-physical';
import { physicalGroups } from '../../store/physical';
import { recordIssue, recordPour, recordProgress, recordRebar, recordTest, reply, settleChange, today, withdraw, works, type PourDraft } from '../works/records';
import { inForce, recordState, statusOf, summaryOf } from '../works/state';
import { ruleOf } from '../works/rules';
import { lotOf, sampleStatus, testResult } from '../works/strength';
import { setWorkingCountry } from '../../store/working-country';
import { openWithStrength } from '../works/recalculate';
import { checkedLate, isQuiet, pourWatch, volumeWatch } from '../works/watch';
import type { Pour, RebarCheck, StrengthTest } from '../works/types';

const by = { name: 'Ana', role: 'Dirección de obra' };
const ok = (r: { id: string } | { problem: string }): { id: string } => { if ('problem' in r) throw new Error(r.problem); return r; };
const uid = (mark: string) => currentBuilding().elements.find((e) => e.mark === mark)!.uid;
const day = (n: number) => new Date(Date.parse(`${today()}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const draft = (elements: string[], o: Partial<PourDraft> = {}): PourDraft => ({ elements, date: day(-40), fc: 30, age: 28, deliveries: [{ ticket: '0001', volume: 7, slump: 0.1, temperature: 24 }], samples: [{ mark: 'M1', delivery: 0 }], ...o });
const pourOf = (id: string) => works().records.find((r) => r.id === id) as Pour;
const pair = (a: number, b = a) => [{ mark: '1', strength: a }, { mark: '2', strength: b }];

afterAll(() => setWorkingCountry(null));
beforeEach(() => {
  setWorkingCountry('AR'); modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
  const [l0, l1] = currentBuilding().levels;
  addColumn({ x: 0, y: 0 }, l0!.id, 0.3, 0.3); addColumn({ x: 6, y: 0 }, l0!.id, 0.3, 0.3);
  addBeam({ x: 0, y: 0 }, { x: 6, y: 0 }, l1!.id, 0.2, 0.5);
  addWall({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, levelId: l0!.id, topLevelId: l1!.id, constructionId: 'bim-w20' });
});

describe('strength results (CIRSOC 200-2024, 6.1.6 and 6.2)', () => {
  const AR = ruleOf({ mode: 'mode1' }, 'AR');
  const test = (size: StrengthTest['size'], v: number[], date = '2026-02-01'): StrengthTest => ({ id: 't', sampleId: 's', date, size, specimens: v.map((strength, i) => ({ mark: String(i), strength })), at: '', by: '' });
  it('a result is the mean of two 15 × 30 cylinders, or of three 10 × 20 corrected by 0,95', () => {
    expect(testResult(test('150x300', [30, 32]), '2026-01-04', AR)).toMatchObject({ mean: 31, ageDays: 28, state: 'valid' });
    expect(testResult(test('100x200', [30, 32, 31]), '2026-01-04', AR)).toMatchObject({ mean: expect.closeTo(29.45, 9), state: 'valid' });
    expect(testResult(test('100x200', [30, 32]), '2026-01-04', AR).state).toBe('few');
    expect(testResult(test('150x300', [30]), '2026-01-04', AR).state).toBe('few');
  });
  it('is void when its ends are 15 % of the mean apart, and not just under it', () => {
    expect(testResult(test('150x300', [27.75, 32.25]), '2026-01-04', AR).state).toBe('spread');
    expect(testResult(test('150x300', [27.8, 32.2]), '2026-01-04', AR).state).toBe('valid');
  });
  it('asks each test for f\'c − 3,5 up to 35 MPa and 0,90 f\'c over it, and in mode 2 a mean 5 over', () => {
    expect(ruleOf({ mode: 'mode1' }, 'AR').limits(30)).toEqual({ mean: 30, each: 26.5 });
    expect(ruleOf({ mode: 'mode1' }, 'AR').limits(35)).toEqual({ mean: 35, each: 31.5 });
    expect(ruleOf({ mode: 'mode1' }, 'AR').limits(40)).toEqual({ mean: 40, each: 36 });
    expect(ruleOf({ mode: 'mode2' }, 'AR').limits(30)).toEqual({ mean: 35, each: 30 });
    expect(ruleOf({ mode: 'own', ownMean: 1, ownEach: 4 }, 'AR').limits(30)).toEqual({ mean: 29, each: 26 });
  });
  const series = (values: number[]) => {
    const pours = values.map((_, i) => ({ id: `p${i}`, kind: 'pour', number: i + 1, date: `2026-01-${String(i + 1).padStart(2, '0')}`, fc: 30, age: 28, samples: [{ id: `s${i}`, mark: `M${i}` }], deliveries: [], elements: [], at: '', by: '' })) as Pour[];
    return lotOf(pours, values.map((v, i) => ({ ...test('150x300', [v, v], `2026-02-${String(i + 1).padStart(2, '0')}`), id: `t${i}`, sampleId: `s${i}` })), AR)[0]!;
  };
  it('a series meets with its mean of three on the limit and fails a hair under it', () => {
    expect(series([30, 30, 30]).state).toBe('meets');
    expect(series([28, 31, 31]).state).toBe('meets');
    expect(series([28, 31, 30.9])).toMatchObject({ state: 'fails', points: [{ lowMean: false }, { lowMean: false }, { lowMean: true, lowEach: false }] });
  });
  it('one low test fails however good the mean, and two results are not yet a verdict', () => {
    expect(series([40, 26.5, 40]).state).toBe('meets');
    expect(series([40, 26.4, 40]).state).toBe('fails');
    expect(series([40, 40]).state).toBe('early');
    expect(series([40, 40, 40]).enough).toBe(false);
    expect(series([40, 40, 40, 40, 40]).enough).toBe(true);
  });
  it('a test before the specified age judges nothing', () => {
    const p = { id: 'p', kind: 'pour', number: 1, date: '2026-01-01', fc: 30, age: 28, samples: [{ id: 's', mark: 'M' }], deliveries: [], elements: [], at: '', by: '' } as Pour;
    const seven = { ...test('150x300', [20, 20], '2026-01-08') };
    expect(lotOf([p], [seven], AR)[0]!.points).toEqual([]);
    expect(sampleStatus(p, 's', [seven], AR, '2026-01-10')).toMatchObject({ state: 'waiting', dueDate: '2026-01-29', early: { mean: 20 } });
    expect(sampleStatus(p, 's', [], AR, '2026-01-27').state).toBe('due');
    expect(sampleStatus(p, 's', [], AR, '2026-01-30').state).toBe('late');
  });
});

describe('the records of the site', () => {
  it('a column goes from pending to released, poured and accepted, each by its record', () => {
    const c = uid('C1'), state = () => statusOf(c, works(), currentBuilding(), today()).state;
    expect(state()).toBe('pending');
    ok(recordRebar({ elements: [c], date: day(-41), items: { cover: { result: 'bad', note: '2 cm' } }, result: 'rejected' }, by)); expect(state()).toBe('rejected');
    ok(recordRebar({ elements: [c], date: day(-41), items: { cover: { result: 'ok' } }, result: 'released' }, by)); expect(state()).toBe('released');
    const { id } = ok(recordPour(draft([c]), by)); expect(state()).toBe('poured');
    ok(recordTest({ sampleId: pourOf(id).samples[0]!.id, date: day(-12), size: '150x300', specimens: pair(33, 34) }, by)); expect(state()).toBe('accepted');
    expect(recordState(pourOf(id), works())).toEqual({ tickets: true, sector: true, fresh: true, temperature: true, samples: true, represents: true, results: true, steel: true });
  });
  it('a low result marks only the elements its sample stands for', () => {
    const [c1, c2] = [uid('C1'), uid('C2')];
    const { id } = ok(recordPour(draft([c1, c2], { samples: [{ mark: 'A', elements: [c1] }, { mark: 'B', elements: [c2] }] }), by)), [a, b] = pourOf(id).samples;
    ok(recordTest({ sampleId: a!.id, date: day(-12), size: '150x300', specimens: pair(25, 25) }, by));
    ok(recordTest({ sampleId: b!.id, date: day(-12), size: '150x300', specimens: pair(32, 32) }, by));
    const of = (u: string) => statusOf(u, works(), currentBuilding(), today()).state;
    expect([of(c1), of(c2)]).toEqual(['low', 'accepted']);
  });
  it('never rewrites a record: a correction replaces it, a withdrawal keeps it with its reason', () => {
    const c = uid('C1'), { id } = ok(recordPour(draft([c]), by)), sample = pourOf(id).samples[0]!;
    ok(recordTest({ sampleId: sample.id, date: day(-12), size: '150x300', specimens: pair(33) }, by));
    const before = JSON.stringify(pourOf(id));
    const fixed = ok(recordPour({ ...draft([c]), fc: 25, samples: [{ id: sample.id, mark: sample.mark }] }, by, id));
    expect(JSON.stringify(pourOf(id))).toBe(before);
    expect(inForce(works().records, works().withdrawn).map((r) => r.id)).toEqual([fixed.id]);
    expect(pourOf(fixed.id).number).toBe(pourOf(id).number);
    expect(statusOf(c, works(), currentBuilding(), today())).toMatchObject({ state: 'accepted', pours: [{ fc: 25 }] });
    expect(withdraw(fixed.id, '', by)).toBe('reason');
    expect(withdraw(fixed.id, 'Era otra columna', by)).toBeNull();
    expect(works().records).toHaveLength(2);
    expect(statusOf(c, works(), currentBuilding(), today()).pours.map((p) => p.id)).toEqual([id]);
  });
  it('refuses what cannot be: nobody signing, no element, tomorrow, no ticket, a test before the pour, a release with a fault', () => {
    const c = uid('C1'), none = { name: ' ', role: '' };
    expect(recordPour(draft([c]), none)).toEqual({ problem: 'by' });
    expect(recordPour(draft([]), by)).toEqual({ problem: 'elements' });
    expect(recordPour(draft(['x']), by)).toEqual({ problem: 'elements' });
    expect(recordPour(draft([c], { date: day(1) }), by)).toEqual({ problem: 'future' });
    expect(recordPour(draft([c], { deliveries: [{ ticket: '', volume: 7 }] }), by)).toEqual({ problem: 'ticket' });
    expect(recordPour(draft([c], { deliveries: [{ ticket: '1', volume: 0 }] }), by)).toEqual({ problem: 'volume' });
    expect(recordPour(draft([c], { fc: 0 }), by)).toEqual({ problem: 'fc' });
    const s = pourOf(ok(recordPour(draft([c]), by)).id).samples[0]!.id;
    expect(recordTest({ sampleId: s, date: day(-40), size: '150x300', specimens: pair(30) }, by)).toEqual({ problem: 'order' });
    expect(recordTest({ sampleId: s, date: day(-1), size: '150x300', specimens: [] }, by)).toEqual({ problem: 'strength' });
    expect(recordRebar({ elements: [c], date: day(-41), items: { ties: { result: 'bad' } }, result: 'released' }, by)).toEqual({ problem: 'order' });
    expect(recordRebar({ elements: [c], date: day(-41), items: {}, result: 'rejected' }, by)).toEqual({ problem: 'reason' });
    expect(works().records).toHaveLength(1);
  });
  it('a query blocks its element until somebody closes it', () => {
    const v = uid('V1'), { id } = ok(recordIssue({ kind: 'query', title: 'Interferencia', text: 'La viga toca la cañería', elements: [v], blocks: true }, by));
    const s = () => statusOf(v, works(), currentBuilding(), today());
    expect(s()).toMatchObject({ openIssues: 1, blocked: true });
    expect(reply(id, 'Bajar 5 cm', by, false)).toBeNull(); expect(s().blocked).toBe(true);
    expect(reply(id, '', by, true)).toBeNull(); expect(s()).toMatchObject({ openIssues: 0, blocked: false });
  });
  it('says when the project changed after the element was built, and not when it was only redrawn the same', () => {
    const v = uid('V1'); ok(recordPour(draft([v]), by));
    const s = () => statusOf(v, works(), currentBuilding(), today()).changed, beam = () => physicalGroups().find((g) => g.physical.kind === 'beam')!;
    expect(s()).toBeNull();
    replaceBeam(beam(), {}); expect(currentBuilding().byUid.has(v)).toBe(true); expect(s()).toBeNull();
    replaceBeam(beam(), { height: 0.6, rect: true }); expect(s()).toBe('changed');
    expect(summaryOf(works(), currentBuilding(), today()).changed).toEqual([{ uid: v, mark: 'V1', kind: 'beam', change: 'changed' }]);
    expect(settleChange(v, by, 'Se acepta 20 × 50')).toBeNull(); expect(s()).toBeNull();
  });
  it('a built element taken out of the project is listed, not forgotten', () => {
    const c = uid('C2'); ok(recordPour(draft([c]), by));
    const id = currentBuilding().byUid.get(c)!.piece!.elements[0]!;
    modelStore.batch(() => { const g = physicalGroups().find((x) => (x.members.elements ?? []).includes(id))!; modelStore.removeGroup(g.id); modelStore.removeElement(id); });
    expect(summaryOf(works(), currentBuilding(), today()).changed).toEqual([{ uid: c, mark: 'C2', kind: 'column', change: 'removed' }]);
  });
  it('measures the progress by the concrete of the model, and lists what is to be broken by date', () => {
    const b = currentBuilding(), c = uid('C1'), v = uid('V1'), w = uid('MA1');
    ok(recordPour(draft([c, v], { date: day(-20) }), by)); ok(recordPour(draft([uid('C2')], { date: day(-27) }), by)); ok(recordProgress({ elements: [w], date: day(-1), state: 'done' }, by));
    const s = summaryOf(works(), b, today()), volume = (m: string) => b.byUid.get(uid(m))!.volume;
    expect(s.concrete).toBeCloseTo(volume('C1') + volume('C2') + volume('V1'), 9);
    expect(s.poured).toBeCloseTo(s.concrete, 9);
    expect(s.counts).toMatchObject({ poured: 3, done: 1, pending: 0 });
    expect(s.toBreak.map((x) => [x.pour.number, x.status.state])).toEqual([[2, 'due'], [1, 'waiting']]);
    expect(s.delivered).toBe(14);
  });
  it('travels in the project file beside the phases, keeps the solve, and undoes as one step', async () => {
    savePhase({ id: 'f1', name: 'Fundaciones', start: '2026-01-01', days: 10 });
    const c = uid('C1'), version = modelStore.modelVersion; ok(recordPour(draft([c]), by));
    expect(modelStore.modelVersion).toBe(version);
    const text = serializeProject(), records = JSON.stringify(works());
    historyStore.undo(); expect(works().records).toHaveLength(0);
    modelStore.clear(); await loadFile({ text: async () => text } as File);
    expect(JSON.stringify(works())).toBe(records);
    expect(siteData().phases).toHaveLength(1);
    savePhase({ id: 'f2', name: 'Estructura', start: '2026-02-01', days: 10 });
    expect(JSON.stringify(works())).toBe(records);
    expect(statusOf(c, works(), currentBuilding(), today()).state).toBe('poured');
  });
  it('opens a copy in the measured strength and leaves the project as it was', () => {
    tabManager.init();
    const home = tabManager.activeTabId, same = () => { const { solvedWith: _s, ...rest } = modelStore.snapshot() as unknown as Record<string, unknown>; return rest; };
    const c = uid('C1'), before = JSON.parse(JSON.stringify(same())), tabs = tabManager.tabs.length, bar = currentBuilding().byUid.get(c)!.piece!.elements[0]!;
    expect(openWithStrength([c], 27, 'Casa (27 MPa)', 'H-30, 27 MPa medidos')).toEqual({ members: 1, shells: 0 });
    expect(tabManager.tabs).toHaveLength(tabs + 1);
    const m = modelStore.materials.get(modelStore.elements.get(bar)!.materialId)!;
    expect(m).toMatchObject({ fc: 27, name: 'H-30, 27 MPa medidos' });
    expect(m.e).toBeCloseTo(27000 * Math.sqrt(0.9), 6);
    expect([...modelStore.elements.values()].filter((e) => e.materialId === m.id)).toHaveLength(1);
    tabManager.switchTab(home!);
    expect(modelStore.materials.size).toBe(2);
    expect(JSON.parse(JSON.stringify(same()))).toEqual(before);
  });
  it('does the same where the concrete keeps its strength as an older project does, and opens nothing where it has none', async () => {
    await modelStore.loadExample('pro-edificio-7p');
    startBuilding({ storeys: 1, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
    tabManager.init();
    const c = currentBuilding().elements.find((e) => e.kind === 'column')!, bars = c.piece!.elements, old = modelStore.materials.get(c.piece!.materialId!)!, tabs = tabManager.tabs.length;
    expect([old.fc, old.fy]).toEqual([undefined, 30]);
    expect(openWithStrength([c.uid], 25.5, 'Copia', 'medido')).toMatchObject({ members: bars.length });
    for (const b of bars) expect(modelStore.materials.get(modelStore.elements.get(b)!.materialId)).toMatchObject({ fy: 25.5, name: 'medido' });
    expect(tabManager.tabs).toHaveLength(tabs + 1);
    modelStore.clear();
    const steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 240 });
    const n = [0, 3].map((z) => modelStore.addNode(0, 0, z)), e = modelStore.addElement(n[0]!, n[1]!);
    modelStore.updateElement(e, { materialId: steel } as never);
    const post = currentBuilding().elements.find((x) => x.kind === 'column')!;
    expect(openWithStrength([post.uid], 25, 'No', 'No')).toBeNull();
    expect(tabManager.tabs).toHaveLength(tabs + 1);
  });
});

describe('what a record shows out of order', () => {
  it('the delivered volume warns past 115 % and under 97 % of the model, and not in between', () => {
    expect([1.15, 0.97, 1.05].map((v) => volumeWatch(v, 1))).toEqual([null, null, null]);
    expect(volumeWatch(1.16, 1)).toEqual({ sense: 'over', ratio: 1.16 });
    expect(volumeWatch(0.96, 1)).toEqual({ sense: 'under', ratio: 0.96 });
    expect([volumeWatch(0, 1), volumeWatch(5, 0)]).toEqual([null, null]);
  });
  it('a pour with no reinforcement released, or released later, is saved and says so until the record is put right', () => {
    const c = [uid('C1'), uid('C2')], items = { cover: { result: 'ok' as const } };
    ok(recordRebar({ elements: [c[0]!], date: day(-41), items, result: 'released' }, by));
    const id = ok(recordPour(draft(c, { deliveries: [{ ticket: '1', volume: 0.54 }] }), by)).id;
    expect(pourWatch(pourOf(id), works())).toEqual({ volume: null, noSteel: ['C2'], lateSteel: [] });
    const late = ok(recordRebar({ elements: [c[1]!], date: day(-39), items, result: 'released' }, by)).id;
    expect(pourWatch(pourOf(id), works())).toEqual({ volume: null, noSteel: [], lateSteel: ['C2'] });
    expect(checkedLate(works().records.find((r) => r.id === late) as RebarCheck, works())).toEqual(['C2']);
    expect(recordState(pourOf(id), works()).steel).toBe(false);
    expect(withdraw(late, 'fecha mal cargada', by)).toBeNull();
    ok(recordRebar({ elements: [c[1]!], date: day(-40), items, result: 'released' }, by));
    expect(isQuiet(pourWatch(pourOf(id), works()))).toBe(true);
  });
});
