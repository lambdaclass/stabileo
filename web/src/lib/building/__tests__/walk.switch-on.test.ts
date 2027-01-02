import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, tabManager } from '../../store';
import { buildProjectFile, loadFile } from '../../store/file';
import { tp } from '../../i18n';
import { moveWalls, removeArchitecture } from '../edit-architecture';
import { exampleHouse } from '../examples';
import { currentBuilding } from '../project';
import { buildingSheets, sheetItems, type SheetChoice } from '../sheets';
import { inForceSheets, issueRevision, issuedSheet, liveSheets } from '../revisions/issue';
import { works } from '../works/records';
import { addPhotos, closeWalk, commitWalk, dropMark, dueOn, editMark, editWalk, givenTo, isLate, isPending, lookAgain, noteMark, openWalk, photosOf, putMark, startWalk, stateOf, tieMark, under, walkData } from '../walk/marks';
import { placeOfMark } from '../walk/place-of';
import { onPlace, sheetPlace, spotAt } from '../walk/places';
import { alignPlan, filesNamed, freePlan, removeVersion, renamePlan } from '../walk/plans';
import type { Mark, Photo, PlanVersion, Spot } from '../walk/types';

const tr = (k: string, p?: Record<string, string | number>) => `${k}${p ? Object.values(p).join() : ''}`;
const by = { name: 'L. Paz', role: 'Dirección' }, builder = { name: 'R. Sosa', role: 'Empresa' };
const photo = (id: string): Photo => ({ id, at: '2027-01-02T10:00:00Z', width: 10, height: 10, bytes: 9, thumb: 'data:,' });
const choice = (): SheetChoice => ({ items: sheetItems(tr).map((i) => i.id), format: 'A2', scale: 0, dimensions: true });
const issue = (code: string) => { const r = issueRevision({ code, date: '2026-12-30', reason: 'obra', numbers: liveSheets(choice(), tr).filter((s) => s.state !== 'same' && s.drawn.drawings.length).map((s) => s.sheet.number) }, by, choice(), tr); if ('problem' in r) throw new Error(r.problem); return r.id; };
const level = () => currentBuilding().levels[0]!.id;
const wall = () => currentBuilding().elements.find((e) => e.kind === 'wall' && e.levelId === level())!;
const along = (s: number) => { const { a, b } = wall().line!, l = Math.hypot(b.x - a.x, b.y - a.y); return { x: a.x + ((b.x - a.x) * s) / l, y: a.y + ((b.y - a.y) * s) / l }; };
const middle = () => along(1);
const onWall = (): Spot => ({ drawing: { key: `plan:${level()}`, ...middle() } });
const put = (spot: Spot = onWall(), o = {}): Mark => { const r = putMark(spot, by, o); if ('problem' in r) throw new Error(r.problem); return mark(r.id); };
const mark = (id: string) => walkData().marks.find((m) => m.id === id)!;
const plan = (id: string, over: Partial<PlanVersion> = {}): PlanVersion => ({ id, label: id, date: '2027-01-02', at: new Date().toISOString(), by: 'P', file: `f${id}`, name: 'n', page: 1, picture: `p${id}`, width: 1000, height: 700, ...over });
const ago = (id: string, at = '2026-12-31T10:00:00Z') => commitWalk({ marks: walkData().marks.map((m) => (m.id === id ? { ...m, at } : m)) });

beforeEach(() => { tabManager.createTab(); modelStore.clear(); historyStore.clear(); exampleHouse(tp); });

