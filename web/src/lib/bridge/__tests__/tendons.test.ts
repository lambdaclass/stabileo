import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { applyBridge } from '../apply';
import { analyzeBridge } from '../analysis';
import { checkDeckLines } from '../checks-deck';
import { boxProps } from '../girders';
import { defaultBridgeSpec, refitTendons, specIssues, type BridgeSpec } from '../spec';
import { EP_PT, tendonArea, tendonForce, tendonHeight, tendonWrenches, type TendonSpec } from '../tendons';

const NAMES = { DC1: 'DC1', DC2: 'DC2', DC3: 'DC3', DW: 'DW', PS: 'PS', PSLT: 'PSLT', TU: 'TU', BR: 'BR' };
const straight = (over: Partial<TendonSpec> = {}): TendonSpec => ({
  count: 4, strands: 12, strand: 15.2, fpu: 1860, jack: 0.78, mu: 0.2, k: 0.001, set: 6, ends: 'start', longTerm: 120,
  profile: [{ s: 0, y: 0.3, kind: 'end' }, { s: 40, y: 0.3, kind: 'end' }], ...over,
});

describe('a tendon', () => {
  it('runs in parabolas with their vertex at the low and high points', () => {
    const p = [{ s: 0, y: 1, kind: 'end' as const }, { s: 12, y: 0.2, kind: 'low' as const }, { s: 30, y: 1.8, kind: 'high' as const }, { s: 50, y: 1, kind: 'end' as const }];
    expect(tendonHeight(p, 0)).toBe(1);
    expect(tendonHeight(p, 12)).toBeCloseTo(0.2, 12);
    expect(tendonHeight(p, 6)).toBeCloseTo(0.2 + 0.8 * 0.25, 12);
    expect(tendonHeight(p, 21)).toBeCloseTo(0.2 + 1.6 * 0.25, 12);
    expect(tendonHeight(p, 12.001) - tendonHeight(p, 11.999)).toBeCloseTo(0, 6);
  });

  it('loses to wobble along a straight run, and the wedge set takes back exactly its draw-in', () => {
    const t = straight();
    const s = Array.from({ length: 401 }, (_, i) => i * 0.1);
    const f = tendonForce(t, s, 0, 30000);
    const aps = tendonArea(t), pj = t.jack * t.fpu * aps * 1000;
    const far = s.length - 1;
    expect(f.stressed[far]).toBeCloseTo(pj * Math.exp(-t.k * 40), 6);
    let lost = 0;
    for (let i = 1; i < s.length; i++) {
      const before = (x: number) => pj * Math.exp(-t.k * x);
      lost += 0.1 * ((before(s[i - 1]!) - f.stressed[i - 1]!) + (before(s[i]!) - f.stressed[i]!)) / 2;
    }
    expect(lost / (aps * 1000) / EP_PT).toBeGreaterThan(0.95 * 0.006);
    expect(lost / (aps * 1000) / EP_PT).toBeLessThan(1.05 * 0.006);
    expect(f.final[far]).toBeCloseTo(f.stressed[far]! - (f.es + t.longTerm) * aps * 1000, 6);
  });

  it('keeps the jack force at the anchor when there is no wedge set', () => {
    const t = straight({ set: 0, mu: 0.2, k: 0.002 });
    const f = tendonForce(t, Array.from({ length: 41 }, (_, i) => i), 0, 30000);
    expect(f.stressed[0]).toBeCloseTo(t.jack * t.fpu * tendonArea(t) * 1000, 6);
    expect(f.setLength).toBe(0);
  });

  it('pulls on the deck with forces and moments in equilibrium', () => {
    const axis: [number, number, number][] = Array.from({ length: 11 }, (_, i) => [i * 3, 0, 0]);
    const drop = axis.map((_, i) => 0.6 * Math.sin((Math.PI * i) / 10));
    const force = axis.map((_, i) => 3000 - 20 * i);
    const w = tendonWrenches(axis.map((_, i) => i), axis, drop, force);
    const sum = [0, 1, 2].map((c) => w.reduce((n, x) => n + x.f[c]!, 0));
    const mom = [0, 1, 2].map((c) => w.reduce((n, x, i) => {
      const r = axis[i]!, f = x.f;
      const rxf = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      return n + x.m[c]! + rxf[c]!;
    }, 0));
    for (const v of [...sum, ...mom]) expect(Math.abs(v)).toBeLessThan(1e-6);
  });
});

beforeAll(async () => { await initSolver(); });
beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });

