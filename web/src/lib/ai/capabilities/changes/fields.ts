import type {
  DistributedLoad, DistributedLoad3D, Element, Load, LoadCase, LoadCombination, Material, ModelGroup, Node,
  NodalLoad, NodalLoad3D, NodeDisplacement3D, PointLoadOnElement, PointLoadOnElement3D, PrestressLoad3D,
  Quad, Section, Support, SurfaceLoad3D, ThermalLoad, ThermalLoadQuad3D,
} from '../../../store/model.svelte';
import type { ModelSnapshot } from '../../../store/history.svelte';
import type { Footing } from '../../../model/footing';
import type { SoilProfile } from '../../../model/geotechnical';
import { SUPPORT_TYPES } from '../../../model/support-types';
import { BEAM_LEVELS } from '../../../model/element-3d-metadata';
import { EIGEN_DIVISION_CHOICES } from '../../../engine/analysis-settings';
import { anyOf, bool, int, type Kind, list, num, object, oneOf, text } from './kinds';

export type RefTo = 'node' | 'section' | 'material' | 'load_case' | 'member' | 'group' | 'soil';

/** A field the assistant writes, or one the app keeps for itself, with the reason. */
export type Field =
  | { kind: Kind; as?: string; required?: true; lacks?: unknown }
  | { ref: RefTo; as?: string; many?: true; required?: true }
  | { own: string };

/** Every field of a type: one added to the model and not taught here does not compile. */
type Table<T> = { [K in keyof Required<T>]: Field };

const m = num('m'), kN = num('kN'), kNm = num('kN·m'), perM = num('kN/m'), rad = num('rad'), deg = num('degrees');
const factor = num('factor', { above: 0 });
const f = (kind: Kind, extra: { as?: string; required?: true; lacks?: unknown } = {}): Field => ({ kind, ...extra });
const own = (why: string): Field => ({ own: why });
const dialogField = (command: string): Field => ({ own: `use_app ${command}` });
const ID = own('given by the app');
const BY_CODE = own('kept by the load generator');
const CASE: Field = { ref: 'load_case', as: 'case' };

export const NODE = {
  id: ID, plateShapeOwner: own('a physical plate owns it'),
  x: f(m, { required: true }), y: f(num('m; the elevation in 2D'), { required: true }), z: f(num('m; the elevation in 3D')), name: f(text()),
} satisfies Table<Node>;

const RELEASE = object({ my: bool(), mz: bool(), t: bool(), slide: oneOf('x', 'z'), slideAxis: oneOf('global', 'local') }, [], { my: false, mz: false, t: false });
const JOINT = object({ dof: list(bool(), { exact: 6 }) }, ['dof']);
const SEMI_END = object({ ky: num('kN·m/rad', { min: 0 }), kz: num('kN·m/rad', { min: 0 }) }, ['ky', 'kz']);
const VEC = object({ x: m, y: m, z: m }, [], { x: 0, y: 0, z: 0 });
const HOLD = anyOf(oneOf('continuous', 'stays'), list(num('m from end I', { min: 0 })));
const CONNECTED = oneOf('all', 'flanges', 'web', 'flange', 'legH', 'legB');
const WELDED = object({ kind: oneOf('welded'), connected: CONNECTED, weld: oneOf('longitudinal', 'transverse', 'longitudinalAndTransverse', 'perimeter'), lengthMm: num('mm', { above: 0 }) }, ['kind', 'connected', 'weld']);
const BOLTED = object({
  kind: oneOf('bolted'), connected: CONNECTED, holeKind: oneOf('standard', 'oversize'), diameterMm: num('mm', { above: 0 }), boltsPerLine: int('bolts', 1), lines: int('lines', 1),
  webLines: int('lines', 0), pitchMm: num('mm', { above: 0 }), stagger: object({ sMm: num('mm'), gMm: num('mm') }),
}, ['kind', 'connected', 'holeKind']);
const END = anyOf(WELDED, BOLTED, object({ kind: oneOf('threaded') }, ['kind']));

