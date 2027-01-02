import 'fake-indexeddb/auto';
import fc from 'fast-check';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { fileOf, hashOf, keepFile, missingFiles, packFiles, unpackFiles } from '../walk/files';
import { changedAt, changedCells, changedSquares, eitherChanged, GREY_WIDTH, type Grey } from '../walk/page-change';
import { sheetNumber } from '../walk/page-file';
import { buildingToPage, inkFrom, inkOn, onPlace, pageToBuilding, planPlace, sheetPlace, spotAt, widthInMetres } from '../walk/places';
import { draftProblem, nextLabel, type PageDraft } from '../walk/plans';
import type { Alignment, PlanVersion, SitePlan } from '../walk/types';

const H = 704;
function paper(rects: Array<[number, number, number, number]>, by = 0): Grey {
  const data = new Uint8Array(GREY_WIDTH * H).fill(255);
  for (const [x, y, w, h] of rects) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data[(j + by) * GREY_WIDTH + i + by] = 0;
  return { width: GREY_WIDTH, height: H, data };
}
const near = (p: { x: number; y: number } | null, q: { x: number; y: number }, e = 1e-6) => { expect(p).not.toBeNull(); expect(Math.hypot(p!.x - q.x, p!.y - q.y)).toBeLessThan(e); };

describe('what changed between two versions of a page', () => {
  const walls: Array<[number, number, number, number]> = [[100, 100, 400, 3], [100, 100, 3, 300], [700, 500, 120, 3]];
  it('is where a line came or went, and nowhere else', () => {
    const cells = changedCells(paper(walls), paper([walls[0]!, walls[1]!, [300, 600, 60, 3]]));
    expect(changedAt(cells, 760 / GREY_WIDTH, 501 / GREY_WIDTH)).toBe(true);
    expect(changedAt(cells, 320 / GREY_WIDTH, 601 / GREY_WIDTH)).toBe(true);
    for (const [x, y] of [[100, 100], [300, 101], [101, 300], [600, 200]] as const) expect(changedAt(cells, x / GREY_WIDTH, y / GREY_WIDTH)).toBe(false);
    const xs = changedSquares(cells);
    expect(xs.length).toBeGreaterThan(0);
    expect(xs.every((s) => (s.x * GREY_WIDTH >= 288 && s.x * GREY_WIDTH < 368) || (s.x * GREY_WIDTH >= 688 && s.x * GREY_WIDTH < 832))).toBe(true);
  });
  it('is nothing in two prints of one drawing a dot or two apart', () => {
    for (const by of [0, 1, 2]) expect(changedSquares(changedCells(paper(walls), paper(walls, by)))).toEqual([]);
    expect(changedSquares(changedCells(paper(walls), paper(walls, 9))).length).toBeGreaterThan(0);
  });
  it('adds up over two steps', () => {
    const a = changedCells(paper([]), paper([[100, 100, 60, 4]])), b = changedCells(paper([]), paper([[900, 600, 60, 4]])), both = eitherChanged(a, b);
    expect(changedSquares(both)).toHaveLength(changedSquares(a).length + changedSquares(b).length);
  });
});

describe('a page lined up with the building', () => {
  const num = (a: number, b: number) => fc.double({ min: a, max: b, noNaN: true });
  const pt = (a: number, b: number) => fc.record({ x: num(a, b), y: num(a, b) });
  it('takes its two points to their places, and every point there and back, turned and scaled as it may be', () => {
    fc.assert(fc.property(pt(0, 1), pt(0, 1), pt(-50, 50), pt(-50, 50), pt(0, 1), (p, q, a, b, any) => {
      fc.pre(Math.hypot(p.x - q.x, p.y - q.y) > 0.05 && Math.hypot(a.x - b.x, a.y - b.y) > 0.5);
      const al: Alignment = { levelId: 'l', page: [p, q], building: [a, b] };
      near(pageToBuilding(al, p), a); near(pageToBuilding(al, q), b); near(buildingToPage(al, pageToBuilding(al, any)!), any);
      const u = pageToBuilding(al, { x: 0, y: 0.3 })!, v = pageToBuilding(al, { x: 1, y: 0.3 })!;
      expect(Math.hypot(u.x - v.x, u.y - v.y)).toBeCloseTo(widthInMetres(al), 4);
    }));
  });
  it('does not turn the drawing over: what is up on the page is up in the building', () => {
    const al: Alignment = { levelId: 'l', page: [{ x: 0.1, y: 0.5 }, { x: 0.6, y: 0.5 }], building: [{ x: 0, y: 0 }, { x: 10, y: 0 }] };
    near(pageToBuilding(al, { x: 0.1, y: 0.4 }), { x: 0, y: 2 });
  });
  it('answers nothing for two points that are one', () => expect(pageToBuilding({ levelId: 'l', page: [{ x: 0.1, y: 0.1 }, { x: 0.1, y: 0.1 }], building: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }, { x: 0, y: 0 })).toBeNull());
});