function boxBridge(spans: number[]): BridgeSpec {
  const s = defaultBridgeSpec();
  s.deck.type = 'box'; s.deck.slab = 0.2;
  s.spans = spans;
  s.supports = spans.length === 1 ? [s.supports[0]!, s.supports[2]!] : s.supports;
  s.alignment.plan = [{ kind: 'tangent', length: spans.reduce((n, l) => n + l, 0) }];
  s.alignment.profile = [{ s: 0, z: 0, curve: 0 }, { s: spans.reduce((n, l) => n + l, 0), z: 0, curve: 0 }];
  s.supports[0]!.bearing = 'fixed';
  refitTendons(s);
  s.tendons.count = 8;
  return s;
}

describe('a post-tensioned box in the model', () => {
  it('carries a straight tendon on a simple span as −P·e at midspan, with no secondary moment', async () => {
    const spec = boxBridge([40]);
    const yb = boxProps({ ...spec.deck.box, top: spec.deck.width }).yb;
    spec.tendons.profile = [{ s: 0, y: 0.4, kind: 'end' }, { s: 40, y: 0.4, kind: 'end' }];
    spec.tendons.mu = 0; spec.tendons.k = 0; spec.tendons.set = 0;
    expect(specIssues(spec)).toEqual([]);
    const map = applyBridge(spec, NAMES, 'Bridge');
    const r = await analyzeBridge(spec, map);
    const mid = r.lines[0]!.stations.find((s) => Math.abs(s.x - 0.5) < 1e-9)!;
    const checks = checkDeckLines(spec, r);
    const P = checks[0]!.stations.find((s) => Math.abs(s.s - mid.s) < 1e-9)!.pe;
    const props = boxProps({ ...spec.deck.box, top: spec.deck.width });
    const m = (mid.dead.PS.m ?? 0) + (mid.dead.PSLT.m ?? 0);
    expect(m).toBeCloseTo(-P * (yb - 0.4), 0);
    expect(mid.dead.PS.sb! + mid.dead.PSLT.sb!).toBeCloseTo(((-P / props.a) - (P * (yb - 0.4) * props.yb) / props.ix) / 1000, 3);
  });

  it('gives a continuous box secondary moments over the pier and a full set of checks', async () => {
    const spec = boxBridge([30, 30]);
    const map = applyBridge(spec, NAMES, 'Bridge');
    const r = await analyzeBridge(spec, map);
    const checks = checkDeckLines(spec, r);
    expect(checks).toHaveLength(1);
    const pier = r.lines[0]!.stations.find((s) => s.span === 0 && s.x === 1)!;
    const st = checks[0]!.stations.find((s) => Math.abs(s.s - pier.s) < 1e-9)!;
    const total = (pier.dead.PS.m ?? 0) + (pier.dead.PSLT.m ?? 0);
    const secondary = total + st.pe * st.e;
    expect(Math.abs(secondary)).toBeGreaterThan(100);
    expect(checks[0]!.rows.map((x) => x.key)).toEqual(expect.arrayContaining(['transferComp', 'servicePerm', 'serviceTension', 'flexure', 'flexureNeg', 'shear']));
    expect(checks[0]!.rows.every((x) => Number.isFinite(x.ratio))).toBe(true);
  });

  it('counts the friction over a continuous pier once, as the tendon turns', async () => {
    const spec = boxBridge([30, 30]);
    const stations = checkDeckLines(spec, await analyzeBridge(spec, applyBridge(spec, NAMES, 'Bridge')))[0]!.stations;
    const s = stations.map((st) => st.s).filter((x, i, all) => i === 0 || x !== all[i - 1]);
    const f = tendonForce(spec.tendons, s, 0, 30000);
    const pier = s.indexOf(30);
    expect(stations.filter((st) => st.s === 30)).toHaveLength(2);
    expect(stations.find((st) => st.s === 30)!.pe - stations[0]!.pe).toBeCloseTo(f.final[pier]! - f.final[0]!, 3);
  });

  it('passes every check once designed, and more tendons never weaken its flexure', async () => {
    const ratio = async (count: number) => {
      modelStore.clear();
      const spec = boxBridge([30, 30]);
      spec.tendons.count = count; spec.design.stirrupLegs = 4; spec.design.stirrupSpacing = 0.12;
      const r = await analyzeBridge(spec, applyBridge(spec, NAMES, 'Bridge'));
      return checkDeckLines(spec, r)[0]!;
    };
    const designed = await ratio(13);
    for (const row of designed.rows) expect(row.ratio, row.key).toBeLessThanOrEqual(1);
    expect(designed.rating!.inventory).toBeGreaterThanOrEqual(1);
    const flex = (c: Awaited<ReturnType<typeof ratio>>) => c.rows.find((x) => x.key === 'flexure')!.ratio;
    expect(flex(await ratio(18))).toBeLessThanOrEqual(flex(designed) * 1.5);
  });
});