export const MEMBER = {
  id: ID, name: f(text()), type: f(oneOf('frame', 'truss')),
  nodeI: { ref: 'node', as: 'node_i' }, nodeJ: { ref: 'node', as: 'node_j' },
  materialId: { ref: 'material', as: 'material' }, sectionId: { ref: 'section', as: 'section' },
  variableSection: { ref: 'section', as: 'section_j' },
  releaseI: f(RELEASE, { as: 'release_i' }), releaseJ: f(RELEASE, { as: 'release_j' }),
  jointI: f(JOINT, { as: 'joint_i' }), jointJ: f(JOINT, { as: 'joint_j' }),
  semiRigid: f(object({ i: SEMI_END, j: SEMI_END }), { as: 'semi_rigid' }),
  behaviour: f(oneOf('tensionOnly', 'compressionOnly', 'inactive', 'cable')), cablePretension: f(num('kN', { min: 0 }), { as: 'cable_pretension' }),
  stiffness: f(object({ a: factor, iy: factor, iz: factor, j: factor, preset: oneOf('column', 'wallUncracked', 'wallCracked', 'beam', 'slab') })),
  rollAngle: f(deg, { as: 'roll_angle' }), localYx: f(num(), { as: 'local_y_x' }), localYy: f(num(), { as: 'local_y_y' }), localYz: f(num(), { as: 'local_y_z' }),
  offset: f(object({ frame: oneOf('global', 'local'), i: VEC, j: VEC }, ['frame'])),
  seat: f(object({ toward: list(num('global x, y, z of the side it sits on, e.g. [0, 0, 1] for a purlin over its rafters'), { exact: 3 }) }, ['toward'])),
  place: f(object({
    level: oneOf(...BEAM_LEVELS),
    face: list(num('global x, y, z of the column face it lines up with, e.g. [0, 1, 0]'), { exact: 3 }),
  })),
  unbracedLength: f(num('m', { above: 0 }), { as: 'unbraced_length' }), kStrong: f(factor, { as: 'k_strong' }), kWeak: f(factor, { as: 'k_weak' }),
  tensionConnection: f(object({ i: END, j: END }), { as: 'end_connections' }),
  angleCompression: f(object({ endCondition: oneOf('concentric', 'e5aLong', 'e5aShort', 'e5bLong', 'e5bShort'), connectorSpacing: num('m', { above: 0 }), connector: oneOf('snugBolts', 'welded') }), { as: 'angle_compression' }),
  bracing: f(object({ top: HOLD, bottom: HOLD, Lx: num('m', { above: 0 }), Ly: num('m', { above: 0 }) })),
  steelLoadHeight: f(oneOf('web', 'topFlange'), { as: 'load_height' }),
  steelSlenderness: f(object({ dynamicActions: bool(), sizedByTension: bool(), pretensioned: bool() }), { as: 'slenderness' }),
  coldFormed: own('declared in its cold-formed check'), composite: dialogField('set_composite'),
  reinforcement: dialogField('design_concrete'), arc: own('kept by the curved member it is part of'),
  keptOver: own('kept by the member it was drawn as'), slabRib: own('kept by the slab it is a rib of'),
} satisfies Table<Element>;

const DEFINED = own('written by the section\'s definition');
export const SECTION = {
  id: ID, name: DEFINED, a: DEFINED, iz: DEFINED, b: DEFINED, h: DEFINED, shape: DEFINED, tw: DEFINED, tf: DEFINED, t: DEFINED, tl: DEFINED, iy: DEFINED, j: DEFINED,
  rotation: DEFINED, declared: DEFINED, profileFamily: DEFINED, fabrication: DEFINED, built: DEFINED, composition: DEFINED, polygon: DEFINED, holes: DEFINED, drawn: DEFINED, canonical: DEFINED,
  shearAreas: own('set in the section\'s own dialog'), composite: own('set by the composite floor it comes from'),
} satisfies Table<Section>;

