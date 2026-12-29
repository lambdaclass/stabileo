import { computeSectionProperties, generateSectionName, SECTION_SHAPES, type ShapeType } from '../../../data/section-shapes';
import { concreteSectionNamed } from '../../../data/common-concrete-sections';
import { AMORPHOUS_FIELDS, toSectionFields, type SectionFields } from '../../../section/section-choice';
import { BUILT_UP_ARRANGEMENTS, isBuiltUpArrangement } from '../../../section/profile-spec';
import { analyzeDrawn, materialAreas } from '../../../section/drawn-properties';
import { catalogueOutline } from '../../../section/canonical';
import type { DrawnPart, DrawnSection, DrawnShape, Pt } from '../../../section/drawn';
import { isPlainObject } from '../actions';
import { AiActionError } from '../limits';
import { orClosest, profileCalled } from '../profile-names';
import { refuseUnknown } from './define-material';

const MAX_DIMENSION_M = 10;
const MAX_PARTS = 60;
const MAX_POINTS = 400;

const shapeDoc = SECTION_SHAPES.map((s) => `${s.id} (${s.params.map((p) => p.id).join(', ')})`).join('; ');

export const SECTION_INPUT_DOC = `one of: profile, a steel catalogue name ("IPE 300", "UPN 200", "L 80x80x8", "W12x26", "RHS 200x100x6"), with arrangement (${BUILT_UP_ARRANGEMENTS.join(', ')}) and gap_mm for a compound section; shape with its dimensions in METRES: ${shapeDoc}; parts, a section drawn from pieces: [{shape: {kind: rect|hollowRect|circle|tube|polygon|polyline|profile, b, h, d, t, points, name}, at: [y, z], rotation_deg, mirror, void, material}], metres, for any outline, composite or welded section; properties {a, iy, iz, j} (m², m⁴) when only the numbers are known. name is optional but refers to it from the other changes; rotation_deg turns it about the member axis`;

const positive = (v: unknown, what: string): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new AiActionError(`section ${what} must be a positive number`);
  return v;
};
const metres = (v: unknown, what: string): number => {
  const n = positive(v, what);
  if (n > MAX_DIMENSION_M) throw new AiActionError(`section ${what} is ${n} m; dimensions are in metres, so 30 cm is 0.3`);
  return n;
};

/** What a shape is called outside the app's own list. */
const PLAIN_SHAPES: Readonly<Record<string, ShapeType>> = {
  rect: 'concrete-rect', rectangle: 'concrete-rect', rectangular: 'concrete-rect', 'concrete-rectangular': 'concrete-rect',
  square: 'concrete-square', circle: 'concrete-circular', circular: 'concrete-circular', round: 'concrete-circular',
  i: 'I-custom', h: 'I-custom', w: 'I-custom', 'welded-i': 'I-custom', 'plate-girder': 'I-custom', t: 'T-custom', u: 'U-custom', channel: 'U-custom', c: 'C-custom',
  rhs: 'hollow-rect', shs: 'hollow-rect', chs: 'hollow-circular', box: 'hollow-rect', tube: 'hollow-circular',
};

function templateFields(input: Record<string, unknown>, rotationDeg: number, name: string | undefined): SectionFields {
  const asked = typeof input.shape === 'string' ? input.shape.trim().toLowerCase() : '';
  const def = SECTION_SHAPES.find((s) => s.id === PLAIN_SHAPES[asked] || s.id.toLowerCase() === asked);
  if (!def) throw new AiActionError(`section shape ${JSON.stringify(input.shape)} is not one of ${SECTION_SHAPES.map((s) => s.id).join(', ')}`);
  const missing = def.params.filter((p) => input[p.id] === undefined).map((p) => p.id);
  if (missing.length) throw new AiActionError(`a ${def.id} section needs ${def.params.map((p) => p.id).join(', ')} in metres; ${missing.join(', ')} missing`);
  const params = Object.fromEntries(def.params.map((p) => [p.id, metres(input[p.id], p.id)]));
  const props = computeSectionProperties(def.id as ShapeType, params);
  if (!props) throw new AiActionError(`a ${def.id} section cannot have ${def.params.map((p) => `${p.id} = ${params[p.id]} m`).join(', ')}: the thicknesses do not fit in it`);
  return toSectionFields({ kind: 'built', name: name ?? generateSectionName(def.id, params), shapeType: def.id, params, props, rotationDeg }, 0)!;
}

