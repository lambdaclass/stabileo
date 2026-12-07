/**
 * The typologies of the normative design, read as connections, laid out for the engine and
 * analysed by it: the layout places the parts so the engine joins them as the typology means, and
 * the analysis carries the forces as statics says.
 */
import { describe, expect, it } from 'vitest';
import { analyzeJointFe, jointFeAvailable, previewJointFe } from '../kernel';
import { jointFeLayout, type FeJointMember, type FeJointSpec, type FeLayout } from '../layout';
import { connectedWall, cross } from '../layout-kit';
import type { Axes, FeJointInput } from '../types';
import { defaultParams } from '../../typology';
import type { Typology, TypologyParams } from '../../typology/types';
import { connectionsOfTypology } from '../../../joint-study/from-typology';

type Typed = Omit<FeJointSpec, 'connections'> & { typology: Typology; params: TypologyParams; mainId?: number; concreteFc?: number };

function lay({ typology, params, mainId, concreteFc, ...rest }: Typed): FeLayout {
  const read = connectionsOfTypology(typology, params, rest.members, mainId, concreteFc);
  return 'connections' in read ? jointFeLayout({ ...rest, connections: read.connections }) : read;
}

const HEB200 = { shape: 'i', h: 0.2, b: 0.2, tf: 0.015, tw: 0.009 } as const;
const IPE300 = { shape: 'i', h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 } as const;
const COLUMN_AXES: Axes = [[0, 0, 1], [0, -1, 0], [1, 0, 0]];
const BEAM_AXES: Axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

const member = (id: number, kind: FeJointMember['kind'], section: FeJointMember['section'], axes: Axes, end: 'start' | 'end'): FeJointMember => ({ id, kind, section, fy: 240, fu: 370, axes, end });

function frame(typology: Typology, beamForces: [number, number, number, number, number, number], extra: Partial<TypologyParams> = {}): Typed {
  return {
    origin: [0, 0, 3],
    members: [member(1, 'column', HEB200, COLUMN_AXES, 'end'), member(2, 'column', HEB200, COLUMN_AXES, 'start'), member(3, 'beam', IPE300, BEAM_AXES, 'start')],
    typology, params: { ...defaultParams(typology), ...extra }, mainId: 3,
    cases: [{ id: 'c1', forces: new Map([[3, beamForces]]) }],
  };
}

