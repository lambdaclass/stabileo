import { describe, expect, it } from 'vitest';
import type { FootbridgeParams } from '../../../engine/generators/footbridge';
import type { ShedParams } from '../../../engine/generators/shed';
import { DEFAULT_STRUCTURE_PARAMS, STRUCTURE_FIELDS, STRUCTURE_KINDS } from '../../../engine/generators/structures';
import type { TrussParams } from '../../../engine/generators/truss-topology';
import { MEMBER_ROLES } from '../../../engine/generators/member-roles';
import { parseShed, parseTruss } from '../parametric';
import { parametricToolDefinitions } from '../parametric-tools';

/** Where the assistant gives each parameter of a generator: a path in the tool, or `=` and why it gives none. A new parameter does not compile until it is told here. */
const SHED: Readonly<Record<keyof ShedParams, string>> = {
  spanM: 'span_m', bayM: 'bay_m', spans: 'spans', frames: 'frames', clearHeightM: 'clear_height_m', columnKind: 'columns.kind', column: 'columns.width_m', variableColumns: 'columns.taper',
  longitudinalBeams: 'eave_beams', roof: '= a shed has one', truss: 'truss.kind', purlins: 'purlins', purlinsSeated: 'purlins_seated', wallBracing: 'bracing.walls', roofBracing: 'bracing.roof', trussBracing: 'bracing.between_trusses',
  bracingBays: 'bracing.bays', craneLineBracing: 'bracing.crane_line', fixedBase: 'fixed_base', crane: 'crane.rail_height_m',
};
const COLUMN: Readonly<Record<keyof ShedParams['column'], string>> = { widthM: 'columns.width_m', divisions: 'columns.panels', lacing: 'columns.lacing', fixedBase: 'fixed_base' };
const CRANE: Readonly<Record<keyof NonNullable<ShedParams['crane']>, string>> = {
  railHeightM: 'crane.rail_height_m', bracketM: 'crane.bracket_m', capacityT: 'crane.capacity_t', wheelLoadKn: 'crane.wheel_load_kn', leastWheelLoadKn: 'crane.least_wheel_load_kn', trolleyT: 'crane.trolley_t',
  wheelBaseM: 'crane.wheel_base_m', operation: 'crane.operation', serviceClass: 'crane.service_class', inSpans: 'crane.in_spans',
};
const TRUSS: Readonly<Record<keyof TrussParams, string>> = {
  spanM: 'span_m', kind: 'kind', webPattern: 'web', archCurve: 'arch_curve', riseM: 'rise_m', endDepthM: 'end_depth_m', depthM: 'depth_m', plateauM: 'plateau_m', panelsPerHalf: 'panels_per_half', rafterPanels: 'panels_per_half',
  halfTruss: 'monopitch', subdivideDiagonals: 'subdivide_diagonals', chordContinuity: 'chords', webContinuity: 'web_ends', variableSection: 'taper', rafterStays: 'flange_stays',
};
const FOOTBRIDGE: Readonly<Record<keyof FootbridgeParams, string>> = { spanM: 'span_m', widthM: 'width_m', depthM: 'depth_m', panels: 'panels', web: 'web', deck: 'deck' };

type Props = Record<string, { properties?: Props; enum?: unknown[] }>;
const [shed, truss, structure, footbridge] = parametricToolDefinitions(true, {}).map((d) => (d.input_schema as unknown as { properties: Props }).properties);
const given = (at: Props, path: string) => path.split('.').reduce<{ properties?: Props } | undefined>((o, k) => o?.properties?.[k], { properties: at });
const missing = (tool: Props, map: Readonly<Record<string, string>>, under = '') => Object.entries(map).filter(([, path]) => !path.startsWith('=') && !given(tool, under && path !== 'span_m' ? `${under}.${path}` : path)).map(([k]) => k);

describe('the assistant gives every parameter of the generators', () => {
  it('sheds, their columns, cranes and trusses', () => {
    expect(missing(shed!, SHED)).toEqual([]);
    expect(missing(shed!, COLUMN)).toEqual([]);
    expect(missing(shed!, CRANE)).toEqual([]);
    expect(missing(shed!, TRUSS, 'truss')).toEqual([]);
  });
  it('a truss on its own and a footbridge', () => {
    expect(missing(truss!, TRUSS)).toEqual([]);
    expect(missing(footbridge!, FOOTBRIDGE)).toEqual([]);
  });
  it('every structure, with every field it has, and a profile for every role', () => {
    expect(structure!.kind!.enum).toEqual([...STRUCTURE_KINDS]);
    for (const k of STRUCTURE_KINDS) expect(STRUCTURE_FIELDS[k].map((f) => f.key).sort()).toEqual(Object.keys(DEFAULT_STRUCTURE_PARAMS[k]).sort());
    expect(MEMBER_ROLES.filter((r) => !shed!.profiles!.properties![r])).toEqual([]);
  });
});

describe('the parameters reach the geometry', () => {
  const base = { span_m: 20, bay_m: 5, frames: 4, clear_height_m: 8 };
  it('panels of a lattice column, joints of a truss and crosses under a runway', () => {
    const members = (over: object) => parseShed({ ...base, ...over }).topology.members;
    expect(members({ columns: { panels: 10 } }).length - members({ columns: { panels: 6 } }).length).toBe(4 * 4 * 8);
    expect(members({ truss: { web_ends: 'rigid' } }).filter((m) => m.role === 'diagonal' && m.type === 'frame').length).toBeGreaterThan(20);
    const crane = { rail_height_m: 5 }, spans = 2, crossed = (crane_line: string) => members({ spans, crane, bracing: { crane_line } }).length - members({ spans, crane }).length;
    expect(crossed('interior')).toBeGreaterThan(0);
    expect(crossed('both')).toBe(crossed('interior') + crossed('exterior'));
    expect(() => members({ bracing: { crane_line: 'some' } })).toThrow(/crane_line must be one of/);
    expect(parseTruss({ span_m: 12, chords: 'pinned' }).topology.members.filter((m) => m.role === 'chord').every((m) => m.type === 'truss')).toBe(true);
  });
  it('trusses with nothing between them are refused with what to do, since no analysis solves them', () => {
    expect(() => parseShed({ ...base, purlins: false })).toThrow(/Keep the purlins .* or give truss.kind "rolledPortal"/);
    const loose = { ...base, purlins: false, eave_beams: false, truss: { kind: 'rolledPortal' } };
    expect(() => parseShed(loose)).toThrow(/joined to nothing: keep eave_beams/);
    expect(() => parseShed({ ...loose, bracing: { bays: 'all' } })).not.toThrow();
    expect(parseShed({ ...base, purlins: false, truss: { kind: 'rolledPortal' } }).topology.members.some((m) => m.role === 'purlin')).toBe(false);
  });
});