function profileFields(input: Record<string, unknown>, rotationDeg: number, name: string | undefined): SectionFields {
  const listed = profileCalled(String(input.profile));
  if (!listed) throw new AiActionError(`${JSON.stringify(input.profile)} is not in the steel catalogue${orClosest(String(input.profile))}; give another profile, or its shape and dimensions in metres`);
  const arrangement = input.arrangement ?? 'single';
  if (!isBuiltUpArrangement(arrangement)) throw new AiActionError(`section arrangement ${JSON.stringify(arrangement)} is not one of ${BUILT_UP_ARRANGEMENTS.join(', ')}`);
  const gapMm = input.gap_mm === undefined ? 0 : Number(input.gap_mm);
  if (!Number.isFinite(gapMm) || gapMm < 0) throw new AiActionError('section gap_mm must be a number of at least 0');
  const fields = toSectionFields({ kind: 'standard', spec: { profileName: listed.name, arrangement, gapMm, rotationDeg } }, 0);
  if (!fields) throw new AiActionError(`${listed.name} cannot be arranged as ${arrangement}; give another arrangement`);
  return name ? { ...fields, name } : fields;
}

const DIMS: Readonly<Record<DrawnShape['kind'], readonly string[]>> = {
  rect: ['b', 'h'], hollowRect: ['b', 'h', 't'], circle: ['d'], tube: ['d', 't'], polygon: [], polyline: ['t'], profile: [],
};

function points(v: unknown, least: number): Pt[] {
  if (!Array.isArray(v) || v.length < least || v.length > MAX_POINTS) throw new AiActionError(`a drawn part needs between ${least} and ${MAX_POINTS} points`);
  return v.map((p) => {
    if (!Array.isArray(p) || p.length !== 2 || p.some((c) => typeof c !== 'number' || !Number.isFinite(c) || Math.abs(c) > MAX_DIMENSION_M)) throw new AiActionError('a point of a drawn part is [y, z] in metres');
    return [p[0], p[1]] as Pt;
  });
}

function drawnShape(raw: unknown): DrawnShape {
  if (!isPlainObject(raw) || typeof raw.kind !== 'string' || !Object.hasOwn(DIMS, raw.kind)) throw new AiActionError(`a drawn part's shape kind is one of ${Object.keys(DIMS).join(', ')}`);
  const kind = raw.kind as DrawnShape['kind'];
  const dims = Object.fromEntries(DIMS[kind].map((d) => [d, metres(raw[d], `part ${d}`)]));
  if (kind === 'polygon') return { kind, points: points(raw.points, 3) };
  if (kind === 'polyline') return { kind, points: points(raw.points, 2), t: dims.t! };
  if (kind === 'profile') {
    const listed = typeof raw.name === 'string' ? profileCalled(raw.name)?.name ?? raw.name : undefined;
    if (!listed || !catalogueOutline(listed)) throw new AiActionError(`a drawn part's profile ${JSON.stringify(raw.name)} is not in the steel catalogue`);
    return { kind, name: listed };
  }
  return { kind, ...dims } as DrawnShape;
}

function drawnFields(input: Record<string, unknown>, rotationDeg: number, name: string | undefined, materialOf: MaterialOf): SectionFields {
  const list = input.parts as unknown[];
  if (list.length === 0 || list.length > MAX_PARTS) throw new AiActionError(`a drawn section has between 1 and ${MAX_PARTS} parts`);
  const reference = input.material === undefined ? undefined : materialOf(input.material);
  const parts = list.map((raw, k): DrawnPart => {
    if (!isPlainObject(raw)) throw new AiActionError('each part of a drawn section is an object');
    const own = raw.material === undefined ? undefined : materialOf(raw.material);
    if (own && !reference) throw new AiActionError('a drawn section with a material on its parts needs material, the one its properties are expressed in: the member\'s');
    const at = raw.at === undefined ? [0, 0] as Pt : points([raw.at], 1)[0]!;
    const turned = raw.rotation_deg === undefined ? 0 : Number(raw.rotation_deg);
    if (!Number.isFinite(turned)) throw new AiActionError('a drawn part\'s rotation_deg must be a number');
    const shear = (m: { e: number; nu: number }) => m.e / (2 * (1 + m.nu));
    return {
      id: k + 1, shape: drawnShape(raw.shape), at, rotationDeg: turned,
      ...(raw.mirror === true ? { mirror: true } : {}), ...(raw.void === true ? { void: true } : {}),
      ...(own && reference && own.id !== reference.id ? { materialId: own.id, ratio: { e: own.e / reference.e, g: shear(own) / shear(reference) } } : {}),
    };
  });
  const composite = parts.some((p) => p.materialId !== undefined);
  const drawn: DrawnSection = { version: 1, parts, ...(composite && reference ? { refMaterialId: reference.id } : {}) };
  const done = analyzeDrawn(drawn, catalogueOutline);
  const p = done.properties;
  if (!p) throw new AiActionError(`the drawn section is not a section: ${done.assembled.issues.map((i) => i.issue.kind).join(', ') || 'its parts enclose no area'}`);
  const areas = done.assembled.regions.length > 1 ? { areas: materialAreas(done.assembled) } : {};
  const [y0, z0, y1, z1] = p.bbox;
  const fields = toSectionFields({ kind: 'drawn', name: name ?? `${Math.round((y1 - y0) * 1000)}x${Math.round((z1 - z0) * 1000)} mm`, drawn: { ...drawn, ...areas }, props: { a: p.a, iy: p.iy, iz: p.iz, j: p.j, b: y1 - y0, h: z1 - z0 } }, 0)!;
  return { ...fields, rotation: rotationDeg };
}

