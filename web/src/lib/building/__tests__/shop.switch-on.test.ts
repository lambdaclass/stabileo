import fc from 'fast-check';
import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import type { XY } from '../../engine/physical/physical-frame';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { architecture } from '../../store/architecture';
import { exampleShed, exampleSteel } from '../examples-steel';
import { add, cross, dot, length, sub, type Vec3 } from '../solids';
import { k3, wallsOfBar } from '../steel/fab';
import { barWeight, partsWeight } from '../steel/figures';
import { buildSteel } from '../steel/model';
import { flatPlate, keyInAxes } from '../steel/shop/alike';
import { currentShop, freshMarks, hasFile, keepMarks, shopCsv, shopZip, type ShopList } from '../steel/shop/current';
import { marked, marksOf, newSince, type Letters } from '../steel/shop/marks';
import { ncFile, ncPiece } from '../steel/shop/nc';
import { boltLength, shopOf, type ShopModel } from '../steel/shop/units';

const LETTERS: Letters = { column: 'C', beam: 'V', brace: 'D', light: 'P', loose: 'S', single: 'p' };
const say = (k: string) => k;
beforeEach(() => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; });

describe('two plates that are the same', () => {
  const corner = fc.record({ a: fc.double({ min: 0.05, max: 0.95, noNaN: true }), r: fc.integer({ min: 60, max: 400 }) }), shape = fc.array(corner, { minLength: 3, maxLength: 7 }).map((c) => c.map((q, i): XY => { const t = ((i + q.a) / c.length) * 2 * Math.PI; return [(Math.cos(t) * q.r) / 1000, (Math.sin(t) * q.r) / 1000]; }));
  const hole = fc.record({ x: fc.integer({ min: -40, max: 40 }), y: fc.integer({ min: -40, max: 40 }) }), put = (q: XY, a: number, m: number, d: XY): XY => { const x = q[0] * m, y = q[1]; return [x * Math.cos(a) - y * Math.sin(a) + d[0], x * Math.sin(a) + y * Math.cos(a) + d[1]]; };
  it('read the same whichever way they lie, either side up, and so do their holes', () => {
    fc.assert(fc.property(shape, hole, fc.double({ min: 0, max: 6.28, noNaN: true }), fc.boolean(), (outline, h, a, over) => {
      const p = { t: 0.01, outline, bores: [{ at: [h.x / 1000, h.y / 1000] as XY, d: 0.018 }] }, m = over ? -1 : 1, d: XY = [3.2, -1.7], ring = outline.map((q) => put(q, a, m, d));
      const q = { t: 0.01, outline: over ? ring.reverse() : ring, bores: p.bores.map((b) => ({ ...b, at: put(b.at, a, m, d) })) }, [f, g] = [flatPlate(p).flat, flatPlate(q).flat];
      expect([g.w, g.h]).toEqual([f.w, f.h].map((v) => expect.closeTo(v, 6)));
      expect(g.bores[0]!.at).toEqual(f.bores[0]!.at.map((v) => expect.closeTo(v, 4)));
    }), { numRuns: 200 });
  });
  it('stop being so with a hole moved 2 mm, or another thickness', () => {
    const p = (x: number, t = 0.01) => flatPlate({ t, outline: [[0, 0], [0.3, 0], [0.3, 0.2], [0, 0.2]], bores: [{ at: [x, 0.05], d: 0.018 }] }).key;
    expect(p(0.05)).toBe(p(0.25));
    expect(p(0.05)).not.toBe(p(0.052));
    expect(p(0.05)).not.toBe(p(0.05, 0.012));
  });
  it('a bar is never its own mirror', () => {
    const axes = { x: [1, 0, 0] as Vec3, y: [0, 1, 0] as Vec3, z: [0, 0, 1] as Vec3 }, points: Vec3[] = [[0, 0, 0], [2, 0, 0], [0.3, 0.05, 0.1]], key = (q: Vec3[]) => keyInAxes(axes, [0, 0, 0], [{ name: 'a', points: q }]).key;
    expect(key(points.map(([x, y, z]): Vec3 => [-x, -y, z]))).toBe(key(points));
    expect(key(points.map(([x, y, z]): Vec3 => [x, -y, z]))).not.toBe(key(points));
  });
});

