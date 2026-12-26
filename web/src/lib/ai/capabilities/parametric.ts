/**
 * The app's own generators as tools for the AI: a steel shed, a truss, and the structures of the
 * Generators panel (vaults, domes, space trusses, frames, grids…). The AI chooses parameters and
 * profiles; the geometry is the generator's, the same tested code the panel runs, so a shed comes
 * out with its bracing, purlins and supports where the generator puts them, not where a model
 * writing members one by one happened to.
 *
 * The roof loads are written onto the generated model: a superimposed dead load and a roof live
 * load, in kN/m², on the purlins by their tributary width, or on the top-chord panel points when
 * there are none. Self-weight is the analysis's (`placeGenerated`).
 *
 * Pure: no store. The tool's answer is parsed into a `GeneratedSpec`, and `buildGenerated` makes
 * the model the store then takes in one step.
 */
import { craneCaseCount, estimatedWheelLoadKn, stationPositions, DEFAULT_WHEEL_BASE_M, WHEEL_PATCH } from '../crane-loads';
import { AiActionError } from './limits';
import { parseSite, siteSchema, type Site } from '../site';
import { projectAids, type ProjectAids } from '../project-aids';
import { footbridgeSections } from './footbridge-sections';
import { concreteColumns, concreteColumnsSaid, withConcreteColumns, type ConcreteColumns } from './concrete-columns';
import { ownBottomChordSections, ownColumnSections, withChordTies } from './chord-ties';
import { isPlainObject } from './actions';
import { profileCalled } from './profile-names';
import { COLUMN_TAPER_SCHEMA, RAFTER_TAPER_SCHEMA, taperedName, taperEnds, type Varying, wantsTaper, withTapers } from './shed-taper';
import { t, tp } from '../../i18n';
import {
  DEFAULT_SHED_PARAMS, generateShed, validateShedParams, MAX_SHED_FRAMES, type ShedParams,
} from '../../engine/generators/shed';
import {
  DEFAULT_TRUSS_PARAMS, generateTruss, validateTrussParams, TRUSS_KINDS, WEB_PATTERNS, ARCH_CURVES,
  carriesRoof, type TrussParams, type Topology,
} from '../../engine/generators/truss-topology';
import {
  DEFAULT_STRUCTURE_PARAMS, STRUCTURE_FIELDS, STRUCTURE_KINDS, generateStructure, validateStructureParams,
  type StructureKind, type StructureParams,
} from '../../engine/generators/structures';
import { FOOTBRIDGE_WEBS, THROUGH_MIN_DEPTH_M, defaultFootbridge, generateFootbridge, validateFootbridge, type FootbridgeParams } from '../../engine/generators/footbridge';
import { emitModel, requiredRoles, defaultProfileSpec, type GeneratedModel } from '../../engine/generators/emit';
import { resolveProfile } from '../../engine/generators/profile-resolve';
import type { MemberRole } from '../../engine/generators/member-roles';
import { structuralGradeSource } from '../../grades/catalogue';


/** A catalogued hot-rolled grade by its id or designation ("F-24", "A36", "S275"), or null. */
export function steelGradeId(asked: unknown): string | null {
  if (typeof asked !== 'string' || !asked.trim()) return null;
  const q = asked.trim().toLowerCase().replace(/\s+/g, '');
  const all = structuralGradeSource.list({ family: 'hot-rolled' } as never);
  const hit = all.find((g) => g.id === asked) ?? all.find((g) => g.designation.toLowerCase().replace(/\s+/g, '') === q);
  return hit?.id ?? null;
}

export const CREATE_SHED_TOOL = 'create_shed';
export const CREATE_TRUSS_TOOL = 'create_roof_truss';
export const CREATE_STRUCTURE_TOOL = 'create_structure';
export const CREATE_FOOTBRIDGE_TOOL = 'create_footbridge';
export const PARAMETRIC_TOOLS: readonly string[] = [CREATE_SHED_TOOL, CREATE_TRUSS_TOOL, CREATE_STRUCTURE_TOOL, CREATE_FOOTBRIDGE_TOOL];

/** Load cases of a cleared model (`defaultLoadCases`): dead and live. */
const DEAD_CASE = 1;
const LIVE_CASE = 2;

/** A roof's superimposed dead load when none is given: sheeting, insulation and fixings, kN/m². */
export const ROOF_DEAD_DEFAULT = 0.25;

/** A footbridge deck's superimposed dead load when none is given: grating or plate, and railings, kN/m². */
export const FOOTBRIDGE_DEAD_DEFAULT = 1;
/** The pedestrian load when none is given: 90 psf of the AASHTO pedestrian bridge guide, kN/m². */
export const FOOTBRIDGE_LIVE_DEFAULT = 4.3;

export type GeneratorId = 'shed' | 'truss' | 'footbridge' | StructureKind;

export interface GeneratedSpec {
  kind: 'generated';
  generator: GeneratorId;
  /** The generator's own parameters. */
  params: ShedParams | TrussParams | FootbridgeParams | StructureParams;
  /** Profile name per role, every role the topology uses. */
  profiles: Partial<Record<MemberRole, string>>;
  /** Roles whose profile the AI named. */
  profilesGiven: MemberRole[];
  /** Profiles the AI named that the catalogue does not have, and the one used instead. */
  replaced: Array<{ role: MemberRole; asked: string; used: string }>;
  /** Roof loads, kN/m² (null: the structure takes none, as a vault or a frame from `create_structure`). */
  deadLoad: number | null;
  liveLoad: number | null;
  /** Distance between trusses, for a truss on its own: its loaded width, m. */
  spacingM?: number;
  /** The catalogued steel grade (`structuralGradeSource`). */
  gradeId: string;
  /** A grade the AI named that the catalogue does not have. */
  gradeAsked?: string;
  /** Where a shed stands, for its wind and earthquake. */
  site?: Site;
  /** A shed's columns of reinforced concrete, in place of their steel profile. */
  concrete?: ConcreteColumns;
  /** Its rafters and columns of variable section, by the plates at their two ends. */
  varying?: Varying;
  /** Tube members' end joints declared welded all around (U = 1): a stated hypothesis of the knowledge path. */
  tubeJoints?: 'perimeter';
}

const fail = (detail: string): never => { throw new AiActionError(tp('ai.bld.bad', { detail })); };

