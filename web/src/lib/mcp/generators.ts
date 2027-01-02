/**
 * The structure generators of PRO's Generators panel, as one tool: the same topology, the same
 * emitter and the same placement into the model, so a generated model here is the model the app
 * makes from the same parameters.
 */
import { modelStore } from '../store/model.svelte';
import { applyGeneratedModel } from '../store/generator-apply';
import { withSupportMode, type SupportMode } from '../store/generated-structures';
import { emitModel, requiredRoles, validateProfiles, defaultProfileSpec } from '../engine/generators/emit';
import { DEFAULT_STRUCTURE_PARAMS, STRUCTURE_FIELDS, STRUCTURE_KINDS, generateStructure, validateStructureParams, type StructureKind, type StructureParams } from '../engine/generators/structures';
import { DEFAULT_TRUSS_PARAMS, TRUSS_KINDS, WEB_PATTERNS, generateTruss, validateTrussParams, type TrussParams, type Topology } from '../engine/generators/truss-topology';
import { DEFAULT_SHED_PARAMS, generateShed, validateShedParams, type ShedParams } from '../engine/generators/shed';
import { DEFAULT_ROLE_PROFILES } from '../engine/generators/default-profiles';
import { MEMBER_ROLES, type MemberRole } from '../engine/generators/member-roles';
import { findProfile } from '../engine/generators/profile-resolve';
import { t } from '../i18n';
import { ToolRefusal } from './refusal';
import { refuseUnknown } from './schema-check';
import { built, nowIso, dropUntouchedDefaults } from './answers';
import type { McpTool } from './tool';

export const GENERATOR_KINDS = ['truss', 'shed', ...STRUCTURE_KINDS] as const;
export type GeneratorKind = (typeof GENERATOR_KINDS)[number];

const TRUSS_FIELDS = [...Object.keys(DEFAULT_TRUSS_PARAMS), 'rafterPanels'];
const SHED_FIELDS = [...Object.keys(DEFAULT_SHED_PARAMS), 'craneLineBracing'];

const problemText = (problems: Array<{ field?: string; key: string; params?: Record<string, unknown> }>) =>
  problems.map((p) => `${p.field ? `${p.field}: ` : ''}${t(p.key)}`).join('; ');

/** The topology of a generator kind from its parameters merged over the panel's defaults. */
export function topologyOf(kind: GeneratorKind, given: Record<string, unknown>): { topology: Topology; params: Record<string, unknown> } {
  if (kind === 'truss') {
    refuseUnknown(given, TRUSS_FIELDS, 'params of truss');
    const p = { ...DEFAULT_TRUSS_PARAMS, ...given, variableSection: false } as TrussParams;
    const problems = validateTrussParams(p);
    if (problems.length) throw new ToolRefusal(`The truss cannot be generated: ${problemText(problems)}.`);
    return { topology: generateTruss(p), params: p as unknown as Record<string, unknown> };
  }
  if (kind === 'shed') {
    const g = given as Partial<ShedParams>;
    refuseUnknown(given, SHED_FIELDS, 'params of shed');
    if (g.truss) refuseUnknown(g.truss as unknown as Record<string, unknown>, TRUSS_FIELDS.filter((f) => f !== 'spanM'), 'params.truss of shed');
    if (g.column) refuseUnknown(g.column as unknown as Record<string, unknown>, Object.keys(DEFAULT_SHED_PARAMS.column), 'params.column of shed');
    const p: ShedParams = {
      ...DEFAULT_SHED_PARAMS, ...g,
      column: { ...DEFAULT_SHED_PARAMS.column, ...(g.column ?? {}) },
      truss: { ...DEFAULT_SHED_PARAMS.truss, ...(g.truss ?? {}), variableSection: false } as ShedParams['truss'],
      variableColumns: false,
    };
    const problems = validateShedParams(p);
    if (problems.length) throw new ToolRefusal(`The shed cannot be generated: ${problemText(problems)}.`);
    return { topology: generateShed(p), params: p as unknown as Record<string, unknown> };
  }
  if (!(STRUCTURE_KINDS as readonly string[]).includes(kind)) throw new ToolRefusal(`"${kind}" is not a generator.`, `Use one of ${GENERATOR_KINDS.join(', ')}.`);
  const k = kind as StructureKind;
  const p: StructureParams = { ...DEFAULT_STRUCTURE_PARAMS[k] };
  for (const [key, v] of Object.entries(given)) {
    if (!STRUCTURE_FIELDS[k].some((f) => f.key === key)) refuseUnknown({ [key]: v }, STRUCTURE_FIELDS[k].map((f) => f.key), `params of ${k}`);
    p[key] = Array.isArray(v) ? v.join('; ') : v as never;
  }
  const problems = validateStructureParams(k, p);
  if (problems.length) throw new ToolRefusal(`The ${k} cannot be generated: ${problemText(problems)}.`);
  const topology = generateStructure(k, p);
  if (!topology) throw new ToolRefusal(`The ${k} would have too many members for this server.`);
  return { topology, params: p };
}