it('a bolt is asked for with what it holds, two washers, the nut and two threads', () => {
  expect(boltLength({ d: 0.016, grip: 0.02 })).toBe(50);
  expect(boltLength({ d: 0.02, grip: 0.025 })).toBe(60);
});

describe.each([['shed', exampleShed, 85, 22], ['building', exampleSteel, 120, 15]])('the %s in the shop', (name, open, bars, kinds) => {
  const shop = (): ShopModel => marked(shopOf(buildSteel()), LETTERS);
  it('is all of it in units, once each, and weighs what the model weighs', async () => {
    await open(say);
    const m = buildSteel(), s = shopOf(m), ids = s.units.flatMap((u) => u.places.flatMap((p) => p.ids)), weight = [...m.bars.values()].reduce((w, b) => w + barWeight(b), 0) + m.joints.reduce((w, j) => w + partsWeight(j), 0);
    expect([m.bars.size, s.units.length]).toEqual([bars, kinds]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => m.bars.has(id)).length).toBe(bars);
    expect(s.units.reduce((w, u) => w + u.weight * u.places.length, 0)).toBeCloseTo(weight, 3);
    expect(s.singles.reduce((w, x) => w + x.weight * x.count, 0)).toBeCloseTo(weight, 3);
    for (const x of s.singles) expect(s.units.reduce((n, u) => n + u.places.length * (u.parts.find((p) => p.single === x)?.count ?? 0), 0)).toBe(x.count);
    expect(s.bolts.reduce((n, b) => n + b.count, 0)).toBe(m.joints.reduce((n, j) => n + j.bolts.length, 0));
  });
  it('reads the same somewhere else', async () => {
    await open(say);
    const before = shop();
    modelStore.batch(() => { for (const n of [...modelStore.nodes.values()]) modelStore.updateNode(n.id, n.x + 31.37, n.y - 12.71, (n.z ?? 0) + 2.53); });
    const after = shop();
    expect(after.units.map((u) => [u.mark, u.key, u.places.length])).toEqual(before.units.map((u) => [u.mark, u.key, u.places.length]));
    expect(after.singles.map((x) => [x.mark, x.key, x.count])).toEqual(before.singles.map((x) => [x.mark, x.key, x.count]));
  });
  it('balances each unit within its length', async () => {
    await open(say);
    for (const u of shop().units) if (u.main) { const d = sub(u.centre, u.main.a), s = dot(d, u.main.x); expect(s).toBeGreaterThan(u.main.length * 0.3); expect(s).toBeLessThan(u.main.length * 0.7); }
  });
  it('the file of each piece has its holes where its bolts are, and not in a mirror', async () => {
    await open(say);
    const s = shop();
    let holes = 0, files = 0;
    for (const x of s.singles) {
      const text = ncFile(x, { project: 'Ñandú', grade: 'F-36' }), p = ncPiece(x);
      if (!text || !p) { expect(x.what).toBe('bar'); continue; }
      files++;
      expect(text).toMatch(/^ST\r\n\*\* p\d+\.nc1\r\n {2}Nandu\r\n/); expect(/^[\x20-\x7e\r\n]*EN\r\n$/.test(text)).toBe(true);
      const read = [...text.matchAll(/^ {2}([vouh]) *(-?[\d.]+)([us]) +(-?[\d.]+) +([\d.]+) +0\.00\r$/gm)];
      for (const r of read) { expect(Number(r[2])).toBeGreaterThan(0); expect(Number(r[2])).toBeLessThan(p.length * 1000); }
      if (!x.bar) { expect(read.length).toBe(x.flat!.bores.length); continue; }
      const { o, x: X, y: Y, z: Z } = p.axes!, drilled = wallsOfBar(x.bar).flatMap((w) => w.bores).length;
      expect(dot(cross(X, Y), Z)).toBeCloseTo(1, 9);
      expect(read.length).toBe(drilled);
      for (const r of read) { const at = add(add(o, k3(X, Number(r[2]) / 1000)), k3(r[3] === 'u' ? Y : Z, Number(r[4]) / 1000)); expect(x.bar.bores.some((b) => length(cross(sub(at, b.at), b.n)) < 1e-4 && Math.abs(b.d * 1000 - Number(r[5])) < 0.01)).toBe(true); holes++; }
    }
    expect(files).toBeGreaterThan(10);
    if (name === 'building') expect(holes).toBeGreaterThan(20);
  });
});