const OF_GRADE = own('written by the material\'s definition');
export const MATERIAL = {
  id: ID, name: OF_GRADE, e: OF_GRADE, nu: OF_GRADE, rho: OF_GRADE, fy: OF_GRADE, fu: OF_GRADE, fc: OF_GRADE, alpha: OF_GRADE, gradeId: OF_GRADE, userDefined: OF_GRADE,
  timber: dialogField('set_timber'), maxAggregateSizeMm: f(num('mm', { above: 0 }), { as: 'max_aggregate_mm' }),
  spacingMarginMm: f(num('mm', { min: 0 }), { as: 'bar_spacing_margin_mm' }), shotcrete: f(bool()),
} satisfies Table<Material>;

const PLANE_TYPES = ['fixed', 'pinned', 'rollerX', 'rollerZ', 'guidedX', 'guidedZ', 'spring'] as const;
const SPACE_TYPES = ['fixed3d', 'pinned3d', 'rollerXZ', 'rollerXY', 'rollerYZ', 'spring3d', 'custom3d'] as const;
export const supportTypesOf = (space: boolean): readonly string[] => (space ? SPACE_TYPES : PLANE_TYPES);
const CURVE = list(list(num('m, kN'), { exact: 2 }), { min: 2 });
export const SUPPORT = {
  id: ID, nodeId: { ref: 'node', as: 'node' }, plateSpring: own('a plate\'s subgrade'),
  type: f({ doc: `2D ${PLANE_TYPES.join('|')}; 3D ${SPACE_TYPES.join('|')}`, read: oneOf(...SUPPORT_TYPES).read }, { required: true }),
  uplift: f(bool('true: it only pushes')), curves: f(object({ x: CURVE, y: CURVE, z: CURVE })),
  kx: f(num('kN/m', { min: 0 })), ky: f(num('kN/m', { min: 0 })), kz: f(num('kN/m; kN·m/rad in 2D', { min: 0 })),
  krx: f(num('kN·m/rad', { min: 0 })), kry: f(num('kN·m/rad', { min: 0 })), krz: f(num('kN·m/rad', { min: 0 })),
  dx: f(m), dy: f(m), dz: f(m), drx: f(rad), dry: f(rad), drz: f(rad),
  angle: f(deg), isGlobal: f(bool(), { as: 'global' }),
  isInclined: f(bool(), { as: 'inclined' }), normalX: f(num(), { as: 'normal_x' }), normalY: f(num(), { as: 'normal_y' }), normalZ: f(num(), { as: 'normal_z' }),
  dofRestraints: f(object({ tx: bool(), ty: bool(), tz: bool(), rx: bool(), ry: bool(), rz: bool() }, ['tx', 'ty', 'tz', 'rx', 'ry', 'rz']), { as: 'restraints' }),
  dofFrame: f(oneOf('global', 'local'), { as: 'frame' }), dofLocalElementId: { ref: 'member', as: 'frame_member' },
} satisfies Table<Support>;

