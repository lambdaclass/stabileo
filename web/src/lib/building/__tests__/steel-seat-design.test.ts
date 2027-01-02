import { describe, expect, it } from 'vitest';
import { designSeat, flatBending, holds, seatLoads, sizeSeat, thinSheetBearing, type SeatInput, type SeatLoad } from '../steel/seat-design';

const load = (l: Partial<SeatLoad>): SeatLoad => ({ up: 0, slope: 0, along: 0, turn: 0, twist: 0, ...l });
/** A 2 mm web on a 6 mm cleat 120 wide, two M12 at 80 mm, 100 mm over the weld; a host flange of 10 mm. */
const base: SeatInput = { web: { t: 2, Fy: 240, Fu: 370, end: null }, bolts: { d: 12, grade: 'A307', n: 2, pitch: 80 }, cleat: { b: 120, t: 6, reach: 100 }, leg: 4, host: { tf: 10, Fy: 240 }, loads: [] };
const at = (l: Partial<SeatLoad>, o: Partial<SeatInput> = {}) => { const d = designSeat({ ...base, ...o, loads: [load(l)] }); return { ...d, of: (k: string) => d.checks.find((c) => c.labelKey === k) }; };

describe('a bolt on a thin web, CIRSOC 303', () => {
  it('is torn to the edge, bears with the hole stretched, or with it held', () => {
    // E.3.1: 0,65 · 2 · 20 · 370. E.3.3.1: d/t = 6, C = 3: 0,75 · 0,80 · 3 · 12 · 2 · 370. E.3.3.2: 0,75 · (1,58 · 0,2 + 1,33) · 1,2 · 0,2 · 370 / 10.
    expect(thinSheetBearing({ d: 12, t: 2, Fu: 370, e: 20 })).toBeCloseTo(9.62, 6);
    expect(thinSheetBearing({ d: 12, t: 2, Fu: 370, e: 200 })).toBeCloseTo(10.9624, 4);
    // Ø24 on 1 mm, d/t = 24: C = 1,8 and the stretched hole governs, 1,08 against 1,116.
    expect(thinSheetBearing({ d: 24, t: 1, Fu: 370, e: 200 })).toBeCloseTo(9.5904, 6);
  });
});

describe('a cleat', () => {
  it('lifted: bolts in shear, the plate pulled, the flange under it bent', () => {
    const d = at({ up: 8 });
    expect(d.of('joint.typ.check.boltShear')!.demand).toBeCloseTo(4, 9);
    expect(d.of('joint.typ.check.boltShear')!.capacity).toBeCloseTo(0.75 * 0.14 * Math.PI * 36, 6);
    expect(d.of('bim.steel.check.webBearing')!.capacity).toBeCloseTo(10.9624, 4);
    expect(d.of('bim.steel.check.cleatBending')!.demand).toBeCloseTo(8 / (0.9 * 0.24 * 720), 9);
    expect(d.of('joint.typ.check.weld')!.demand).toBeCloseTo(8, 9);
    expect(d.of('bim.steel.check.hostFlange')!.capacity).toBeCloseTo(135, 6);
    expect(at({ up: 8 }, { host: { ...base.host, nearEnd: true } }).of('bim.steel.check.hostFlange')!.capacity).toBeCloseTo(67.5, 6);
    expect(d.unread).toEqual([]);
  });
  it('pressed: the same through the bolts, and the flange under it is not pulled', () => {
    const d = at({ up: -8 });
    expect(d.of('joint.typ.check.boltShear')!.demand).toBeCloseTo(4, 9);
    expect(d.of('bim.steel.check.hostFlange')).toBe(undefined);
  });
  it('pushed down the slope: bent about its thin way, its fillets in couple', () => {
    // 1,5 kN at 100 mm: 0,15 kN·m on 0,9 · 240 · 120 · 36 / 4 = 0,2333 kN·m. Fillets: 25 kN over 6 mm in couple, and the push across.
    const d = at({ slope: -1.5 });
    expect(d.of('bim.steel.check.cleatBending')!.demand).toBeCloseTo(0.15 / 0.23328, 6);
    expect(d.of('joint.typ.check.weld')!.demand).toBeCloseTo(2 * Math.hypot(25, 0.75), 6);
    expect([d.of('joint.typ.check.boltTensionShear'), d.unread]).toEqual([undefined, []]);
  });
  it('pulled from its face: the bolts in tension, and the web bent round each, half as strong by its end', () => {
    const d = at({ slope: 3 });
    expect(d.of('joint.typ.check.boltTensionShear')!.demand).toBeCloseTo(1.5, 9);
    expect(d.of('bim.steel.check.webPull')!.demand).toBeCloseTo(1.5, 9);
    expect(d.of('bim.steel.check.webPull')!.capacity).toBeCloseTo((0.9 * 2 * Math.PI * 0.24 * 4) / 4, 6);
    expect(at({ slope: 3 }, { web: { ...base.web, end: 40 } }).of('bim.steel.check.webPull')!.capacity).toBeCloseTo((0.9 * Math.PI * 0.24 * 4) / 4, 6);
    expect(d.unread).toEqual([]);
  });
  it('pulled along the bar: bent in its plane, and the two forces of a bolt as vectors', () => {
    const d = at({ up: 6, along: 8 });
    expect(d.of('joint.typ.check.boltShear')!.demand).toBeCloseTo(5, 9);
    // Lb·d/t² = 100 · 120 / 36 over 0,08E/Fy: the plate can go sideways, F.11.2.
    const My = (240 * 6 * 120 * 120) / 6e6;
    expect(flatBending({ d: 120, t: 6, L: 100, Fy: 240 })).toBeCloseTo((1.52 - (0.274 * (12000 / 36) * 240) / 200000) * My, 9);
    expect(flatBending({ d: 60, t: 12, L: 50, Fy: 240 })).toBeCloseTo((240 * 12 * 3600) / 4e6, 9);
  });
  it('turned: each bolt takes the couple over their distance', () => {
    expect(at({ turn: 0.4 }).of('joint.typ.check.boltShear')!.demand).toBeCloseTo(0.4 / 0.08, 9);
    expect(at({ twist: 0.04 }).of('joint.typ.check.boltTensionShear')!.demand).toBeCloseTo(0.04 / 0.08, 9);
  });
  it('by NBR 8800 says that the thin web is not read', () => {
    const d = at({ up: 8 }, { code: 'nbr8800' });
    expect([d.of('bim.steel.check.webBearing'), d.unread]).toEqual([undefined, ['thinSheet']]);
    expect(at({ up: 8 }, { code: 'nbr8800', web: { ...base.web, t: 6 } }).unread).toEqual([]);
  });
  it('takes the worst of each check over the combinations', () => {
    const d = designSeat({ ...base, loads: [load({ up: 8 }), load({ slope: -1.5 })] }), of = (k: string) => d.checks.find((c) => c.labelKey === k)!.demand;
    expect([of('joint.typ.check.boltShear'), of('bim.steel.check.cleatBending')].map((x) => +x.toFixed(4))).toEqual([4, 0.643]);
  });
});