describe('the marks', () => {
  it('stay with what already left, and what changes takes the next one', async () => {
    await exampleSteel(say);
    const first = marked(shopOf(buildSteel()), LETTERS), kept = marksOf(first), beams = first.units.filter((u) => u.use === 'beam').map((u) => u.mark);
    expect(beams).toEqual(['V1', 'V2', 'V3', 'V4']);
    expect(new Set(first.singles.map((x) => x.mark)).size).toBe(first.singles.length);
    const again = marked(shopOf(buildSteel()), LETTERS, kept);
    expect(newSince(again, kept)).toEqual({ units: [], singles: [] });
    const v1 = first.units.find((u) => u.mark === 'V1')!, e = modelStore.elements.get(Number(v1.places[0]!.ids[0]!.slice(1)))!, other = [...modelStore.sections.values()].find((q) => q.name === 'IPE 300')!;
    modelStore.updateElementSection(e.id, other.id);
    const later = marked(shopOf(buildSteel()), LETTERS, kept), fresh = newSince(later, kept).units.map((u) => u.mark);
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.every((m) => !Object.values(kept.units).includes(m))).toBe(true);
    expect(later.units.find((u) => u.key === v1.key)?.mark ?? 'V1').toBe('V1');
  });
});

describe('what is sent to the shop', () => {
  it('goes out with its lists, and keeps the marks for the next time, in one undo step and in the saved project', async () => {
    await exampleSteel(say);
    const first = currentShop(buildSteel()), { bytes, files } = shopZip(first, 'Obra'), inside = unzipSync(bytes), names = Object.keys(inside);
    expect(files).toBe(first.singles.filter(hasFile).length);
    expect(names.length).toBe(files + 3);
    for (const x of first.singles.filter(hasFile)) expect(strFromU8(inside[`nc1/${x.mark}.nc1`]!)).toContain(`  ${x.mark}\r\n`);
    expect(freshMarks(first).size).toBe(0);
    keepMarks(first); keepMarks(first);
    expect(architecture().steelMarks).toEqual(marksOf(first));
    const saved = JSON.parse(JSON.stringify(modelStore.snapshot()));
    historyStore.undo();
    expect(architecture().steelMarks).toBeUndefined();
    modelStore.restore(saved);
    expect(architecture().steelMarks).toEqual(marksOf(first));
  });
  it('the lists add up to the building', async () => {
    await exampleSteel(say);
    const s = currentShop(buildSteel()), rows = (l: ShopList) => shopCsv(s, l).replace('\uFEFF', '').trim().split('\r\n').slice(1).map((r) => r.split(','));
    const kg = s.units.reduce((w, u) => w + u.weight * u.places.length, 0) * 1000 / 9.80665;
    expect(rows('units').reduce((w, r) => w + Number(r[6]), 0)).toBeCloseTo(kg, -1);
    expect(rows('singles').reduce((w, r) => w + Number(r[6]), 0)).toBeCloseTo(kg, -1);
    expect(rows('bolts').reduce((n, r) => n + Number(r[3]), 0)).toBe(s.bolts.reduce((n, b) => n + b.count, 0));
  });
});
