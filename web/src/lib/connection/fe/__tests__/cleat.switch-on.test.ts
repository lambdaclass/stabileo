/**
 * Clip angles: a beam on the flange of a column and on the web of a girder by an angle each side
 * of its web, bolted, or welded, leg by leg; the shear passes through the bolts to the support.
 */
import { describe, expect, it } from 'vitest';
import { analyzeJointFe, previewJointFe } from '../kernel';
import { jointFeLayout, type FeJointMember } from '../layout';
import type { Axes, FeJointInput } from '../types';
import { defaultConnection, weldedLap, type Connection } from '../../../joint-study/connections';

const HEB200 = { shape: 'i', h: 0.2, b: 0.2, tf: 0.015, tw: 0.009 } as const;
const IPE400 = { shape: 'i', h: 0.4, b: 0.18, tf: 0.0135, tw: 0.0086 } as const;
const IPE240 = { shape: 'i', h: 0.24, b: 0.12, tf: 0.0098, tw: 0.0062 } as const;
const m = (id: number, kind: FeJointMember['kind'], section: FeJointMember['section'], axes: Axes, end: 'start' | 'end'): FeJointMember => ({ id, kind, section, fy: 240, fu: 370, axes, end });
const BEAM: Axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const onFlange = [m(1, 'column', HEB200, [[0, 0, 1], [0, -1, 0], [1, 0, 0]], 'end'), m(2, 'column', HEB200, [[0, 0, 1], [0, -1, 0], [1, 0, 0]], 'start'), m(3, 'beam', IPE240, BEAM, 'start')];
const girder = [m(1, 'beam', IPE400, [[0, 1, 0], [-1, 0, 0], [0, 0, 1]], 'end'), m(2, 'beam', IPE400, [[0, 1, 0], [-1, 0, 0], [0, 0, 1]], 'start'), m(3, 'beam', IPE240, BEAM, 'start')];
const inputOf = (members: FeJointMember[], c: Connection, shear: number): FeJointInput => {
  const layout = jointFeLayout({ origin: [0, 0, 3], members, connections: [c], cases: [{ id: 'c', forces: new Map([[3, [0, 0, shear, 0, 0, 0]]]) }] });
  if (!('input' in layout)) throw new Error(layout.unsupportedKey);
  return layout.input;
};

describe('clip angles', () => {
  it('stand an angle each side of the web, bolted through both and the web, and to the column flange', () => {
    const input = inputOf(onFlange, defaultConnection('cleat', 1, 3, 1), 40);
    const g = previewJointFe(input);
    expect(input.members.filter((x) => x.id.startsWith('cleat')).map((x) => x.id).sort()).toEqual(['cleat', 'cleatB']);
    const web = g.bolts.filter((b) => b.id.startsWith('w'));
    expect(web).toHaveLength(2);
    for (const b of web) expect(b.plates.slice().sort()).toEqual(['cleat/leg', 'cleatB/leg', 'm3/web']);
    const face = g.bolts.filter((b) => /^[st]/.test(b.id));
    expect(face).toHaveLength(4);
    for (const b of face) expect(b.plates.some((p) => /^m[12]\/topFlange$/.test(p)) && b.plates.some((p) => /^cleatB?\/foot$/.test(p))).toBe(true);
  });

  it('carry the beam\'s shear through the bolts, half in each shear plane, to the column', () => {
    const c = analyzeJointFe(inputOf(onFlange, defaultConnection('cleat', 1, 3, 1), 40)).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    expect(c.passes).toBe(true);
    const web = c.analysis.bolts.filter((b) => b.id.startsWith('w')).reduce((sum, b) => sum + Math.hypot(...b.shearForce), 0);
    expect(web).toBeGreaterThan(0.45 * 40);
    expect(web).toBeLessThan(0.6 * 40);
    expect(Math.hypot(...c.unbalancedForce)).toBeCloseTo(40, 0);
  }, 180_000);

  it('take a beam onto the web of a girder', () => {
    const c = analyzeJointFe(inputOf(girder, defaultConnection('cleat', 1, 3, 1), 30)).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    expect(c.passes).toBe(true);
  }, 180_000);

  it('weld their legs to the web and to the face when asked, one by one', () => {
    const cleat = { ...defaultConnection('cleat', 1, 3, 1), memberJoin: weldedLap(5), supportJoin: weldedLap(6) } as Connection;
    const input = inputOf(onFlange, cleat, 30);
    expect(input.bolts).toEqual([]);
    const g = previewJointFe(input);
    expect(g.welds.some((w) => w.plate.startsWith('cleat') && w.plate.endsWith('/leg') && w.to === 'm3/web')).toBe(true);
    expect(g.welds.some((w) => w.plate.endsWith('/foot') && /^m[12]\/topFlange$/.test(w.to))).toBe(true);
    const c = analyzeJointFe(input).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
  }, 180_000);

  it('say so when the angles are wider than the room between the flanges of a column web', () => {
    const onWeb = [m(1, 'column', HEB200, [[0, 0, 1], [1, 0, 0], [0, 1, 0]], 'end'), m(2, 'column', HEB200, [[0, 0, 1], [1, 0, 0], [0, 1, 0]], 'start'), m(3, 'beam', IPE240, BEAM, 'start')];
    const wide = { ...defaultConnection('cleat', 1, 3, 1), angle: 'L 100x100x10' } as Connection;
    expect(jointFeLayout({ origin: [0, 0, 3], members: onWeb, connections: [wide], cases: [] })).toMatchObject({ unsupportedKey: 'jointFe.unsupported.webClearance' });
  });
});
