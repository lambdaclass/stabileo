import { beforeEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { historyStore, modelStore, tabManager } from '../../store';
import { architecture } from '../../store/architecture';
import { buildProjectFile, loadFile } from '../../store/file';
import { removeStructure, resizeStructure, moveStructure, sizeOf, addColumn } from '../edit-structure';
import { addOpening, addSection, addWall, moveWalls, removeArchitecture, saveOpeningType, updateOpening, updateRoom, updateSection, updateWall } from '../edit-architecture';
import { exampleHouse } from '../examples';
import { currentBuilding } from '../project';
import { setStoreyHeight } from '../storey-height';
import { sheetItems, type SheetChoice } from '../sheets';
import type { BuildingElement } from '../building';
import { diffDrawings, type DrawnPiece } from '../revisions/drawing-diff';
import { bodyOf, issuedSheets } from '../revisions/issued.svelte';
import { addNote, lostNotes, notesOn, removeNote } from '../revisions/notes';
import { changesBetween, comparedSheet, goneSheets, inForceSheets, issueProblem, issueRevision, issuedSheet, liveSheets, sideOfIssue, sideOfToday, stateOfCopy, takenApart, withdrawIssue } from '../revisions/issue';
import { nextCode } from '../revisions/next-code';

const tr = (k: string, p?: Record<string, string | number>) => `${k}${p ? Object.values(p).join() : ''}`;
const by = { name: 'L. Paz', role: 'Proyecto' };
const choice = (): SheetChoice => ({ items: sheetItems(tr).map((i) => i.id), format: 'A2', scale: 0, dimensions: true });
const issue = (code: string, numbers?: string[], reason = 'para obra') => {
  const r = issueRevision({ code, date: '2026-12-30', reason, numbers: numbers ?? liveSheets(choice(), tr).filter((s) => s.state !== 'same' && s.drawn.drawings.length).map((s) => s.sheet.number) }, by, choice(), tr);
  if ('problem' in r) throw new Error(r.problem);
  return r.id;
};
const of = (kind: string) => currentBuilding().elements.filter((e) => e.kind === kind);
const plan = (n: number) => [...inForceSheets().values()].find((x) => x.sheet.drawings.some((d) => d.key === `plan:${currentBuilding().levels[n]!.id}`))!;

beforeEach(() => { tabManager.createTab(); modelStore.clear(); historyStore.clear(); exampleHouse(tr); });

describe('a revision once issued', () => {
  it('stays as it went out whatever the building does next, and opens as it was', () => {
    const id = issue('A'), before = JSON.stringify(issuedSheets()), drawn = JSON.stringify([...inForceSheets().values()].map((x) => issuedSheet(x.issue, x.sheet, tr).primitives));
    moveWalls([of('wall')[0]!.uid], { x: 0, y: -0.4 }); removeArchitecture([of('door')[0]!.uid]); resizeStructure(of('beam')[0]!, { b: 0.25, h: 0.7 });
    modelStore.model.name = 'other';
    expect(JSON.stringify(issuedSheets())).toBe(before);
    expect(JSON.stringify([...inForceSheets().values()].map((x) => issuedSheet(x.issue, x.sheet, tr).primitives))).toBe(drawn);
    expect(issuedSheets().issues.map((i) => i.id)).toEqual([id]);
  });

  it('is not undone: not by going back before it, nor by going forward again', () => {
    moveWalls([of('wall')[0]!.uid], { x: 0, y: -0.2 });
    issue('A');
    const kept = JSON.stringify(issuedSheets());
    updateRoom(of('room')[0]!.uid, { name: 'Taller' });
    for (let i = 0; i < 3; i++) { historyStore.undo(); expect(JSON.stringify(issuedSheets())).toBe(kept); }
    while (historyStore.canRedo) { historyStore.redo(); expect(JSON.stringify(issuedSheets())).toBe(kept); }
  });

  it('is in the file and comes back whole, and a project without revisions does not take another\'s', async () => {
    issue('A'); updateRoom(of('room')[0]!.uid, { name: 'Taller' }); issue('B');
    const kept = JSON.stringify(issuedSheets()), file = JSON.stringify(buildProjectFile());
    const home = tabManager.activeTabId!;
    tabManager.createTab();
    expect(issuedSheets().issues).toEqual([]);
    expect(JSON.stringify(buildProjectFile())).not.toContain('issuedSheets');
    await loadFile(new File([file], 'p.ded'));
    expect(JSON.stringify(issuedSheets())).toBe(kept);
    expect(liveSheets(choice(), tr).every((s) => s.state === 'same')).toBe(true);
    tabManager.switchTab(home);
    expect(JSON.stringify(issuedSheets())).toBe(kept);
  });

  it('a body somebody altered is refused, not shown', () => {
    issue('A');
    const key = plan(0).sheet.drawings[0]!.body, other = plan(1).sheet.drawings[0]!.body, { bodies } = issuedSheets();
    expect(() => bodyOf(`${key.slice(0, -1)}x`, { [`${key.slice(0, -1)}x`]: bodies[other]! })).toThrow();
  });

  it('withdrawn, it stays in the list and what it replaced holds again', () => {
    issue('A'); updateRoom(of('room')[0]!.uid, { name: 'Taller' }); const b = issue('B'), n = plan(0).sheet.number;
    expect(plan(0).issue.code).toBe('B');
    expect(withdrawIssue(b, '', by)).toBe('reason');
    expect(withdrawIssue(b, 'salió con un error', by)).toBeNull();
    expect(plan(0).issue.code).toBe('A');
    expect(issuedSheets().issues).toHaveLength(2);
    expect(stateOfCopy(n, 'B')).toMatchObject({ state: 'withdrawn', now: { issue: { code: 'A' } } });
    expect(issueProblem({ code: 'b', date: '2026-12-30', reason: 'x', numbers: [n] }, by, [])).toBe('taken');
  });
});

describe('which copy holds', () => {
  it('only what changed goes out again, and each number says which copy of it holds', () => {
    issue('A');
    const all = liveSheets(choice(), tr);
    expect(all.every((s) => s.state === 'same')).toBe(true);
    updateRoom(of('room')[0]!.uid, { name: 'Taller' });
    const changed = liveSheets(choice(), tr).filter((s) => s.state === 'changed' && s.drawn.drawings.length).map((s) => s.sheet.number), ground = plan(0).sheet.number, first = plan(1).sheet.number;
    expect(changed).toContain(ground); expect(changed).not.toContain(first);
    issue('B');
    expect(stateOfCopy(ground, 'A')).toMatchObject({ state: 'replaced', by: { code: 'B' } });
    expect(stateOfCopy(ground.toLowerCase(), ' b ')).toEqual({ state: 'inForce' });
    expect(stateOfCopy(first, 'A')).toEqual({ state: 'inForce' });
    expect(stateOfCopy(first, 'B')).toEqual({ state: 'unknown' });
    const old = issuedSheets().issues[0]!, sheet = issuedSheet(old, old.sheets.find((s) => s.number === ground)!, tr);
    expect(sheet.primitives.some((p) => p.kind === 'text' && p.text === 'BIM.REV.REPLACEDBYB')).toBe(true);
  });

  it('a number stays with its drawing when others come and go, and is never given to another', () => {
    issue('A');
    const numbers = () => { const all = liveSheets(choice(), tr).map((l) => [l.sheet.number, l.drawn.drawings.map((d) => d.key)] as const); expect(new Set(all.map(([n]) => n)).size).toBe(all.length); return new Map(all); };
    const before = numbers();
    removeArchitecture([architecture().sections![0]!.id]);
    for (const [n, keys] of numbers()) if (before.has(n) && keys.length) expect(keys.some((k) => before.get(n)!.includes(k)), n).toBe(true);
    const stale = goneSheets(liveSheets(choice(), tr), tr);
    expect([...before.keys()].filter((n) => !numbers().has(n))).toEqual(stale);
    historyStore.undo();
    expect([...numbers().keys()]).toEqual([...before.keys()]);
    for (let i = 0; i < 4; i++) addSection({ x: 1 + i, y: -2 }, { x: 1 + i, y: 9 }, 8);
    const after = numbers();
    expect(after.size).toBeGreaterThan(before.size);
    for (const [n, keys] of after) if (before.has(n) && keys.length) expect(keys.some((k) => before.get(n)!.includes(k)), n).toBe(true);
    for (const n of before.keys()) expect(after.has(n)).toBe(true);
  });

  it('a draft says it is one in its title block', () => {
    issue('A');
    updateRoom(of('room')[0]!.uid, { name: 'Taller' });
    const live = liveSheets(choice(), tr), s = live.find((x) => x.sheet.number === plan(0).sheet.number)!;
    expect(s.drawn.frame.some((p) => p.kind === 'text' && p.text.startsWith('bim.rev.draft'))).toBe(true);
    expect(live.find((x) => x.sheet.number === plan(1).sheet.number)!.drawn.frame.some((p) => p.kind === 'text' && p.text.startsWith('A · 2026-12-30'))).toBe(true);
  });

  it('proposes the next letter, or the next number of another way of counting', () => {
    const of = (code: string) => nextCode({ version: 1, bodies: {}, issues: [{ code } as never] });
    expect([nextCode({ version: 1, bodies: {}, issues: [] }), of('A'), of('Z'), of('AZ'), of('P01'), of('9'), of('final')]).toEqual(['A', 'B', 'AA', 'BA', 'P02', '10', '']);
  });
});

type Edit = { op: number; pick: number; by: number };
const at = <T>(list: readonly T[], k: number): T | undefined => list[k % Math.max(1, list.length)];
/** One edit as a person makes them, which the building may refuse. */
function apply({ op, pick, by: k }: Edit): void {
  const d = ((k % 9) - 4) * 0.05 || 0.3, walls = of('wall').filter((w) => w.wall), levels = currentBuilding().levels;
  const wall = at(walls, pick), door = at(currentBuilding().elements.filter((e) => e.opening), pick), column = at(of('column'), pick), beam = at(of('beam'), pick), room = at(of('room'), pick);
  if (op === 0 && wall) moveWalls([wall.uid], Math.abs(wall.line!.a.x - wall.line!.b.x) > 0.01 ? { x: 0, y: d } : { x: d, y: 0 });
  if (op === 1 && wall) updateWall(wall.uid, { constructionId: at(architecture().constructions.filter((c) => c.kind === 'wall'), k)!.id });
  if (op === 2 && door) { const o = architecture().walls.flatMap((w) => w.openings ?? []).find((x) => x.id === door.uid); if (o) updateOpening(door.uid, { at: o.at + d }); }
  if (op === 3 && wall) addOpening(wall.uid, at(architecture().openingTypes!, k)!.id, 0.8 + (k % 5) * 0.7);
  if (op === 4 && door) removeArchitecture([door.uid]);
  if (op === 5 && wall) removeArchitecture([wall.uid]);
  if (op === 6 && room) updateRoom(room.uid, k % 2 ? { name: `Local ${k}` } : { finishes: { floor: `f${k}` } });
  if (op === 7 && column) { const s = sizeOf(column); if (s && 'b' in s) resizeStructure(column, { b: 0.2 + (k % 5) * 0.05, h: 0.2 + (pick % 5) * 0.05 }); }
  if (op === 8 && beam) { const s = sizeOf(beam); if (s && 'b' in s) resizeStructure(beam, { b: s.b, h: 0.4 + (k % 6) * 0.05 }); }
  if (op === 9 && column) moveStructure([column], { x: d, y: 0 });
  if (op === 10 && beam) removeStructure([beam]);
  if (op === 11) addColumn({ x: 1.5 + (k % 6), y: 1.5 + (pick % 4) }, levels[0]!.id, 0.3, 0.3);
  if (op === 12) setStoreyHeight(levels[pick % 2]!.id, 2.6 + (k % 8) * 0.1);
  if (op === 13) addWall({ a: { x: 1 + (k % 5), y: 1 }, b: { x: 1 + (k % 5), y: 3 }, levelId: levels[pick % 2]!.id, constructionId: architecture().constructions[1]!.id });
  if (op === 14) { const t = at(architecture().openingTypes!, pick)!; saveOpeningType({ ...t, width: t.width + 0.1 }); }
  if (op === 15) { const s = at(architecture().sections!, pick)!; updateSection(s.id, { a: { x: s.a.x + d, y: s.a.y + d } }); }
}
const turn = () => new Promise<void>((done) => setTimeout(done, 0));
const edits = fc.array(fc.record({ op: fc.nat(15), pick: fc.nat(40), by: fc.nat(60) }), { minLength: 1, maxLength: 5 });

/** An element as its own records have it, read apart from what the list of changes reads. */
function records(): Map<string, string> {
  const a = architecture(), { levels } = currentBuilding(), typed = (o: { typeId: string }) => { const t = a.openingTypes!.find((x) => x.id === o.typeId)!; return { ...o, width: t.width, height: t.height }; }, raw = (e: BuildingElement) => {
    const piece = e.piece, node = (id: number) => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0]; };
    const wall = e.wall && { ...e.wall, openings: e.wall.openings?.map(typed), construction: a.constructions.find((c) => c.id === e.wall!.constructionId)?.layers };
    const shape = e.piece ? e.piece.elements.map((id) => { const m = modelStore.elements.get(id)!, s = modelStore.sections.get(m.sectionId)!; return [node(m.nodeI), node(m.nodeJ), s.b, s.h, s.name]; }) : [];
    const room = e.room && { name: e.room.name, number: e.room.number, finishes: e.room.finishes, area: Math.round(e.area! * 100) / 100 };
    const z = (id?: string) => levels.find((l) => l.id === id)?.z;
    return JSON.stringify([e.kind, e.mark, e.levelId, !e.room && !e.opening && [z(e.levelId), z(e.topLevelId)], wall, e.floor, e.roof, room, e.opening && [{ ...typed(e.opening), at: 0, s0: 0, s1: 0 }, (e.box ?? []).map((v) => Math.round(v * 1000))], shape, piece?.outline, piece?.way, piece?.thickness, piece?.openings, e.line && !e.opening && [e.line.z0, e.line.z1, e.line.thickness]]);
  };
  return new Map([...currentBuilding().elements.map((e) => [e.uid, raw(e)] as const), ...(a.sections ?? []).map((s) => [s.id, JSON.stringify([s.name, s.a, s.b])] as const)]);
}