const inputOf = (spec: Typed): FeJointInput => {
  const layout = lay(spec);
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
    const spec: Typed = {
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

  it('places the walls of a channel and an angle where the engine does', () => {
    const lone = (section: NonNullable<FeJointMember['section']>): FeJointInput => ({
      steels: [{ id: 'S', e: 210e6, nu: 0.3, yieldStress: 240e3, ultimate: 370e3 }],
      members: [{ id: 'm1', section, steel: 'S', node: [0, 0, 0], axes: BEAM_AXES, end: 'start', offset: 0, length: 0.3 }],
      welds: { throat: 0.004, strength: 170e3 }, bearing: 'm1', cases: [],
    });
    const channel = { shape: 'channel', h: 0.2, b: 0.075, tf: 0.0115, tw: 0.0085 } as const;
    const angle = { shape: 'angle', h: 0.1, b: 0.075, t: 0.008 } as const;
    for (const [section, wall] of [[channel, 'web'], [angle, 'leg']] as const) {
      const plate = previewJointFe(lone(section)).plates.find((p) => p.id === `m1/${wall}`)!;
      expect(plate.origin[1]).toBeCloseTo(connectedWall(section)!.y, 12);
      expect(plate.thickness).toBe(connectedWall(section)!.thickness);
    }
  });

  describe('a rafter into the top of a column', () => {
    const slope = (15 * Math.PI) / 180, cos = Math.cos(slope), sin = Math.sin(slope);
    const RAFTER_AXES: Axes = [[cos, 0, sin], [0, 1, 0], [-sin, 0, cos]];
    const knee = (forces: [number, number, number, number, number, number]): Typed => ({
      origin: [0, 0, 6], members: [member(1, 'column', HEB200, COLUMN_AXES, 'end'), member(3, 'beam', IPE300, RAFTER_AXES, 'start')],
      typology: 'knee', params: { ...defaultParams('knee'), boltD: 20, plateT: 20, rows: 2 }, mainId: 3, cases: [{ id: 'c1', forces: new Map([[3, forces]]) }],
    });

    it('lays the plate on the column flange, cuts the rafter by it and runs the column on to take every bolt', () => {
      const input = inputOf(knee([0, 0, 0, 0, 0, 0]));
      const g = previewJointFe(input);
      const plate = g.plates.find((p) => p.id === 'endPlate')!;
      expect(Math.abs(cross(plate.u, plate.v)[0])).toBeCloseTo(1, 12);
      expect(plate.origin[0]).toBeCloseTo(HEB200.h / 2 + 0.01, 9);
      const height = Math.max(...plate.outline.map((o) => o[1]));
      expect(height).toBeCloseTo((IPE300.h + 2 * 2.5 * 0.02) / cos, 9);
      expect(g.welds.map((w) => w.id).sort()).toEqual(['m3/bottomFlange>endPlate', 'm3/topFlange>endPlate', 'm3/web>endPlate']);
      expect(g.bolts).toHaveLength(8);
      expect(g.bolts.every((b) => b.plates.join() === 'm1/topFlange,endPlate')).toBe(true);
      expect(input.members.find((m) => m.id === 'm1')!.offset).toBeLessThan(0);
      expect(input.members.find((m) => m.id === 'm3')!.cut).toBeTruthy();
    });

    it('carries the rafter\'s moment and passes its forces to the column', () => {
      const c = analyzeJointFe(inputOf(knee([-20, 0, 15, 0, 40, 0]))).cases[0]!;
      expect(c.analysis.stop).toBe('completed');
      expect(Math.hypot(...c.unbalancedForce)).toBeCloseTo(Math.hypot(20, 15), 1);
      const rows = [0, 1, 2, 3].map((r) => c.analysis.bolts.filter((b) => b.id.startsWith(`b${r}`)).reduce((s, b) => s + b.tension, 0));
      const pulled = Math.max(rows[0]! + rows[1]!, rows[2]! + rows[3]!), other = Math.min(rows[0]! + rows[1]!, rows[2]! + rows[3]!);
      expect(pulled).toBeGreaterThan(0.6 * (40 / (IPE300.h - IPE300.tf)));
      expect(other).toBeLessThan(0.25 * pulled);
    }, 120_000);
  });

  describe('a beam into the web of a column', () => {
    const WEB_COLUMN_AXES: Axes = [[0, 0, 1], [1, 0, 0], [0, 1, 0]];
    const IPE200 = { shape: 'i', h: 0.2, b: 0.1, tf: 0.0085, tw: 0.0056 } as const;
    const onWeb = (typology: Typology, beam: FeJointMember['section'], forces: [number, number, number, number, number, number], extra: Partial<TypologyParams> = {}): Typed => ({
      origin: [0, 0, 3], members: [member(1, 'column', HEB200, WEB_COLUMN_AXES, 'end'), member(2, 'column', HEB200, WEB_COLUMN_AXES, 'start'), member(3, 'beam', beam, BEAM_AXES, 'start')],
      typology, params: { ...defaultParams(typology), ...extra }, mainId: 3, cases: [{ id: 'c1', forces: new Map([[3, forces]]) }],
    });

    it('bolts an end plate to the web when it fits between the flanges, and says so when it does not', () => {
      const g = previewJointFe(inputOf(onWeb('endPlate', IPE200, [0, 0, 0, 0, 0, 0])));
      expect(g.bolts.length).toBeGreaterThan(3);
      for (const b of g.bolts) expect(b.plates.join()).toMatch(/^m[12]\/web,endPlate$/);
      expect(g.welds.every((w) => w.to === 'endPlate')).toBe(true);
      expect(lay(onWeb('endPlate', IPE300, [0, 0, 0, 0, 0, 0]))).toMatchObject({ unsupportedKey: 'jointFe.unsupported.webClearance' });
    });

    it('welds a shear tab to the web, long enough for the beam to begin clear of the flanges', () => {
      const input = inputOf(onWeb('shearTab', IPE300, [0, 0, 30, 0, 0, 0], { rows: 3, plateT: 10 }));
      expect(input.members.find((m) => m.id === 'm3')!.offset).toBeCloseTo(HEB200.b / 2 + 0.01, 12);
      const g = previewJointFe(input);
      expect(g.welds.length).toBeGreaterThan(0);
      expect(g.welds.every((w) => w.plate === 'tab' && /^m[12]\/web$/.test(w.to))).toBe(true);
      expect(g.bolts.map((b) => b.plates.slice().sort())).toEqual(Array(3).fill(['m3/web', 'tab']));
      const c = analyzeJointFe(input).cases[0]!;
      expect(c.analysis.stop).toBe('completed');
      const shear = [0, 1, 2].map((a) => c.analysis.bolts.reduce((s, b) => s + b.shearForce[a]!, 0));
      expect(Math.abs(Math.abs(shear[2]!) - 30)).toBeLessThan(0.5);
    }, 120_000);
  });

  describe('two rafters at an apex', () => {
    const slope = (10 * Math.PI) / 180, cos = Math.cos(slope), sin = Math.sin(slope);
    const apex = (forces: [number, number, number, number, number, number]): Typed => ({
      origin: [0, 0, 8],
      members: [member(1, 'beam', IPE300, [[cos, 0, -sin], [0, 1, 0], [sin, 0, cos]], 'start'), member(2, 'beam', IPE300, [[cos, 0, sin], [0, 1, 0], [-sin, 0, cos]], 'end')],
      typology: 'apex', params: { ...defaultParams('apex'), boltD: 20, plateT: 20, rows: 2 }, mainId: 1, cases: [{ id: 'c1', forces: new Map([[1, forces]]) }],
    });

    it('sets a plate on each rafter in the plane between them and bolts the two together', () => {
      const input = inputOf(apex([0, 0, 0, 0, 0, 0]));
      const g = previewJointFe(input);
      for (const id of ['endPlate', 'endPlate2']) {
        const plate = g.plates.find((p) => p.id === id)!;
        expect(Math.abs(cross(plate.u, plate.v)[0])).toBeCloseTo(1, 12);
      }
      expect(g.welds.map((w) => w.id).sort()).toEqual(['m1/bottomFlange>endPlate', 'm1/topFlange>endPlate', 'm1/web>endPlate', 'm2/bottomFlange>endPlate2', 'm2/topFlange>endPlate2', 'm2/web>endPlate2']);
      expect(g.bolts).toHaveLength(8);
      expect(g.bolts.every((b) => b.plates.slice().sort().join() === 'endPlate,endPlate2')).toBe(true);
      expect(input.bearing).toBe('m2');
    });

    it('passes a moment from one rafter to the other through the rows it pulls', () => {
      const c = analyzeJointFe(inputOf(apex([0, 0, 0, 0, 40, 0]))).cases[0]!;
      expect(c.analysis.stop).toBe('completed');
      expect(Math.hypot(...c.unbalancedForce)).toBeLessThan(0.05);
      expect(Math.hypot(...c.unbalancedMoment)).toBeCloseTo(40, 1);
      const rows = [0, 1, 2, 3].map((r) => c.analysis.bolts.filter((b) => b.id.startsWith(`b${r}`)).reduce((s, b) => s + b.tension, 0));
      const pulled = Math.max(rows[0]! + rows[1]!, rows[2]! + rows[3]!), other = Math.min(rows[0]! + rows[1]!, rows[2]! + rows[3]!);
      expect(pulled).toBeGreaterThan(0.6 * (40 / (IPE300.h - IPE300.tf)));
      expect(other).toBeLessThan(0.25 * pulled);
    }, 120_000);
  });

  describe('a splice of two members in line', () => {
    const splice = (forces: [number, number, number, number, number, number], rows = 2): Typed => ({
      origin: [3, 0, 3], members: [member(1, 'beam', IPE300, BEAM_AXES, 'start'), member(2, 'beam', IPE300, BEAM_AXES, 'end')],
      typology: 'splice', params: { ...defaultParams('splice'), boltD: 20, plateT: 12, rows }, mainId: 1, cases: [{ id: 'c1', forces: new Map([[1, forces], [2, forces]]) }],
    });

    it('covers each flange and both sides of the web, bolted and nowhere welded', () => {
      const g = previewJointFe(inputOf(splice([0, 0, 0, 0, 0, 0])));
      expect(g.plates.filter((p) => p.part === p.id).map((p) => p.id).sort()).toEqual(['coverBottom', 'coverTop', 'webPlate1', 'webPlate2']);
      expect(g.welds).toEqual([]);
      const flange = g.bolts.filter((b) => b.id.startsWith('f')), web = g.bolts.filter((b) => b.id.startsWith('w'));
      expect(flange).toHaveLength(16);
      expect(web).toHaveLength(4);
      for (const b of flange) expect(b.plates.slice().sort().join()).toMatch(/^cover(Top|Bottom),m[12]\/(top|bottom)Flange$/);
      for (const b of web) expect(b.plates.slice().sort().join()).toMatch(/^m[12]\/web,webPlate1,webPlate2$/);
    });

    it('carries the moment as a force in each cover plate, and the web bolts work in double shear', () => {
      const moment = 40, shear = 25;
      const c = analyzeJointFe(inputOf(splice([0, 0, shear, 0, moment, 0]))).cases[0]!;
      expect(c.analysis.stop).toBe('completed');
      expect(Math.hypot(...c.unbalancedForce)).toBeLessThan(0.02 * shear);
      expect(Math.hypot(...c.unbalancedMoment)).toBeLessThan(0.02 * moment);
      const along = (ids: RegExp) => c.analysis.bolts.filter((b) => ids.test(b.id)).reduce((s, b) => s + b.shearForce[0]!, 0);
      const cover = Math.abs(along(/^f0[01]/)), flange = moment / (IPE300.h - IPE300.tf);
      expect(cover).toBeGreaterThan(0.75 * flange);
      expect(cover).toBeLessThan(1.05 * flange);
      const web = c.analysis.bolts.filter((b) => b.id.startsWith('w'));
      for (const b of web) {
        const onWeb = b.bearing.find((x) => /\/web$/.test(x.plate))!.force;
        const onPlates = b.bearing.filter((x) => x.plate.startsWith('webPlate')).map((x) => x.force);
        expect(onPlates).toHaveLength(2);
        expect(onWeb).toBeGreaterThan(0.5);
        expect(Math.abs(onPlates[0]! - onPlates[1]!)).toBeLessThan(0.05 * onWeb);
        expect(Math.abs(onWeb - onPlates[0]! - onPlates[1]!)).toBeLessThan(0.05 * onWeb);
      }
    }, 180_000);

    it('asks for two members of one depth', () => {
      const s = splice([0, 0, 0, 0, 0, 0]);
      expect(lay({ ...s, members: [s.members[0]!, member(2, 'beam', HEB200, BEAM_AXES, 'end')] })).toMatchObject({ unsupportedKey: 'jointFe.unsupported.spliceSections' });
    });
  });

  describe('a brace on a gusset in the corner of a column and a beam', () => {
    const ANGLE = { shape: 'angle', h: 0.1, b: 0.1, t: 0.01 } as const;
    const r = Math.SQRT1_2;
    const BRACE_AXES: Axes = [[r, 0, r], [0, 1, 0], [-r, 0, r]];
    const braced = (force: number, brace: FeJointMember['section'] = ANGLE, rows = 3): Typed => ({
      origin: [0, 0, 3],
      members: [member(1, 'column', HEB200, COLUMN_AXES, 'end'), member(2, 'column', HEB200, COLUMN_AXES, 'start'), member(3, 'beam', IPE300, BEAM_AXES, 'start'), { ...member(4, 'brace', brace, BRACE_AXES, 'start'), pinned: true }],
      typology: 'gusset', params: { ...defaultParams('gusset'), boltD: 16, plateT: 10, rows }, mainId: 4, cases: [{ id: 'c1', forces: new Map([[4, [force, 0, 0, 0, 0, 0]]]) }],
    });

    it('cuts the plate by the two faces, welds it to both and bolts the brace\'s leg to it', () => {
      const input = inputOf(braced(0));
      const plate = input.plates!.find((q) => q.id === 'gusset')!;
      expect(plate.outline.length).toBe(5);
      expect(input.members.find((m) => m.id === 'm4')!.rotationsHeld).toBe(true);
      const g = previewJointFe(input);
      expect(g.welds.map((w) => w.id).sort()).toEqual(['gusset>m2/topFlange', 'gusset>m3/topFlange']);
      expect(g.bolts).toHaveLength(3);
      expect(g.bolts.every((b) => b.plates.slice().sort().join() === 'gusset,m4/leg')).toBe(true);
      expect(g.ends.filter((e) => e.supported).map((e) => e.member)).toEqual(['m1']);
    });

    it('passes the brace\'s pull through the bolts to the welds', () => {
      const pull = 60;
      const c = analyzeJointFe(inputOf(braced(pull))).cases[0]!;
      expect(c.analysis.stop).toBe('completed');
      expect(Math.hypot(...c.unbalancedForce)).toBeCloseTo(pull, 1);
      const along = c.analysis.bolts.reduce((s, b) => s + (b.shearForce[0]! + b.shearForce[2]!) * r, 0);
      expect(Math.abs(Math.abs(along) - pull)).toBeLessThan(0.02 * pull);
      const welds = c.analysis.welds.reduce((s, w) => s + Math.hypot(...w.force), 0);
      expect(welds).toBeGreaterThan(0.9 * pull);
    }, 120_000);

    it('asks for a wall the plate fits on', () => {
      expect(lay(braced(0, { shape: 'box', h: 0.1, b: 0.1, t: 0.006 }))).toMatchObject({ unsupportedKey: 'jointFe.unsupported.mainShape' });
      expect(lay(braced(0, { shape: 'angle', h: 0.04, b: 0.04, t: 0.004 }))).toMatchObject({ unsupportedKey: 'jointFe.unsupported.boltEdge' });
      expect(lay(braced(0, { shape: 'i', h: 0.1, b: 0.055, tf: 0.0057, tw: 0.0041 }))).toMatchObject({ unsupportedKey: 'jointFe.unsupported.webClearance' });
    });
  });

  it('passes a base\'s shear to the anchors without pulling them', () => {
    const spec: Typed = {
      origin: [0, 0, 0], members: [member(1, 'column', HEB200, COLUMN_AXES, 'start')], typology: 'baseFixed', params: { ...defaultParams('baseFixed'), plateT: 25 }, mainId: 1,
      cases: [{ id: 'c1', forces: new Map([[1, [-300, 0, 20, 0, 0, 0]]]) }], concreteFc: 25,
    };
    const c = analyzeJointFe(inputOf(spec)).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    const shear = c.analysis.bolts.reduce((s, b) => s + Math.hypot(...b.shearForce), 0);
    expect(shear).toBeGreaterThan(19);
    expect(shear).toBeLessThan(21);
    const pulled = c.analysis.bolts.reduce((s, b) => s + b.tension, 0);
    expect(pulled).toBeLessThan(5);
    expect(Math.abs(c.analysis.foundations[0]!.force - 300 - pulled)).toBeLessThan(1);
  }, 120_000);

  it('says so when it cannot lay a joint out', () => {
    expect(lay({ ...frame('endPlate', [0, 0, 0, 0, 0, 0]), members: [member(3, 'beam', IPE300, BEAM_AXES, 'start')] })).toMatchObject({ unsupportedKey: 'jointFe.unsupported.support' });
    expect(lay({ ...frame('endPlate', [0, 0, 0, 0, 0, 0]), members: [member(3, 'beam', null, BEAM_AXES, 'start')] })).toMatchObject({ unsupportedKey: 'jointFe.unsupported.section' });
  });
});