function num(v: unknown, name: string, fallback?: number): number {
  if (v === undefined || v === null) {
    if (fallback === undefined) fail(`${name} is required`);
    return fallback!;
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${name} must be a number`);
  return v as number;
}
const int = (v: unknown, name: string, fallback?: number) => Math.round(num(v, name, fallback));
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
function oneOf<T extends string>(v: unknown, options: readonly T[], name: string, fallback: T): T {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'string' || !(options as readonly string[]).includes(v)) fail(`${name} must be one of ${options.join(', ')}`);
  return v as T;
}
const obj = (v: unknown): Record<string, unknown> => (isPlainObject(v) ? v : {});

function loadOf(v: unknown, name: string, fallback: number): number {
  const q = num(v, name, fallback);
  if (q < 0 || q > 20) fail(`${name} must be between 0 and 20 kN/m²`);
  return q;
}

function trussOf(o: Record<string, unknown>, spanM: number): TrussParams {
  const variableSection = wantsTaper(o.taper), kind = oneOf(o.kind, TRUSS_KINDS, 'truss.kind', variableSection ? 'rolledPortal' : DEFAULT_TRUSS_PARAMS.kind);
  if (variableSection && kind !== 'rolledPortal') fail(`truss.taper is a solid-web rafter's, and kind is "${kind}", a lattice: give kind "rolledPortal", or shape the lattice with its depths`);
  const panels = int(o.panels_per_half, 'truss.panels_per_half', Math.max(2, Math.round(spanM / 2 / 1.5)));
  return {
    ...DEFAULT_TRUSS_PARAMS,
    spanM,
    kind,
    ...(kind === 'rolledPortal' ? { rafterPanels: panels, ...(variableSection ? { variableSection } : {}) } : {}),
    webPattern: oneOf(o.web, WEB_PATTERNS, 'truss.web', DEFAULT_TRUSS_PARAMS.webPattern),
    archCurve: oneOf(o.arch_curve, ARCH_CURVES, 'truss.arch_curve', DEFAULT_TRUSS_PARAMS.archCurve),
    riseM: num(o.rise_m, 'truss.rise_m', Math.max(0.3, Math.round(spanM * 0.1 * 10) / 10)),
    endDepthM: num(o.end_depth_m, 'truss.end_depth_m', Math.max(0.4, Math.round(spanM / 20 * 10) / 10)),
    depthM: num(o.depth_m, 'truss.depth_m', Math.max(0.5, Math.round(spanM / 12 * 10) / 10)),
    plateauM: num(o.plateau_m, 'truss.plateau_m', 0),
    panelsPerHalf: panels,
    halfTruss: bool(o.monopitch, false),
    subdivideDiagonals: bool(o.subdivide_diagonals, false),
  };
}

function problems(list: Array<{ key: string; params?: Record<string, unknown> }>): void {
  if (list.length) fail(list.map((p) => `${p.key}${p.params ? ` ${JSON.stringify(p.params)}` : ''}`).join('; '));
}

/** A shape the validators let through can still have a point at infinity (a rise or depth vanishing against the span). */
function finite<T extends { nodes: ReadonlyArray<{ x: number; y: number }> }>(topology: T): T {
  const off = topology.nodes.find((n) => ![n.x, n.y, (n as { z?: number }).z ?? 0].every(Number.isFinite));
  if (off) fail('the geometry these values give has a point at infinity: give a larger span, rise or depth');
  return topology;
}

/** A first profile per role, by span and spacing, for the AI to start from and the design to change. */
export function startingProfiles(generator: GeneratorId, p: { spanM?: number; bayM?: number; heightM?: number }): Record<MemberRole, string> {
  const span = p.spanM ?? 12, bay = p.bayM ?? 6, h = p.heightM ?? 6;
  const pick = (v: number, steps: Array<[number, string]>) => steps.find(([max]) => v <= max)?.[1] ?? steps.at(-1)![1];
  return {
    chord: generator === 'footbridge' ? pick(span, [[12, 'IPE 140'], [20, 'IPE 180'], [30, 'IPE 220'], [Infinity, 'IPE 270']]) : pick(span, [[12, 'IPE 100'], [18, 'IPE 120'], [24, 'IPE 140'], [30, 'IPE 160'], [Infinity, 'IPE 200']]),
    post: pick(span, [[18, 'L 50x50x5'], [Infinity, 'L 60x60x6']]),
    diagonal: pick(span, [[18, 'L 50x50x5'], [Infinity, 'L 60x60x6']]),
    rafter: pick(span, [[10, 'IPE 220'], [15, 'IPE 300'], [20, 'IPE 360'], [Infinity, 'IPE 450']]),
    column: pick(Math.max(span / 2.5, h), [[6, 'HEB 160'], [8, 'HEB 200'], [10, 'HEB 240'], [Infinity, 'HEB 300']]),
    beam: generator === 'shed' ? 'IPE 200'
      : generator === 'footbridge' ? pick(bay, [[2, 'IPE 140'], [3, 'IPE 180'], [4, 'IPE 220'], [Infinity, 'IPE 270']])
      : pick(span, [[5, 'IPE 220'], [7, 'IPE 300'], [Infinity, 'IPE 360']]),
    purlin: pick(bay, [[5, 'UPN 100'], [6, 'UPN 120'], [7.5, 'UPN 140'], [Infinity, 'UPN 160']]),
    // Crosses in tension only (`designedAsBuilt`), of angles: a round-bar tie escapes D.1's slenderness limit only with a declared pretension.
    bracing: 'L 50x50x5',
    // A rolled runway beam about span/12 deep (L/10 to L/15), a bracket as heavy as a column head.
    craneBeam: pick(bay, [[5, 'IPE 400'], [6, 'IPE 450'], [7.5, 'IPE 550'], [Infinity, 'IPE 600']]),
    bracket: pick(bay, [[6, 'HEB 200'], [Infinity, 'HEB 260']]),
  };
}

/** Starting profiles that replace the generator's own, by role: the predimensioning's, when a caller has them. */
export interface ParseOptions {
  starting?: Partial<Record<MemberRole, string>>;
  /** What the project's codes were when it was asked for: the project's now when absent. */
  aids?: ProjectAids;
  /** The site already read, in place of the call's. */
  site?: Site;
}

function profilesFor(t: Topology, generator: GeneratorId, given: unknown, sizes: { spanM?: number; bayM?: number; heightM?: number }, starting: ParseOptions['starting'] = {}) {
  const start = { ...startingProfiles(generator, sizes), ...starting };
  const asked = obj(given);
  const profiles: Partial<Record<MemberRole, string>> = {};
  const profilesGiven: MemberRole[] = [];
  const replaced: GeneratedSpec['replaced'] = [];
  for (const role of requiredRoles(t)) {
    const given = typeof asked[role] === 'string' ? (asked[role] as string).trim() : '', name = given && (profileCalled(given)?.name ?? given);
    if (name && resolveProfile(name)) { profiles[role] = name; profilesGiven.push(role); continue; }
    profiles[role] = start[role];
    if (name) replaced.push({ role, asked: given, used: start[role] });
  }
  return { profiles, profilesGiven, replaced };
}

function gradeOf(o: Record<string, unknown>, aids: ProjectAids): { gradeId: string; gradeAsked?: string } {
  const id = steelGradeId(o.steel_grade);
  return id ? { gradeId: id } : { gradeId: aids.steelGrade, ...(typeof o.steel_grade === 'string' && o.steel_grade.trim() ? { gradeAsked: o.steel_grade } : {}) };
}

/** The manufacturer's least wheel load, which cannot exceed the largest one given with it. */
function leastOf(c: Record<string, unknown>): number {
  const least = num(c.least_wheel_load_kn, 'crane.least_wheel_load_kn');
  if (least < 0) fail('crane.least_wheel_load_kn must not be negative');
  if (c.wheel_load_kn !== undefined && least > num(c.wheel_load_kn, 'crane.wheel_load_kn')) fail('crane.least_wheel_load_kn must not exceed crane.wheel_load_kn');
  // With no largest wheel load given, the app estimates it from the capacity: the least cannot exceed that either.
  if (c.wheel_load_kn === undefined && c.capacity_t !== undefined && least > estimatedWheelLoadKn(num(c.capacity_t, 'crane.capacity_t'))) {
    fail(`crane.least_wheel_load_kn must not exceed the largest wheel load estimated from the capacity, ${estimatedWheelLoadKn(num(c.capacity_t, 'crane.capacity_t'))} kN; give wheel_load_kn`);
  }
  return least;
}

/** A crane figure that must be a positive number when given (zero or negative is refused, not ignored). */
function positive(c: Record<string, unknown>, key: string): number | undefined {
  if (c[key] === undefined || c[key] === null) return undefined;
  const v = num(c[key], `crane.${key}`);
  if (!(v > 0)) fail(`crane.${key} must be greater than zero`);
  return v;
}

/** Most cranes the loads enumerate in every combination of their states: with three, the cases run into the thousands. */
export const MAX_ENUMERATED_CRANES = 2;

/** Refuses, with its count, an enumeration of crane positions past what the browser solves, before anything is drawn. */
function craneCost(cranes: number, frames: number): void {
  if (cranes <= MAX_ENUMERATED_CRANES) return;
  const positions = stationPositions(frames);
  const { column, runway } = craneCaseCount(cranes, positions);
  fail(`${cranes} cranes give ${column + runway} crane cases (every group of cranes in every state at ${positions} wheel positions over the frames), each in every combination with wind: too many to solve here. Tell the person this count, and ask which spans have a crane that may stand at the same frame as another (crane.in_spans, at most ${MAX_ENUMERATED_CRANES}), or to design the crane frames apart`);
}

/** Refuses a wheel base the runway cannot carry, before the runway is drawn (no loads would follow). */
function craneFits(c: NonNullable<ShedParams['crane']>, runwayM: number): void {
  const base = c.wheelBaseM ?? DEFAULT_WHEEL_BASE_M;
  if (!(base > WHEEL_PATCH)) fail(`crane.wheel_base_m must be more than ${WHEEL_PATCH} m`);
  if (base > runwayM + 1e-9) fail(`crane.wheel_base_m of ${base} m does not fit on the ${runwayM} m runway (frames − 1 bays of bay_m): ask for the end-truck wheel base, or more frames`);
}

/**
 * Refuses a crane's figures that no crane can have together: the four static wheel loads with the
 * trolley at one rail carry the bridge, the trolley and the lifted load (§4.9.1), so the bridge they
 * leave must weigh something, and the wheels' difference across the bridge cannot exceed half the
 * moving load (the trolley at a rail).
 */
function craneConsistent(c: NonNullable<ShedParams['crane']>): void {
  const G = 9.81, cap = c.capacityT!, trolley = c.trolleyT ?? 0;
  const largest = c.wheelLoadKn ?? estimatedWheelLoadKn(cap);
  const moving = ((cap + trolley) * G) / 2;
  const least = c.leastWheelLoadKn ?? largest - moving;
  if (!(least > 0)) fail(`crane: a largest wheel load of ${largest} kN cannot carry ${cap} t lifted${c.trolleyT !== undefined ? ` and a ${trolley} t trolley` : ''} on two wheels (it leaves the far rail's wheels ${least.toFixed(1)} kN): check the data sheet's wheel load and capacity`);
  if (largest - least > moving + 1e-6) fail(`crane: the wheel loads differ by ${(largest - least).toFixed(1)} kN, more than half the lifted load and trolley (${moving.toFixed(1)} kN) can make them differ: check the data sheet's least wheel load${c.trolleyT === undefined ? ' and give the trolley weight' : ''}`);
  const bridge = (2 * (largest + least)) / G - cap - trolley;
  if (!(bridge > 0)) fail(`crane: the wheel loads (${largest} and ${least} kN) carry less than the ${cap} t lifted and the ${trolley} t trolley, leaving no bridge weight: check the data sheet`);
}

function craneOf(raw: unknown, spans = 1): ShedParams['crane'] {
  if (raw === undefined || raw === null || raw === false) return null;
  const c = obj(raw);
  const operation = c.operation === undefined ? undefined : oneOf(c.operation, ['cab', 'pendant', 'hand'] as const, 'crane.operation', 'cab');
  const serviceClass = c.service_class === undefined || c.service_class === null ? undefined : oneOf(c.service_class, ['A', 'B', 'C', 'D', 'E', 'F'] as const, 'crane.service_class', 'C');
  for (const key of ['capacity_t', 'wheel_load_kn', 'wheel_base_m', 'bracket_m'] as const) positive(c, key);
  if (c.trolley_t !== undefined && c.trolley_t !== null && !(num(c.trolley_t, 'crane.trolley_t') >= 0)) fail('crane.trolley_t must not be negative');
  let inSpans: number[] | undefined;
  if (c.in_spans !== undefined && c.in_spans !== null) {
    if (!Array.isArray(c.in_spans) || !c.in_spans.length || !c.in_spans.every((n) => Number.isInteger(n) && n >= 1 && n <= spans)) fail(`crane.in_spans must list spans from 1 to ${spans}`);
    inSpans = [...new Set(c.in_spans as number[])].sort((a, b) => a - b);
  }
  return {
    ...(inSpans ? { inSpans } : {}),
    railHeightM: num(c.rail_height_m, 'crane.rail_height_m'),
    ...(c.bracket_m !== undefined ? { bracketM: num(c.bracket_m, 'crane.bracket_m') } : {}),
    ...(c.capacity_t !== undefined ? { capacityT: num(c.capacity_t, 'crane.capacity_t') } : {}),
    ...(c.wheel_load_kn !== undefined ? { wheelLoadKn: num(c.wheel_load_kn, 'crane.wheel_load_kn') } : {}),
    ...(c.least_wheel_load_kn !== undefined ? { leastWheelLoadKn: leastOf(c) } : {}),
    ...(c.trolley_t !== undefined ? { trolleyT: num(c.trolley_t, 'crane.trolley_t') } : {}),
    ...(c.wheel_base_m !== undefined ? { wheelBaseM: num(c.wheel_base_m, 'crane.wheel_base_m') } : {}),
    ...(operation ? { operation } : {}),
    ...(serviceClass ? { serviceClass } : {}),
  };
}

export function parseShed(input: unknown, opts: ParseOptions = {}): { spec: GeneratedSpec; topology: Topology } {
  const o = obj(input);
  const spanM = num(o.span_m, 'span_m');
  const columns = obj(o.columns);
  const bracing = obj(o.bracing);
  const variableColumns = wantsTaper(columns.taper);
  const columnsOf = oneOf(columns.kind, ['solid', 'lattice', 'concrete'] as const, 'columns.kind', variableColumns ? 'solid' : 'lattice');
  if (variableColumns && columnsOf !== 'solid') fail(`columns.taper is a solid steel column's, and kind is "${columnsOf}": give kind "solid"`);
  const columnKind = columnsOf === 'lattice' ? 'lattice' : 'solid';
  const params: ShedParams = {
    ...DEFAULT_SHED_PARAMS,
    spanM,
    bayM: num(o.bay_m, 'bay_m'),
    spans: int(o.spans, 'spans', 1),
    frames: int(o.frames, 'frames'),
    clearHeightM: num(o.clear_height_m, 'clear_height_m'),
    columnKind,
    ...(variableColumns ? { variableColumns } : {}),
    column: {
      ...DEFAULT_SHED_PARAMS.column,
      widthM: num(columns.width_m, 'columns.width_m', Math.max(0.4, Math.round(spanM / 25 * 10) / 10)),
      lacing: oneOf(columns.lacing, ['zigzag', 'parallel'] as const, 'columns.lacing', 'zigzag'),
    },
    longitudinalBeams: bool(o.eave_beams, true),
    roof: true,
    truss: trussOf(obj(o.truss), spanM),
    purlins: bool(o.purlins, true),
    wallBracing: bool(bracing.walls, true),
    roofBracing: bool(bracing.roof, true),
    trussBracing: bool(bracing.between_trusses, true),
    bracingBays: oneOf(bracing.bays, ['end', 'all'] as const, 'bracing.bays', 'end'),
    fixedBase: bool(o.fixed_base, true),
    crane: craneOf(o.crane, int(o.spans, 'spans', 1)),
  };
  if (params.frames > MAX_SHED_FRAMES) fail(`frames must be at most ${MAX_SHED_FRAMES}`);
  // Without a capacity no crane case is made (the draft asks for it), so there is nothing to count.
  const loaded = !!params.crane?.capacityT && o.dead_load !== null;
  const cranes = params.crane ? params.crane.inSpans ?? Array.from({ length: params.spans ?? 1 }, (_, k) => k + 1) : [];
  if (loaded) craneCost(cranes.length, params.frames);
  if (loaded) craneFits(params.crane!, params.bayM * (params.frames - 1));
  if (loaded) craneConsistent(params.crane!);
  problems(validateShedParams(params) as never);
  const topology = finite(generateShed(params));
  const aids = opts.aids ?? projectAids();
  const site = opts.site ?? parseSite(o.site, aids.site.codes);
  const concrete = columnsOf === 'concrete' ? concreteColumns(columns, params.clearHeightM, aids.concreteGrade, aids.region) : undefined;
  const sized = profilesFor(topology, 'shed', o.profiles, { spanM, bayM: params.bayM, heightM: params.clearHeightM }, opts.starting);
  const varying: Varying = {
    ...(params.truss.variableSection ? { rafter: taperEnds('rafter', obj(o.truss).taper, sized.profiles.rafter!) } : {}),
    ...(variableColumns ? { column: taperEnds('column', columns.taper, sized.profiles.column!) } : {}),
  };
  return {
    topology,
    spec: {
      kind: 'generated', generator: 'shed', params, ...sized, ...(Object.keys(varying).length ? { varying } : {}), ...gradeOf(o, aids),
      deadLoad: loadOf(o.dead_load, 'dead_load', ROOF_DEAD_DEFAULT),
      liveLoad: loadOf(o.live_load, 'live_load', aids.roofLive.kNm2),
      ...(site ? { site } : {}),
      ...(concrete ? { concrete } : {}),
    },
  };
}

export function parseTruss(input: unknown, opts: ParseOptions = {}): { spec: GeneratedSpec; topology: Topology } {
  const o = obj(input);
  const spanM = num(o.span_m, 'span_m');
  const params = trussOf(o, spanM);
  problems(validateTrussParams(params) as never);
  const topology = finite(generateTruss(params));
  const spacingM = num(o.spacing_m, 'spacing_m', 5);
  const aids = opts.aids ?? projectAids();
  const sized = profilesFor(topology, 'truss', o.profiles, { spanM, bayM: spacingM }, opts.starting);
  return {
    topology,
    spec: {
      kind: 'generated', generator: 'truss', params, ...sized, ...(params.variableSection ? { varying: { rafter: taperEnds('rafter', o.taper, sized.profiles.rafter!) } } : {}), ...gradeOf(o, aids),
      deadLoad: loadOf(o.dead_load, 'dead_load', ROOF_DEAD_DEFAULT),
      liveLoad: loadOf(o.live_load, 'live_load', aids.roofLive.kNm2),
      spacingM,
    },
  };
}

export function parseFootbridge(input: unknown, opts: ParseOptions = {}): { spec: GeneratedSpec; topology: Topology } {
  const o = obj(input);
  const spanM = num(o.span_m, 'span_m');
  const base = defaultFootbridge(spanM);
  const depthM = num(o.depth_m, 'depth_m', base.depthM);
  const params: FootbridgeParams = {
    spanM,
    widthM: num(o.width_m, 'width_m', base.widthM),
    depthM,
    panels: int(o.panels, 'panels', Math.max(2, 2 * Math.round(spanM / depthM / 2))),
    web: oneOf(o.web, FOOTBRIDGE_WEBS, 'web', base.web),
    deck: oneOf(o.deck, ['bottom', 'top'] as const, 'deck', depthM >= THROUGH_MIN_DEPTH_M ? 'bottom' : 'top'),
  };
  problems(validateFootbridge(params) as never);
  const topology = finite(generateFootbridge(params)!);
  return {
    topology,
    spec: {
      kind: 'generated', generator: 'footbridge', params, ...profilesFor(topology, 'footbridge', o.profiles, { spanM, bayM: params.widthM }), ...gradeOf(o, opts.aids ?? projectAids()),
      deadLoad: loadOf(o.dead_load, 'dead_load', FOOTBRIDGE_DEAD_DEFAULT),
      liveLoad: loadOf(o.live_load, 'live_load', FOOTBRIDGE_LIVE_DEFAULT),
    },
  };
}

export function parseStructure(input: unknown, opts: ParseOptions = {}): { spec: GeneratedSpec; topology: Topology } {
  const o = obj(input);
  const kind = oneOf(o.kind, STRUCTURE_KINDS, 'kind', 'spaceFrame');
  const given = obj(o.params);
  const params: StructureParams = { ...DEFAULT_STRUCTURE_PARAMS[kind] };
  for (const f of STRUCTURE_FIELDS[kind]) {
    const v = given[f.key];
    if (v === undefined) continue;
    if (f.type === 'bays') params[f.key] = Array.isArray(v) ? v.join('; ') : String(v);
    else if (f.type === 'bool') params[f.key] = !!v;
    else if (f.type === 'select') params[f.key] = String(v);
    else params[f.key] = num(v, `params.${f.key}`);
  }
  problems(validateStructureParams(kind, params) as never);
  const generated = generateStructure(kind, params);
  if (!generated) fail(`the ${kind} parameters make no structure`);
  const topology = finite(generated!);
  return {
    topology: topology!,
    spec: { kind: 'generated', generator: kind, params, ...profilesFor(topology!, kind, o.profiles, {}), ...gradeOf(o, opts.aids ?? projectAids()), deadLoad: null, liveLoad: null },
  };
}

/** The generated model with its roof loads, as the store takes it. */
export function buildGenerated(spec: GeneratedSpec, topology: Topology, name: string): GeneratedModel {
  const profiles = Object.fromEntries(Object.entries(spec.profiles).map(([role, p]) => [role, defaultProfileSpec(p!)]));
  const grade = structuralGradeSource.byId(spec.gradeId);
  const material = grade ? { name: grade.designation, e: grade.eMPa, nu: grade.nu, rho: grade.rhoKNM3, fy: grade.fyMPa, gradeId: grade.id } : undefined;
  const emitted = emitModel(topology, { name, ...withTapers(profiles, spec.varying), ...(material ? { material } : {}) });
  // The emitter carries no ultimate strength; the steel check needs it and reads it nowhere else.
  const withGrade = grade ? { ...emitted, json: { ...emitted.json, materials: emitted.json.materials.map((m) => ({ ...m, fu: grade.fuMPa })) } } : emitted;
  const detailed = designedAsBuilt(spec.concrete ? withConcreteColumns(withGrade.json, topology, spec.concrete) : withGrade.json, topology);
  // A footbridge's crosses are angles that take compression too: with no lateral load a tension-only
  // pair carries nothing, and the trusses' ends would stand on nothing but pinned webs.
  const asBuilt = spec.generator === 'footbridge'
    ? { ...detailed, elements: detailed.elements.map(({ behaviour: _, ...e }) => e) }
    : detailed;
  const shed = spec.generator === 'shed' ? (spec.params as ShedParams) : null;
  const footbridge = spec.generator === 'footbridge' ? (spec.params as FootbridgeParams) : null;
  const g = footbridge ? { ...withGrade, json: footbridgeSections(asBuilt, topology, footbridge, spec.profiles.chord!) } : { ...withGrade, json: shed ? ownBottomChordSections(ownColumnSections(withChordTies(asBuilt, topology, shed.clearHeightM), topology, shed.clearHeightM), topology, shed.clearHeightM) : asBuilt };
  if (spec.deadLoad === null || spec.liveLoad === null) return g;
  if (spec.generator === 'footbridge') return { ...g, json: { ...g.json, loads: deckLoads(g.json, topology, spec.deadLoad, spec.liveLoad) } };
  const loads: GeneratedModel['json']['loads'] = [];
  let id = 1;
  const pushLine = (elementId: number, q: number, caseId: number) => {
    if (q > 0) loads.push({ type: 'distributed3d', data: { id: id++, elementId, qYI: 0, qYJ: 0, qZI: -q, qZJ: -q, frame: 'global', caseId } });
  };
  const pushPoint = (nodeId: number, p: number, caseId: number) => {
    if (p > 0) loads.push({ type: 'nodal3d', data: { id: id++, nodeId, fx: 0, fy: 0, fz: -p, mx: 0, my: 0, mz: 0, caseId } });
  };
  const nodes = new Map(g.json.nodes.map((n) => [n.id, n]));
  const purlins = g.json.elements.filter((_, k) => carriesRoof(topology.members[k]));
  if (purlins.length) {
    const lineOf = (e: (typeof purlins)[number]) => nodes.get(e.nodeI)!;
    const stations = [...new Map(purlins.map((e) => { const n = lineOf(e); return [`${n.x.toFixed(3)}:${n.z.toFixed(3)}`, n]; })).values()].sort((a, b) => a.x - b.x);
    const widths = tributaries(stations.map((n) => [n.x, n.z] as [number, number]));
    for (const e of purlins) {
      const n = lineOf(e);
      const k = stations.findIndex((s) => Math.abs(s.x - n.x) < 1e-6 && Math.abs(s.z - n.z) < 1e-6);
      pushLine(e.id, spec.deadLoad * widths.slope[k]!, DEAD_CASE);
      pushLine(e.id, spec.liveLoad * widths.plan[k]!, LIVE_CASE);
    }
  } else {
    const top = topChordNodes(g, topology);
    const frameYs = [...new Set(top.map((n) => +n.y.toFixed(3)))].sort((a, b) => a - b);
    const along = frameYs.length > 1 ? tributaries(frameYs.map((y) => [y, 0] as [number, number])).plan : [spec.spacingM ?? 5];
    for (const y of frameYs) {
      const row = top.filter((n) => Math.abs(n.y - y) < 1e-3).sort((a, b) => a.x - b.x);
      const w = tributaries(row.map((n) => [n.x, n.z] as [number, number]));
      const wy = along[frameYs.indexOf(y)]!;
      row.forEach((n, k) => {
        pushPoint(n.id, spec.deadLoad! * w.slope[k]! * wy, DEAD_CASE);
        pushPoint(n.id, spec.liveLoad! * w.plan[k]! * wy, LIVE_CASE);
      });
    }
  }
  return { ...g, json: { ...g.json, loads } };
}

/**
 * The generated members as a light steel shed is detailed, so the code checks read what is built:
 *
 *  - a purlin runs continuous over the frames: the sheeting holds its top flange, its sag rod at
 *    midspan its bottom flange and its weak axis there;
 *  - a lone brace in a vertical panel gets the panel's other diagonal, and the two diagonals of a
 *    braced panel take tension only, the one under compression buckling out of the way.
 */
export function designedAsBuilt(json: GeneratedModel['json'], t: Topology): GeneratedModel['json'] {
  const at = new Map(json.nodes.map((n) => [n.id, n]));
  const key = (x: number, y: number, z: number) => `${x.toFixed(4)}:${y.toFixed(4)}:${z.toFixed(4)}`;
  const nodeAt = new Map(json.nodes.map((n) => [key(n.x, n.y, n.z), n.id]));
  const role = (k: number) => t.members[k]?.role;
  const length = (e: (typeof json.elements)[number]) => { const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!; return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); };
  // A purlin runs continuous over the frames, its joint to each truss holding the truss upright. Its
  // top flange is held by the sheeting, and its sag rod at midspan holds it across the roof: the
  // bottom flange, compressed over the frames, is held there, and its weak-axis buckling length is half the span.
  const elements = json.elements.map((e, k) => (role(k) === 'purlin'
    ? { ...e, bracing: { ...(e as { bracing?: object }).bracing, bottom: [length(e) / 2], Ly: length(e) / 2 } }
    : e));
  const mid = (e: (typeof elements)[number]) => {
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!;
    return key((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  const byMid = new Map<string, number[]>();
  elements.forEach((e, k) => { if (role(k) === 'bracing') (byMid.get(mid(e)) ?? byMid.set(mid(e), []).get(mid(e))!).push(k); });
  const ends = new Set(elements.map((e) => `${Math.min(e.nodeI, e.nodeJ)}-${Math.max(e.nodeI, e.nodeJ)}`));
  let nextId = Math.max(0, ...elements.map((e) => e.id)) + 1;
  const added: typeof elements = [];
  const crossed = new Set<number>();
  for (const ks of byMid.values()) {
    if (ks.length === 2) { ks.forEach((k) => crossed.add(k)); continue; }
    if (ks.length !== 1) continue;
    const e = elements[ks[0]!]!, a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!;
    // The panel's other diagonal. A brace from one frame to the next keeps its stations on the two
    // frames and swaps frames, whatever slope the panel has; one in a frame's plane swaps heights.
    const across = Math.abs(a.y - b.y) > 1e-6;
    const c = nodeAt.get(across ? key(b.x, a.y, b.z) : key(a.x, a.y, b.z));
    const d = nodeAt.get(across ? key(a.x, b.y, a.z) : key(b.x, b.y, a.z));
    const pair = c !== undefined && d !== undefined ? [c, d] : null;
    if (!pair || ends.has(`${Math.min(pair[0]!, pair[1]!)}-${Math.max(pair[0]!, pair[1]!)}`)) continue;
    crossed.add(ks[0]!);
    added.push({ ...e, id: nextId++, nodeI: pair[0]!, nodeJ: pair[1]!, behaviour: 'tensionOnly' as const });
  }
  return {
    ...json,
    elements: [...elements.map((e, k) => (crossed.has(k) ? { ...e, behaviour: 'tensionOnly' as const } : e)), ...added],
  };
}

/** Each station's share of the line through them: half the way to each neighbour, along the slope and in plan. */
function tributaries(points: Array<[number, number]>): { slope: number[]; plan: number[] } {
  const seg = points.slice(1).map((p, k) => ({ slope: Math.hypot(p[0] - points[k]![0], p[1] - points[k]![1]), plan: Math.abs(p[0] - points[k]![0]) }));
  const at = (k: number, key: 'slope' | 'plan') => ((seg[k - 1]?.[key] ?? 0) + (seg[k]?.[key] ?? 0)) / 2;
  return { slope: points.map((_, k) => at(k, 'slope')), plan: points.map((_, k) => at(k, 'plan')) };
}

/** The panel points of each frame's roof line: the nodes of its chords and rafters with none of them above. */
function topChordNodes(g: GeneratedModel, t: Topology) {
  const at = new Map(g.json.nodes.map((n) => [n.id, n])), frames = new Map<string, Array<[Node, Node]>>();
  type Node = (typeof g.json.nodes)[number];
  g.json.elements.forEach((e, k) => {
    const role = t.members[k]?.role, a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!;
    if ((role !== 'chord' && role !== 'rafter') || Math.abs(a.x - b.x) < 1e-6) return;
    const y = a.y.toFixed(3);
    (frames.get(y) ?? frames.set(y, []).get(y)!).push(a.x < b.x ? [a, b] : [b, a]);
  });
  return [...frames.values()].flatMap((bars) => [...new Set(bars.flat())].filter((n) => !bars.some(([a, b]) => n.x > a.x - 1e-6 && n.x < b.x + 1e-6 && a.z + ((b.z - a.z) * (n.x - a.x)) / (b.x - a.x) > n.z + 1e-6)));
}

/**
 * A footbridge deck's loads on its floor beams: each carries the deck halfway to the next one on
 * either side, as a line load along it.
 */
export function deckLoads(json: GeneratedModel['json'], t: Topology, dead: number, live: number): GeneratedModel['json']['loads'] {
  const at = new Map(json.nodes.map((n) => [n.id, n]));
  const beams = json.elements.filter((_, k) => t.members[k]?.role === 'beam');
  const xs = [...new Set(beams.map((e) => +at.get(e.nodeI)!.x.toFixed(4)))].sort((a, b) => a - b);
  const share = (x: number) => {
    const k = xs.indexOf(+x.toFixed(4));
    return ((k > 0 ? x - xs[k - 1]! : 0) + (k < xs.length - 1 ? xs[k + 1]! - x : 0)) / 2;
  };
  const loads: GeneratedModel['json']['loads'] = [];
  let id = 1;
  for (const e of beams) {
    const w = share(at.get(e.nodeI)!.x);
    for (const [q, caseId] of [[dead * w, DEAD_CASE], [live * w, LIVE_CASE]] as const) {
      if (q > 0) loads.push({ type: 'distributed3d', data: { id: id++, elementId: e.id, qYI: 0, qYJ: 0, qZI: -q, qZJ: -q, frame: 'global', caseId } });
    }
  }
  return loads;
}

export function generatedName(spec: GeneratedSpec): string {
  if (spec.generator === 'footbridge') return tp('ai.gen.footbridgeName', { span: (spec.params as FootbridgeParams).spanM });
  if (spec.generator === 'shed') {
    const p = spec.params as ShedParams;
    return `${t('generator.ui.kindShed')} ${+((p.spans ?? 1) * p.spanM).toFixed(2)} × ${+(p.bayM * (p.frames - 1)).toFixed(2)} m`;
  }
  if (spec.generator === 'truss') return `${t('generator.ui.kindTruss')} ${(spec.params as TrussParams).spanM} m`;
  return t(`generator.structure.${spec.generator}`);
}

/** How many members the model gets: the generator's and the braces and ties it is detailed with. */
export const memberCount = (spec: GeneratedSpec, topology: Topology): number => buildGenerated(spec, topology, '').json.elements.length;

const named = (name: string, tapered: unknown) => (tapered ? taperedName(name) : name);

/** One line for the chat: what was generated and how many members. */
export function generatedSummary(spec: GeneratedSpec, topology: Topology, members = memberCount(spec, topology)): string {
  if (spec.generator === 'shed') {
    const p = spec.params as ShedParams;
    const shed = tp('ai.gen.shedSummary', {
      span: p.spanM, frames: p.frames, bay: p.bayM, height: p.clearHeightM,
      truss: named(t(`generator.truss.${p.truss.kind}`), spec.varying?.rafter), columns: spec.concrete ? concreteColumnsSaid(spec.concrete) : named(t(p.columnKind === 'solid' ? 'generator.ui.columnSolid' : 'generator.ui.columnLattice'), spec.varying?.column),
      members,
    });
    const multi = (p.spans ?? 1) > 1 ? ` ${tp('ai.gen.shedSpans', { spans: p.spans ?? 1, width: (p.spans ?? 1) * p.spanM })}` : '';
    return p.crane
      ? `${shed}${multi} ${tp('ai.gen.shedCrane', { rail: p.crane.railHeightM, support: t(p.columnKind === 'solid' ? 'ai.gen.craneOnBrackets' : 'ai.gen.craneOnLegs') })}`
      : `${shed}${multi}`;
  }
  if (spec.generator === 'footbridge') {
    const p = spec.params as FootbridgeParams;
    return tp('ai.gen.footbridgeSummary', { span: p.spanM, width: p.widthM, depth: p.depthM, web: t(`generator.webPattern.${p.web}`), deck: t(`ai.gen.deck.${p.deck}`), members });
  }
  if (spec.generator === 'truss') {
    const p = spec.params as TrussParams;
    return tp('ai.gen.trussSummary', { truss: named(t(`generator.truss.${p.kind}`), spec.varying?.rafter), span: p.spanM, members });
  }
  return tp('ai.gen.structureSummary', { name: t(`generator.structure.${spec.generator}`), members });
}

/** The parsed tool call: what it asks for and the geometry, or null when the name is not one of these tools. */
export function parseParametric(name: string, input: unknown, opts: ParseOptions = {}): { spec: GeneratedSpec; topology: Topology } | null {
  if (name === CREATE_SHED_TOOL) return parseShed(input, opts);
  if (name === CREATE_TRUSS_TOOL) return parseTruss(input, opts);
  if (name === CREATE_STRUCTURE_TOOL) return parseStructure(input, opts);
  if (name === CREATE_FOOTBRIDGE_TOOL) return parseFootbridge(input, opts);
  return null;
}

/** The topology a spec makes again, as it was parsed: what the store places. */
export function topologyOf(spec: GeneratedSpec): Topology {
  if (spec.generator === 'shed') return generateShed(spec.params as ShedParams);
  if (spec.generator === 'truss') return generateTruss(spec.params as TrussParams);
  if (spec.generator === 'footbridge') return generateFootbridge(spec.params as FootbridgeParams)!;
  return generateStructure(spec.generator, spec.params as StructureParams)!;
}

const loadsSchema = (live: ProjectAids['roofLive']) => ({
  dead_load: { type: 'number', description: 'Superimposed dead load on the roof, kN/m² of roof surface (sheeting, insulation, fixings; self-weight is added by the app). Default 0.25' },
  live_load: { type: 'number', description: `Roof live load of maintenance, kN/m² of plan${live.code ? `, by ${live.code}` : ''}, unreduced. Default ${live.kNm2}` },
});
const profilesSchema = (roles: readonly MemberRole[]) => ({
  type: 'object',
  description: 'Catalogue profile per member role, e.g. "IPE 160", "HEB 200", "UPN 120", "L 50x50x5", "CF SHS 80x80x3", "RD 16" (round bar, for ties, whose slenderness limit is waived only where a pretension is declared, which the person does on each member). Leave a role out for the app\'s starting profile by span; the steel sheet checks and sizes members later, on the person\'s request',
  properties: Object.fromEntries(roles.map((r) => [r, { type: 'string' }])),
});
const steelGradeSchema = (id: string) => ({ type: 'string', description: `Steel grade by designation: F-24, F-26, F-36, A36, A572 Gr 50, S235, S275, S355, MR 250, E250… Default ${structuralGradeSource.byId(id)?.designation ?? id}` });
const TRUSS_SHAPE = {
  kind: { type: 'string', enum: [...TRUSS_KINDS], description: 'trapezoidal: sloped top chord over a flat bottom chord (an apex, or a flat top with plateau_m); parallelChord: both chords sloped and parallel; pratt: flat parallel chords (a girder); arch: curved top chord; rolledPortal: a solid-web rafter instead of a truss (portal frame)' },
  web: { type: 'string', enum: [...WEB_PATTERNS], description: 'Web members: pratt (diagonals in tension under gravity), howe, warren (no posts), x (cross-braced panels), k' },
  rise_m: { type: 'number', description: 'Ridge above eaves on the top chord, m (sets the roof slope with the span). Default span/10' },
  end_depth_m: { type: 'number', description: 'Depth between chords at the support, m (trapezoidal, arch). Default span/20' },
  depth_m: { type: 'number', description: 'Constant depth between chords, m (parallelChord, pratt). Default span/12' },
  plateau_m: { type: 'number', description: 'Flat length of top chord at the ridge, m (trapezoidal). Default 0' },
  panels_per_half: { type: 'integer', description: 'Panels in each half of the span: a purlin sits at each of their points, on a truss\'s top chord or on a solid-web rafter. Default about 1.5 m panels' },
  monopitch: { type: 'boolean', description: 'One slope across the span' },
  arch_curve: { type: 'string', enum: [...ARCH_CURVES] },
  taper: RAFTER_TAPER_SCHEMA,
};

/** The actions a site brings, each with the code it is computed by: "the wind (ASCE 7-22) and the snow (ASCE 7-22)". */
export function siteActions(aids: ProjectAids): string {
  const { wind, snow, seismic } = aids.site.titles;
  const list = [wind && `the wind (${wind})`, snow && `the snow or hail (${snow})`, seismic && `the earthquake (${seismic})`].filter((x): x is string => !!x);
  return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? 'the wind';
}

/** The three tools, for a space model (the shed and the structures) or any (the truss). */
export function parametricToolDefinitions(space: boolean, interpretation: Record<string, unknown>, pro = true, aids: ProjectAids = projectAids()) {
  const shed = {
    name: CREATE_SHED_TOOL,
    description: `Build a complete steel shed or warehouse (galpón, nave industrial) with the app's tested generator: transverse frames along Y spaced bay_m, each a roof truss (or a solid-web rafter) on two columns, with purlins, wall, roof and between-truss bracing and fixed bases. Use it for any shed, warehouse, hangar or industrial building; prefer it to create_model. Spans, heights and spacings are in metres. Then use edit_model for what the generator does not place (crane beams, mezzanines, openings). ${pro ? `Give site whenever the place is known: the app then loads the shed with ${siteActions(aids)} there and combines them by ${aids.site.titles.basis ?? 'the project\'s basis code'}. ` : ''}Replaces the model on the canvas`,
    input_schema: {
      type: 'object',
      properties: {
        span_m: { type: 'number', description: 'Transverse span between column centrelines, m: of each span when there are several' },
        spans: { type: 'integer', description: 'Equal spans side by side, sharing their interior columns (naves múltiples): the building is spans × span_m wide. Default 1' },
        bay_m: { type: 'number', description: 'Spacing between frames along the building, m' },
        frames: { type: 'integer', description: 'Number of transverse frames (length = bay_m × (frames − 1))' },
        clear_height_m: { type: 'number', description: 'Ground to the underside of the roof structure, m' },
        columns: { type: 'object', description: 'solid: a rolled steel profile. lattice: two steel chords and their lacing. concrete: reinforced concrete, rectangular, with the steel roof on it', properties: { kind: { type: 'string', enum: ['solid', 'lattice', 'concrete'] }, b: { type: 'number', description: 'Concrete column: width along the shed, m. Default 0.30 or height/20' }, h: { type: 'number', description: 'Concrete column: depth in the frame plane, m. Default 0.30 or height/12' }, concrete: { type: 'string', description: 'Concrete column: grade by designation. Default the project\'s' }, taper: COLUMN_TAPER_SCHEMA, width_m: { type: 'number', description: 'Lattice column width, m' }, lacing: { type: 'string', enum: ['zigzag', 'parallel'] } } },
        truss: { type: 'object', properties: TRUSS_SHAPE },
        purlins: { type: 'boolean', description: 'Purlins between frames at the top-chord panel points. Default true' },
        eave_beams: { type: 'boolean', description: 'Longitudinal beams tying the column heads to the wall bracing. Default true' },
        bracing: { type: 'object', properties: { walls: { type: 'boolean' }, roof: { type: 'boolean' }, between_trusses: { type: 'boolean' }, bays: { type: 'string', enum: ['end', 'all'] } }, description: 'All on in the end bays by default' },
        fixed_base: { type: 'boolean', description: 'Fixed column bases. Default true' },
        crane: {
          type: 'object',
          description: 'An overhead crane, when the shed has one. The app places the runway beams along both column lines, each simply supported over one bay at span/12 deep, at the rail height less beam and rail. On latticed columns the inner chord is the crane leg and ends at the runway seat, and the outer chord goes on to the truss as the column shaft. On solid columns the runway sits on a bracket. Choose the columns by the crane: a bracket on a solid column up to about 10 t (a wheel reaction of about 110 kN, at most about 20 t on a portal); latticed columns with the crane leg above that. Set clear_height_m from the hook height plus the crane above the hook plus clearance, never below the rail',
          properties: {
            rail_height_m: { type: 'number', description: 'Top of rail above the floor, m' },
            bracket_m: { type: 'number', description: 'Solid columns: column axis to runway axis, m. Default 0.5' },
            capacity_t: { type: 'number', description: 'Rated capacity, t' },
            wheel_load_kn: { type: 'number', description: 'Largest static wheel load, kN, from the manufacturer\'s data sheet. Ask for it with the capacity; when the person does not have it, leave it out and do not make one up: the app estimates it from the capacity and asks to confirm it' },
            in_spans: { type: 'array', items: { type: 'integer' }, description: 'Which spans (1-based, from the lower x) have a crane each, when not every span has one: only those spans get runway beams. Default: one crane in every span, each moving on its own. At most 2 cranes: their positions are enumerated in every combination of trolley side, lateral and braking senses' },
            least_wheel_load_kn: { type: 'number', description: 'Least static wheel load, kN, on the rail away from the trolley, from the manufacturer\'s data sheet. Leave it out when not given: the app estimates it and says so' },
            trolley_t: { type: 'number', description: 'Trolley and hoist, t, from the data sheet. Ask for it: without it the lateral force misses 20 % of it, and the draft says so' },
            wheel_base_m: { type: 'number', description: 'End-truck wheel base, m. Without it 3 m is assumed, and the draft says so' },
            operation: { type: 'string', enum: ['cab', 'pendant', 'hand'], description: 'Run from a cab or by radio, from a pendant, or by hand (hand-geared). Under CIRSOC 101-2025 the impact comes from this: 25 % cab or radio, 10 % pendant; hand is not in CIRSOC. Default cab' },
            service_class: { type: 'string', enum: ['A', 'B', 'C', 'D', 'E', 'F'], description: 'CMAA service class from the data sheet. Under ASCE 7-22 the impact comes from it (10 % for A–C, 25 % for D–F) and it is required: ask for it, never infer it from how the crane is run' },
          },
          required: ['rail_height_m'],
        },
        steel_grade: steelGradeSchema(aids.steelGrade),
        profiles: profilesSchema(['chord', 'post', 'diagonal', 'rafter', 'column', 'beam', 'purlin', 'bracing', 'craneBeam', 'bracket']),
        ...loadsSchema(aids.roofLive),
        // Wind and earthquake by code are PRO's.
        ...(pro ? { site: siteSchema(aids.site.codes, aids.site.titles) } : {}),
        interpretation,
      },
      required: ['span_m', 'bay_m', 'frames', 'clear_height_m', 'interpretation'],
    },
  };
  const truss = {
    name: CREATE_TRUSS_TOOL,
    description: 'Build one roof truss or lattice girder with the app\'s tested generator, in the XZ plane, pinned at one end and on a roller at the other, loaded at its top-chord panel points from the roof loads over spacing_m. Use it for a truss on its own; for a whole shed use create_shed',
    input_schema: {
      type: 'object',
      properties: { span_m: { type: 'number' }, ...TRUSS_SHAPE, steel_grade: steelGradeSchema(aids.steelGrade), spacing_m: { type: 'number', description: 'Distance to the neighbouring trusses: the loaded width, m. Default 5' }, profiles: profilesSchema(['chord', 'post', 'diagonal', 'rafter']), ...loadsSchema(aids.roofLive), interpretation },
      required: ['span_m', 'interpretation'],
    },
  };
  const structure = {
    name: CREATE_STRUCTURE_TOOL,
    description: `Build one of the app's generated structures: ${STRUCTURE_KINDS.join(', ')}. Bays are lists of lengths in m ("6; 6; 5", or "3x4" for three of 4 m). Fields per kind: ${STRUCTURE_KINDS.map((k) => `${k} (${STRUCTURE_FIELDS[k].map((f) => f.key).join(', ')})`).join('; ')}. It places no loads. Replaces the model on the canvas`,
    input_schema: {
      type: 'object',
      properties: { kind: { type: 'string', enum: [...STRUCTURE_KINDS] }, steel_grade: steelGradeSchema(aids.steelGrade), params: { type: 'object', description: 'The kind\'s fields' }, profiles: profilesSchema(['chord', 'post', 'diagonal', 'column', 'beam', 'bracing']), interpretation },
      required: ['kind', 'params', 'interpretation'],
    },
  };
  const footbridge = {
    name: CREATE_FOOTBRIDGE_TOOL,
    description: 'Build a steel truss footbridge (pasarela peatonal) with the app\'s tested generator: two flat trusses width_m apart along X, floor beams across at the deck chord\'s panel points, both chord planes braced, pinned at x = 0 and on rollers along X at the far end, the deck and pedestrian loads on the floor beams. A through truss (deck on the bottom chord, struts and bracing overhead) needs depth_m of at least 3 for headroom; below it the deck goes on the top chord. Prefer it to create_model for any footbridge or truss bridge. Replaces the model on the canvas',
    input_schema: {
      type: 'object',
      properties: {
        span_m: { type: 'number', description: 'Between bearings, m' },
        width_m: { type: 'number', description: 'Between the trusses\' centrelines, m (a walkway\'s clear width plus about 0.3). Default 2.5' },
        depth_m: { type: 'number', description: 'Between chord centrelines, m. Default span/10, at least 1.2' },
        panels: { type: 'integer', description: 'Panels over the span, even. Default panels about as long as the truss is deep' },
        web: { type: 'string', enum: [...FOOTBRIDGE_WEBS], description: 'pratt: diagonals in tension under the deck load (default); howe; warren: no posts' },
        deck: { type: 'string', enum: ['bottom', 'top'], description: 'bottom: a through truss, walking between the trusses (depth_m 3 or more); top: a deck truss, walking over it. Default by depth' },
        steel_grade: steelGradeSchema(aids.steelGrade),
        profiles: profilesSchema(['chord', 'post', 'diagonal', 'beam', 'bracing']),
        dead_load: { type: 'number', description: 'Superimposed dead load of the deck, kN/m² (grating or plate and railings 1.0, the default; a 12 cm concrete slab about 3.2). Self-weight is added by the app' },
        live_load: { type: 'number', description: 'Pedestrian load, kN/m². Default 4.3 (AASHTO pedestrian bridge guide, 90 psf)' },
        interpretation,
      },
      required: ['span_m', 'interpretation'],
    },
  };
  return space ? [shed, truss, structure, footbridge] : [truss];
}
