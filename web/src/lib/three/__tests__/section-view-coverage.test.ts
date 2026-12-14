/**
 * Every way a section is made reaches the sections view as a solid of its own outline: the
 * templates, the drawings, the catalogue assemblies, the cold-formed profiles, the sections the
 * generators write, members of variable section, and all of them again after a save and an open.
 * A section of properties alone has no outline and is drawn as a line.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { modelStore, type Section } from '../../store/model.svelte';
import { SECTION_SHAPES, computeSectionProperties, type ShapeType } from '../../data/section-shapes';
import type { SectionShape } from '../../data/steel-profiles';
import { ALL_PROFILES } from '../../data/steel-profiles';
import { AMORPHOUS_FIELDS, toSectionFields } from '../../section/section-choice';
import { STARTERS, starterParts } from '../../section/drawn-starters';
import { analyzeDrawn } from '../../section/drawn-properties';
import { catalogueOutline } from '../../section/canonical';
import { availableArrangements, resolveProfile } from '../../engine/generators/profile-resolve';
import { generateTruss } from '../../engine/generators/truss-topology';
import { emitModel, defaultProfileSpec } from '../../engine/generators/emit';
import { coldFormedSectionFields, createColdFormedSource } from '../../profiles/cold-formed-catalogue';
import { parseColdFormedDesignation } from '../../profiles/cold-formed';
import { hasCanonicalGeometryExport } from '../../engine/wasm-solver';
import { variableSectionPlan } from '../../section/variable';
import { createElementGroup } from '../create-element-mesh';
import { createSectionShape, createSectionShapes } from '../section-profiles';
import { isRectangularOutline } from '../../store/physical-frame';
import { serializeProject, adoptStoredProject } from '../../store/file';
import { CIRCLE_SHORTFALL, drawingOf, expectDrawsItself, resolved, unresolved } from './section-view-helpers';

const d = hasCanonicalGeometryExport() ? describe : describe.skip;
const EXACT = { area: CIRCLE_SHORTFALL + 1e-4, box: 1e-3 };

const builtFields = (shapeType: ShapeType, params: Record<string, number>) => {
  const props = computeSectionProperties(shapeType, params);
  expect(props, `${shapeType} ${JSON.stringify(params)}`).not.toBeNull();
  return toSectionFields({ kind: 'built', name: shapeType, shapeType, params, props: props!, rotationDeg: 0 }, 0)!;
};
const defaults = (shapeType: ShapeType) => Object.fromEntries(SECTION_SHAPES.find((s) => s.id === shapeType)!.params.map((p) => [p.id, p.defaultValue]));
const drawnFields = (parts: ReturnType<typeof starterParts>, name: string) => {
  const p = analyzeDrawn({ version: 1, parts }, catalogueOutline).properties!;
  return toSectionFields({ kind: 'drawn', name, drawn: { version: 1, parts }, props: { a: p.a, iy: p.iy, iz: p.iz, j: p.j, b: p.bbox[2] - p.bbox[0], h: p.bbox[3] - p.bbox[1] } }, 0)!;
};
const assemblyFields = (profileName: string, arrangement: string, gapMm = 10) =>
  toSectionFields({ kind: 'standard', spec: { profileName, arrangement: arrangement as never, gapMm, rotationDeg: 0 } }, 0)!;

/** One profile of each family whose profiles can be composed into assemblies. */
const composable = () => {
  const firsts = new Map<string, string>();
  for (const p of ALL_PROFILES) if (!firsts.has(p.family)) firsts.set(p.family, p.name);
  return [...firsts.values()].map((name) => resolveProfile(name)!).filter((r) => r && availableArrangements(r).length > 1);
};