const ON_NODE: Field = { ref: 'node', as: 'node' }, ON_MEMBER: Field = { ref: 'member', as: 'member' };
const ON_SHELL = own('the shells where names');
const REQ = { required: true } as const, ZERO = { lacks: 0 };
export const LOADS = {
  nodal: { id: ID, nodeId: ON_NODE, fx: f(kN, ZERO), fz: f(kN, ZERO), my: f(kNm, ZERO), fy: own('an older name of fz'), mz: own('an older name of my'), caseId: CASE } satisfies Table<NodalLoad>,
  distributed: { id: ID, elementId: ON_MEMBER, qI: f(perM, REQ), qJ: f(perM, REQ), a: f(m), b: f(m), angle: f(deg), isGlobal: f(bool(), { as: 'global' }), caseId: CASE } satisfies Table<DistributedLoad>,
  pointOnElement: { id: ID, elementId: ON_MEMBER, a: f(num('m from node I', { min: 0 }), REQ), p: f(kN, ZERO), px: f(kN), my: f(kNm), mz: own('an older name of my'), enteredZeroMoment: own('the app\'s'), angle: f(deg), isGlobal: f(bool(), { as: 'global' }), caseId: CASE } satisfies Table<PointLoadOnElement>,
  thermal: { id: ID, elementId: ON_MEMBER, dtUniform: f(num('°C'), ZERO), dtGradient: f(num('°C, bottom − top'), ZERO), dtGradientY: f(num('°C')), strain: f(num('m/m')), generatedBy: BY_CODE, caseId: CASE } satisfies Table<ThermalLoad>,
  nodal3d: { id: ID, nodeId: ON_NODE, fx: f(kN, ZERO), fy: f(kN, ZERO), fz: f(kN, ZERO), mx: f(kNm, ZERO), my: f(kNm, ZERO), mz: f(kNm, ZERO), generatedBy: BY_CODE, fromDef: BY_CODE, carrier: BY_CODE, caseId: CASE } satisfies Table<NodalLoad3D>,
  distributed3d: { id: ID, elementId: ON_MEMBER, frame: f(oneOf('local', 'global', 'projected')), qXI: f(perM), qXJ: f(perM), qYI: f(perM, ZERO), qYJ: f(perM, ZERO), qZI: f(perM, ZERO), qZJ: f(perM, ZERO), a: f(m), b: f(m), generatedBy: BY_CODE, fromDef: BY_CODE, caseId: CASE } satisfies Table<DistributedLoad3D>,
  pointOnElement3d: { id: ID, elementId: ON_MEMBER, a: f(num('m from node I', { min: 0 }), REQ), px: f(kN), py: f(kN, ZERO), pz: f(kN, ZERO), mx: f(kNm), my: f(kNm), mz: f(kNm), frame: f(oneOf('local', 'global')), vehicleAxle: own('a vehicle\'s'), caseId: CASE } satisfies Table<PointLoadOnElement3D>,
  surface3d: { id: ID, quadId: ON_SHELL, on: ON_SHELL, q: f(num('kN/m², positive down without frame'), REQ), frame: f(oneOf('local', 'global', 'projected')), dir: f(list(num(), { exact: 3 })), perPlanArea: own('the app\'s'), qNodes: own('drawn on the plate'), vary: own('drawn on the plate'), region: own('drawn on the plate'), generatedBy: BY_CODE, fromDef: BY_CODE, caseId: CASE } satisfies Record<Exclude<keyof SurfaceLoad3D, symbol>, Field>,
  thermalQuad3d: { id: ID, quadId: ON_SHELL, on: ON_SHELL, dtUniform: f(num('°C'), ZERO), dtGradient: f(num('°C'), ZERO), generatedBy: BY_CODE, caseId: CASE } satisfies Table<ThermalLoadQuad3D>,
  prestress3d: { id: ID, elementId: ON_MEMBER, force: f(num('kN', { above: 0 }), REQ), eI: f(m, ZERO), eM: f(m, ZERO), eJ: f(m, ZERO), caseId: CASE } satisfies Table<PrestressLoad3D>,
  displacement3d: { id: ID, nodeId: ON_NODE, dx: f(m), dy: f(m), dz: f(m), drx: f(rad), dry: f(rad), drz: f(rad), caseId: CASE } satisfies Table<NodeDisplacement3D>,
} satisfies Record<Load['type'], Record<string, Field>>;
export type LoadType = keyof typeof LOADS;

export const SHELL = {
  id: ID, nodes: { ref: 'node', many: true }, materialId: { ref: 'material', as: 'material' }, thickness: f(num('m', { above: 0, max: 10 }), { required: true }),
  offset: f(object({ frame: oneOf('global', 'local'), x: m, y: m, z: m }, ['frame'], { x: 0, y: 0, z: 0 })), curved: f(bool()),
} satisfies Table<Quad>;