describe('a walk', () => {
  it('asks who walks, is one at a time, and nothing is marked without it', () => {
    expect(putMark(onWall(), by)).toEqual({ problem: 'notFound' });
    expect(startWalk({ name: ' ', role: '' })).toEqual({ problem: 'by' });
    const a = startWalk(by), again = startWalk(builder);
    expect(again).toEqual(a);
    expect(walkData().walks).toMatchObject([{ number: 1, by: 'L. Paz', role: 'Dirección' }]);
    expect(works().people).toContainEqual({ name: 'L. Paz', role: 'Dirección' });
  });
  it('closed, keeps its marks as they were, drops the slips, and the next takes the next number', () => {
    startWalk(by);
    const id = openWalk()!.id, a = put(), slip = put(), c = put(onWall(), { ink: { kind: 'pencil', points: [middle(), middle()] } });
    editMark(a.id, { text: 'Fisura' }); editWalk(id, { present: 'R. Sosa' });
    expect(closeWalk(id)).toEqual({ kept: 2 });
    expect(walkData().marks.map((m) => m.id)).toEqual([a.id, c.id]);
    expect(mark(slip.id)).toBeUndefined();
    const kept = JSON.stringify(walkData());
    expect([editMark(a.id, { text: 'otra' }), dropMark(a.id), addPhotos(a.id, [photo('x')]), editWalk(id, { note: 'n' })]).toEqual(['closed', 'closed', 'closed', 'closed']);
    expect(closeWalk(id)).toEqual({ problem: 'closed' });
    expect(JSON.stringify(walkData())).toBe(kept);
    startWalk(by); expect(openWalk()!.number).toBe(2); expect(put().number).toBe(4);
  });
  it('with nothing to keep leaves no trace', () => { startWalk(by); put(); expect(closeWalk(openWalk()!.id)).toEqual({ kept: 0 }); expect(walkData()).toMatchObject({ walks: [], marks: [] }); });
  it('goes in the file and comes back whole', async () => {
    startWalk(by); const a = put(); editMark(a.id, { text: 'Fisura' }); addPhotos(a.id, [photo('h1')]);
    const kept = JSON.stringify(walkData()), file = JSON.stringify(buildProjectFile());
    tabManager.createTab(); expect(walkData().marks).toEqual([]);
    await loadFile(new File([file], 'p.ded'));
    expect(JSON.stringify(walkData())).toBe(kept);
  });
});

describe('a mark', () => {
  beforeEach(() => { startWalk(by); });
  it('knows what it was put on, and the room it is in', () => {
    const a = put(); expect(a.elements).toContainEqual(expect.objectContaining({ uid: wall().uid, mark: wall().mark })); expect(a.elements.map((e) => currentBuilding().byUid.get(e.uid)!.kind).sort()).toEqual(['beam', 'wall']); expect(a.level).toBe(level());
    const window = currentBuilding().elements.find((e) => e.host === wall().uid && e.kind === 'window')!, b = put({ drawing: { key: `plan:${level()}`, ...along((window.opening!.s0 + window.opening!.s1) / 2) } });
    expect(b.elements.map((e) => e.uid)).toContain(window.uid); expect(a.elements.map((e) => e.uid)).not.toContain(window.uid);
    const rooms = currentBuilding().elements.filter((e) => e.kind === 'room' && e.levelId === level() && e.box![0] < 1.2 && e.box![3] > 1.2 && e.box![1] < 0.8 && e.box![4] > 0.8); expect(rooms).toHaveLength(1);
    const at = { x: along(1.2).x, y: along(1.2).y + 0.8 }, u = under({ key: `plan:${level()}`, ...at });
    expect(u.elements.every((e) => ['slab', 'floor', 'ceiling', 'roof'].includes(e.kind))).toBe(true); expect(u.room).toContain(rooms[0]!.typeName!);
    expect(under({ key: 'section:s', ...at })).toEqual({ elements: [] }); expect(under(null)).toEqual({ elements: [] });
  });
  it('on a wall is not on the slab under it, and on the slab alone it is', () => {
    const b = currentBuilding(), kinds = (l: string, x: number, y: number) => under({ key: `plan:${l}`, x, y }).elements.map((e) => e.kind), lying = ['slab', 'floor', 'ceiling', 'roof'];
    const seen = b.elements.filter((e) => e.kind === 'wall' && e.levelId === level()).map((e) => { const { a, b: z } = e.line!, l = Math.hypot(z.x - a.x, z.y - a.y); return kinds(e.levelId, a.x + (z.x - a.x) / l, a.y + (z.y - a.y) / l); }).filter((k) => k.some((x) => !lying.includes(x)));
    expect(seen.length).toBeGreaterThan(4); expect(seen.every((k) => !k.some((x) => lying.includes(x)))).toBe(true);
    expect(kinds(level(), 1.2, 0.8).some((x) => lying.includes(x))).toBe(true);
  });
  it('takes the kind, the person and the date of the one before, and not its words', () => {
    const a = put(); editMark(a.id, { kind: 'safety', to: 'R. Sosa', due: '2027-01-09', text: 'Baranda', blocks: true });
    const b = put(); expect(b).toMatchObject({ kind: 'safety', to: 'R. Sosa', due: '2027-01-09', text: '', photos: [], number: 2 }); expect(b.blocks).toBeUndefined();
    editMark(b.id, { to: '', due: '' }); expect('to' in mark(b.id) || 'due' in mark(b.id)).toBe(false);
    expect(editMark(b.id, { due: 'x' })).toBe('date');
  });
  it('joins a photograph once', () => { const a = put(); addPhotos(a.id, [photo('1')]); addPhotos(a.id, [photo('1'), photo('2')]); expect(mark(a.id).photos.map((p) => p.id)).toEqual(['1', '2']); expect([...filesNamed()]).toEqual(['1', '2']); });
  it('after the walk is answered, fixed, checked and opened again, each by its name', () => {
    const a = put(); editMark(a.id, { text: 'Fisura', to: 'R. Sosa', due: '2026-12-01' }); closeWalk(openWalk()!.id);
    expect([stateOf(mark(a.id)), isPending(mark(a.id)), isLate(mark(a.id), '2026-12-02'), isLate(mark(a.id), '2026-12-01')]).toEqual(['open', true, true, false]);
    expect([noteMark(a.id, {}, by), noteMark(a.id, { text: 'x' }, { name: '', role: '' }), noteMark(a.id, { state: 'void' }, by), noteMark(a.id, { due: '1' }, by), noteMark('no', { text: 'x' }, by)]).toEqual(['text', 'by', 'reason', 'date', 'notFound']);
    expect(mark(a.id).notes).toEqual([]);
    noteMark(a.id, { text: 'Sellada', state: 'fixed', photos: [photo('9')] }, builder);
    expect([stateOf(mark(a.id)), isPending(mark(a.id)), isLate(mark(a.id), '2030-01-01')]).toEqual(['fixed', true, false]);
    noteMark(a.id, { state: 'open', text: 'Sigue', to: 'Pinturas', due: '2027-02-01' }, by);
    expect([givenTo(mark(a.id)), dueOn(mark(a.id)), mark(a.id).to]).toEqual(['Pinturas', '2027-02-01', 'R. Sosa']);
    noteMark(a.id, { state: 'closed' }, by);
    expect([stateOf(mark(a.id)), isPending(mark(a.id))]).toEqual(['closed', false]);
    expect(mark(a.id).notes.map((n) => [n.by, n.state])).toEqual([['R. Sosa', 'fixed'], ['L. Paz', 'open'], ['L. Paz', 'closed']]);
    expect(photosOf(mark(a.id)).map((p) => p.id)).toEqual(['9']);
  });
});