/** What each element fills: a partition under a beam that got deeper is shorter, though nobody touched it. */
const volumes = () => new Map(currentBuilding().elements.map((e) => [e.uid, e.volume]));

describe('comparing', () => {
  it('a revision with itself, and with the building it was issued from, gives nothing', () => {
    const id = issue('A'), side = sideOfIssue(id);
    expect(changesBetween(side, side)).toEqual([]);
    for (const s of side.sheets.values()) for (const d of s.drawings) expect(diffDrawings(d.piece, d.piece)).toEqual({ added: [], removed: [], boxes: [] });
    const today = sideOfToday(liveSheets(choice(), tr));
    expect(changesBetween(side, today)).toEqual([]);
    for (const s of today.sheets.values()) expect(comparedSheet(side, s)).toMatchObject({ state: 'same', places: 0 });
  });

  it('lists every element whose own records changed, and besides those only what stands shorter or taller for it', async () => {
    await fc.assert(fc.asyncProperty(edits, async (list) => {
      await turn();
      modelStore.clear(); historyStore.clear(); exampleHouse(tr);
      const before = sideOfToday([]), was = records(), stood = volumes();
      list.forEach(apply);
      const is = records(), stands = volumes(), changes = changesBetween(before, sideOfToday([])), told = new Set(changes.map((c) => c.uid));
      const truth = [...new Set([...was.keys(), ...is.keys()])].filter((u) => was.get(u) !== is.get(u));
      expect(truth.filter((u) => !told.has(u)).map((u) => `${was.get(u)}\n${is.get(u)}`)).toEqual([]);
      for (const c of changes) if (!truth.includes(c.uid)) { expect(c.traits).toEqual(['height']); expect(stands.get(c.uid)).not.toBeCloseTo(stood.get(c.uid)!, 6); }
      for (const c of changes) {
        expect(c.what).toBe(!was.has(c.uid) ? 'added' : !is.has(c.uid) ? 'removed' : 'changed');
        if (c.what === 'changed') expect(c.traits.length).toBeGreaterThan(0);
      }
    }), { numRuns: 30, seed: 20270101 });
  }, 120_000);

  it('puts every line that came or went inside a cloud, and no cloud where nothing did', async () => {
    const SAMPLE = 120, lines = (d: DrawnPiece) => d.primitives.flatMap((p) => (p.layer !== 'A-CUT' && p.layer !== 'A-SEEN' && p.layer !== 'A-OVER' && p.layer !== 'A-THIN' ? [] : p.kind === 'line' ? [[p.a, p.b]] : p.kind === 'polyline' ? p.points.flatMap((q, i) => { const r = p.points[i + 1] ?? (p.closed ? p.points[0] : undefined); return r ? [[q, r]] : []; }) : []).map(([a, b]) => [p.layer, a!, b!] as const));
    const real = (d: DrawnPiece, p: { x: number; y: number }) => ({ x: d.from.x + (p.x - d.at.x) * d.scale, y: d.from.y + (p.y - d.at.y) * d.scale });
    const onPaper = (d: DrawnPiece, p: { x: number; y: number }) => ({ x: d.at.x + (p.x - d.from.x) / d.scale, y: d.at.y + (p.y - d.from.y) / d.scale });
    const away = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => { const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2)) : 0; return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y)); };
    await fc.assert(fc.asyncProperty(edits, async (list) => {
      await turn();
      modelStore.clear(); historyStore.clear(); exampleHouse(tr);
      const plans = { ...choice(), items: choice().items.filter((i) => i.startsWith('plan:')) }, pieces = () => new Map(liveSheets(plans, tr).flatMap((s) => s.drawn.drawings.map((d) => [d.key, d.piece] as const)));
      const before = pieces(); list.forEach(apply); const after = pieces();
      for (const [key, b] of after) {
        const a = before.get(key)!, diff = diffDrawings(a, b), la = lines(a).map(([l, p, q]) => [l, real(a, p), real(a, q)] as const), lb = lines(b).map(([l, p, q]) => [l, real(b, p), real(b, q)] as const);
        let changed = 0;
        for (const [mine, theirs] of [[la, lb], [lb, la]] as const) for (const [layer, p, q] of mine) {
          const n = Math.max(1, Math.floor(Math.hypot(q.x - p.x, q.y - p.y) / SAMPLE));
          for (let i = 0; i < n; i++) {
            const t = (i + 0.5) / n, x = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
            if (theirs.some(([l, r, s]) => l === layer && away(x, r, s) < 4)) continue;
            changed++;
            const s = onPaper(b, x);
            expect(diff.boxes.some((k) => s.x >= k.x0 && s.x <= k.x1 && s.y >= k.y0 && s.y <= k.y1), `${key} ${layer} ${x.x.toFixed()},${x.y.toFixed()}`).toBe(true);
          }
        }
        if (!diff.added.length && !diff.removed.length) { expect(diff.boxes).toEqual([]); expect(changed).toBe(0); }
      }
    }), { numRuns: 20, seed: 20270101 });
  }, 120_000);

  it('a drawing that only moved on its sheet, or went to another scale, has no clouds', () => {
    const s = liveSheets(choice(), tr).find((x) => x.drawn.key.startsWith('plan:'))!, d = s.drawn.drawings[0]!.piece;
    const other = takenApart(liveSheets({ ...choice(), scale: 200 }, tr).find((x) => x.drawn.drawings.some((q) => q.key === s.drawn.key))!.sheet).drawings.find((q) => q.key === s.drawn.key)!.piece;
    expect(other.scale).toBe(200); expect(d.scale).not.toBe(200);
    const diff = diffDrawings(d, other);
    expect([...diff.added, ...diff.removed].filter((p) => p.kind !== 'text')).toEqual([]);
  });
});