const version = (id: string, over: Partial<PlanVersion> = {}): PlanVersion => ({ id, label: id, date: '2027-01-02', at: '2027-01-02T10:00:00Z', by: 'P', file: 'f', name: 'n', page: 1, picture: 'p', width: 1000, height: 700, ...over });
const align = (x: number): Alignment => ({ levelId: 'L1', page: [{ x, y: 0.5 }, { x: x + 0.5, y: 0.5 }], building: [{ x: 0, y: 0 }, { x: 10, y: 0 }] });

describe('a mark on other pages', () => {
  const plans: SitePlan[] = [{ id: 'g1', number: 'E-03', title: 'T', versions: [version('a', { align: align(0.1) }), version('b', { align: align(0.3) }), version('c')] }, { id: 'g2', number: 'A-03', title: 'T', versions: [version('d', { align: { levelId: 'L1', page: [{ x: 0.2, y: 0.4 }, { x: 0.45, y: 0.4 }], building: [{ x: 0, y: 0 }, { x: 10, y: 0 }] } })] }];
  const spot = spotAt(planPlace('g1', plans[0]!.versions[0]!), { x: 0.35, y: 0.45 });
  const on = (plan: number, v: number) => onPlace(spot, planPlace(plans[plan]!.id, plans[plan]!.versions[v]!), plans);
  it('follows the building to a version laid out elsewhere and to another drawing of the level', () => {
    near(on(0, 0)!.at, { x: 0.35, y: 0.45 }); near(on(0, 1)!.at, { x: 0.55, y: 0.45 }); near(on(1, 0)!.at, { x: 0.325, y: 0.375 });
    expect([on(0, 0)!.held, on(0, 1)!.held, on(1, 0)!.held]).toEqual([true, true, true]);
  });
  it('is not drawn on a version it cannot be tied to, when the one it was put on is', () => expect(on(0, 2)).toBeNull());
  it('with nothing lined up keeps its place on the paper, and says it is only that', () => {
    const loose: SitePlan[] = [{ id: 'g', number: '1', title: 'T', versions: [version('a'), version('b')] }], s = spotAt(planPlace('g', loose[0]!.versions[0]!), { x: 0.2, y: 0.3 });
    expect(onPlace(s, planPlace('g', loose[0]!.versions[1]!), loose)).toEqual({ at: { x: 0.2, y: 0.3 }, held: false });
    expect(onPlace(s, planPlace('other', version('a')), loose)).toBeNull();
    const later = [{ ...loose[0]!, versions: [version('a', { align: align(0.1) }), version('b', { align: align(0.2) })] }];
    near(onPlace(s, planPlace('g', later[0]!.versions[1]!), later)!.at, { x: 0.3, y: 0.3 });
  });
  it('is off a page that does not reach that far', () => expect(onPlace(spotAt(planPlace('g1', plans[0]!.versions[0]!), { x: 0.9, y: 0.1 }), planPlace('g1', plans[0]!.versions[1]!), plans)).toBeNull());
  it('takes what is drawn round it along', () => {
    const from = planPlace('g1', plans[0]!.versions[0]!), cloud = [{ x: 0.3, y: 0.4 }, { x: 0.4, y: 0.4 }, { x: 0.4, y: 0.5 }], m = { spot, ink: { kind: 'cloud' as const, points: inkFrom(spot, from, cloud) } };
    inkOn(m, planPlace('g1', plans[0]!.versions[1]!), plans).forEach((p, i) => near(p, { x: cloud[i]!.x + 0.2, y: cloud[i]!.y }));
  });
});

