import { describe, it, expect } from 'vitest';
import { LIVE_LOAD, truckWithGap } from '../codes';
import { liveEnvelope, sampleDeck, type DeckGrid } from '../live-load';

/** Two columns of deck nodes across a roadway, every 1 m along `length`, the same ordinates on both. */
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

const aashto = (lanes: number, laneWidth: number) => ({ code: LIVE_LOAD.aashto, adtt: 5000, pedestrian: 0, lanes, laneWidth });

describe('the design live load over an influence surface', () => {
  it('gives the textbook midspan moment of HL-93 on a 20 m simple span: truck with impact plus lane, two lanes', () => {
    const { smp, values } = deck(10.1, 20, (s) => (s <= 10 ? s / 2 : (20 - s) / 2));
    const e = liveEnvelope(values, smp, { hog: null }, aashto(2, 3.6));
    const perLane = 1.33 * (145 * 5 + 145 * 2.85 + 35 * 2.85) + (9.3 * 20 * 20) / 8;
    expect(e.max).toBeCloseTo(2 * perLane, 6);
    expect(e.min).toBe(0);
  });

  it('loads a deflection with the truck alone or a quarter of it with the lane, no tandem (3.6.1.3.2)', () => {
    const { smp, values } = deck(3.6, 20, (s) => (s <= 10 ? s / 2 : (20 - s) / 2));
    const c = LIVE_LOAD.aashto;
    const truck = 145 * 5 + 145 * 2.85 + 35 * 2.85, lane = (9.3 * 20 * 20) / 8;
    const e = liveEnvelope(values, smp, { hog: null }, { ...aashto(1, 3.6), deflection: true });
    expect(e.max).toBeCloseTo(c.presence[0]! * Math.max(1.33 * truck, 0.25 * 1.33 * truck + lane), 6);
    const tandemOnly = deck(3.6, 6, () => 1);
    const d = liveEnvelope(tandemOnly.values, tandemOnly.smp, { hog: null }, { ...aashto(1, 3.6), deflection: true });
    const m = liveEnvelope(tandemOnly.values, tandemOnly.smp, { hog: null }, aashto(1, 3.6));
    expect(d.max).toBeLessThan(m.max);
  });

  it('agrees with rolling every axle position by hand on one lane', () => {
    const nodes = [0.3, -0.7, 0.9, 0.2, -0.4, 1, 0.5, -0.8, 0.1, 0.6, -0.2, 0.4, 0.8, -0.5, 0.7, 0, -0.3, 0.9, 0.2, -0.6, 0.5, 0.1, -0.9, 0.3, 0.6, 0];
    const il = (s: number) => nodes[Math.round(s)]!;
    const { smp, values } = deck(3.6, 25, il);
    const c = LIVE_LOAD.cirsoc801;
    const at = (x: number) => { const i = Math.floor(x), u = x - i; return x < 0 || x > 25 ? 0 : i >= 25 ? il(25) : il(i) * (1 - u) + il(i + 1) * u; };
    let tMax = 0, tMin = 0;
    const gaps = [4.3, 5.5, 7, 9];
    for (const axles of [...gaps.map((g) => truckWithGap(c, g)), c.tandem]) {
      const len = axles[axles.length - 1]!.offset;
      for (const dir of [1, -1]) for (let k = -Math.round(len * 10); k <= 250 + Math.round(len * 10); k++) {
        const x0 = k / 10;
        const v = axles.reduce((n, a) => n + a.weight * at(dir > 0 ? x0 - a.offset : x0 + a.offset), 0);
        tMax = Math.max(tMax, v); tMin = Math.min(tMin, v);
      }
    }
    let lp = 0, ln = 0;
    for (let k = 0; k <= 250; k++) { const v = at(k / 10) * c.lane * 0.1 * (k === 0 || k === 250 ? 0.5 : 1); if (v > 0) lp += v; else ln += v; }
    const e = liveEnvelope(values, smp, { hog: null }, { code: c, adtt: 5000, pedestrian: 0, lanes: 1, laneWidth: 3.6 });
    expect(e.max).toBeCloseTo(1.2 * (1.33 * tMax + lp), 6);
    expect(e.min).toBeCloseTo(1.2 * (1.33 * tMin + ln), 6);
  });

  it('tries two trucks 15 m apart at 90 % on the side that is negative bending, and only there', () => {
    const { smp, values } = deck(3.6, 100, () => -1);
    const single = liveEnvelope(values, smp, { hog: null }, aashto(1, 3.6));
    const hog = liveEnvelope(values, smp, { hog: 'min' }, aashto(1, 3.6));
    expect(single.min).toBeCloseTo(1.2 * (1.33 * -325 - 930), 6);
    expect(hog.min).toBeCloseTo(1.2 * 0.9 * (1.33 * -650 - 930), 6);
  });

  it('tries the two trucks on both sides of an interior pier\'s reaction effects', () => {
    const down = deck(3.6, 100, () => -1), up = deck(3.6, 100, () => 1);
    expect(liveEnvelope(down.values, down.smp, { hog: 'both' }, aashto(1, 3.6)).min).toBeCloseTo(liveEnvelope(down.values, down.smp, { hog: 'min' }, aashto(1, 3.6)).min, 9);
    expect(liveEnvelope(up.values, up.smp, { hog: 'both' }, aashto(1, 3.6)).max).toBeCloseTo(1.2 * 0.9 * (1.33 * 650 + 930), 6);
  });

  it('reduces the effect for light truck traffic and adds pedestrians on the sidewalks', () => {
    const { smp, values } = deck(10.1, 20, (s) => (s <= 10 ? s / 2 : (20 - s) / 2));
    const full = liveEnvelope(values, smp, { hog: null }, aashto(2, 3.6));
    expect(liveEnvelope(values, smp, { hog: null }, { ...aashto(2, 3.6), adtt: 500 }).max).toBeCloseTo(0.95 * full.max, 6);
    expect(liveEnvelope(values, smp, { hog: null }, { ...aashto(2, 3.6), adtt: 50 }).max).toBeCloseTo(0.9 * full.max, 6);
    const s = Array.from({ length: 21 }, (_, i) => i);
    const grid: DeckGrid = { columns: [{ t: 6, s, node: s.map((i) => i + 1) }, { t: -6, s, node: s.map((i) => 100 + i) }], roadLeft: 4.5, roadRight: -4.5, sidewalks: [[4.5, 6], [-6, -4.5]] };
    const ids = [...grid.columns[0]!.node, ...grid.columns[1]!.node];
    const v = Float64Array.from(ids.map((id) => { const x = id >= 100 ? id - 100 : id - 1; return x <= 10 ? x / 2 : (20 - x) / 2; }));
    const w = sampleDeck(grid, new Map(ids.map((id, k) => [id, k])), 0.1);
    const walk = liveEnvelope(v, w, { hog: null }, { ...aashto(2, 3.6), pedestrian: 3.6 }).max - liveEnvelope(v, w, { hog: null }, aashto(2, 3.6)).max;
    expect(walk).toBeCloseTo(3.6 * 3 * 50, 6);
  });

  it('keeps striped lanes where they are, moves the loaded width only inside each, and loads the lanes that add', () => {
    const il = (x: number) => (x <= 10 ? x / 2 : (20 - x) / 2);
    const { smp, values } = deck(10.1, 20, il);
    const perLane = 1.33 * (145 * 5 + 145 * 2.85 + 35 * 2.85) + (9.3 * 20 * 20) / 8;
    expect(liveEnvelope(values, smp, { hog: null }, { ...aashto(2, 3.6), fixed: [[-5.05, -1.45], [-1.45, 2.15]] }).max).toBeCloseTo(2 * perLane, 6);
    expect(liveEnvelope(values, smp, { hog: null }, { ...aashto(1, 3.6), fixed: [[-5.05, -1.45]] }).max).toBeCloseTo(1.2 * perLane, 6);
    const s = Array.from({ length: 21 }, (_, i) => i);
    const grid: DeckGrid = { columns: [{ t: 5.05, s, node: s.map((i) => i + 1) }, { t: -5.05, s, node: s.map((i) => 100 + i) }], roadLeft: 5.05, roadRight: -5.05, sidewalks: [] };
    const ids = [...grid.columns[0]!.node, ...grid.columns[1]!.node];
    const v = Float64Array.from(ids.map((id) => (id >= 100 ? 0 : il(id - 1))));
    const w = sampleDeck(grid, new Map(ids.map((id, k) => [id, k])), 0.1);
    const floating = liveEnvelope(v, w, { hog: null }, aashto(1, 3.6)).max;
    const farRight = liveEnvelope(v, w, { hog: null }, { ...aashto(1, 3.6), fixed: [[-5.05, -1.45]] }).max;
    const farLeft = liveEnvelope(v, w, { hog: null }, { ...aashto(1, 3.6), fixed: [[1.45, 5.05]] }).max;
    expect(farRight).toBeGreaterThan(0);
    expect(farRight).toBeLessThan(0.5 * floating);
    expect(farLeft).toBeCloseTo(floating, 6);
  });

  it('loads a striped lane narrower than the loaded width plus the grid, at the roadway edge too', () => {
    const il = (x: number) => (x <= 10 ? x / 2 : (20 - x) / 2);
    const { smp, values } = deck(6.1, 20, il);
    const perLane = 1.33 * (145 * 5 + 145 * 2.85 + 35 * 2.85) + (9.3 * 20 * 20) / 8;
    expect(liveEnvelope(values, smp, { hog: null }, { ...aashto(2, 3.05), fixed: [[-3.05, 0], [0, 3.05]] }).max).toBeCloseTo(2 * perLane, 6);
  });
});