d('the section templates', () => {
  it.each(SECTION_SHAPES.map((s) => s.id))('%s at its defaults, resolved and before the engine', (shapeType) => {
    const fields = builtFields(shapeType, defaults(shapeType));
    expectDrawsItself(resolved(fields), `${shapeType} resolved`, EXACT);
    expectDrawsItself(unresolved(fields), `${shapeType} unresolved`, EXACT);
  });

  it.each(SECTION_SHAPES.map((s) => s.id))('%s at other proportions', (shapeType) => {
    const params = Object.fromEntries(Object.entries(defaults(shapeType)).map(([k, v], i) => [k, v * (i % 2 ? 1.5 : 0.8)]));
    const props = computeSectionProperties(shapeType, params);
    if (!props) return;
    const fields = builtFields(shapeType, params);
    expectDrawsItself(resolved(fields), `${shapeType} resolved`, EXACT);
    expectDrawsItself(unresolved(fields), `${shapeType} unresolved`, EXACT);
  });

  it('draws a solid round template as a disc, not a tube', () => {
    for (const shapeType of ['circular', 'concrete-circular'] as const) {
      const sec = unresolved(builtFields(shapeType, { d: 0.3 }));
      expect(drawingOf(sec).shapes[0]!.holes, shapeType).toHaveLength(0);
    }
  });
});

d('the drawn sections', () => {
  it.each([...STARTERS])('the %s starter', (starter) => {
    expectDrawsItself(resolved(drawnFields(starterParts(starter, catalogueOutline), starter)), starter, EXACT);
  });
});

d('the catalogue assemblies', () => {
  it('draws every arrangement of every family that composes, part by part', () => {
    for (const r of composable()) {
      for (const arrangement of availableArrangements(r)) {
        const fields = assemblyFields(r.name, arrangement);
        const sec = resolved(fields);
        const plated = !resolveProfile(r.name)!.polygons.length;
        expectDrawsItself(sec, `${r.name} ${arrangement}`, { area: plated ? 0.12 : 0.01, box: 0.001 });
      }
    }
  });

  it('gives each part only its own hole, so two tubes side by side are two tubes', () => {
    const r = composable().find((p) => p.family === 'CHS' || p.family === 'RHS' || p.family === 'SHS')!;
    const shapes = createSectionShapes(resolved(assemblyFields(r.name, 'doubleParallel')));
    expect(shapes).toHaveLength(2);
    for (const s of shapes) expect(s.holes).toHaveLength(1);
  });

  it('draws a section the generators write, assembly or single profile', () => {
    for (const arrangement of ['single', 'doubleBack', 'quadBox'] as const) {
      const g = emitModel(generateTruss({ panelsPerHalf: 2 }), {
        name: 'x',
        profiles: { chord: { profileName: 'L 50x50x5', arrangement, gapMm: 8, rotationDeg: 'auto' }, post: defaultProfileSpec('UPN 100'), diagonal: defaultProfileSpec('IPE 100') },
      });
      for (const raw of g.json.sections) {
        const { id: _id, ...fields } = raw as unknown as Section;
        expectDrawsItself(resolved(fields), `${arrangement} ${fields.name}`, { area: 0.06, box: 0.01 });
        if (!(fields as Section).composition || (fields as Section).composition!.arrangement === 'single') {
          expectDrawsItself(unresolved(fields), `${arrangement} ${fields.name} unresolved`, { area: 0.12, box: 0.01 });
        }
      }
    }
  });
});

d('the cold-formed profiles', () => {
  it('draws a lipped channel and a lipped zed about their centroid', () => {
    const source = createColdFormedSource(['C 150x60x20x2.0', 'Z 200x70x20x2.5'].map((id) => parseColdFormedDesignation(id)!));
    const entries = source.list();
    expect(entries).toHaveLength(2);
    for (const e of entries) {
      const fields = coldFormedSectionFields(e) as unknown as Omit<Section, 'id'>;
      expectDrawsItself(resolved(fields), e.id, { area: 0.03, box: 0.001 });
      expectDrawsItself(unresolved(fields), `${e.id} unresolved`, { area: 0.03, box: 0.001 });
    }
  });
});