const FACTORS = list(object({ case: anyOf(int('case id', 1), text('case name')), factor: num() }, ['case', 'factor']), { min: 1 });
const CATEGORY = oneOf('permanent', 'imposed', 'roofImposed', 'wind', 'serviceWind', 'snow', 'rain', 'seismic', 'thermal', 'earthPressure', 'fluid', 'accidental', 'other', 'notional', 'crane', 'traffic', 'mass', 'ice');
const GENERATED = own('kept by the generator that wrote it');
export const LOAD_CASE = {
  id: ID, name: f(text(), { required: true }), type: f(text('D dead, L live, Lr roof live, W wind, S snow, E earthquake, T temperature, or another letter', 12), { required: true }),
  group: f(text()), alternatives: f(text('one key for cases of which a combination takes one')), pattern: f(bool()), category: f(CATEGORY), includes: f(FACTORS),
  reference: f(bool('loads only taken in by other cases')), solve: f(bool()), notional: own('set by the direct analysis'), reduction: own('set by its own dialog'), spectral: own('set by its own dialog'),
  autoLoadsRetired: GENERATED, snowBasis: GENERATED, generated: GENERATED, axisNamed: GENERATED, nameTyped: GENERATED,
} satisfies Table<LoadCase>;

export const COMBINATION = {
  id: ID, name: f(text(), { required: true }), factors: f(FACTORS, { required: true }), method: f(oneOf('linear', 'srss', 'abs')), origin: GENERATED, axisNamed: GENERATED, nameTyped: GENERATED,
} satisfies Table<LoadCombination>;

export const GROUP = {
  id: ID, name: f(text(), { required: true }), kind: f(oneOf('selection', 'floor')), origin: GENERATED, members: own('what where matches'), data: GENERATED,
} satisfies Table<ModelGroup>;

const DOFS = list(int('0 x, 1 y, 2 z, 3 rx, 4 ry, 5 rz'), { min: 1, max: 6 });
const NODE_ID = int('node id', 1);
export const LINKS = {
  rigidLink: object({ type: oneOf('rigidLink'), masterNode: NODE_ID, slaveNode: NODE_ID, dofs: DOFS }, ['type', 'masterNode', 'slaveNode']),
  diaphragm: object({ type: oneOf('diaphragm'), masterNode: NODE_ID, slaveNodes: list(NODE_ID, { min: 1 }), plane: oneOf('XY', 'XZ', 'YZ') }, ['type', 'masterNode', 'slaveNodes']),
  equalDOF: object({ type: oneOf('equalDOF'), masterNode: NODE_ID, slaveNode: NODE_ID, dofs: DOFS }, ['type', 'masterNode', 'slaveNode', 'dofs']),
  linearMPC: object({ type: oneOf('linearMPC'), terms: list(object({ nodeId: NODE_ID, dof: int(), coefficient: num() }, ['nodeId', 'dof', 'coefficient']), { min: 2 }) }, ['type', 'terms']),
  eccentricConnection: object({ type: oneOf('eccentricConnection'), masterNode: NODE_ID, slaveNode: NODE_ID, offsetX: m, offsetY: m, offsetZ: m, releases: list(bool()) }, ['type', 'masterNode', 'slaveNode']),
} as const;
const K = num('stiffness, kN/m or kN·m/rad', { min: 0 });
export const SPRING_LINK = object({ nodeI: NODE_ID, nodeJ: NODE_ID, kAxial: K, kShear: K, kMoment: K, kShearZ: K, kBendY: K, kBendZ: K }, ['nodeI', 'nodeJ']);