describe('a mark and a drawing that changes', () => {
  const planOf = () => [...inForceSheets().values()].find((x) => x.sheet.drawings.some((d) => d.key === `plan:${level()}`))!;
  const place = () => { const c = planOf(); return sheetPlace(issuedSheet(c.issue, c.sheet, tr), c.issue.id); };
  it('asks for a look when what is under it changes, and no more once answered', () => {
    startWalk(by); const a = put(), other = put({ drawing: { key: `plan:${level()}`, x: 400, y: 400 } });
    expect(lookAgain(mark(a.id))).toBeNull();
    moveWalls([wall().uid], { x: 0, y: -0.3 });
    expect(lookAgain(mark(a.id))).toEqual({ why: 'element', mark: wall().mark }); expect(lookAgain(mark(other.id))).toBeNull();
    const gone = wall().mark; tieMark(a.id, currentBuilding().byUid.get(mark(a.id).elements.find((e) => e.uid !== wall().uid)!.uid)!); expect(mark(a.id).elements.map((e) => e.mark)).toEqual([gone]); removeArchitecture([wall().uid]);
    expect(lookAgain(mark(a.id))).toEqual({ why: 'removed', mark: gone });
  });
  it('put on an issued sheet stands on the next copy of it, and says the sheet changed there', () => {
    issue('A'); startWalk(by);
    const drawing = { key: `plan:${level()}`, ...middle() }, at = place().fromDrawing(drawing)!, a = put(spotAt(place(), at)), far = put(spotAt(place(), place().fromDrawing({ ...drawing, x: drawing.x + 3, y: drawing.y + 2.5 })!));
    editMark(a.id, { elements: [] }); editMark(far.id, { elements: [] }); ago(a.id); ago(far.id);
    expect(lookAgain(mark(a.id))).toBeNull();
    moveWalls([wall().uid], { x: 0, y: -0.3 }); issue('B');
    expect(lookAgain(mark(a.id))).toEqual({ why: 'sheet', code: 'B' });
    const now = onPlace(mark(a.id).spot, place(), [])!; expect(now.held).toBe(true);
    const d = place().toDrawing(now.at)!; expect(Math.hypot(d.x - drawing.x, d.y - drawing.y)).toBeLessThan(1e-3);
    expect(placeOfMark(mark(a.id), walkData())).toMatchObject({ kind: 'sheet', id: planOf().issue.id });
    noteMark(a.id, { text: 'Sigue igual' }, by); expect(lookAgain(mark(a.id))).toBeNull();
  });
  it('on a drawing from outside is asked about only where the new version differs', () => {
    const cell = (x: number, y: number) => { const i = y * 64 + x, s = Array.from({ length: 16 * 45 }, () => 0); s[i >> 2] = 1 << (i & 3); return s.map((n) => n.toString(16)).join(''); };
    commitWalk({ plans: [{ id: 'g', number: 'E-03', title: 'T', versions: [plan('a')] }] }); startWalk(by);
    const here = put({ page: { on: 'plan', id: 'g', version: 'a', x: 10.5 / 64, y: 20.5 / 64 } }), there = put({ page: { on: 'plan', id: 'g', version: 'a', x: 40.5 / 64, y: 20.5 / 64 } });
    ago(here.id); ago(there.id);
    commitWalk({ plans: [{ ...walkData().plans[0]!, versions: [plan('a'), plan('b', { changed: cell(10, 20) })] }] });
    expect(lookAgain(mark(here.id))).toEqual({ why: 'plan', label: 'b' }); expect(lookAgain(mark(there.id))).toBeNull();
    noteMark(here.id, { text: 'ok' }, by); expect(lookAgain(mark(here.id))).toBeNull();
  });
});