describe('every shape a section can state has an outline of its own', () => {
  const sample: Record<SectionShape, Omit<Section, 'id'>> = {
    I: { name: 'I', shape: 'I', a: 0.0028, iz: 1.4e-6, h: 0.2, b: 0.1, tw: 0.0056, tf: 0.0085 },
    H: { name: 'H', shape: 'H', a: 0.0078, iz: 2e-5, h: 0.2, b: 0.2, tw: 0.009, tf: 0.015 },
    U: { name: 'U', shape: 'U', a: 0.0017, iz: 4.3e-7, h: 0.12, b: 0.055, tw: 0.007, tf: 0.009 },
    L: { name: 'L', shape: 'L', a: 4.8e-4, iz: 1.1e-7, h: 0.05, b: 0.05, t: 0.005 },
    RHS: { name: 'RHS', shape: 'RHS', a: 0.002, iz: 1e-6, h: 0.15, b: 0.1, t: 0.004 },
    CHS: { name: 'CHS', shape: 'CHS', a: 0.0011, iz: 1e-6, h: 0.0889, b: 0.0889, t: 0.004 },
    rect: { name: 'rect', shape: 'rect', a: 0.08, iz: 1e-4, h: 0.4, b: 0.2 },
    generic: { name: 'generic', shape: 'generic', a: 0.08, iz: 1e-4, h: 0.4, b: 0.2 },
    T: { name: 'T', shape: 'T', a: 0.0012, iz: 1e-7, h: 0.1, b: 0.1, tw: 0.006, tf: 0.006 },
    invL: { name: 'invL', shape: 'invL', a: 0.12, iz: 1e-3, h: 0.6, b: 0.4, tw: 0.15, tf: 0.15 },
    C: { name: 'C', shape: 'C', a: 4.5e-4, iz: 1e-7, h: 0.1, b: 0.05, tw: 0.002, tf: 0.002, t: 0.015, tl: 0.002 },
    Z: { name: 'Z', shape: 'Z', a: 4.5e-4, iz: 1e-7, h: 0.1, b: 0.05, tw: 0.002, tf: 0.002, t: 0.015, tl: 0.002 },
  };

  it.each(Object.keys(sample) as SectionShape[])('%s', (shape) => {
    const sec = unresolved(sample[shape]);
    const outline = drawingOf(sec);
    expect(outline.shapes.length).toBeGreaterThan(0);
    const width = shape === 'Z' ? 2 * sec.b! - sec.tw! : sec.b!;
    expect(Math.abs(outline.width - width)).toBeLessThan(1e-9 + 1e-3 * width);
    expect(Math.abs(outline.depth - sec.h!)).toBeLessThan(1e-9 + 1e-3 * sec.h!);
    expect(Math.hypot(...outline.centroid)).toBeLessThan(1e-6);
  });

  it.each(['I', 'H', 'U', 'L', 'RHS', 'CHS', 'T', 'invL'] as const)('%s with no wall thicknesses takes them from its area', (shape) => {
    const { tw: _w, tf: _f, t: _t, ...bare } = sample[shape] as Section;
    const exact = drawingOf(unresolved(sample[shape])).area;
    const sec = unresolved({ ...bare, a: exact });
    expect(Math.abs(drawingOf(sec).area - exact) / exact, shape).toBeLessThan(CIRCLE_SHORTFALL + 1e-4);
  });
});