describe('a sheet of the building', () => {
  const sheet = { number: 'A-02', width: 420, height: 297, views: [{ key: 'plan:L1', scale: 100, body: [0, 0] as [number, number], at: { x: 50, y: 60 }, from: { x: -1000, y: -500 }, box: { x: 40, y: 50, w: 200, h: 150 } }] };
  const moved = { ...sheet, views: [{ ...sheet.views[0]!, scale: 50, at: { x: 90, y: 100 }, box: { x: 30, y: 40, w: 350, h: 240 } }] };
  it('reads a point as metres of its drawing, and finds it on a sheet at another scale', () => {
    const p = { x: 100 / 420, y: (297 - 110) / 420 }, s = spotAt(sheetPlace(sheet, 'i1'), p);
    expect(s.page).toMatchObject({ on: 'sheet', id: 'A-02', version: 'i1' });
    expect(s.drawing!.key).toBe('plan:L1'); near(s.drawing!, { x: 4, y: 4.5 });
    near(onPlace(s, sheetPlace(moved, 'i2'), [])!.at, { x: (90 + 5000 / 50) / 420, y: (297 - 100 - 5000 / 50) / 420 });
  });
  it('has no drawing under its title block, and a level of today names no page', () => {
    expect(spotAt(sheetPlace(sheet, 'i1'), { x: 0.95, y: 0.65 }).drawing).toBeUndefined();
    expect(spotAt(sheetPlace(sheet), { x: 0.95, y: 0.65 })).toEqual({});
  });
});

describe('the number of a sheet', () => {
  const w = (str: string, x: number, y: number, h: number) => ({ str, x, y, h });
  it('is the largest of what reads like one in the lower right corner', () => {
    expect(sheetNumber([w('E-03', 0.95, 0.66, 18), w('C12', 0.3, 0.3, 30), w('A3', 0.9, 0.6, 6), w('1:50', 0.9, 0.62, 20), w('PLANTA', 0.8, 0.6, 22)])).toBe('E-03');
    expect(sheetNumber([w('IS 101', 0.9, 0.9, 10)])).toBe('IS 101');
    expect(sheetNumber([w('E-03', 0.2, 0.9, 10), w('2026', 0.9, 0.9, 10)])).toBe('');
  });
  it('goes with a version that follows the last', () => expect(['', 'A', 'B', 'Z', 'AZ', 'R9', '00', '3', 'final'].map((x) => nextLabel(x || undefined))).toEqual(['A', 'B', 'C', 'AA', 'BA', 'R10', '01', '4', 'final-2']));
  it('is taken once', () => {
    const draft = (o: Partial<PageDraft>): PageDraft => ({ read: {} as PageDraft['read'], number: '', title: 'T', label: 'A', date: '2027-01-02', ...o }), had: SitePlan[] = [{ id: 'g', number: 'E-03', title: 'T', versions: [version('A')] }];
    const wrong = (...l: Array<Partial<PageDraft>>) => draftProblem(l.map(draft), had);
    expect(wrong({ number: 'e 03' })).toEqual({ at: 0, problem: 'taken' });
    expect(wrong({ number: '1' }, { number: '1' })).toEqual({ at: 1, problem: 'taken' });
    expect(wrong({ of: 'g', label: 'a' })).toEqual({ at: 0, problem: 'label' });
    expect(wrong({ of: 'g', label: 'B' }, { of: 'g', label: 'C' })).toEqual({ at: 0, problem: 'twice' });
    expect(wrong({ title: ' ' })).toEqual({ at: 0, problem: 'title' });
    expect(wrong({ date: '02/01' })).toEqual({ at: 0, problem: 'date' });
    expect(wrong({}, {}, { of: 'g', label: 'B' })).toBeNull();
  });
});

describe('the files of the site', () => {
  const pdf = (s: string) => new Blob([s], { type: 'application/pdf' });
  it('are kept by what they are, and go to another device and back', async () => {
    const a = await keepFile(pdf('uno'), 'E-03.pdf'), again = await keepFile(pdf('uno'), 'copia.pdf'), b = await hashOf(pdf('dos'));
    expect(again).toBe(a);
    expect(await missingFiles([a, b, b])).toEqual([b]);
    expect(await (await fileOf(a))!.text()).toBe('uno');
    expect(await fileOf(b)).toBeNull();
    const zip = await packFiles([a, b]);
    await new Promise((ok) => { const r = indexedDB.open('stabileo-site-files'); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); t.objectStore('files').clear(); t.oncomplete = () => { r.result.close(); ok(0); }; }; });
    expect(await missingFiles([a])).toEqual([a]);
    expect(await unpackFiles(zip, new Set(['x']))).toBe(0);
    expect(await unpackFiles(zip, new Set([a]))).toBe(1);
    expect(await (await fileOf(a))!.text()).toBe('uno');
  });
  it('are not taken when they are not what they say they are', async () => {
    const id = await hashOf(pdf('bueno'));
    expect(await unpackFiles(zipSync({ [`${id}.pdf`]: strToU8('otro') }), new Set([id]))).toBe(0);
    expect(await missingFiles([id])).toEqual([id]);
  });
});
