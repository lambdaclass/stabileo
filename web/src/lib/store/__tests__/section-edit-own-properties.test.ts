/**
 * A section of several profiles keeps its own area and inertias when another edit writes it, and a
 * project saved while it did not is given them back.
 *
 * References, not the app's: the angle's row of the AISC Manual (L4x4x1/2 is this 102x102x12.7) and
 * the channel's of DIN 1026-1, placed by hand about the axis between them.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { recheckStore } from '../recheck.svelte';
import { deserializeProject, serializeProject } from '../file';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { toSectionFields } from '../../section/section-choice';
import type { BuiltUpArrangement } from '../../section/profile-spec';
import { withItsProfiles } from '../../section/migration';
import { pairOf } from '../../steel-sheets/built-up';
import { writeProfile } from '../steel-optimise.svelte';
import type { AnalysisResults3D } from '../../engine/types-3d';
import type { Section } from '../model.svelte';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { historyStore.clear(); modelStore.clear(); resultsStore.clear(); recheckStore.reset(); uiStore.analysisMode = 'pro'; });

const single = (name: string) => { const p = profileByName(name)!; return { name: p.name, profileFamily: p.family, ...profileToSectionFull(p) }; };
const made = (name: string, gapMm: number, arrangement: BuiltUpArrangement = 'doubleBack') =>
  toSectionFields({ kind: 'standard', spec: { profileName: name, arrangement, gapMm, rotationDeg: 0 } }, 0)!;
const section = (id: number) => modelStore.sections.get(id)! as Section;
/** What the solve and the drawings read of a section, without its id. */
const read = (s: Section) => { const { id: _id, canonical, ...rest } = s; return JSON.parse(JSON.stringify({ ...rest, kind: canonical?.kind })) as Omit<Section, 'id' | 'canonical'>; };

const byHand = (a: number, iy: number, iz: number, e: number, gapCm: number) => ({ a: 2 * a, iy: 2 * iy, iz: 2 * (iz + a * (e + gapCm / 2) ** 2) });
const TWO_ANGLES = byHand(24.19, 229.8, 229.8, 2.997, 1);
const TWO_CHANNELS = byHand(32.2, 1910, 148, 2.01, 1);
const near = (s: Section, r: { a: number; iy: number; iz: number }) => {
  expect(s.a * 1e4 / r.a).toBeCloseTo(1, 1); expect(s.iy! * 1e8 / r.iy).toBeCloseTo(1, 1); expect(s.iz * 1e8 / r.iz).toBeCloseTo(1, 1);
};

const BEFORE: Record<string, () => object> = {
  'the same pair at another gap': () => made('L 102x102x12.7', 8),
  'a lighter pair': () => made('L 76x76x9.5', 10),
  'two channels': () => made('UPN 200', 10),
  'an AISC angle': () => single('AISC L4x4x1/2'),
  'an AISC angle a generator placed': () => made('AISC L4x4x1/2', 0, 'single'),
  'an AISC channel with shear areas declared for it': () => ({ ...single('AISC C8x11.5'), shearAreas: { basis: 'declared', asY: 1e-3, asZ: 1e-3 } }),
  'an area and inertias alone': () => ({ name: 'x', a: 0.01, iy: 1e-5, iz: 1e-5, j: 1e-5 }),
  'a typed rectangle': () => ({ name: 'x', a: 0.06, iy: 4.5e-4, iz: 2e-4, b: 0.2, h: 0.3 }),
  'an IPE': () => single('IPE 300'),
  'a W': () => single('W 150 x 22,5'),
  'a tube': () => single('SHS 15x15x0.7'),
};

describe.each(Object.entries(BEFORE))('a section that was %s', (_was, before) => {
  it.each([
    ['two angles', () => made('L 102x102x12.7', 10), TWO_ANGLES],
    ['two channels', () => made('UPN 200', 10), TWO_CHANNELS],
  ] as const)('edited into %s has the area and inertias of the tables, and all that a new one has', (_what, after, reference) => {
    const start = before() as { name?: string };
    if (start.name === undefined) throw new Error('the profile is not in the catalogue');
    const id = modelStore.addSection(start as never), fresh = modelStore.addSection(after() as never);
    modelStore.updateSection(id, after() as never);
    near(section(id), reference);
    const { shearAreas: _areas, ...own } = read(section(id));
    expect(own).toEqual(read(section(fresh)));
  });
});