function declaredFields(input: Record<string, unknown>, rotationDeg: number, name: string | undefined): SectionFields {
  const p = input.properties;
  if (!isPlainObject(p)) throw new AiActionError('section properties must be an object {a, iy, iz, j}');
  refuseUnknown(p, ['a', 'iy', 'iz', 'j'], 'section properties');
  const a = positive(p.a, 'a'), iz = positive(p.iz ?? p.iy, 'iz'), iy = positive(p.iy ?? p.iz, 'iy');
  const j = p.j === undefined ? undefined : positive(p.j, 'j');
  if (iy + iz < a ** 2 / (2 * Math.PI) * 0.999) throw new AiActionError(`section iy + iz is ${iy + iz} m⁴, less than any shape of ${a} m² can have; a is in m² and iy, iz, j in m⁴, so 1 cm⁴ is 1e-8`);
  if (a > MAX_DIMENSION_M ** 2) throw new AiActionError(`section a is ${a} m²; it is in square metres, so 100 cm² is 0.01`);
  return { ...AMORPHOUS_FIELDS, name: name ?? `A ${+(a * 1e4).toPrecision(4)} cm²`, rotation: rotationDeg, a, iy, iz, ...(j !== undefined ? { j } : {}) } as SectionFields;
}

export type MaterialOf = (ref: unknown) => { id: number; e: number; nu: number };

const ALWAYS = ['name', 'rotation_deg'] as const;
/** A catalogue profile written with its values half remembered is the profile: they are let through and the catalogue's are used. */
const REMEMBERED = ['a', 'iy', 'iz', 'j', 'h', 'b', 'tw', 'tf', 't'] as const;

/** The fields a section given this way takes; null for a shape that is none of the known ones, which is said by its own refusal. */
export function sectionKeys(input: Record<string, unknown>): readonly string[] | null {
  if (input.profile !== undefined) return [...ALWAYS, 'profile', 'arrangement', 'gap_mm', ...REMEMBERED];
  if (input.shape !== undefined) {
    const asked = typeof input.shape === 'string' ? input.shape.trim().toLowerCase() : '';
    const def = SECTION_SHAPES.find((s) => s.id === PLAIN_SHAPES[asked] || s.id.toLowerCase() === asked);
    return def ? [...ALWAYS, 'shape', ...def.params.map((p) => p.id), 'a', 'iy', 'iz', 'j'] : null;
  }
  if (Array.isArray(input.parts)) return [...ALWAYS, 'parts', 'material'];
  if (input.properties !== undefined) return [...ALWAYS, 'properties'];
  return [...ALWAYS, ...REMEMBERED];
}

/** What a section the assistant names or describes is, written as the app's own section dialog writes it. */
export function sectionFields(raw: unknown, materialOf: MaterialOf): SectionFields {
  const input = typeof raw === 'string' ? { name: raw } : raw;
  if (!isPlainObject(input)) throw new AiActionError('a section must be a name or an object');
  const takes = sectionKeys(input);
  if (takes) refuseUnknown(input, takes, 'a section');
  const name = typeof input.name === 'string' && input.name.trim() ? input.name.trim() : undefined;
  const rotation = input.rotation_deg === undefined ? 0 : Number(input.rotation_deg);
  if (!Number.isFinite(rotation)) throw new AiActionError('section rotation_deg must be a number');
  const given = (['profile', 'shape', 'parts', 'properties'] as const).filter((k) => input[k] !== undefined);
  if (given.length > 1) throw new AiActionError(`a section is given by one of profile, shape, parts or properties, not by ${given.join(' and ')}`);
  if (input.profile !== undefined) return profileFields(input, rotation, name);
  if (input.shape !== undefined) return templateFields(input, rotation, name);
  if (Array.isArray(input.parts)) return drawnFields(input, rotation, name, materialOf);
  if (input.properties !== undefined) return declaredFields(input, rotation, name);
  if (name) {
    const common = concreteSectionNamed(name);
    if (common) return templateFields({ shape: common.shapeType, ...common.params }, rotation, name);
    if (profileCalled(name)) return profileFields({ profile: name }, rotation, undefined);
    throw new AiActionError(`section ${JSON.stringify(name)} is not in the model or the catalogues${orClosest(name)}; or define it with its shape and dimensions in metres`);
  }
  throw new AiActionError('a section needs a profile, a shape with its dimensions, parts or properties');
}
