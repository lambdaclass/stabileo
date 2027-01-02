import fc from 'fast-check';
import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import type { Primitive } from '../../sheets/primitives';
import { exampleShed, exampleSteel } from '../examples-steel';
import { buildingSheets } from '../sheets';
import { add, dot, sub, type Vec3 } from '../solids';
import { fromPlate, inSteel, k3, solidsOfBar } from '../steel/fab';
import { buildSteel } from '../steel/model';
import { erectionSheets, erectionViews } from '../steel/shop/erection';
import { marked, type Letters } from '../steel/shop/marks';
import { singleSheet, unitSheet } from '../steel/shop/sheets';
import { shopOf, type Placed } from '../steel/shop/units';
import { roomOn, spread } from '../steel/shop/view';

const LETTERS: Letters = { column: 'C', beam: 'V', brace: 'D', light: 'P', loose: 'S', single: 'p' };
const say = (k: string) => k;
const texts = (ps: readonly Primitive[]) => ps.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
beforeEach(() => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; });

it('labels keep their order and their distance, and move no more than they have to', () => {
  fc.assert(fc.property(fc.array(fc.double({ min: 0, max: 100, noNaN: true }), { minLength: 1, maxLength: 20 }), (at) => {
    const out = spread(at, 3), order = at.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v).map((q) => out[q.i]!);
    for (let i = 1; i < order.length; i++) expect(order[i]! - order[i - 1]!).toBeGreaterThan(3 - 1e-6);
    expect(out.reduce((s, v) => s + v, 0)).toBeCloseTo(at.reduce((s, v) => s + v, 0), 6);
    const sorted = [...at].sort((a, b) => a - b);
    if (sorted.every((v, i) => i === 0 || v - sorted[i - 1]! >= 3)) out.forEach((v, i) => expect(v).toBeCloseTo(at[i]!, 9));
  }), { numRuns: 300 });
});

describe.each([['shed', exampleShed], ['building', exampleSteel]])('the drawings of the %s', (_name, open) => {
  const model = async () => { await open(say); const m = buildSteel(); return { m, s: marked(shopOf(m), LETTERS) }; };
  it('has no unit with a part that touches nothing else of it', async () => {
    const { s } = await model();
    for (const u of s.units) {
      if (!u.main || u.placed.length < 2) continue;
      const axes = [u.main.x, u.main.y, u.main.z], points = (p: Placed): Vec3[] => (p.plate ? p.plate.outline.flatMap((q) => [fromPlate(p.plate!, q, -p.plate!.t / 2), fromPlate(p.plate!, q, p.plate!.t / 2)]) : solidsOfBar(p.bar!).flatMap((b) => [...b.base, ...b.base.map((q): Vec3 => [q[0] + b.extrude[0], q[1] + b.extrude[1], q[2] + b.extrude[2]])]));
      const boxes = u.placed.map((p) => { const ps = points(p); return axes.map((a) => { const v = ps.map((q) => dot(sub(q, u.main!.a), a)); return [Math.min(...v) - 0.0015, Math.max(...v) + 0.0015] as const; }); });
      boxes.forEach((a, i) => expect([u.mark, u.placed[i]!.single.mark, boxes.some((b, j) => j !== i && a.every((r, k) => r[0] <= b[k]![1] && r[1] >= b[k]![0]))]).toEqual([u.mark, u.placed[i]!.single.mark, true]));
    }
  });
  it('has every gusset welded along steel that is there, never over air', async () => {
    const { m } = await model();
    for (const j of m.joints) {
      if (j.kind !== 'gusset' || !j.parts[0]!.of || !m.bars.get(j.parts[0]!.of!)!.profile.walls.length) continue;
      expect(j.welds.length).toBeGreaterThan(1);
      if (j.welds.every((w) => w.leg === 0.004)) continue;
      const plate = j.parts[0]!, heavy = [...m.bars.values()].filter((b) => b.nodes.includes(j.node!));
      for (const w of j.welds) for (const f of [0.1, 0.5, 0.9]) {
        const p = add(w.a, k3(sub(w.b, w.a), f)), q = sub(add(p, k3(w.p, -0.003)), k3(plate.n, dot(sub(p, plate.o), plate.n)));
        expect([j.id, heavy.some((b) => inSteel(b, q))]).toEqual([j.id, true]);
      }
    }
  });
  it('shows every hole of a piece once, where it is, and its whole length', async () => {
    const { s } = await model();
    for (const x of s.singles) {
      const d = singleSheet(x), circles = d.primitives.filter((p) => p.kind === 'circle'), said = texts(d.primitives);
      if (!x.flat) { expect(said.map(Number).some((v) => Math.abs(v - x.length * 1000) < 1)).toBe(true); continue; }
      expect(circles.length).toBe(x.flat.bores.length);
      for (const v of [x.flat.w, x.flat.h]) expect(said).toContain(String(Math.round(v * 2000) / 2));
      const r = x.flat.outline.map((q) => q[0]), left = Math.min(...r);
      for (const b of x.flat.bores) expect(said).toContain(String(Math.round((b.at[0] - left) * 2000) / 2));
    }
  });
  it('names every part of a unit in its list, and points at it or says it is the main one', async () => {
    const { s } = await model();
    for (const u of s.units) {
      if (!u.main) continue;
      const ds = unitSheet(u), list = texts(ds[ds.length - 1]!.primitives), drawn = new Set(ds.slice(0, -1).flatMap((d) => texts(d.primitives)));
      for (const p of u.parts) { expect(list).toContain(p.single.mark); expect([u.mark, p.single.mark, drawn.has(p.single.mark)]).toEqual([u.mark, p.single.mark, true]); }
    }
  });
  it('marks every bar on some erection drawing, with the mark it has in the shop', async () => {
    const { m, s } = await model(), views = erectionViews(m.bars, s), shown = new Map(views.flatMap((v) => v.bars.map((q) => [q.bar.id, q.mark] as const)));
    for (const b of m.bars.values()) { const same = s.unitOf.get(b.id)!; expect(same.mark).toBeTruthy(); expect(shown.has(b.id) || same.places.some((p) => p.ids.some((id) => shown.has(id)))).toBe(true); }
    for (const [id, mark] of shown) expect(mark).toBe(s.unitOf.get(id)!.mark);
    const sheets = erectionSheets(m.bars, s, 'A3');
    views.forEach((v, i) => { const said = texts(sheets[i]!.primitives); for (const mark of new Set(v.bars.map((q) => q.mark))) expect(said.filter((x) => x === mark).length).toBe(v.bars.filter((q) => q.mark === mark).length); });
  });
  it('fits every drawing on its sheet', async () => {
    const { m, s } = await model(), [W, H] = roomOn('A3');
    for (const d of [...s.units.flatMap(unitSheet), ...s.singles.map(singleSheet), ...erectionSheets(m.bars, s, 'A3')]) { const k = d.paper ? 1 : d.scale!; expect([d.key, d.width / k <= W + 1e-6, d.height / k <= H + 1e-6]).toEqual([d.key, true, true]); }
    const sheets = buildingSheets({ items: ['steel:erection', 'steel:units', 'steel:singles'], format: 'A3', scale: 0, dimensions: true }, say);
    for (const x of sheets) { const all = x.placed ?? []; all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6).toBe(true))); }
  });
});