d('members of variable section', () => {
  const loftEnds = (secI: Section, secJ: Section) => {
    const plan = variableSectionPlan(secI, secJ);
    if (!plan.ok) throw new Error(`plan refused: ${plan.problem}`);
    const g = createElementGroup({ x: 0, y: 0, z: 0 }, { x: 6, y: 0, z: 0 }, {
      elementId: 1, elementType: 'frame', renderMode: 'sections', section: secI, sectionAt: plan.at, variableSegments: 8,
    });
    const mesh = g.children.find((c) => c.userData?.variableSection) as THREE.Mesh | undefined;
    expect(mesh).toBeDefined();
    const pos = mesh!.geometry.getAttribute('position');
    const depthAt = (z: number) => {
      const ys: number[] = [];
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getZ(i) - z) < 1e-6) ys.push(pos.getY(i));
      return Math.max(...ys) - Math.min(...ys);
    };
    return [depthAt(0), depthAt(6)];
  };

  it('two catalogue profiles of one family', () => {
    const [i, j] = [resolved(assemblyFields('IPE 200', 'single'), 1), resolved(assemblyFields('IPE 400', 'single'), 2)];
    const [d0, d1] = loftEnds(i, j);
    expect(d0).toBeCloseTo(i.h!, 4);
    expect(d1).toBeCloseTo(j.h!, 4);
  });

  it('two sections of one template', () => {
    const [i, j] = [resolved(builtFields('I-custom', { h: 0.6, b: 0.2, tw: 0.008, tf: 0.012 }), 1), resolved(builtFields('I-custom', { h: 0.3, b: 0.2, tw: 0.008, tf: 0.012 }), 2)];
    const [d0, d1] = loftEnds(i, j);
    expect(d0).toBeCloseTo(0.6, 6);
    expect(d1).toBeCloseTo(0.3, 6);
  });

  it('two drawings of the same parts', () => {
    const deep = starterParts('weldedI', catalogueOutline);
    const shallow = deep.map((p) => ({ ...p, at: [p.at[0], p.at[1] * 0.5] as [number, number], shape: p.shape.kind === 'rect' && p.shape.h > p.shape.b ? { ...p.shape, h: p.shape.h * 0.5 } : p.shape }));
    const [i, j] = [resolved(drawnFields(deep, 'deep'), 1), resolved(drawnFields(shallow, 'shallow'), 2)];
    const [d0, d1] = loftEnds(i, j);
    expect(d0).toBeCloseTo(i.h!, 4);
    expect(d1).toBeCloseTo(j.h!, 4);
  });
});

