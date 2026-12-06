/**
 * The bridge's reinforcement schedule end to end on the bridge bridge mode starts with, and the
 * parts of it a hand calculation can pin: the strands' elongation, the seat width, the stirrup
 * zones covering the girder, the elastomeric pads, and the schedule's weight being its bars'.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore, uiStore, historyStore } from '../../../store';
import { initSolver } from '../../../engine/wasm-solver';
import { applyBridge } from '../../apply';
import { analyzeBridge } from '../../analysis';
import { checkGirders } from '../../checks';
import { defaultBridgeSpec, girderDims, rebarOf, type BridgeSpec } from '../../spec';
import { CONCRETE_ALPHA, temperatureRange } from '../../codes';
import { barArea } from '../rc';
import { shapeWeight } from '../../../rc-sheets/shape';
import { fabricationIssue } from '../../../rc-sheets/schedule/exports';
import { bridgeRebar, rebarSchedule } from '..';
import { governingRatio } from '../types';
import { mergeStrandSchedules, type StrandSchedule } from '../prestressing';

const NAMES = { DC1: 'a', DC2: 'b', DC3: 'c', DW: 'd', PS: 'e', PSLT: 'f', TU: 'g', BR: 'h' };
beforeAll(async () => { await initSolver(); });
beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });

const length = (id: number) => {
  const e = modelStore.elements.get(id)!, a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
  return Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
};

async function run(spec: BridgeSpec) {
  const map = applyBridge(spec, NAMES, 'Bridge');
  const results = await analyzeBridge(spec, map);
  const checks = checkGirders(spec, results);
  return { results, checks, rb: bridgeRebar({ spec, map, results, checks, memberLength: length }) };
}

describe('the reinforcement of a girder bridge', () => {
  it('reinforces every element of the bridge it starts with, every check passing', async () => {
    const spec = defaultBridgeSpec();
    const { results, rb } = await run(spec);
    const kinds = new Set(rb.elements.map((e) => e.kind));
    for (const k of ['girder', 'deck', 'deckPier', 'diaphragm', 'cap', 'column', 'pedestal']) expect(kinds, k).toContain(k);
    expect(rb.elements.filter((e) => e.kind === 'girder')).toHaveLength(10);
    expect(results.parts.filter((p) => p.role === 'column')).toHaveLength(2);
    const col = results.parts.find((p) => p.role === 'column')!.ends.end;
    expect(Math.abs(col.dead.BR?.My ?? 0) + Math.abs(col.dead.BR?.Mz ?? 0)).toBeGreaterThan(1);
    expect(Math.abs(col.dead.TU?.My ?? 0) + Math.abs(col.dead.TU?.Mz ?? 0) + Math.abs(col.dead.TU?.Vy ?? 0) + Math.abs(col.dead.TU?.Vz ?? 0)).toBeGreaterThan(0);
    for (const e of rb.elements) for (const c of e.checks) expect(c.ratio, `${e.key} ${c.key}`).toBeLessThanOrEqual(1 + 1e-9);
    for (const e of rb.elements) expect(e.bars.every((b) => b.count >= 0 && Number.isFinite(b.count))).toBe(true);
    for (const e of rb.elements.filter((x) => x.kind === 'column')) expect(e.dots!.length, e.key).toBe(e.bars.find((b) => b.role === 'columnLong')!.count);
    for (const e of rb.elements.filter((x) => x.kind === 'pedestal')) {
      const row = rb.bearings.find((b) => b.support === e.where.support && b.line === e.where.line)!;
      expect(e.dots!.length * row.count, e.key).toBe(e.bars.find((b) => b.role === 'pedestalDowel')!.count);
      for (const [x, y] of e.dots!) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(e.section.b); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(e.section.h); }
    }
  });

  it('zones the stirrups of each girder end to end, each zone as close as its sections need', async () => {
    const spec = defaultBridgeSpec();
    const { rb } = await run(spec);
    for (const g of rb.elements.filter((e) => e.kind === 'girder')) {
      const z = g.zones!;
      expect(z[0]!.from).toBe(0);
      expect(z[z.length - 1]!.to).toBeCloseTo(g.length, 9);
      for (let i = 1; i < z.length; i++) expect(z[i]!.from).toBeCloseTo(z[i - 1]!.to, 9);
      expect(z[0]!.why).toBe('bursting');
      expect(z[0]!.to).toBeCloseTo(girderDims(spec.deck).h / 4, 9);
      for (const c of g.checks.filter((x) => x.key === 'stirrupZone')) expect(c.demand).toBeLessThanOrEqual(c.capacity + 1e-9);
      const burst = g.checks.find((x) => x.key === 'bursting')!, legs = z[0]!.legs;
      expect(burst.capacity).toBeCloseTo(Math.max(1, Math.floor((z[0]!.to - z[0]!.from) / z[0]!.spacing + 1e-9)) * legs * barArea(z[0]!.dia) * 1e6, 6);
      const placed = g.bars.filter((b) => b.role === 'stirrup' || b.role === 'bursting').reduce((n, b) => n + b.count, 0) / (legs / 2);
      expect(placed, g.key).toBe(z.reduce((n, zone) => n + Math.ceil((zone.to - zone.from) / zone.spacing - 1e-9), 0) + 1);
    }
  });

  it('takes the column bars up the clear height and into the cap, hooked where the cap cannot develop them straight', async () => {
    const spec = defaultBridgeSpec(), r = rebarOf(spec);
    const { rb } = await run(spec);
    for (const col of rb.elements.filter((e) => e.kind === 'column')) {
      const cap = spec.supports[col.where.support!]!.pier.capDepth;
      const bar = col.bars.find((b) => b.role === 'columnLong')!;
      const embed = cap - r.coverSub - r.capBar / 1000 - 0.02;
      expect(Math.max(...bar.shape.pts.map((p) => p[0]))).toBeCloseTo(col.length - cap / 2 + embed, 9);
      expect(col.checks.find((c) => c.key === 'columnAnchorage')!.ratio).toBeLessThanOrEqual(1);
    }
  });

  it('gives each girder type its strands, their force at the jack and their elongation over the girder, exterior and interior girders apart for their cambers', async () => {
    const spec = defaultBridgeSpec();
    const { rb, checks } = await run(spec);
    expect(rb.strands.map((x) => x.girders.length)).toEqual([4, 6]);
    expect(rb.strands[0]!.camber!.final).not.toBeCloseTo(rb.strands[1]!.camber!.final!, 3);
    const s = rb.strands[0]!;
    expect(s.count).toBe(28);
    expect(s.jackPerStrand).toBeCloseTo(0.75 * 1860 * 140e-6 * 1000, 6);
    expect(s.elongation).toBeCloseTo((0.75 * 1860 * s.length) / 197000, 9);
    const L = checks[0]!.length;
    expect(s.harped!.holdFromEnd).toBeCloseTo((s.length - L) / 2 + spec.prestress.harped.hold * L, 9);
  });

  it('asks each support the seat width of 4.7.4.4', async () => {
    const spec = defaultBridgeSpec();
    const { rb } = await run(spec);
    const abut = rb.seats[0]!;
    expect(abut.required * 1000).toBeCloseTo(200 + 0.0017 * 60000 + 0.0067 * 6000, 6);
    expect(rb.seats[1]!.provided).toBeCloseTo(1.4 / 2 - 0.125, 9);
  });

  it('sizes elastomeric pads by Method A and compares their stiffness with the one the model used', async () => {
    const spec = defaultBridgeSpec();
    spec.supports[0]!.bearing = 'elastomeric'; spec.supports[2]!.bearing = 'elastomeric';
    const { rb, results } = await run(spec);
    const range = temperatureRange(spec.loads.climate, spec.loads.setTemp);
    for (const b of rb.bearings) {
      const a = results.bearings.find((x) => x.support === b.support && x.line === b.line)!;
      expect(b.movement).toBeCloseTo((Math.max(1.2 * a.tu.move * range.rise, 1.2 * a.tu.move * range.fall + (0.0005 * a.tu.move) / CONCRETE_ALPHA) + a.br.move) * 1000, 9);
    }
    const pads = rb.bearings.filter((b) => b.pad);
    expect(pads.length).toBeGreaterThan(0);
    for (const b of pads) {
      const p = b.pad!;
      expect(p.stress).toBeLessThanOrEqual(Math.min(7, 0.9 * p.S) + 1e-9);
      expect(p.layers * p.hri).toBeGreaterThanOrEqual((2 * b.movement) / 1000 - 1e-9);
      expect(p.stiffness).toBeCloseTo((0.9 * 1000 * p.L * p.W) / (p.layers * p.hri), 6);
      if (p.height <= p.W / 3) expect(p.height, `${b.support}:${b.line}`).toBeLessThanOrEqual(Math.min(p.L, p.W) / 3 + 1e-9);
      else expect(p.L, `${b.support}:${b.line}`).toBeGreaterThanOrEqual(Math.min(p.W, 0.8) - 1e-9);
    }
  });

  it('marks and weighs the bars as the building sheets do, the weight of the schedule being its bars', async () => {
    const spec = defaultBridgeSpec();
    const { rb } = await run(spec);
    const s = rebarSchedule(rb, (e) => ({ name: e.key, level: '' }), spec.code);
    const kg = rb.elements.reduce((n, e) => n + e.bars.reduce((m, b) => m + shapeWeight(b.shape, b.count), 0), 0);
    expect(s.total.kg).toBeCloseTo(kg, 6);
    expect(fabricationIssue(s)).toBeNull();
    expect(s.rows.every((row) => row.unitLength <= 12 + 1e-9)).toBe(true);
    expect(s.clause).toBe('CIRSOC 802 5.10.2.3');
    expect(Math.max(...rb.elements.map(governingRatio))).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe('the strand schedule', () => {
  it('shares a row only between girders whose strands, losses and cambers are the same', () => {
    const row = (key: string, fpe: number, camber: number): StrandSchedule => ({
      girders: [key], length: 30.4, strand: 15.2, area: 140e-6, count: 30, aps: 30 * 140e-6, rows: [{ y: 0.05, count: 30, debonded: 0, debondLength: 0 }], harped: null,
      jackStress: 1395, jackPerStrand: 195.3, jackTotal: 5859, elongation: 0.21, transferLength: 0.91, fci: 35, fc: 50,
      losses: { es: 90, lt: 180, fpe: fpe }, camber: { transfer: camber, erection: camber * 1.8 },
    });
    expect(mergeStrandSchedules([row('a', 1100, 0.031), row('b', 1100.2, 0.0312)]).map((s) => s.girders)).toEqual([['a', 'b']]);
    expect(mergeStrandSchedules([row('a', 1100, 0.031), row('c', 1060, 0.031), row('d', 1100, 0.038)]).map((s) => s.girders)).toEqual([['a'], ['c'], ['d']]);
  });
});
