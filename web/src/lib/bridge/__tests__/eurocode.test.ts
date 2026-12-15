/**
 * The Eurocode path against hand calculations: LM1's lanes and its effect on an influence surface,
 * the EN 1992-1-1 materials, anchorage, transmission and relaxation, a column section, the EN 1990
 * A2 combinations, the EN 1991-1-5 temperatures, the deck strip under LM1, and the default bridge
 * designed and reinforced to the Eurocode.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore, uiStore, historyStore } from '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { applyBridge } from '../apply';
import { analyzeBridge } from '../analysis';
import { checkGirders } from '../checks';
import { bridgeTemperature, checkCitation, concreteOf } from '../codes';
import { anchorageEC, barStressEC, crackSpacingEC, creepAt, creepShrinkage, ecm, fctd, fctm, flexureCapacityEC, flexureSteelEC, relaxation, stirrupsEC, transmissionLength } from '../ec2';
import { lm1Envelope, notionalLanes } from '../lm1';
import { sampleDeck, type DeckGrid } from '../live-load';
import { defaultBridgeSpec } from '../spec';
import { bridgeRebar, rebarSchedule } from '../rebar';
import { combine, rcRules } from '../rebar/rules';
import { biaxialEC, designMomentEC, squashEC } from '../rebar/ec-column';
import { barArea, shrinkageSteel } from '../rebar/rc';
import { stripMoments } from '../rebar/strip';
import { deckStrip } from '../rebar/deck';
import { LIVE_LOAD } from '../codes';
import type { PartEnd } from '../analysis';
import { prestressSheets } from '../../prestressed/outputs';

const NAMES = { DC1: 'a', DC2: 'b', DC3: 'c', DW: 'd', PS: 'e', PSLT: 'f', TU: 'g', BR: 'h' };

function deck(width: number, length: number, il: (s: number) => number) {
  const s = Array.from({ length: length + 1 }, (_, i) => i);
  const grid: DeckGrid = {
    columns: [{ t: width / 2, s, node: s.map((i) => i + 1) }, { t: -width / 2, s, node: s.map((i) => 1000 + i) }],
    roadLeft: width / 2, roadRight: -width / 2, sidewalks: [],
  };
  const ids = [...grid.columns[0]!.node, ...grid.columns[1]!.node];
  const index = new Map(ids.map((id, k) => [id, k]));
  const values = Float64Array.from(ids.map((id) => il(id >= 1000 ? id - 1000 : id - 1)));
  return { smp: sampleDeck(grid, index, 0.1), values };
}

describe('EN 1991-2 Load Model 1', () => {
  it('divides the carriageway into notional lanes by Table 4.1', () => {
    expect(notionalLanes(5)).toEqual({ count: 1, width: 3 });
    expect(notionalLanes(5.7)).toEqual({ count: 2, width: 2.85 });
    expect(notionalLanes(11)).toEqual({ count: 3, width: 3 });
  });

  it('places both notional lanes of a carriageway between 5.4 and 6 m wide', () => {
    const one = deck(5.7, 20, (s) => (s <= 10 ? s / 2 : (20 - s) / 2));
    const two = lm1Envelope(one.values, one.smp, notionalLanes(5.7)), single = lm1Envelope(one.values, one.smp, { count: 1, width: 2.85 });
    expect(notionalLanes(5.7).count).toBe(2);
    expect(two.max - single.max).toBeGreaterThan(200 * (5 + 4.4) * 0.9);
  });

  it('gives a 20 m span\'s midspan moment with one lane: the tandem on its axle line and the UDL, and its frequent value', () => {
    const { smp, values } = deck(3, 20, (s) => (s <= 10 ? s / 2 : (20 - s) / 2));
    const e = lm1Envelope(values, smp, notionalLanes(3));
    const ts = 300 * (5 + 4.4), udl = 9 * 3 * ((20 * 5) / 2);
    expect(e.max).toBeCloseTo(ts + udl, -1);
    expect(e.freqMax).toBeCloseTo(0.75 * ts + 0.4 * udl, -1);
    expect(e.min).toBe(0);
  });
});

describe('EN 1992-1-1 materials and detailing', () => {
  it('reads Table 3.1 and the bond strengths of 8.4.2 and 8.10.2', () => {
    expect(fctm(30)).toBeCloseTo(0.3 * 30 ** (2 / 3), 12);
    expect(ecm(30)).toBeCloseTo(22000 * (38 / 10) ** 0.3, 9);
    expect(fctd(30)).toBeCloseTo((0.7 * 0.3 * 30 ** (2 / 3)) / 1.5, 12);
    const fbd = 2.25 * fctd(30);
    expect(anchorageEC(16, 500, 30).lbd * 1000).toBeCloseTo((16 / 4) * (500 / 1.15 / fbd), 6);
    expect(transmissionLength(15.2, 1290, 36) * 1000).toBeCloseTo((1.25 * 0.19 * 15.2 * 1290) / (3.2 * fctd(36)), 6);
  });

  it('grows creep with time by βc of (B.7), βH of (B.8b) for C40/50 at RH 70 % and h0 200 mm being 526.5 days', () => {
    const final = creepShrinkage(40, 70, 200, 1).phi;
    expect(creepAt(40, 70, 200, 1, Infinity)).toBe(final);
    expect(creepAt(40, 70, 200, 1, 60) / final).toBeCloseTo((59 / (526.5 + 59)) ** 0.3, 3);
    expect(creepAt(40, 70, 200, 60, Infinity)).toBeLessThan(final);
  });

  it('loads the deck strip\'s footways with the 3 kN/m² of EN 1991-2 Table 4.4a and the 5 kN/m² of 5.3.2.1, whatever pedestrian load the other codes would read', () => {
    const strip = (code: 'eurocode' | 'cirsoc801', pedestrian: number) => {
      const spec = defaultBridgeSpec(); spec.code = code;
      spec.deck.width = 13; spec.deck.sidewalkLeft = 1.5; spec.deck.sidewalkRight = 1.5; spec.loads.pedestrian = pedestrian;
      return JSON.stringify(deckStrip(spec));
    };
    expect(strip('eurocode', 0)).toBe(strip('eurocode', 4));
    expect(strip('cirsoc801', 0)).not.toBe(strip('cirsoc801', 4));
  });

  it('gives the relaxation of a class 2 strand by (3.29) at 500 000 hours', () => {
    const mu = 1300 / 1860;
    expect(relaxation(1300, 1860)).toBeCloseTo(1300 * 0.66 * 2.5 * Math.exp(9.1 * mu) * 500 ** (0.75 * (1 - mu)) * 1e-5, 9);
  });

  it('designs a rectangle for a moment and gives that moment back, and limits crack spacing and bar stress by Tables 7.2N and 7.3N', () => {
    const as = flexureSteelEC(300, 1, 0.45, 30, 500);
    expect(flexureCapacityEC(as, 1, 0.45, 30, 500)).toBeCloseTo(300, 6);
    expect(crackSpacingEC(220)).toBeCloseTo(0.225, 9);
    expect(barStressEC(16, 500)).toBe(240);
    expect(barStressEC(20, 500)).toBeCloseTo(240 - (4 / 9) * 40, 9);
  });

  it('spaces stirrups by the variable strut method (6.2.3), the flattest strut the web can take', () => {
    const r = stirrupsEC(400, 0.3, 0.6, 30, 500, 2 * barArea(10));
    expect(r.cot).toBeCloseTo(2.5, 9);
    expect(r.s).toBeCloseTo(Math.min(0.75 * 0.6, (2 * barArea(10)) / ((0.08 * Math.sqrt(30)) / 500 * 0.3), (2 * barArea(10) * 0.9 * 0.6 * (500 / 1.15) * 2.5 * 1000) / 400), 9);
  });

  it('takes a column\'s squash load, its uniaxial ratio on one axis, and its moment with the least eccentricity of 6.1(4)', () => {
    const c = { b: 0.6, h: 0.6, nb: 4, nh: 4, dia: 25, cover: 0.07 };
    const as = 12 * barArea(25);
    expect(squashEC(c, 30, 500)).toBeCloseTo(((0.36 - as) * (0.85 * 30) / 1.5 + as * (500 / 1.15)) * 1000, 6);
    expect(biaxialEC(c, 30, 500, 2000, 0, 0)).toBe(0);
    const stub = designMomentEC(0, 3000, 0.6, 0.53, 0.6, 1, 1, 30, 500, 0, 0.2);
    expect(stub.slender).toBe(false);
    expect(stub.med).toBeCloseTo(3000 * Math.max(0.6 / 30, 0.02), 9);
  });
});

describe('EN 1990 A2 and EN 1991-1-5 for the bridge', () => {
  it('combines a member\'s forces for (6.10), characteristic, frequent and quasi-permanent', () => {
    const spec = defaultBridgeSpec(); spec.code = 'eurocode'; spec.loads.setTemp = 15; spec.loads.shade = { min: -15, max: 35 };
    const t = bridgeTemperature(spec);
    expect(t).toEqual({ rise: 22, fall: 22, bearingRise: 32, bearingFall: 32 });
    const e: PartEnd = { dead: { DC1: { My: 100 }, DW: { My: 20 }, BR: { My: 10 }, TU: { My: 1 } }, ll: { My: { max: 50, min: -5, freqMax: 30, freqMin: -3 } } };
    const at = combine(spec);
    const tu = 22;
    expect(at(e, 'My', 1, 'uls')).toBeCloseTo(1.35 * 120 + Math.max(1.35 * 50 + 0.9 * tu, 1.35 * (30 + 10) + 0.9 * tu, 1.5 * tu + 1.35 * 30), 9);
    expect(at(e, 'My', 1, 'char')).toBeCloseTo(120 + Math.max(50 + 0.6 * tu, 30 + 10 + 0.6 * tu, tu + 30), 9);
    expect(at(e, 'My', 1, 'freq')).toBeCloseTo(120 + Math.max(30 + 0.5 * tu, 0.6 * tu), 9);
    expect(at(e, 'My', 1, 'qp')).toBeCloseTo(120 + 0.5 * tu, 9);
    expect(concreteOf('eurocode').weight(40)).toBe(25);
    expect(rcRules('cirsoc801').surface(11, 0.2, 30, 420, 12)).toBeCloseTo(shrinkageSteel(11, 0.2, 420), 12);
  });
});

describe('the deck strip under LM1', () => {
  it('loads a 4 m simple span with the lane 1 tandem over its strip width and the UDL where it adds', () => {
    const r = stripMoments({ supports: [-2, 2], left: 2, right: -2, roadLeft: 2, roadRight: -2, slab: 0.2, gamma: 0, wearing: 0, barrier: 0, barrierArm: 0.2, code: LIVE_LOAD.eurocode, lm1: { surfacing: 0 } });
    expect(r.wheel).toBe(150);
    const E = (660 + 0.55 * 4000) / 1000;
    const live = (150 * 1.0 * 2) / (E + 1.2) + 6.5 * 1.75 + 2.5 * 2;
    expect(r.positive.strength / (1.35 * live)).toBeCloseTo(1, 1);
    expect(r.positive.qp).toBeCloseTo(0, 9);
  });
});

describe('a girder bridge to the Eurocode', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });
  const length = (id: number) => {
    const e = modelStore.elements.get(id)!, a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    return Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
  };

  it('checks its girders by EN 1992 and reinforces every element with every check passing, bent by 8.3', async () => {
    const spec = defaultBridgeSpec(); spec.code = 'eurocode';
    const map = applyBridge(spec, NAMES, 'Bridge');
    const results = await analyzeBridge(spec, map);
    const checks = checkGirders(spec, results);
    const g = checks[0]!;
    expect(g.code).toBe('eurocode');
    expect(g.rating).toBeNull();
    const keys = g.rows.map((r) => r.key);
    for (const k of ['strandJack', 'strandTransfer', 'decompression', 'flexure', 'robustness', 'shear', 'interfaceShear']) expect(keys, k).toContain(k);
    expect(keys).not.toContain('liveDeflection');
    expect(checkCitation('eurocode', 'decompression', 'girder')).toBe('EN 1992-2 7.3.1 Table 7.101N');
    expect(g.losses!.fpe / spec.prestress.fpu).toBeGreaterThan(0.5);
    expect(g.losses!.fpe / spec.prestress.fpu).toBeLessThan(0.7);
    const c = g.camber!;
    expect(c.erection).toBeGreaterThan(c.transfer);
    expect(c.erection / c.transfer).toBeLessThan(2.5);
    expect(c.final!).toBeLessThan(c.erection);
    const rb = bridgeRebar({ spec, map, results, checks, memberLength: length });
    for (const e of rb.elements) for (const c of e.checks) expect(c.ratio, `${e.key} ${c.key}`).toBeLessThanOrEqual(1 + 1e-9);
    expect(rb.seats).toEqual([]);
    expect(rb.strands[0]!.transferLength).toBeCloseTo(transmissionLength(spec.prestress.strand, g.losses!.fpt, spec.deck.fciGirder), 9);
    for (const e of rb.elements) for (const c of e.checks) expect(c.clause, `${e.key} ${c.key}`).toMatch(/^EN 19/);
    const s = rebarSchedule(rb, (e) => ({ name: e.key, level: '' }), spec.code);
    expect(s.clause).toBe('EN 1992-1-1 8.3');
    expect(s.rows.every((row) => row.unitLength <= 12 + 1e-9)).toBe(true);
    const t = bridgeTemperature(spec), b = results.bearings[0]!;
    const sheet = prestressSheets({ members: checks.map((c, i) => ({ name: `G${i}`, from: 'bridge' as const, code: spec.code, check: c })), bridge: { spec, results } }, (k) => k).find((x) => x.name === 'Bridge bearings')!;
    const [head, row] = sheet.rows as Array<Array<string | number>>;
    expect(row![head!.indexOf('TU rise movement (mm)')]).toBeCloseTo(b.tu.move * t.bearingRise * 1000, 1);
    expect(row![head!.indexOf('TU fall movement (mm)')]).toBeCloseTo(-b.tu.move * t.bearingFall * 1000, 1);
    expect(t.bearingRise).toBe(t.rise + 10);
  }, 120000);
});