it('the torsion constant is that of the open parts, or none when it is not known, never the box’s', () => {
  const id = modelStore.addSection(made('L 76x76x9.5', 10) as never);
  modelStore.updateSection(id, made('AISC L4x4x1/2', 10) as never);
  expect(section(id).j! * 1e8 / (2 * 0.322 * 2.54 ** 4)).toBeCloseTo(1, 2);
  modelStore.updateSection(id, made('L 102x102x12.7', 10) as never);
  expect(section(id).j).toBeUndefined();
  modelStore.updateSection(id, made('UPN 200', 100, 'doubleFacing') as never);
  expect(section(id).j).toBeUndefined();
  expect(section(id).a * 1e4 / TWO_CHANNELS.a).toBeCloseTo(1, 1);
});

describe('an edit that says less', () => {
  it.each([[{ name: 'Chord' }], [{ b: 0.3 }], [{ h: 0.4 }], [{ b: 0.3, h: 0.4 }], [{ name: 'x', b: 0.2132, h: 0.1016 }], [{ rotation: 90 }]])('%o leaves a pair its area and inertias', (patch) => {
    const id = modelStore.addSection(made('L 102x102x12.7', 10) as never), was = read(section(id));
    modelStore.updateSection(id, patch as never);
    const { a, iy, iz, j } = section(id);
    expect({ a, iy, iz, j }).toEqual({ a: was.a, iy: was.iy, iz: was.iz, j: was.j });
  });

  it.each([[{ a: 0.01, iy: 1e-5 }], [{ a: 0.01, iy: 0, iz: 1e-5 }], [{ a: Number.NaN, iy: 1e-5, iz: 1e-5 }], [{ a: -0.01, iy: 1e-5, iz: 1e-5 }], [{}]])('%o with b and h typed on a section without a shape is still a rectangle', (rest) => {
    const id = modelStore.addSection({ name: 'x', a: 0.02, iy: 2e-5, iz: 2e-5 } as never);
    modelStore.updateSection(id, { ...rest, b: 0.2, h: 0.5 });
    expect(section(id).a).toBeCloseTo(0.1, 12);
    expect(section(id).iy).toBeCloseTo((0.2 * 0.5 ** 3) / 12, 12);
    expect(section(id).iz).toBeCloseTo((0.5 * 0.2 ** 3) / 12, 12);
  });

  it.each([0, Number.NaN])('a pair given an area of %s is not solved as if it had one', (a) => {
    const { tip } = tie(made('L 102x102x12.7', 10));
    modelStore.updateSection(tip.section, { ...made('L 102x102x12.7', 10), a } as never);
    const r = modelStore.solve3D(false, false, false);
    expect(typeof r === 'string' || r === null).toBe(true);
  });
});

it('one step undoes the edit and one does it again, properties and make-up together', () => {
  const id = modelStore.addSection(made('L 76x76x9.5', 10) as never), was = read(section(id));
  modelStore.updateSection(id, made('L 102x102x12.7', 10) as never);
  const now = read(section(id));
  historyStore.undo();
  expect(read(section(id))).toEqual(was);
  historyStore.redo();
  expect(read(section(id))).toEqual(now);
  near(section(id), TWO_ANGLES);
});

/** A 4 m tie pulled with 100 kN. */
function tie(sec: object) {
  const sid = modelStore.addSection(sec as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0), e = modelStore.addElement(a, b, 'truss');
  modelStore.updateElementSection(e, sid);
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(b, 'guidedX' as never);
  modelStore.addNodalLoad3D(b, 100, 0, 0, 0, 0, 0);
  return { tip: { node: b, element: e, section: sid }, E: modelStore.materials.get(modelStore.elements.get(e)!.materialId)!.e * 1000 };
}
const stretch = (node: number) => (modelStore.solve3D(false, false, false) as AnalysisResults3D).displacements.find((d) => d.nodeId === node)!.ux;

it('a tie the steel sheets change to a heavier pair stretches N·L/(E·A)', () => {
  const { tip, E } = tie(made('L 76x76x9.5', 10));
  writeProfile(tip.section, [tip.element], pairOf('L 102x102x12.7', 10)!, true);
  expect(stretch(tip.node) / ((100 * 4) / (E * TWO_ANGLES.a * 1e-4))).toBeCloseTo(1, 1);
});

