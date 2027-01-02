import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, tabManager, uiStore } from '../../store';
import { architecture } from '../../store/architecture';
import { preparePlatesForAnalysis } from '../../store/physical-plates';
import { ensurePhysicalModel } from '../../store/plates-from-shells';
import { syncDefinedLoadsForAnalysis } from '../../store/defined-loads';
import de from '../i18n/de';
import es from '../i18n/es';
import ja from '../i18n/ja';
import { exampleFlats } from '../examples-flats';
import { permitPages } from '../permit/report';
import { drawLot, markRooms, permitData, rectangleOf, reviewBuilding, roomUnder, sayCheck, setLook, setLot, setPermit, setRectangle } from '../permit/review';
import { currentBuilding } from '../project';
import { roomRows } from '../quantities';

const say = (k: string, p?: Record<string, string | number>) => `${k}${p ? ` ${Object.values(p).join('|')}` : ''}`;
beforeEach(() => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; tabManager.init(); });
const read = () => reviewBuilding('2027-01-01');
const not = (v: string) => read().findings.filter((f) => f.verdict === v).map((f) => f.rule.id);

describe('the sample block of flats', () => {
  it('is whole, stands up, and fails only where it was drawn short', () => {
    exampleFlats(say);
    expect(roomRows(currentBuilding()).filter((r) => !r.closed)).toEqual([]);
    expect(architecture().rooms.length).toBe(7 + 3 * 16);
    expect(currentBuilding().elements.filter((e) => e.kind === 'stair').length).toBe(3);
    preparePlatesForAnalysis(ensurePhysicalModel); syncDefinedLoadsForAnalysis();
    const r = modelStore.solve3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    const sag = Math.min(...r.displacements.map((d) => d.uz)), up = r.reactions.reduce((n, x) => n + x.fz, 0);
    expect(sag).toBeGreaterThan(-0.015); expect(up / (4 * 10 * 18)).toBeGreaterThan(7); expect(up / (4 * 10 * 18)).toBeLessThan(14);
    expect(not('fail').sort()).toEqual(['door', 'door', 'door', 'firstLight', 'firstLight', 'firstLight']);
    expect(not('person')).toEqual(['roomHeight', 'roomHeight']);
    expect(read().asks).toEqual([{ what: 'street', count: 3, windows: [] }]);
    const light = read().findings.find((f) => f.verdict === 'fail' && f.rule.id === 'firstLight')!;
    expect(sayCheck(light.checks[0]!)).toMatchObject({ value: expect.stringContaining('1.98') });
  }, 120_000);

  it('answers what was asked as soon as it is given, on both sides of the balcony limit', () => {
    exampleFlats(say);
    setLot({ street: 14.4 }); expect(not('missing')).toEqual([]); expect(not('fail').filter((r) => r === 'frontBalcony')).toEqual([]);
    setLot({ street: 14.3 }); expect(not('fail').filter((r) => r === 'frontBalcony').length).toBe(3);
  });

  it('keeps the questions and the answers in what is saved with the project', () => {
    exampleFlats(say);
    const again = JSON.parse(JSON.stringify(architecture()));
    expect(again.permit).toEqual(JSON.parse(JSON.stringify(permitData())));
    expect(again.rooms.filter((r: { purpose?: string }) => r.purpose).length).toBe(55);
    historyStore.undo();
  });

  it('draws the lot by its two sides or by its corners, and keeps what was said of it', () => {
    exampleFlats(say);
    setRectangle(10, 29);
    expect(rectangleOf(permitData().lot)).toEqual({ width: expect.closeTo(10, 6), depth: expect.closeTo(29, 6) });
    expect(permitData().lot!.unit).toBe('usam');
    expect(drawLot([{ x: 0, y: 0 }, { x: 5, y: 0 }])).toBe(false);
    expect(drawLot([{ x: 10, y: 0 }, { x: 0, y: 0 }, { x: -1, y: 30 }, { x: 11, y: 30 }])).toBe(true);
    expect(rectangleOf(permitData().lot)).toBeNull();
    const a = architecture(); setPermit({ lot: undefined }); expect(architecture().permit!.lot).toBeUndefined(); expect(a.permit!.lot).toBeDefined();
    setRectangle(10, 40); expect(permitData().lot!.outline[0]).toEqual({ x: expect.closeTo(0, 3), y: expect.closeTo(0, 3) });
  });

  it('asks what a window looks on, by name, and takes the answer', () => {
    exampleFlats(say);
    setRectangle(9, 40);
    const room = architecture().rooms.find((r) => r.purpose === 'living')!;
    setPermit({ lot: undefined });
    const windows = read().asks.find((k) => k.what === 'looks')!.windows;
    expect(windows.length).toBe(12);
    for (const w of windows) setLook(w, 'urban');
    expect(read().asks.some((k) => k.what === 'looks')).toBe(false);
    expect(roomUnder(currentBuilding(), room.levelId, { x: 3, y: 3 })).toBe(room.id);
    expect(roomUnder(currentBuilding(), room.levelId, { x: 30, y: 3 })).toBeNull();
    markRooms([room.id], { purpose: undefined });
    expect(read().asks.some((k) => k.what === 'purpose')).toBe(true);
  });

  it('writes no line over another, in the longest and the shortest language', () => {
    exampleFlats(say); setLot({ inner: 20, basement: 30 });
    for (const words of [de, es, ja]) {
      const tr = (k: string, p: Record<string, string | number> = {}) => ((words as Record<string, string>)[k] ?? k).replace(/\{(\w+)\}/g, (_, n: string) => String(p[n]));
      for (const page of permitPages(read(), permitData(), currentBuilding(), { project: 'P', date: '2027-01-01', tr, say: (d) => d })) {
        const texts = page.primitives.flatMap((x) => (x.kind === 'text' ? [x] : []));
        texts.forEach((a, i) => texts.slice(i + 1).forEach((c) => { if (Math.abs(a.at.x - c.at.x) < 1) expect(Math.abs(a.at.y - c.at.y), `${a.text} / ${c.text}`).toBeGreaterThan(Math.min(a.height, c.height) * 0.95); }));
        for (const x of texts) { expect(x.text).not.toContain('()'); expect(x.text).not.toContain('..'); }
      }
    }
  });

  it('prints every finding once, with its article', () => {
    exampleFlats(say);
    const r = read(), pages = permitPages(r, permitData(), currentBuilding(), { project: 'P', date: '2027-01-01', tr: say, say: (d) => d });
    const words = pages.flatMap((p) => p.primitives.flatMap((x) => (x.kind === 'text' ? [x.text] : [])));
    for (const v of ['fail', 'missing', 'person', 'ok'] as const) expect(words.some((w) => w === `bim.permit.verdict.${v} (${r.count[v]})`)).toBe(true);
    for (const rule of new Set(r.findings.map((f) => f.rule.id))) expect(words.join(' ')).toContain(r.code.words.rules[rule]!.split(' ')[0]!);
    for (const p of pages) for (const x of p.primitives) if (x.kind === 'text') { expect(x.at.y).toBeGreaterThan(5); expect(x.at.y).toBeLessThan(297); }
  });
});