const side = num('m', { above: 0, max: 100 });
const CENTRE = oneOf(-1, 0, 1);
export const FOOTING = {
  id: ID, revision: own('counted by the app'), locked: dialogField('foundations'), mats: dialogField('foundations'),
  nodeId: { ref: 'node', as: 'node' }, name: f(text()), kind: f(oneOf('isolated', 'combined', 'strip', 'mat', 'pileCap')),
  B: f(side, { required: true }), L: f(side, { required: true }), thickness: f(side), rotationDeg: f(deg, { as: 'rotation_deg' }),
  eccentricityB: f(m), eccentricityL: f(m), anchor: f(list(CENTRE, { exact: 2 })), columnElementId: { ref: 'member', as: 'column' },
  pedestal: f(object({ B: side, L: side, height: side }, ['B', 'L', 'height'])), concreteMaterialId: { ref: 'material', as: 'material' }, rebarMaterialId: { ref: 'material', as: 'rebar_material' },
  cover: f(num('m', { above: 0, max: 0.5 })), foundingElevation: f(num('elevation of the underside, m'), { as: 'founding_elevation' }), soilProfileId: { ref: 'soil', as: 'soil' },
  supportedNodeIds: { ref: 'node', as: 'other_nodes', many: true }, wallGroupId: { ref: 'group', as: 'wall_group' },
  straps: f(list(object({ toFootingId: int('footing id', 1), nodeId: int('node id', 1), b: side, h: side }, ['toFootingId']))),
  balanced: f(object({ by: oneOf('structure'), height: side }, ['by'])),
  piles: f(object({ count: int('piles', 1), diameter: side, length: side, spacing: side }, ['count', 'diameter', 'length', 'spacing'])),
} satisfies Table<Footing>;

const kPa = num('kPa', { min: 0 });
export const SOIL = {
  id: ID, name: f(text(), { required: true }),
  bearing: f(object({ allowableBearingKPa: num('service pressure, kPa', { above: 0 }), edgeFactor: num('', { min: 1, max: 1.5 }) }, ['allowableBearingKPa'])),
  unitWeightKNm3: f(num('kN/m³', { above: 0 }), { as: 'unit_weight' }), subgradeModulusKNm3: f(num('kN/m³', { above: 0 }), { as: 'subgrade_modulus' }), groundwaterDepthM: f(num('m below grade', { min: 0 }), { as: 'groundwater_depth' }),
  strata: f(list(object({ name: text(), thickness: side, shaftFrictionKPa: kPa, tipResistanceKPa: kPa }, ['name', 'thickness', 'shaftFrictionKPa', 'tipResistanceKPa']))),
  provenance: f(object({ source: oneOf('report', 'assumed'), reference: text('the study it comes from') }, ['source'], { reference: '' })),
} satisfies Table<SoilProfile>;

const DEFLECTION = object({
  scope: anyOf(object({ kind: oneOf('memberKind'), value: oneOf('beam', 'column') }, ['kind', 'value']), object({ kind: oneOf('members'), ids: list(int('member id', 1), { min: 1 }) }, ['kind', 'ids']), object({ kind: oneOf('group'), groupId: int('group id', 1) }, ['kind', 'groupId'])),
  n: num('the limit is L/n', { above: 0 }), direction: oneOf('resultant', 'localY', 'localZ'),
}, ['scope', 'n'], { direction: 'resultant' });
const SELF_WEIGHT = object({ case: anyOf(int('case id', 1), text('case name')), factor: num('−1 is gravity'), direction: oneOf('X', 'Y', 'Z') }, ['case'], { factor: -1, direction: 'Z' });
const PERSON = object({ name: text(), date: text() }, ['name']);
const BAYS = object({ x: list(m, { min: 1 }), y: list(m, { min: 1 }), levels: list(object({ name: text(), z: m }, ['z']), { min: 1 }) });