describe('a section of properties alone', () => {
  const lineOnly = (sec: Section) => {
    const g = createElementGroup({ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, {
      elementId: 1, elementType: 'frame', renderMode: 'sections', section: sec,
      localAxes: { ex: [1, 0, 0], ey: [0, 1, 0], ez: [0, 0, 1] },
    });
    const kinds = g.children.map((c) => (c instanceof Line2 ? 'line' : c instanceof THREE.Mesh ? 'solid' : 'other'));
    return kinds;
  };

  it('is drawn as the member line in the sections view, not as a solid nobody specified', () => {
    expect(createSectionShapes(unresolved({ name: 'amorfa', a: 0.01, iz: 1e-5, iy: 2e-5 }))).toEqual([]);
    expect(lineOnly(unresolved({ name: 'amorfa', a: 0.01, iz: 1e-5, iy: 2e-5 }))).toEqual(['line']);
  });

  it('stays one when it is given a catalogue name', () => {
    expect(lineOnly(resolved({ name: 'IPE 300', a: 0.01, iz: 1e-5, iy: 2e-5, ...AMORPHOUS_FIELDS }))).toEqual(['line']);
  });

  it('keeps nothing of the section it replaced', () => {
    const was = { ...assemblyFields('IPE 300', 'single'), polygon: [[0, 0], [1, 0], [1, 1]] as Array<[number, number]> };
    const now = { ...was, name: 'amorfa', a: 0.01, iz: 1e-5, iy: 2e-5, ...AMORPHOUS_FIELDS };
    expect(lineOnly(resolved(now))).toEqual(['line']);
  });

  it('a section without a shape is not given one', () => {
    expect(createSectionShape(unresolved({ name: 'x', a: 0.003, iz: 2e-5, h: 0.2, b: 0.1 }))).toBeNull();
  });
});

d('what a section choice writes', () => {
  it('leaves no outline or declaration of the section it replaces', () => {
    const fields = assemblyFields('IPE 300', 'single');
    const sec = resolved({ ...{ name: 'old', a: 1, iz: 1, polygon: [[0, 0], [1, 0], [1, 1]] as Array<[number, number]>, declared: true }, ...fields });
    expect(sec.polygon).toBeUndefined();
    expect(sec.declared).toBeUndefined();
    expect(drawingOf(sec).depth).toBeCloseTo(0.3, 4);
  });

  it('carries the published wall of a single angle and tube, so the section draws from its own fields', () => {
    for (const name of ['L 50x50x5', 'CHS 88.9x4']) {
      const p = ALL_PROFILES.find((q) => q.name === name);
      if (!p) continue;
      expect(assemblyFields(name, 'single').t, name).toBeCloseTo(p.t! / 1000, 9);
    }
  });
});

d('a profile the catalogue does not know', () => {
  it('is drawn from its own fields: a round bar named after a family of another build', () => {
    const rd16 = { name: 'RD 16', a: 2.0106e-4, iy: 3.217e-9, iz: 3.217e-9, b: 0.016, h: 0.016, shape: 'CHS' as const, tw: 0.008, tf: 0.008, t: 0.008, composition: { profileName: 'RD 16', arrangement: 'single', gapMm: 0 } };
    for (const sec of [resolved(rd16), unresolved(rd16)]) {
      const outline = drawingOf(sec);
      expect(outline.shapes).toHaveLength(1);
      expect(outline.shapes[0]!.holes).toHaveLength(0);
      expect(outline.width).toBeCloseTo(0.016, 4);
      expect(Math.abs(outline.area - rd16.a) / rd16.a).toBeLessThan(0.01);
    }
  });
});

d('the section is drawn once rotated', () => {
  it('turns a catalogue profile by its rotation, not twice', () => {
    const sec = resolved({ ...assemblyFields('IPE 200', 'single'), rotation: 90 });
    const g = createElementGroup({ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, {
      elementId: 1, elementType: 'frame', renderMode: 'sections', section: sec, sectionRotation: 90,
      localAxes: { ex: [1, 0, 0], ey: [0, 1, 0], ez: [0, 0, 1] },
    });
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g.children.find((c) => c instanceof THREE.Mesh)!);
    expect(box.max.z - box.min.z).toBeCloseTo(sec.b!, 3);
    expect(box.max.y - box.min.y).toBeCloseTo(sec.h!, 3);
  });
});

d('the physical concrete frame', () => {
  it('takes only sections whose outline is their b × h rectangle', () => {
    expect(isRectangularOutline(unresolved(builtFields('concrete-rect', { b: 0.2, h: 0.5 })))).toBe(true);
    expect(isRectangularOutline(unresolved({ name: 'legacy', a: 0.1, iz: 1e-3, b: 0.2, h: 0.5 }))).toBe(true);
    expect(isRectangularOutline(unresolved(drawnFields(starterParts('tee', catalogueOutline), 'T')))).toBe(false);
    expect(isRectangularOutline(unresolved(assemblyFields('L 50x50x5', 'doubleBack')))).toBe(false);
    expect(isRectangularOutline(unresolved({ name: 'p', a: 0.1, iz: 1e-3, b: 0.2, h: 0.5, polygon: [[0, 0], [0.2, 0], [0, 0.5]] }))).toBe(false);
  });
});

d('after a save and an open', () => {
  beforeEach(() => modelStore.clear());

  it('every kind of section draws what it drew before', () => {
    const kinds: Array<Omit<Section, 'id'>> = [
      ...SECTION_SHAPES.map((s) => builtFields(s.id, defaults(s.id))),
      ...STARTERS.map((s) => drawnFields(starterParts(s, catalogueOutline), s)),
      assemblyFields('IPE 200', 'single'), assemblyFields('L 50x50x5', 'doubleBack'), assemblyFields('UPN 120', 'doubleFacing'),
      { ...assemblyFields('HEB 200', 'single'), rotation: 90 },
      { name: 'amorfa', a: 0.01, iz: 1e-5, iy: 2e-5, ...AMORPHOUS_FIELDS },
    ] as Array<Omit<Section, 'id'>>;
    const ids = kinds.map((k) => modelStore.addSection(k as never));
    const before = new Map(ids.map((id) => [id, drawingOf(modelStore.sections.get(id)!)]));
    const file = JSON.parse(serializeProject());
    modelStore.clear();
    adoptStoredProject(file.snapshot, 'reopened', file.analysisMode);
    for (const id of ids) {
      const sec = modelStore.sections.get(id)!;
      const a = before.get(id)!, b = drawingOf(sec);
      expect(b.shapes.length, sec.name).toBe(a.shapes.length);
      expect(b.area, sec.name).toBeCloseTo(a.area, 10);
      expect(b.width, sec.name).toBeCloseTo(a.width, 10);
      expect(b.depth, sec.name).toBeCloseTo(a.depth, 10);
      expect(sec.rotation ?? 0, sec.name).toBe(modelStore.sections.get(id)!.rotation ?? 0);
    }
  });
});
