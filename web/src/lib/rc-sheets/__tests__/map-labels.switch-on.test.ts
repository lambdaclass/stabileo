import { describe, expect, it } from 'vitest';
import { labelScale, placeMapLabels, withoutStorey, type MapPanel } from '../map-labels';
import { overlap, textBox } from '../structure-plan-labels';
import type { PlanItem, Pt } from '../structure-plan';

const LEVELS = ['PB', '1º piso', '10º piso', '1º'];
const of = (...names: string[]) => [...withoutStorey(names.map((name, i) => ({ key: String(i), name })), LEVELS).values()];

describe('names on the plan of a storey', () => {
  it('leave out the storey they all share, wherever they carry it', () => {
    expect(of('Losa 1A-2B · 1º piso', 'Tabique escalera 1 · PB (abajo)', 'V12', 'Losa 3 · 10º piso')).toEqual(['Losa 1A-2B', 'Tabique escalera 1', 'V12', 'Losa 3']);
  });
  it('say which half of the storey only where both halves are on the plan', () => {
    expect(of('T1 · PB (abajo)', 'T1 · PB (arriba)', 'T2 · PB (abajo)')).toEqual(['T1 (abajo)', 'T1 (arriba)', 'T2']);
  });
  it('keep it where two would read alike, or where the words are not a level', () => {
    expect(of('Losa 1 · PB', 'Losa 1 · 1º piso', 'Losa 2 · PBx')).toEqual(['Losa 1 · PB', 'Losa 1 · 1º piso', 'Losa 2 · PBx']);
  });
});

const column = (key: string, x: number, y: number) => ({ kind: 'column', key, name: key, bars: '', status: 'ok', outline: [[x - 0.1, y - 0.1], [x + 0.1, y - 0.1], [x + 0.1, y + 0.1], [x - 0.1, y + 0.1]] as Pt[], rebars: [], fixed: null }) as unknown as PlanItem;
const beam = (key: string, a: Pt, b: Pt) => ({ kind: 'beam', key, name: key, bars: '', status: 'ok', spans: [{ a, b, width: 0.2 }], cuts: [], splices: [] }) as unknown as PlanItem;
const panel = (key: string, x0: number, y0: number, x1: number, y1: number): MapPanel => ({ key, name: `Losa ${key}`, note: 'h 12', box: { x0, y0, x1, y1 } });
const size = (pxPerM: number) => ({ char: 6.1 / pxPerM, height: 11 / pxPerM, gap: 3 / pxPerM });

const items = [0, 4.2, 8.4].flatMap((x, i) => [0, 4.5, 9].map((y, j) => column(`C${i * 3 + j + 1}`, x, y)))
  .concat([0, 4.5, 9].map((y, i) => beam(`V${i + 1}`, [0, y], [8.4, y])), [0, 4.2, 8.4].map((x, i) => beam(`V${i + 4}`, [x, 0], [x, 9])));
const panels = [panel('1a', 0, 0, 1.4, 4.5), panel('1b', 1.4, 0, 2.8, 4.5), panel('1c', 2.8, 0, 4.2, 4.5), panel('2', 4.2, 0, 8.4, 4.5), panel('3', 0, 4.5, 4.2, 9), panel('4', 4.2, 4.5, 8.4, 9)];

describe('labels over the plan', () => {
  for (const k of [15, 28, 60, 120]) it(`never cross each other, the dimensions or their panel's edge at ${k} px/m`, () => {
    const s = size(k), taken = [{ x0: -60 / k, y0: -1, x1: -8 / k, y1: 11 }];
    const got = placeMapLabels(items, (it) => it.name, panels, s, taken), all = [...got.members, ...got.panels];
    const box = (l: (typeof all)[number]) => textBox(l.at, l.text.length * s.char, s.height, l.rot);
    all.forEach((a, i) => {
      expect(taken.some((q) => overlap(q, box(a))), a.text).toBe(false);
      for (const b of all.slice(i + 1)) expect(overlap(box(a), box(b)), `${a.text} over ${b.text}`).toBe(false);
    });
    for (const l of got.panels) {
      const p = panels.find((x) => x.key === l.key)!.box, b = box(l);
      expect(b.x0 >= p.x0 && b.x1 <= p.x1 && b.y0 >= p.y0 && b.y1 <= p.y1, l.text).toBe(true);
    }
  });

  it('stay apart on screen at any zoom between two steps, as wide as they are drawn there', () => {
    for (let k = 14; k < 130; k *= 1.07) {
      expect(labelScale(k)).toBeLessThanOrEqual(k + 1e-6);
      expect(labelScale(k)).toBeGreaterThan(k / Math.SQRT2 - 1e-6);
      const got = placeMapLabels(items, (it) => `Tabique ${it.name}`, panels, size(labelScale(k))), all = [...got.members, ...got.panels];
      const boxes = all.map((l) => textBox(l.at, l.text.length * size(k).char, size(k).height, l.rot));
      boxes.forEach((b, i) => boxes.slice(i + 1).forEach((q, j) => expect(overlap(b, q), `${all[i]!.text} × ${all[i + 1 + j]!.text} at ${k.toFixed(1)} px/m`).toBe(false)));
    }
  });

  it('close in, everything has its name; a narrow panel reads upwards and without its depth where that is what fits', () => {
    const near = placeMapLabels(items, (it) => it.name, panels, size(60));
    expect(near.members).toHaveLength(items.length);
    expect(near.panels.map((l) => l.key).sort()).toEqual(panels.map((p) => p.key).sort());
    const narrow = placeMapLabels([], (it) => it.name, [panel('1a', 0, 0, 0.5, 2)], size(40)).panels[0]!;
    expect([narrow.text, narrow.rot]).toEqual(['Losa 1a', 90]);
    expect(placeMapLabels([], (it) => it.name, [panel('1a', 0, 0, 0.3, 0.4)], size(40)).panels).toEqual([]);
  });
});