const BARS = list(num('mm', { min: 4, max: 60 }), { min: 1 }), COVER = num('m, clear', { above: 0, max: 0.2 });
const DESIGN = object({
  rebarGrade: text(), rebarFy: num('MPa', { above: 0 }), covers: object({ beam: COVER, column: COVER, slab: COVER, wall: COVER, footing: COVER }),
  longDiametersMm: BARS, stirrupDiametersMm: BARS, stirrupDiaMm: num('mm', { min: 4, max: 32 }), slabDiametersMm: BARS, wallDiametersMm: BARS, maxAggregateMm: num('mm', { above: 0 }),
  presumedBearingKPa: num('kPa', { above: 0 }), foundingElevation: m, columnEndZones: bool('denser ties at the ends of every column'),
});
const COMBOS = list(anyOf(int('combination id', 1), text('combination name')), { min: 1 });
const RESULT = own('the app\'s own record'), ENTITY = own('changed as its own entity');
/** The settings of the project, and where everything else a project keeps is changed. */
export const PROJECT = {
  name: f(text()), deflectionLimits: f(list(DEFLECTION), { as: 'deflection_limits' }),
  analysis: f(object({ selfWeight: list(SELF_WEIGHT), combinationMethod: oneOf('solveEach', 'superpose'), perCombination: oneOf('linear', 'pdelta'), shearDeformation: oneOf('none'), beamTorsion: factor, eigenDivisions: oneOf(...EIGEN_DIVISION_CHOICES) })),
  projectInfo: f(object({ client: text(), job: text(), jobNumber: text(), site: text(), designer: PERSON, checker: PERSON, approver: PERSON }), { as: 'info' }),
  grid: f(BAYS),
  massSource: f(list(object({ case: anyOf(int('case id', 1), text('case name')), factor: num('', { min: 0 }) }, ['case', 'factor'])), { as: 'mass_source' }),
  nodes: ENTITY, materials: ENTITY, sections: ENTITY, elements: ENTITY, supports: ENTITY, loads: ENTITY, loadCases: ENTITY, combinations: ENTITY, plates: ENTITY, quads: ENTITY, constraints: ENTITY, connectors: ENTITY, groups: ENTITY,
  analysisMode: own('the workspace'), drawPlane2D: own('the workspace'), presentation3D: own('the workspace'), localAxisConvention: RESULT, nextId: RESULT,
  provenance: RESULT, revisions: RESULT, exports: RESULT, manualEdits: RESULT, solvedWith: RESULT, pendingRecheckNotice: RESULT, footprintLinks: RESULT, coverDefaults: RESULT,
  dynamics: dialogField('timeHistory'), notes: f(list(object({ at: list(m, { exact: 3 }), text: text('text', 500) }, ['at', 'text']))), underlays: dialogField('act-templates'), views: dialogField('view'), resultScopes: f(list(object({ name: text(), combinations: COMBOS }, ['name', 'combinations'])), { as: 'envelopes' }), combinationRules: own('written as combinations'),
  designData: f(DESIGN, { as: 'design' }), designDecisions: dialogField('design_concrete'), detailing: own('kept by the 3D detailing'), jointDesigns: dialogField('design_joints'),
  footings: ENTITY, geotechnical: own('changed as soil'), footingMatPreferences: dialogField('foundations'),
  codeSettings: dialogField('act-regulations'), regulations: dialogField('use_codes'),
} satisfies Table<ModelSnapshot>;

export const nameOf = (key: string, field: Field): string => ('as' in field && field.as) || key;
export const writable = (table: Record<string, Field>): Array<[key: string, field: Exclude<Field, { own: string }>]> =>
  Object.entries(table).filter((e): e is [string, Exclude<Field, { own: string }>] => !('own' in e[1]));

export function fieldDoc(table: Record<string, Field>): string {
  return writable(table).map(([key, field]) => {
    const doc = 'ref' in field ? `${field.ref}${field.many ? ' ids' : ''}` : field.kind.doc;
    return `${nameOf(key, field)}${field.required ? '*' : ''}: ${doc}`;
  }).join('; ');
}
