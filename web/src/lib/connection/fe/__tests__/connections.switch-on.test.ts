/**
 * A joint stated connection by connection and laid out for the engine: several members held at
 * one node, each seam bolted or welded as its connection says, the flanges and the web of a member
 * welded apart, plates lapped and welded round, and members no connection holds left out.
 */
import { describe, expect, it } from 'vitest';
import { analyzeJointFe, previewJointFe } from '../kernel';
import { jointFeLayout, type FeJointMember, type FeJointSpec } from '../layout';
import type { Axes, FeJointInput } from '../types';
import { bolts, defaultConnection, fillet, weldedLap, type Connection } from '../../../joint-study/connections';

const HEB200 = { shape: 'i', h: 0.2, b: 0.2, tf: 0.015, tw: 0.009 } as const;
const IPE300 = { shape: 'i', h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 } as const;
const COLUMN_AXES: Axes = [[0, 0, 1], [0, -1, 0], [1, 0, 0]];
const BEAM_AXES: Axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const LEFT_AXES: Axes = [[-1, 0, 0], [0, -1, 0], [0, 0, 1]];

const member = (id: number, kind: FeJointMember['kind'], section: FeJointMember['section'], axes: Axes, end: 'start' | 'end'): FeJointMember => ({ id, kind, section, fy: 240, fu: 370, axes, end });
const column = [member(1, 'column', HEB200, COLUMN_AXES, 'end'), member(2, 'column', HEB200, COLUMN_AXES, 'start')];

function spec(members: FeJointMember[], connections: Connection[], forces: [number, [number, number, number, number, number, number]][] = []): FeJointSpec {
  return { origin: [0, 0, 3], members, connections, cases: [{ id: 'c1', forces: new Map(forces) }] };
}
const inputOf = (s: FeJointSpec): FeJointInput => {
  const layout = jointFeLayout(s);
  if (!('input' in layout)) throw new Error(layout.unsupportedKey);
  return layout.input;
};