describe('a project saved with a pair stored as its box', () => {
  /** What `updateSection` left: the box's area, inertias and torsion constant beside the pair's make-up. */
  const boxed = (s: ReturnType<typeof made>) => {
    const b = s.b!, h = s.h!, long = Math.max(b, h), short = Math.min(b, h), r = short / long;
    return { ...s, a: b * h, iy: (b * h * h * h) / 12, iz: (h * b * b * b) / 12, j: (1 / 3) * long * short ** 3 * (1 - 0.63 * r + 0.052 * r ** 5) };
  };
  const saved = (sec: object) => {
    const { tip, E } = tie(made('L 76x76x9.5', 10));
    const file = JSON.parse(serializeProject());
    Object.assign(file.snapshot.sections.find(([k]: [number]) => k === tip.section)[1], JSON.parse(JSON.stringify(sec)));
    file.snapshot.solvedWith = { id: 'before', resultsVersion: 1, build: 'x', solvedAt: '2026-12-20T00:00:00.000Z', analyses: ['linear'] };
    return { file, tip, E };
  };
  const ID = 'double-section-edit-keeps-properties';
  const told = async () => { await recheckStore.retry(); return recheckStore.assessment!.changes.some((c) => c.id === ID); };

  it('opens with the pair’s own properties, says so, and is right once solved and when saved again', async () => {
    const { file, tip, E } = saved(boxed(made('L 102x102x12.7', 10)));
    expect(deserializeProject(JSON.stringify(file))).toBe(true);
    expect(await told()).toBe(true);
    near(section(tip.section), TWO_ANGLES);
    expect(read(section(tip.section))).toEqual(read(section(modelStore.addSection(made('L 102x102x12.7', 10) as never))));
    expect(stretch(tip.node) / ((100 * 4) / (E * TWO_ANGLES.a * 1e-4))).toBeCloseTo(1, 1);
    recheckStore.noteSolved('linear');
    const again = JSON.parse(serializeProject());
    expect(deserializeProject(JSON.stringify(again))).toBe(true);
    near(section(tip.section), TWO_ANGLES);
  });

  it('the steel sheets had put the pair’s name in a generator’s single angle: it is read from there', async () => {
    const s = boxed(made('L 102x102x12.7', 10));
    const { file, tip } = saved({ ...s, composition: { profileName: s.name, arrangement: 'single', gapMm: 0 } });
    expect(deserializeProject(JSON.stringify(file))).toBe(true);
    expect(await told()).toBe(true);
    near(section(tip.section), TWO_ANGLES);
    expect(section(tip.section).composition).toEqual({ profileName: 'L 102x102x12.7', arrangement: 'doubleBack', gapMm: 10 });
  });

  it('one that cannot be composed again is told at every opening, solved in this build or not', async () => {
    const { file, tip } = saved({ ...boxed(made('L 102x102x12.7', 10)), composition: { profileName: 'L 1x1x1', arrangement: 'doubleBack', gapMm: 10 } });
    for (const solvedAgain of [false, true]) {
      if (solvedAgain) { modelStore.solve3D(false, false, false); recheckStore.noteSolved('linear'); }
      expect(deserializeProject(solvedAgain ? serializeProject() : JSON.stringify(file))).toBe(true);
      expect(await told(), `solved in this build: ${solvedAgain}`).toBe(true);
      expect(section(tip.section).a).toBeCloseTo(section(tip.section).b! * section(tip.section).h!, 12);
    }
  });

  it('is not touched, nor told, when the pair is right', async () => {
    const { file, tip } = saved(made('L 102x102x12.7', 10));
    const was = file.snapshot.sections.find(([k]: [number]) => k === tip.section)[1];
    expect(deserializeProject(JSON.stringify(file))).toBe(true);
    expect(await told()).toBe(false);
    expect(section(tip.section).a).toBe(was.a);
  });

  it.each([
    ['a part the catalogue does not have', { composition: { profileName: 'L 1x1x1', arrangement: 'doubleBack', gapMm: 10 } }],
    ['a part whose centroid it does not give', { composition: { profileName: 'AISC L4x4x1/2', arrangement: 'doubleBack', gapMm: 10 } }],
    ['an arrangement this build does not know', { composition: { profileName: 'L 102x102x12.7', arrangement: 'star', gapMm: 10 } }],
  ])('%s: nothing is made up', (_what, over) => {
    const s = { id: 1, ...boxed(made('L 102x102x12.7', 10)), ...over } as Section;
    expect(withItsProfiles(s)).toBe(s);
  });
});