describe('notes written by hand', () => {
  it('go with their element, through an issue and the edits after it', () => {
    const b = currentBuilding(), ground = b.levels[0]!.id, c = of('column').find((e) => e.levelId === ground)!, box = c.box!, at = { x: (box[0] + box[3]) / 2, y: (box[1] + box[4]) / 2 };
    const id = addNote(`plan:${ground}`, at, 'Ver detalle 3')!;
    expect(architecture().notes![0]!.on?.uid).toBe(c.uid);
    issue('A');
    const has = (s: { primitives: readonly { kind: string }[] }) => s.primitives.some((p) => p.kind === 'text' && (p as { text?: string }).text === 'Ver detalle 3');
    expect(has(issuedSheet(plan(0).issue, plan(0).sheet, tr))).toBe(true);
    moveStructure([currentBuilding().byUid.get(c.uid)!], { x: 0.5, y: 0 });
    const moved = notesOn(`plan:${ground}`, currentBuilding())[0]!;
    expect(moved.x).toBeCloseTo(at.x + 0.5, 6); expect(moved.y).toBeCloseTo(at.y, 6);
    expect(has(liveSheets(choice(), tr).find((s) => s.sheet.number === plan(0).sheet.number)!.sheet)).toBe(true);
    removeStructure([currentBuilding().byUid.get(c.uid)!]);
    expect(lostNotes(currentBuilding()).map((n) => n.id)).toEqual([id]);
    expect(has(liveSheets(choice(), tr).find((s) => s.sheet.number === plan(0).sheet.number)!.sheet)).toBe(true);
    removeNote(id);
    expect(architecture().notes).toEqual([]);
    historyStore.undo();
    expect(architecture().notes).toHaveLength(1);
  });
});