/** A generated model placed into clean stores, as the panel's Generate places it. */
export function placeGenerated(kind: GeneratorKind, given: Record<string, unknown>, profilesGiven: Record<string, unknown> = {}, supports: SupportMode = 'generated', name?: string): { roles: Record<string, string>; assumptions: string[] } {
  const { topology, params } = topologyOf(kind, given);
  const roles = requiredRoles(topology);
  const profiles: Partial<Record<MemberRole, ReturnType<typeof defaultProfileSpec>>> = {};
  for (const [role, value] of Object.entries(profilesGiven)) {
    if (!(MEMBER_ROLES as readonly string[]).includes(role)) throw new ToolRefusal(`"${role}" is not a member role.`, `Roles: ${MEMBER_ROLES.join(', ')}.`);
    if (typeof value !== 'string' || !findProfile(value)) throw new ToolRefusal(`Profile "${String(value)}" for ${role} is not in the catalogue.`, 'find_sections searches it.');
  }
  for (const role of roles) profiles[role] = defaultProfileSpec(findProfile(String(profilesGiven[role] ?? DEFAULT_ROLE_PROFILES[role]))?.name ?? DEFAULT_ROLE_PROFILES[role]);
  const problems = validateProfiles(topology, profiles, {});
  if (problems.length) throw new ToolRefusal(`The profiles cannot be used: ${problemText(problems)}.`);
  const label = name || `${kind}`;
  const g = emitModel(withSupportMode(topology, supports), { name: label, profiles });
  applyGeneratedModel(g, { source: 'generator' as never, atIso: nowIso(), params: { generator: kind, ...params }, name: label });
  return {
    roles: Object.fromEntries(roles.map((r) => [r, profiles[r]!.profileName])),
    assumptions: g.assumptions.map((k) => t(k)),
  };
}

/** Each role's section in the model and how many members have it: the emitter adds one section per role, in role order, after whatever the cleared model kept. */
function rolesInModel(roles: Record<string, string>) {
  const names = Object.entries(roles);
  const added = [...modelStore.sections.values()].slice(-names.length);
  const out: Record<string, { section: number; profile: string; members: number }> = {};
  names.forEach(([role, profile], i) => {
    const sec = added[i];
    if (!sec || !sec.name.startsWith(profile)) throw new Error(`generate_structure: the section of role ${role} is not where the emitter puts it`);
    out[role] = { section: sec.id, profile, members: [...modelStore.elements.values()].filter((e) => e.sectionId === sec.id).length };
  });
  return out;
}

const generateStructureTool: McpTool = {
  name: 'generate_structure',
  title: 'Generate a structure',
  description: `A structure from Stabileo's generators, the same ones as PRO's Generators panel: "truss" (roof and lattice trusses), "shed" (a steel shed: trussed or solid frames, columns, purlins, bracing), and ${STRUCTURE_KINDS.map((k) => `"${k}"`).join(', ')}. Each parameter left out takes the panel's default. Members get a catalogue profile per role (chord, post, diagonal, rafter, column, beam, purlin, bracing), default or given in profiles, and the placeholder steel A36 (E 200 GPa). No loads are placed: add them with edit_model (member loads by section, one section per role; permanent loads in the dead-load case D, which is kept for the self-weight), then set_combinations. Makes a new model in the session and makes it the current one. Answers the roles with their section ids and the generator's assumptions.`,
  inputSchema: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: [...GENERATOR_KINDS] },
      params: {
        type: 'object',
        description: `The generator's parameters, lengths in m. truss: kind (${TRUSS_KINDS.join(', ')}), spanM, depthM, riseM, endDepthM, plateauM, panelsPerHalf, webPattern (${WEB_PATTERNS.join(', ')}), chordContinuity and webContinuity (frame or truss). shed: spanM, bayM, frames, clearHeightM, columnKind (solid or lattice), roof, purlins, wallBracing, roofBracing, trussBracing, bracingBays (end or all), fixedBase, longitudinalBeams, purlinsSeated (the purlins rest on top of what carries them and turn over it), truss {…truss parameters}. ${STRUCTURE_KINDS.map((k) => `${k}: ${STRUCTURE_FIELDS[k].map((f) => `${f.key}${f.type === 'bays' ? ' (list of lengths, "6; 6; 6" or "3x5")' : f.options ? ` (${f.options.join(', ')})` : ''}`).join(', ')}`).join('. ')}.`,
      },
      profiles: { type: 'object', additionalProperties: { type: 'string' }, description: `Catalogue profile per role, e.g. {"chord": "IPE 200"}. Defaults: ${Object.entries(DEFAULT_ROLE_PROFILES).map(([r, p]) => `${r} ${p}`).join(', ')}` },
      supports: { type: 'string', enum: ['generated', 'pinned', 'fixed', 'none'], description: 'Default generated: where and how the generator supports it' },
      name: { type: 'string' },
    },
    required: ['kind'],
  },
  ui: true,
  run: async (args, ws) => {
    const kind = String(args.kind) as GeneratorKind;
    if (!(GENERATOR_KINDS as readonly string[]).includes(kind)) throw new ToolRefusal(`"${kind}" is not a generator.`, `Use one of ${GENERATOR_KINDS.join(', ')}.`);
    const supports = (['generated', 'pinned', 'fixed', 'none'].includes(String(args.supports)) ? args.supports : 'generated') as SupportMode;
    const name = typeof args.name === 'string' && args.name ? args.name : `${kind} (generated)`;
    let placed!: ReturnType<typeof placeGenerated>;
    const m = ws.create(name, { tool: 'generate_structure', args }, () => {
      placed = placeGenerated(kind, (args.params ?? {}) as Record<string, unknown>, (args.profiles ?? {}) as Record<string, unknown>, supports, name);
      dropUntouchedDefaults();
    });
    return built(m, { roles: rolesInModel(placed.roles), assumptions: placed.assumptions, loads: 'none placed: add them with edit_model' });
  },
};

export function generatorToolset(): McpTool[] {
  return [generateStructureTool];
}
