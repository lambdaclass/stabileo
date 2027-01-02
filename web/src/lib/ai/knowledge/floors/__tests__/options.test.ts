import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parseFloorBrief, FLOOR_OBJECTIVES, type FloorBrief } from '../brief';
import { floorOptions, rankFloors, type FloorOption } from '../options';
import { beamlessDepths, punchingRatio } from '../sizes';
import { floorTaken, floorTurn } from '../turn';
import { concreteRules } from '../../project-basis';
import { FLOOR_SYSTEMS, paramsOf } from '../catalogue';
import { parsePlanBuildingSpec, type PlanBuildingSpec } from '../../../../pro/ai-building/plan-spec';
import { draftTurn, toolCallOf } from '../../../conversation';

const CODE = 'cirsoc-201-2025' as const;
const brief = (o: Record<string, unknown> = {}): FloorBrief => parseFloorBrief({ spans_x: [6, 6, 6], spans_y: [5, 5], storeys: 4, storey_height_m: 3, dead_load: 1.5, live_load: 2, ...o });
const EC = 'en-1992-1-1' as const;
const of = (b: FloorBrief, id: string, code: Parameters<typeof floorOptions>[1] = CODE) => floorOptions(b, code).options.filter((o) => o.system.id === id);
const why = (b: FloorBrief, id: string, code: Parameters<typeof floorOptions>[1] = CODE) => floorOptions(b, code).refused.filter((r) => r.system.id === id).map((r) => r.reason.key);

