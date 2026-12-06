/**
 * The typologies laid out for the engine and analysed by it: the layout places the parts so the
 * engine joins them as the typology means, and the analysis carries the forces as statics says.
 */
import { describe, expect, it } from 'vitest';
import { analyzeJointFe, jointFeAvailable, previewJointFe } from '../kernel';
import { jointFeLayout, type FeJointMember, type FeJointSpec } from '../layout';
import type { Axes, FeJointInput } from '../types';
import { defaultParams } from '../../typology';

const HEB200 = { shape: 'i', h: 0.2, b: 0.2, tf: 0.015, tw: 0.009 } as const;
const IPE300 = { shape: 'i', h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 } as const;
const COLUMN_AXES: Axes = [[0, 0, 1], [0, -1, 0], [1, 0, 0]];
const BEAM_AXES: Axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

const member = (id: number, kind: FeJointMember['kind'], section: FeJointMember['section'], axes: Axes, end: 'start' | 'end'): FeJointMember => ({ id, kind, section, fy: 240, fu: 370, axes, end });

function frame(typology: FeJointSpec['typology'], beamForces: [number, number, number, number, number, number], extra: Partial<FeJointSpec['params']> = {}): FeJointSpec {
  return {
    origin: [0, 0, 3],
    members: [member(1, 'column', HEB200, COLUMN_AXES, 'end'), member(2, 'column', HEB200, COLUMN_AXES, 'start'), member(3, 'beam', IPE300, BEAM_AXES, 'start')],
    typology, params: { ...defaultParams(typology), ...extra }, mainId: 3,
    cases: [{ id: 'c1', forces: new Map([[3, beamForces]]) }],
  };
}

const inputOf = (spec: FeJointSpec): FeJointInput => {
  const layout = jointFeLayout(spec);
  if (!('input' in layout)) throw new Error(layout.unsupportedKey);
  return layout.input;
};

describe('a joint laid out for the finite element analysis', () => {
  it('has the engine to ask', () => {
    expect(jointFeAvailable()).toBe(true);
  });

  it('places an end plate against the column flange, bolted through it and welded to the beam', () => {
    const g = previewJointFe(inputOf(frame('endPlate', [0, 0, 0, 0, 0, 0], { boltD: 20, plateT: 20, rows: 2 })));
    expect(g.welds.map((w) => w.id).sort()).toEqual(['m3/bottomFlange>endPlate', 'm3/topFlange>endPlate', 'm3/web>endPlate']);
    expect(g.bolts).toHaveLength(8);
    for (const b of g.bolts) {
      expect(b.plates).toHaveLength(2);
      expect(b.plates[1]).toBe('endPlate');
      expect(b.plates[0]).toMatch(/^m[12]\/topFlange$/);
    }
    expect(g.ends.filter((e) => e.supported).map((e) => e.member)).toEqual(['m1']);
  });

  it('adds the column stiffeners at the beam flanges, welded to web and flanges', () => {
    const g = previewJointFe(inputOf(frame('endPlate', [0, 0, 0, 0, 0, 0], { boltD: 20, plateT: 20, rows: 2, stiffeners: true })));
    const stiffeners = g.plates.filter((p) => p.id.startsWith('stiffener'));
    expect(stiffeners).toHaveLength(4);
    for (const s of stiffeners) {
      const to = g.welds.filter((w) => w.plate === s.id).map((w) => w.to.split('/')[1]).sort();
      expect(to).toEqual(['bottomFlange', 'topFlange', 'web']);
    }
  });

  it('carries the moment of the beam through an end plate by the bolts at the tension flange', () => {
    const moment = 50;
    const r = analyzeJointFe(inputOf(frame('endPlate', [0, 0, 20, 0, moment, 0], { boltD: 20, plateT: 20, rows: 2 })));
    const c = r.cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    const tension = c.analysis.bolts.map((b) => ({ id: b.id, t: b.tension }));
    const top = tension.filter((b) => /^b[01]/.test(b.id)).reduce((s, b) => s + b.t, 0);
    const bottom = tension.filter((b) => /^b[23]/.test(b.id)).reduce((s, b) => s + b.t, 0);
    const flange = moment / (IPE300.h - IPE300.tf);
    expect(Math.max(top, bottom)).toBeGreaterThan(0.85 * flange);
    expect(Math.max(top, bottom)).toBeLessThan(1.7 * flange);
    expect(Math.min(top, bottom)).toBeLessThan(0.2 * Math.max(top, bottom));
    expect(c.checks.some((k) => k.kind === 'boltTensionWithShear')).toBe(true);
    expect(c.checks.every((k) => Number.isFinite(k.ratio))).toBe(true);
  }, 120_000);

  it('hangs a beam from a shear tab welded to the column and bolted to its web', () => {
    const input = inputOf(frame('shearTab', [0, 0, 30, 0, 0, 0], { rows: 3, plateT: 10 }));
    const g = previewJointFe(input);
    expect(g.welds.map((w) => w.id)).toEqual([expect.stringMatching(/^tab>m[12]\/topFlange$/)].concat(g.welds.length > 1 ? [expect.stringMatching(/^tab>m[12]\/topFlange$/)] : []));
    expect(g.bolts.map((b) => b.plates.slice().sort())).toEqual(Array(3).fill(['m3/web', 'tab']));
    const c = analyzeJointFe(input).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    const shear = [0, 1, 2].map((a) => c.analysis.bolts.reduce((s, b) => s + b.shearForce[a]!, 0));
    expect(Math.abs(Math.abs(shear[2]!) - 30)).toBeLessThan(0.5);
    expect(Math.abs(shear[0]!)).toBeLessThan(0.5);
  }, 120_000);

  it('stands a column on its base plate, the concrete under it and the anchors through it', () => {
    const spec: FeJointSpec = {
      origin: [0, 0, 0], members: [member(1, 'column', HEB200, COLUMN_AXES, 'start')], typology: 'baseFixed', params: { ...defaultParams('baseFixed'), plateT: 25 }, mainId: 1,
      cases: [{ id: 'c1', forces: new Map([[1, [-300, 0, 0, 0, 0, 0]]]) }], concreteFc: 25,
    };
    const input = inputOf(spec);
    expect(input.bearing).toBeNull();
    const g = previewJointFe(input);
    expect(g.bolts).toHaveLength(4);
    expect(g.bolts.every((b) => b.anchored && b.plates.length === 1 && b.plates[0] === 'basePlate')).toBe(true);
    expect(g.welds.map((w) => w.to)).toEqual(['basePlate', 'basePlate', 'basePlate']);
    const c = analyzeJointFe(input).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    expect(Math.abs(c.analysis.foundations[0]!.force - 300)).toBeLessThan(1);
    expect(Math.max(...c.analysis.bolts.map((b) => b.tension))).toBeLessThan(5);
  }, 120_000);

  it('says so when it cannot lay a joint out', () => {
    expect(jointFeLayout({ ...frame('endPlate', [0, 0, 0, 0, 0, 0]), members: [member(3, 'beam', IPE300, BEAM_AXES, 'start')] })).toEqual({ unsupportedKey: 'jointFe.unsupported.support' });
    expect(jointFeLayout(frame('gusset', [0, 0, 0, 0, 0, 0]))).toEqual({ unsupportedKey: 'jointFe.unsupported.typology' });
    expect(jointFeLayout({ ...frame('endPlate', [0, 0, 0, 0, 0, 0]), members: [member(3, 'beam', null, BEAM_AXES, 'start')] })).toEqual({ unsupportedKey: 'jointFe.unsupported.section' });
  });
});