describe('a joint stated connection by connection', () => {
  it('holds two beams on the two flanges of a column, each by its own end plate', () => {
    const input = inputOf(spec([...column, member(3, 'beam', IPE300, BEAM_AXES, 'start'), member(4, 'beam', IPE300, LEFT_AXES, 'start')], [
      defaultConnection('endPlate', 1, 3, 1), defaultConnection('endPlate', 2, 4, 1),
    ]));
    const g = previewJointFe(input);
    expect(g.plates.filter((p) => p.part === p.id).map((p) => p.id).sort()).toEqual(['endPlate~3', 'endPlate~4']);
    expect(g.bolts).toHaveLength(16);
    expect(g.bolts.filter((b) => b.id.endsWith('~3')).every((b) => b.plates.some((p) => /^m[12]\/topFlange$/.test(p)))).toBe(true);
    expect(g.bolts.filter((b) => b.id.endsWith('~4')).every((b) => b.plates.some((p) => /^m[12]\/bottomFlange$/.test(p)))).toBe(true);
    expect(input.bearing).toBe('m1');
  });

  it('carries two beams that balance each other through the column flanges without moving the column', () => {
    const moment = 30;
    const c = analyzeJointFe(inputOf(spec([...column, member(3, 'beam', IPE300, BEAM_AXES, 'start'), member(4, 'beam', IPE300, LEFT_AXES, 'start')], [
      defaultConnection('endPlate', 1, 3, 1), defaultConnection('endPlate', 2, 4, 1),
    ], [[3, [0, 0, 0, 0, moment, 0]], [4, [0, 0, 0, 0, moment, 0]]]))).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    expect(Math.hypot(...c.unbalancedMoment)).toBeLessThan(0.05 * moment);
    const pulled = (suffix: string) => Math.max(...[0, 1].map((r) => c.analysis.bolts.filter((b) => b.id.endsWith(suffix) && (b.id.startsWith(`b${r}`) || b.id.startsWith(`b${3 - r}`))).reduce((s, b) => s + b.tension, 0)));
    expect(pulled('~3')).toBeGreaterThan(0.5 * moment / IPE300.h);
    expect(pulled('~4')).toBeGreaterThan(0.5 * moment / IPE300.h);
  }, 180_000);

  it('welds the flanges and the web of a beam to its end plate each as stated', () => {
    const c = { ...defaultConnection('endPlate', 1, 3, 1), flangeWeld: { type: 'butt', leg: 8, sides: 'both' }, webWeld: fillet(5) } as Connection;
    const g = previewJointFe(inputOf(spec([...column, member(3, 'beam', IPE300, BEAM_AXES, 'start')], [c])));
    expect(g.welds.map((w) => w.id)).toEqual(['m3/web>endPlate']);
    expect(g.welds[0]!.throat).toBeCloseTo(5e-3 * Math.SQRT1_2, 12);
  });

  it('welds an end plate to the column flange round its edges instead of bolting it, and carries the moment', () => {
    const c = { ...defaultConnection('endPlate', 1, 3, 1), join: weldedLap(8) } as Connection;
    const input = inputOf(spec([member(1, 'column', HEB200, COLUMN_AXES, 'end'), member(3, 'beam', IPE300, BEAM_AXES, 'start')], [c], [[3, [0, 0, 20, 0, 40, 0]]]));
    expect(input.bolts).toEqual([]);
    const g = previewJointFe(input);
    const laps = g.welds.filter((w) => w.plate === 'endPlate' && w.to === 'm1/topFlange');
    expect(laps).toHaveLength(4);
    const r = analyzeJointFe(input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    expect(r.passes).toBe(true);
    const carried = laps.reduce((sum, w) => sum + Math.hypot(...r.analysis.welds.find((x) => x.id === w.id)!.force), 0);
    expect(carried).toBeGreaterThan(20);
  }, 180_000);

  it('reaches past both flanges, one of them or neither, with a row of bolts outside each flange it passes', () => {
    const members = [...column, member(3, 'beam', IPE300, BEAM_AXES, 'start')];
    const plateOf = (extension: 'both' | 'top' | 'bottom' | 'none') => {
      const input = inputOf(spec(members, [{ ...defaultConnection('endPlate', 1, 3, 1), extension } as Connection]));
      const plate = input.plates!.find((p) => p.id === 'endPlate')!;
      const zs = plate.outline.map(([, v]) => plate.origin[2] + v * plate.v[2]);
      const rows = new Set(input.bolts!.map((b) => Math.round((b.position[2] - 3) * 1000)));
      return { low: Math.min(...zs) - 3, high: Math.max(...zs) - 3, outside: [...rows].filter((z) => Math.abs(z) > 150).sort((a, b) => a - b) };
    };
    const both = plateOf('both'), flush = plateOf('none'), top = plateOf('top'), bottom = plateOf('bottom');
    expect(both.outside).toHaveLength(2);
    expect(flush.outside).toEqual([]);
    expect(flush.high).toBeCloseTo(0.16, 6);
    expect(flush.low).toBeCloseTo(-0.16, 6);
    expect(top.outside).toHaveLength(1);
    expect(top.outside[0]).toBeGreaterThan(0);
    expect(top.low).toBeCloseTo(-0.16, 6);
    expect(bottom.outside[0]).toBeLessThan(0);
    expect(bottom.high).toBeCloseTo(0.16, 6);
  });

  it('carries a haunch welded under the bottom flange and to the plate, which reaches down past it', () => {
    const c = { ...defaultConnection('endPlate', 1, 3, 1), extension: 'top', haunch: { depth: 150, length: 400 } } as Connection;
    const input = inputOf(spec([...column, member(3, 'beam', IPE300, BEAM_AXES, 'start')], [c], [[3, [0, 0, 60, 0, 90, 0]]]));
    const plate = input.plates!.find((p) => p.id === 'endPlate')!;
    expect(Math.min(...plate.outline.map(([, v]) => plate.origin[2] + v * plate.v[2])) - 3).toBeLessThan(-0.3);
    const g = previewJointFe(input);
    const welded = (a: string, b: string) => g.welds.some((w) => (w.plate === a && w.to.startsWith(b)) || (w.to === a && w.plate.startsWith(b)));
    expect(welded('haunchWeb', 'm3/bottomFlange')).toBe(true);
    expect(welded('haunchWeb', 'endPlate')).toBe(true);
    expect(welded('haunchFlange', 'haunchWeb') || welded('haunchWeb', 'haunchFlange')).toBe(true);
    const r = analyzeJointFe(input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    const lower = r.analysis.bolts.filter((b) => b.id.startsWith('b')).length;
    expect(lower).toBeGreaterThan(4);
  }, 180_000);

  it('welds a beam straight to the column flange, its web by a fillet and its flanges in full', () => {
    const input = inputOf(spec([...column, member(3, 'beam', IPE300, BEAM_AXES, 'start')], [defaultConnection('welded', 1, 3, 1)], [[3, [0, 0, 20, 0, 40, 0]]]));
    expect(input.plates).toEqual([]);
    expect(input.bolts).toEqual([]);
    expect(input.members.find((m) => m.id === 'm3')!.offset).toBeCloseTo(HEB200.h / 2, 12);
    const g = previewJointFe(input);
    expect(g.welds.map((w) => w.id)).toEqual([expect.stringMatching(/^m3\/web>m[12]\/topFlange$/)].concat(g.welds.length > 1 ? [expect.stringMatching(/^m3\/web>m[12]\/topFlange$/)] : []));
    const c = analyzeJointFe(input).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    expect(Math.hypot(...c.unbalancedForce)).toBeCloseTo(20, 0);
    expect(Math.hypot(...c.unbalancedMoment)).toBeGreaterThan(40);
  }, 180_000);

  it('welds a fin plate to the beam web round its edges when it is not bolted', () => {
    const c = { ...defaultConnection('finPlate', 1, 3, 1), join: weldedLap(5) } as Connection;
    const input = inputOf(spec([...column, member(3, 'beam', IPE300, BEAM_AXES, 'start')], [c], [[3, [0, 0, 30, 0, 0, 0]]]));
    expect(input.bolts).toEqual([]);
    const g = previewJointFe(input);
    const laps = g.welds.filter((w) => (w.plate === 'tab' && w.to === 'm3/web') || (w.plate === 'm3/web' && w.to === 'tab'));
    expect(laps.length).toBeGreaterThanOrEqual(2);
    expect(g.welds.some((w) => w.plate === 'tab' && /^m[12]\/topFlange$/.test(w.to))).toBe(true);
    const r = analyzeJointFe(input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    const vertical = laps.reduce((s, w) => s + Math.abs(r.analysis.welds.find((x) => x.id === w.id)!.force.reduce((a, f) => a + f * f, 0) ** 0.5), 0);
    expect(vertical).toBeGreaterThan(0.9 * 30);
  }, 180_000);

  it('welds the cover plates of a splice to the flanges, narrower than them, and bolts its web', () => {
    const c = { ...defaultConnection('splice', 1, 1, 2), flanges: weldedLap(6), web: bolts(20, 2) } as Connection;
    const s: FeJointSpec = { origin: [3, 0, 3], members: [member(1, 'beam', IPE300, BEAM_AXES, 'start'), member(2, 'beam', IPE300, BEAM_AXES, 'end')], connections: [c], cases: [{ id: 'c1', forces: new Map([[1, [0, 0, 10, 0, 30, 0]], [2, [0, 0, 10, 0, 30, 0]]]) }] };
    const input = inputOf(s);
    const top = input.plates!.find((p) => p.id === 'coverTop')!;
    expect(Math.max(...top.outline.map((o) => o[1]))).toBeLessThan(IPE300.b - 0.02);
    const g = previewJointFe(input);
    expect(g.bolts.every((b) => b.id.startsWith('w'))).toBe(true);
    expect(g.welds.filter((w) => w.plate.startsWith('cover')).map((w) => w.to).sort()).toEqual(expect.arrayContaining(['m1/bottomFlange', 'm1/topFlange', 'm2/bottomFlange', 'm2/topFlange']));
    const r = analyzeJointFe(input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    expect(Math.hypot(...r.unbalancedMoment)).toBeLessThan(0.05 * 30);
  }, 180_000);

  it('welds an angle brace to its gusset along the edges of its leg', () => {
    const r = Math.SQRT1_2;
    const brace = { ...member(4, 'brace', { shape: 'angle', h: 0.1, b: 0.1, t: 0.01 }, [[r, 0, r], [0, 1, 0], [-r, 0, r]], 'start'), pinned: true };
    const c = { ...defaultConnection('gusset', 1, 4, 2), join: weldedLap(6) } as Connection;
    const input = inputOf(spec([...column, member(3, 'beam', IPE300, BEAM_AXES, 'start'), brace], [defaultConnection('endPlate', 2, 3, 1), c], [[4, [40, 0, 0, 0, 0, 0]]]));
    const g = previewJointFe(input);
    const laps = g.welds.filter((w) => w.plate === 'm4/leg' && w.to.startsWith('gusset'));
    expect(laps.length).toBeGreaterThanOrEqual(2);
    expect(g.bolts.filter((b) => b.plates.some((p) => p.startsWith('gusset')))).toEqual([]);
  });

  it('leaves out a member no connection holds and that carries nothing, and names it', () => {
    const layout = jointFeLayout(spec([...column, member(3, 'beam', IPE300, BEAM_AXES, 'start'), member(4, 'beam', IPE300, LEFT_AXES, 'start')], [defaultConnection('endPlate', 1, 3, 1)]));
    if (!('input' in layout)) throw new Error(layout.unsupportedKey);
    expect(layout.left).toEqual([4]);
    expect(layout.input.members.map((m) => m.id)).not.toContain('m4');
  });

  it('refuses a member held twice, and names the member a connection cannot be laid out for', () => {
    const members = [...column, member(3, 'beam', IPE300, BEAM_AXES, 'start')];
    expect(jointFeLayout(spec(members, [defaultConnection('endPlate', 1, 3, 1), defaultConnection('finPlate', 2, 3, 1)]))).toEqual({ unsupportedKey: 'jointFe.unsupported.twice', member: 3 });
    const tooShort = { ...defaultConnection('endPlate', 1, 3, 1), height: 200 } as Connection;
    expect(jointFeLayout(spec(members, [tooShort]))).toEqual({ unsupportedKey: 'jointFe.unsupported.plateSize', member: 3 });
    expect(jointFeLayout(spec(members, []))).toEqual({ unsupportedKey: 'jointFe.unsupported.noConnection' });
  });

  it('takes a plate size, a gauge and a plate steel as stated', () => {
    const c = { ...defaultConnection('endPlate', 1, 3, 1), width: 200, height: 420, gauge: 110 } as Connection;
    const input = inputOf({ ...spec([...column, member(3, 'beam', IPE300, BEAM_AXES, 'start')], [c]), plate: { fy: 355, fu: 490 } });
    const plate = input.plates!.find((p) => p.id === 'endPlate')!;
    expect(Math.max(...plate.outline.map((o) => o[0]))).toBeCloseTo(0.2, 9);
    expect(Math.max(...plate.outline.map((o) => o[1]))).toBeCloseTo(0.42, 9);
    const ys = [...new Set(input.bolts!.map((b) => Math.round(b.position[1] * 1e6) / 1e6))].sort((a, b) => a - b);
    expect(ys[1]! - ys[0]!).toBeCloseTo(0.11, 9);
    expect(input.steels.find((s) => s.id === plate.steel)!.yieldStress).toBe(355e3);
  });
});

describe('a base plate with ribs', () => {
  const column = [member(1, 'column', HEB200, [[0, 0, 1], [0, -1, 0], [1, 0, 0]], 'start')];
  const base = (ribs: { layout: 'web' | 'cross'; t: number; height: number }, extra: Partial<Connection> = {}) =>
    ({ ...defaultConnection('basePlate', 1, 1, null), length: 400, width: 400, ribs, pedestal: { margin: 400, depth: 900, cracked: true, shear: 'friction' }, ...extra }) as Connection;
  const layoutOf = (c: Connection) => jointFeLayout({ origin: [0, 0, 0], members: column, connections: [c], cases: [{ id: 'c', forces: new Map([[1, [-200, 0, 30, 0, 60, 0]]]) }] });

  it('stands ribs beyond the flanges in the web plane, or also beyond the flange tips, welded to the plate and the column', () => {
    for (const [layout, count] of [['web', 2], ['cross', 6]] as const) {
      const layout_ = layoutOf(base({ layout, t: 10, height: 150 }));
      if (!('input' in layout_)) throw new Error(layout_.unsupportedKey);
      const ribs = layout_.input.plates!.filter((p) => p.id.startsWith('rib'));
      expect(ribs).toHaveLength(count);
      const g = previewJointFe(layout_.input);
      for (const r of ribs) {
        const joined = [...g.welds.filter((w) => w.plate === r.id || w.to === r.id).map((w) => (w.plate === r.id ? w.to : w.plate)), ...(g.joined ?? []).filter(([a, b]) => a === r.id || b === r.id).map(([a, b]) => (a === r.id ? b : a))];
        expect(joined.some((p) => p === 'basePlate'), r.id).toBe(true);
        expect(joined.some((p) => p.startsWith('m1/')), r.id).toBe(true);
      }
    }
  });

  it('carries the column\'s moment with the ribs and says so when a rib runs into an anchor', () => {
    const layout = layoutOf(base({ layout: 'web', t: 10, height: 150 }));
    if (!('input' in layout)) throw new Error(layout.unsupportedKey);
    const r = analyzeJointFe(layout.input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    expect(r.passes).toBe(true);
    expect(layoutOf(base({ layout: 'web', t: 10, height: 150 }, { anchors: 8 } as Partial<Connection>))).toMatchObject({ unsupportedKey: 'jointFe.unsupported.ribAnchor' });
  }, 180_000);
});

describe('a base plate on a block of concrete', () => {
  const column = [member(1, 'column', HEB200, [[0, 0, 1], [0, -1, 0], [1, 0, 0]], 'start')];
  const base = (block: { margin: number; depth: number } | null) => ({ ...defaultConnection('basePlate', 1, 1, null), length: 400, width: 360, block }) as Connection;
  const layoutOf = (c: Connection) => jointFeLayout({ origin: [0, 0, 0], members: column, connections: [c], cases: [{ id: 'c', forces: new Map([[1, [-300, 0, 20, 0, 20, 0]]]) }] });

  it('states the block from how far it reaches beyond the plate and how deep it is, with the design strengths of the concrete', () => {
    const layout = layoutOf(base({ margin: 150, depth: 600 }));
    if (!('input' in layout)) throw new Error(layout.unsupportedKey);
    const block = layout.input.foundation!.block!;
    expect([block.length, block.width, block.depth].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0.7, 0.66, 0.6]);
    expect(block.compressiveStrength).toBeCloseTo(0.65 * 0.85 * 25e3, 6);
    expect(block.tensileStrength).toBeCloseTo(0.65 * 0.33 * 5e3, 6);
    expect(block.e).toBeCloseTo(4700 * 5e3, 3);
    const plain = layoutOf(base(null));
    if (!('input' in plain)) throw new Error(plain.unsupportedKey);
    expect(plain.input.foundation!.block).toBeUndefined();
  });

  it('passes the column into the concrete, which it reports and checks, and refuses a block no deeper than the anchors', () => {
    const layout = layoutOf(base({ margin: 150, depth: 600 }));
    if (!('input' in layout)) throw new Error(layout.unsupportedKey);
    expect(previewJointFe(layout.input).block?.size.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0.7, 0.66, 0.6]);
    const r = analyzeJointFe(layout.input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    expect(r.analysis.foundations[0]!.force).toBeGreaterThan(290);
    expect(r.analysis.block!.section.length).toBeGreaterThan(0);
    expect(r.checks.find((c) => c.kind === 'concreteCrushing')?.part).toBe('concrete');
    expect(r.passes).toBe(true);
    expect(layoutOf(base({ margin: 150, depth: 300 }))).toMatchObject({ unsupportedKey: 'jointFe.unsupported.block' });
  }, 180_000);
});