describe('the floors of a regular building', () => {
  it('sizes a solid slab by hand: 6 × 5 m on beams', () => {
    const [o] = of(brief(), 'floor.solid.beams');
    expect(o!.slabM).toBeCloseTo(Math.ceil(100 * Math.max(0.12, (6 * (0.8 + 420 / 1400)) / (36 + 9 * 1.2))) / 100, 6);
    expect(o!.beams!.x.h).toBeCloseTo(0.5, 6);
    expect(o!.floorM).toBeCloseTo(0.5, 6);
    expect(o!.spec.columns).toHaveLength(4 * 3);
    expect(o!.spec.beams).toHaveLength(4 * (3 * 3 + 2 * 4));
    expect(o!.spec.slabs).toHaveLength(4 * 6);
  });

  it('sizes joists by the ends of their worst span, and tries them both ways', () => {
    const joists = of(brief({ spans_x: [8, 8], spans_y: [6, 6, 6] }), 'floor.joist.beams');
    expect(joists.map((o) => [o.along, o.slabM])).toEqual([['x', 0.45], ['y', 0.35]]);
    expect(joists.map((o) => new Set(o.spec.slabs.map((s) => s.direction)))).toEqual([new Set([0]), new Set([90])]);
  });

  it('takes the plank its span asks for, and loads its topping once', () => {
    const [along] = of(brief({ spans_x: [9, 9], spans_y: [6, 6] }), 'floor.hollowcore.beams');
    expect(along!.slabM).toBeGreaterThanOrEqual(9 / 35);
    expect(along!.spec.deadLoad).toBeCloseTo(1.5 + 0.05 * 25, 6);
    expect(along!.spec.slabs.every((s) => s.type === 'hollowCore' && s.thickness === along!.slabM)).toBe(true);
  });

  it('shear about a column agrees with a sum by hand', () => {
    const r = punchingRatio({ position: 'interior', sideM: 0.4, tributaryM2: 36 }, 0.2, { dead: 6.5, live: 2 }, 25, CODE);
    const d = 0.165, q = 1.2 * 6.5 + 1.6 * 2, v = 1.15 * q * (36 - 0.565 ** 2), c = 0.75 * 0.33 * 5 * 1000 * 4 * 0.565 * d;
    expect(r).toBeCloseTo(v / c, 6);
    const deep = 0.365, size = Math.sqrt(2 / (1 + deep / 0.25)), across = 0.4 + deep;
    expect(size).toBeLessThan(0.91);
    expect(punchingRatio({ position: 'interior', sideM: 0.4, tributaryM2: 36 }, 0.4, { dead: 6.5, live: 2 }, 25, CODE)).toBeCloseTo((1.15 * q * (36 - across ** 2)) / (0.75 * 0.33 * size * 5 * 1000 * 4 * across * deep), 6);
  });

  it('about an outer column, centred on the edge of the slab, only what is over the slab resists', () => {
    const load = { dead: 6.5, live: 2 }, d = 0.165, q = 1.2 * 6.5 + 1.6 * 2, phiVc = 0.75 * 0.33 * 5 * 1000;
    const in1 = 0.35 / 2 + d / 2, across = 0.35 + d;
    expect(2 * in1).toBeCloseTo(0.515, 9);
    expect(punchingRatio({ position: 'corner', sideM: 0.35, tributaryM2: 9 }, 0.2, load, 25, CODE)).toBeCloseTo((1.5 * q * (9 - in1 ** 2)) / (phiVc * 2 * in1 * d), 6);
    expect(punchingRatio({ position: 'edge', sideM: 0.35, tributaryM2: 18 }, 0.2, load, 25, CODE)).toBeCloseTo((1.4 * q * (18 - in1 * across)) / (phiVc * (2 * in1 + across) * d), 6);
  });

  it('about a column wide for its slab the shear stress allowed falls with the perimeter (ACI 318-19 Table 22.6.5.2, c)', () => {
    const d = 0.125, bo = 4 * (0.8 + d), vc = 0.083 * (2 + (40 * d) / bo) * 5, load = { dead: 5.5, live: 8 }, q = 1.2 * 5.5 + 1.6 * 8;
    expect(vc).toBeLessThan(0.33 * 5);
    expect(punchingRatio({ position: 'interior', sideM: 0.8, tributaryM2: 25 }, 0.16, load, 25, CODE)).toBeCloseTo((1.15 * q * (25 - 0.925 ** 2)) / (0.75 * vc * 1000 * bo * d), 6);
  });

  it('counts the concrete of its columns with that of its floors', () => {
    for (const id of ['floor.flat.plate', 'floor.solid.beams']) {
      const b = brief({ spans_x: [6, 6], spans_y: [5, 5], storeys: 3 }), o = of(b, id)[0]!, { columns, beams } = o.spec;
      const long = (m: { from: readonly number[]; to: readonly number[] }) => Math.hypot(m.to[0]! - m.from[0]!, m.to[1]! - m.from[1]!);
      const columnM3 = columns.reduce((v, c) => v + c.b * c.h * 9, 0), beamM3 = beams.reduce((v, m) => v + m.b * m.h * long(m), 0), under = beams.reduce((v, m) => v + m.b * long(m), 0);
      expect(columnM3).toBeGreaterThan(0);
      expect(o.concreteM * 3 * 120, id).toBeCloseTo(columnM3 + beamM3 + o.slabM * (3 * 120 - under), 1);
    }
  });

  it('under EN 1992 the shear is taken at twice the depth, about the sides inside the slab', () => {
    const load = { dead: 6.5, live: 2 }, d = 0.165, q = 1.35 * 6.5 + 1.5 * 2, k = Math.min(2, 1 + Math.sqrt(200 / 165));
    const vRdc = 0.12 * k * (0.5 * 25) ** (1 / 3);
    const inside = 0.4 ** 2 + 4 * 0.4 * 0.33 + Math.PI * 0.33 ** 2, u1 = 4 * 0.4 + 2 * Math.PI * 0.33;
    expect(punchingRatio({ position: 'interior', sideM: 0.4, tributaryM2: 36 }, 0.2, load, 25, EC)).toBeCloseTo((1.15 * q * (36 - inside)) / (1000 * vRdc * u1 * d), 6);
    const edge = 0.4 * 0.2 + 2 * 0.2 * 0.33 + 0.4 * 0.33 + (Math.PI * 0.33 ** 2) / 2, uEdge = 0.4 + 2 * 0.2 + Math.PI * 0.33;
    expect(punchingRatio({ position: 'edge', sideM: 0.4, tributaryM2: 18 }, 0.2, load, 25, EC)).toBeCloseTo((1.4 * q * (18 - edge)) / (1000 * vRdc * uEdge * d), 6);
    const corner = 0.2 ** 2 + 2 * 0.2 * 0.33 + (Math.PI * 0.33 ** 2) / 4, uCorner = 2 * 0.2 + (Math.PI * 0.33) / 2;
    expect(punchingRatio({ position: 'corner', sideM: 0.4, tributaryM2: 9 }, 0.2, load, 25, EC)).toBeCloseTo((1.5 * q * (9 - corner)) / (1000 * vRdc * uCorner * d), 6);
  });

  it('under EN 1992 every floor has depths of its own, near the ones a worked example of the book gives', () => {
    const b = brief({ spans_x: [5, 5, 5], spans_y: [5, 5], storeys: 3 });
    expect(of(b, 'floor.solid.beams', EC)[0]!.slabM).toBeCloseTo(0.19, 6);
    expect(of(brief({ spans_x: [6, 6, 6], spans_y: [5, 5], storeys: 3 }), 'floor.solid.beams', EC)[0]!.slabM, 'by its short span').toBeCloseTo(0.19, 6);
    expect(of(b, 'floor.solid.beams', EC)[0]!.rules).not.toContain('rc.slab.thickness');
    expect(of(brief({ spans_x: [8, 8, 8], spans_y: [8, 8, 8] }), 'floor.joist.beams', EC)[0]!.slabM).toBeCloseTo(Math.ceil((8 / 20.8 + 0.04) / 0.05) * 0.05, 6);
    expect(of(b, 'floor.flat.plate', EC)[0]!.slabM).toBeGreaterThanOrEqual(5 / 25);
    const flat = FLOOR_SYSTEMS.find((s) => s.id === 'floor.flat.plate')!;
    expect(Math.abs(9 / paramsOf(flat, EC).divisor! / 0.35 - 1)).toBeLessThan(0.05);
    expect(paramsOf(flat, CODE).divisor).toBeUndefined();
  });

  it('takes a square panel by the direction with fewer continuous ends, whichever way it is drawn', () => {
    const depth = (spans_x: number[], spans_y: number[]) => of(brief({ spans_x, spans_y }), 'floor.solid.beams', EC)[0]!.slabM;
    expect(depth([5, 5, 5], [5])).toBeCloseTo(5 / 25, 6);
    expect(depth([5], [5, 5, 5])).toBeCloseTo(5 / 25, 6);
  });

  it('is the same building turned round: no size depends on which axis is called X', () => {
    const list = fc.array(fc.constantFrom(4, 5, 5.5, 6, 7, 7.5, 8, 9), { minLength: 1, maxLength: 4 });
    fc.assert(fc.property(list, list, fc.integer({ min: 1, max: 6 }), fc.constantFrom(CODE, EC), (spans_x, spans_y, storeys, code) => {
      const a = floorOptions(brief({ spans_x, spans_y, storeys }), code), b = floorOptions(brief({ spans_x: spans_y, spans_y: spans_x, storeys }), code);
      const turned = (o: FloorOption) => [o.id.replace(/\.[xy]$/, (v) => (v === '.x' ? '.y' : '.x')), o.slabM, o.columnsM, o.beams && { x: o.beams.y, y: o.beams.x }, expect.closeTo(o.concreteM, 3)];
      const plain = (o: FloorOption) => [o.id, o.slabM, o.columnsM, o.beams, o.concreteM];
      const by = (l: unknown[][]) => l.sort((p, q) => String(p[0]).localeCompare(String(q[0])));
      expect(by(a.options.map(plain))).toEqual(by(b.options.map(turned)));
    }), { seed: 20270101, numRuns: 120 });
  });

  it('widens the columns of a low building for its slab to hold in shear, and takes the thinnest slab that does', () => {
    const b = brief({ spans_x: [7, 7], spans_y: [7, 7], storeys: 1 }), o = of(b, 'floor.flat.plate')[0]!;
    expect(o.columnsM.interior).toBeGreaterThan(0.3);
    expect(o.columnsM.interior).toBeLessThanOrEqual(7 / 12);
    const load = { dead: o.ownKnM2 + 1.5, live: 2 };
    expect(punchingRatio({ position: 'interior', sideM: o.columnsM.interior - 0.05, tributaryM2: 49 }, o.slabM, load, 25, CODE)).toBeGreaterThan(1);
    expect(o.slabM).toBeLessThan(0.3);
  });

  it('thickens a slab with no beams until its columns hold in shear, and turns it down when none does', () => {
    const light = of(brief({ spans_x: [6, 6], spans_y: [6, 6], storeys: 2 }), 'floor.flat.plate')[0]!;
    const heavy = of(brief({ spans_x: [6, 6], spans_y: [6, 6], storeys: 2, live_load: 3 }), 'floor.flat.plate')[0]!;
    expect(light.punching).toBeLessThanOrEqual(1);
    expect(heavy.slabM).toBeGreaterThan(light.slabM);
    expect(why(brief({ spans_x: [7.5, 7.5], spans_y: [7.5, 7.5], storeys: 1, live_load: 15 }), 'floor.flat.plate')).toEqual(['floors.out.punching']);
  });

  it('says why a system is left out: span, earthquake, proportions, code, depth, storeys', () => {
    expect(why(brief({ spans_x: [8, 8] }), 'floor.solid.beams')).toEqual(['floors.out.span']);
    expect(why(brief({ seismic_zone: 4 }), 'floor.flat.plate')).toEqual(['floors.out.seismic']);
    expect(why(brief({ seismic_design: true }), 'floor.flat.posttensioned')).toEqual(['floors.out.seismic']);
    expect(why(brief({ spans_x: [6, 6], spans_y: [2.8] }), 'floor.solid.beams')).toEqual(['floors.out.aspect']);
    expect(why(brief({ spans_x: [4, 6.5], spans_y: [5] }), 'floor.flat.plate')).toEqual(['floors.out.uneven']);
    const aciOnly = FLOOR_SYSTEMS.map((s) => ({ ...s, codes: [CODE] }));
    expect(floorOptions(brief(), EC, aciOnly).refused.map((r) => r.reason.key)).toContain('floors.out.code');
    expect(floorOptions(brief(), EC, aciOnly).options).toEqual([]);
    expect(why(brief({ max_depth_m: 0.35 }), 'floor.solid.beams')).toEqual(['floors.out.depth']);
    expect(floorOptions(brief({ storeys: 14 }), CODE)).toMatchObject({ options: [], conceptual: [] });
  });

  it('turns down a waffle for its depth before it speaks of punching, and can build every span it is given for', () => {
    expect(why(brief({ spans_x: [9.2, 9.2], spans_y: [9.2], storeys: 1 }), 'floor.waffle')).toEqual(['floors.out.span']);
    for (const s of FLOOR_SYSTEMS) if (s.modality === 'generates' && !s.beams) for (const code of [CODE, EC]) {
      const most = s.spanM[1], line = [{ spanM: most, ends: 1 as const }, { spanM: most, ends: 1 as const }];
      expect(beamlessDepths(s, line, line, 0.25, code).length, `${s.id} ${code} at ${most} m`).toBeGreaterThan(0);
    }
    const shallow = FLOOR_SYSTEMS.map((s) => (s.id === 'floor.waffle' ? { ...s, params: { ...s.params, maxDepthM: 0.35 } } : s));
    expect(floorOptions(brief({ spans_x: [8, 8], spans_y: [8], storeys: 1 }), CODE, shallow).refused.find((r) => r.system.id === 'floor.waffle')!.reason.key).toBe('floors.out.deep');
  });

  it('offers nothing larger than the building tools take, and counts as they do', () => {
    const twelve = Array.from({ length: 12 }, () => 5), big = brief({ spans_x: twelve, spans_y: twelve, storeys: 10 }), { refused, options } = floorOptions(big, CODE);
    expect(refused.find((r) => r.system.id === 'floor.solid.beams')!.reason).toMatchObject({ key: 'ai.bld.tooBig', params: { n: 10 * (13 * 13 + 2 * 12 * 13), max: 4000 } });
    expect(options.every((o) => !o.beams)).toBe(true);
    for (const o of [...options, ...floorOptions(brief({ spans_x: twelve, spans_y: twelve, storeys: 8 }), CODE).options]) expect(() => parsePlanBuildingSpec(floorTaken({ brief: o.beams ? { ...big, storeys: 8 } : big, code: CODE }, o.id)!.call.input), o.id).not.toThrow();
  });

  it('only tells of a conceptual system: no structure comes with it', () => {
    const a = floorOptions(brief({ spans_x: [12, 12], spans_y: [9] }), CODE);
    expect(a.conceptual.map((c) => c.system.id)).toEqual(['floor.doubletee', 'frame.precast.pinned', 'floor.flat.posttensioned']);
    expect(a.conceptual[0]!.depthM).toEqual([0.34, 0.48]);
    expect(a.options.every((o) => o.system.modality === 'generates')).toBe(true);
    expect(JSON.stringify(a.conceptual)).not.toContain('columns');
  });

  it('tells apart the planks along each span when the spans differ, and only then', () => {
    const planks = (o: Record<string, unknown>) => rankFloors(floorOptions(brief(o), CODE).options, 'concrete').filter((x) => x.system.id === 'floor.hollowcore.beams').map((x) => x.runM).sort((a, b) => a! - b!);
    expect(planks({ spans_x: [10, 10], spans_y: [6, 6], storeys: 1 })).toEqual([6, 10]);
    expect(planks({ spans_x: [6, 6, 6], spans_y: [6, 6], storeys: 1 })).toEqual([6]);
  });

  it('ranks by what is asked, one way round of each system over the same span', () => {
    const { options } = floorOptions(brief({ spans_x: [6, 6], spans_y: [6, 6, 6], storeys: 3 }), CODE);
    const key = { concrete: (o: FloorOption) => o.concreteM, depth: (o: FloorOption) => o.floorM, weight: (o: FloorOption) => o.ownKnM2 };
    for (const objective of FLOOR_OBJECTIVES) {
      const ranked = rankFloors(options, objective);
      expect(new Set(ranked.map((o) => o.system.id)).size).toBe(ranked.length);
      expect(key[objective](ranked[0]!)).toBe(Math.min(...options.map(key[objective])));
    }
    expect(rankFloors(options, 'depth')[0]!.system.id).toBe('floor.flat.plate');
    expect(rankFloors(options, 'concrete')[0]!.system.id).not.toBe('floor.flat.plate');
  });

  it('takes the one the person chose as it was told, under the code it was told under', () => {
    const { floors, note } = floorTurn(brief()), o = floorOptions(floors.brief, floors.code).options[0]!, got = floorTaken(floors, o.id)!;
    expect(floors.objective).toBe('concrete');
    expect(note === null).toBe(concreteRules().note === null);
    expect(got.spec).toEqual(o.spec);
    expect(got.note).toContain(`${o.id}: slab ${o.slabM} m`);
    expect(got.note).toContain('not verified');
    expect(floorTaken(floors, 'floor.double.tee')).toBeNull();
  });

  it('leaves the AI the call that builds just the same, for the person to correct it', () => {
    const sorted = (s: PlanBuildingSpec) => ({ ...s, beams: s.beams.map((x) => JSON.stringify(x, Object.keys(x).sort())).sort(), slabs: s.slabs.map((x) => JSON.stringify(x, Object.keys(x).sort())).sort() });
    for (const o of [{}, { seismic_zone: 3 }, { seismic_design: true }, { spans_x: [8, 8], spans_y: [6, 6, 6] }]) {
      const floors = { brief: brief(o), code: CODE };
      for (const { id } of floorOptions(floors.brief, CODE).options) {
        const { spec, call, summary } = floorTaken(floors, id)!;
        expect(sorted(parsePlanBuildingSpec(call.input)), id).toEqual(sorted(spec));
        expect(call.input.slabs, 'a typical floor is written once').toHaveLength(spec.slabs.length / 4);
        expect(draftTurn(summary, call)).toContain(JSON.stringify(call.input));
        expect(toolCallOf(`tool_call: ${call.name}(${JSON.stringify(call.input)})`)).toEqual(call);
      }
    }
  });

  it('reads the brief: what is missing is said, what is wrong is refused', () => {
    expect(parseFloorBrief({ spans_x: [6], spans_y: [5], storeys: 2 })).toMatchObject({ storeyM: 3, deadKnM2: 1.5, liveKnM2: 2, objective: 'concrete', assumed: ['storeyM', 'deadKnM2', 'liveKnM2'] });
    expect(brief().assumed).toEqual([]);
    expect(parseFloorBrief({ spans_x: [6], spans_y: [5], storeys: 2, storey_height_m: null, dead_load: null, live_load: null, max_depth_m: null, seismic_zone: null, seismic_design: null })).toEqual(parseFloorBrief({ spans_x: [6], spans_y: [5], storeys: 2 }));
    expect(brief({ seismic_design: true }).seismicDesign).toBe(true);
    for (const o of [{ spans_x: [] }, { spans_x: [6, '5'] }, { spans_y: [NaN] }, { storeys: 2.5 }, { storeys: 0 }, { live_load: -1 }, { seismic_zone: 5 }, { seismic_zone: '3' }, { seismic_design: 'true' }, { seismic_design: 1 }]) expect(() => brief(o), JSON.stringify(o)).toThrow();
  });

  it('holds for any regular building: closed geometry, sizes that carry on, weights that follow the volumes', { timeout: 60_000 }, () => {
    const span = fc.integer({ min: 40, max: 100 }).map((v) => v / 10), list = fc.array(span, { minLength: 1, maxLength: 4 });
    fc.assert(fc.property(list, list, fc.integer({ min: 1, max: 8 }), fc.integer({ min: 0, max: 10 }), fc.boolean(), (spans_x, spans_y, storeys, live, seismic_design) => {
      const b = brief({ spans_x, spans_y, storeys, live_load: live / 2, seismic_design }), code = live % 2 ? EC : CODE, a = floorOptions(b, code);
      const area = spans_x.reduce((s, v) => s + v, 0) * spans_y.reduce((s, v) => s + v, 0);
      for (const o of a.options) {
        for (const level of o.spec.levels.slice(1)) {
          const slabs = o.spec.slabs.filter((s) => s.level === level.name).reduce((n, s) => n + Math.abs(s.outline!.reduce((t, p, i) => { const q = s.outline![(i + 1) % s.outline!.length]!; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, 0);
          expect(slabs).toBeCloseTo(area, 1);
        }
        expect(Math.min(...Object.values(o.columnsM).filter((v) => v > 0))).toBeGreaterThanOrEqual(seismic_design ? 0.3 : 0.25);
        expect(o.ownKnM2).toBeCloseTo(o.concreteM * 25, 1);
        expect(o.floorM).toBeGreaterThanOrEqual(o.slabM);
        expect(o.punching ?? 0).toBeLessThanOrEqual(1);
      }
      expect(a.options.length + a.refused.length).toBeGreaterThanOrEqual(5);
      const more = floorOptions({ ...b, liveKnM2: b.liveKnM2 + 3 }, code);
      for (const o of more.options) { const lighter = a.options.find((x) => x.id === o.id); expect(lighter && lighter.concreteM <= o.concreteM + 1e-9, `${o.id} with more load takes no less concrete`).toBe(true); }
    }), { seed: 20261228, numRuns: 150 });
  });
});