describe('sizing', () => {
  const { bolts: _b, leg: _l, ...rest } = base;
  it('grows the part that fails and stops at the first that holds', () => {
    const light = sizeSeat({ ...rest, grade: 'A307', room: 140, loads: [load({ up: 3 })] });
    expect([light.input.bolts.d, light.input.cleat.t, holds(light.design)]).toEqual([12, 6, true]);
    const pushed = sizeSeat({ ...rest, grade: 'A307', room: 140, loads: [load({ slope: -4 })] });
    expect([pushed.input.bolts.d, holds(pushed.design)]).toEqual([12, true]);
    expect(pushed.input.cleat.t).toBeGreaterThan(6);
  });
  it('and says so when none does', () => { expect(holds(sizeSeat({ ...rest, grade: 'A307', room: 140, loads: [load({ up: 200 })] }).design)).toBe(false); });
});

describe('the loads of a seat', () => {
  const v = (x: number, y: number, z: number) => ({ x, y, z }), c = Math.cos(0.1), s = Math.sin(0.1);
  /** A purlin along Y on a rafter that rises along X at 0,1 rad; its cleat is on the lower side. */
  const axes = { up: [-s, 0, c] as [number, number, number], side: [-c, 0, -s] as [number, number, number], along: [0, 1, 0] as [number, number, number] };
  it('are the two spans together: its weight presses it on and pushes it against a cleat down the slope', () => {
    const half = { actions: [{ force: v(0, 0, 5), moment: v(0, 0, 0) }] }, r = seatLoads([half, half], axes)!;
    expect(r.loads[0]!.up).toBeCloseTo(-10 * c, 9);
    expect(r.loads[0]!.slope).toBeCloseTo(-10 * s, 9);
    expect(r.spin).toBe(0);
  });
  it('wind square to the roof only lifts it, and the moment that goes on from span to span stays in the bar', () => {
    const one = (k: number) => ({ actions: [{ force: v(4 * s, 0, -4 * c), moment: v(3 * k, 0, 0) }] }), r = seatLoads([one(1), one(-1)], axes)!;
    expect(r.loads[0]!.up).toBeCloseTo(8, 9);
    expect(r.loads[0]!.slope).toBeCloseTo(0, 9);
    expect(r.loads[0]!.turn).toBeCloseTo(0, 9);
  });
  it('are taken at the axis of the bar, not at the node it stands off', () => {
    const f = v(2, 0, 7), arm: [number, number, number] = [-0.25 * s, 0, 0.25 * c], m = v(0, arm[2] * f.x - arm[0] * f.z, 0);
    const r = seatLoads([{ actions: [{ force: f, moment: m }] }], { ...axes, arm })!;
    expect(r.loads[0]!.twist).toBeCloseTo(0, 9);
    expect(r.loads[0]!.turn).toBeCloseTo(0, 9);
  });
  it('are not known where a member was not read', () => { expect([seatLoads([], axes), seatLoads([{ actions: [{}] }], axes)]).toEqual([null, null]); });
  it('a moment about the line it stands on is left said', () => { expect(designSeat({ ...base, loads: [load({ up: 1 })], spin: 0.2 }).unread).toEqual(['spin']); });
});