describe('a drawing from outside', () => {
  const two = { levelId: 'L', page: [{ x: 0.1, y: 0.1 }, { x: 0.6, y: 0.1 }] as [{ x: number; y: number }, { x: number; y: number }], building: [{ x: 0, y: 0 }, { x: 10, y: 0 }] as [{ x: number; y: number }, { x: number; y: number }] };
  beforeEach(() => commitWalk({ plans: [{ id: 'g', number: 'E-03', title: 'T', versions: [plan('a'), plan('b', { changed: '1' }), plan('c', { changed: '2' })] }, { id: 'h', number: 'E-04', title: 'U', versions: [plan('d')] }] }));
  it('lined up, gives the building to what was marked before', () => {
    startWalk(by); const a = put({ page: { on: 'plan', id: 'g', version: 'a', x: 0.1, y: 0.1 } }); expect(a.elements).toEqual([]);
    expect(placeOfMark(a, walkData())).toEqual({ kind: 'plan', id: 'g' });
    expect(alignPlan('g', 'a', { ...two, building: [{ x: 0, y: 0 }, { x: 0, y: 0 }] })).toBe(false);
    expect(alignPlan('g', 'a', { ...two, levelId: level(), building: [middle(), { ...middle(), x: middle().x + 10 }] })).toBe(true);
    const c = put({ page: { on: 'plan', id: 'g', version: 'a', x: 0.1, y: 0.1 } }); expect(c.elements.map((e) => e.uid)).toContain(wall().uid);
    const sheet = buildingSheets({ items: [`plan:${level()}`], format: 'A3', scale: 0, dimensions: false }, tr).find((s) => s.views?.length)!;
    expect(onPlace(mark(a.id).spot, sheetPlace(sheet), walkData().plans)!.held).toBe(true);
    freePlan('g', 'a'); expect(walkData().plans[0]!.versions[0]!.align).toBeUndefined();
  });
  it('a version out of the middle hands what it changed to the next, and one with marks stays', () => {
    startWalk(by); put({ page: { on: 'plan', id: 'g', version: 'a', x: 0.1, y: 0.1 } });
    expect(removeVersion('g', 'a')).toBe(false); expect(removeVersion('g', 'no')).toBe(false);
    expect(removeVersion('g', 'b')).toBe(true); expect(walkData().plans[0]!.versions.map((v) => [v.id, v.changed])).toEqual([['a', undefined], ['c', '3']]);
    expect(removeVersion('h', 'd')).toBe(true); expect(walkData().plans.map((p) => p.id)).toEqual(['g']);
  });
  it('the first version out leaves the next as the first', () => { removeVersion('g', 'a'); expect(walkData().plans[0]!.versions[0]).not.toHaveProperty('changed'); });
  it('does not take the number of another', () => { expect(renamePlan('h', 'e03', 'U')).toBe(false); expect(renamePlan('h', 'E-05', ' ')).toBe(false); expect(renamePlan('h', 'E-05', 'V')).toBe(true); expect(walkData().plans[1]).toMatchObject({ number: 'E-05', title: 'V' }); });
});
