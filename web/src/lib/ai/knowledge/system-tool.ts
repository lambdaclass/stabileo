import { STRUCTURE_KINDS } from '../../engine/generators/structures';
import { MEMBER_ROLES } from '../../engine/generators/member-roles';
import { SUPPORT_KINDS } from './system-spec';

export const CREATE_SYSTEM_TOOL = 'create_system';

const POINT = { description: 'A point by name, "B/3@roof" (x grid line B, y grid line 3, level roof; the lowest level when left out), or [x, y, z] in metres' };
const SELECTOR = {
  type: 'object',
  properties: { system: { type: 'string' }, role: { type: 'string', enum: [...MEMBER_ROLES] }, near: POINT, all: { type: 'boolean' } },
  required: ['system'],
};
const MEMBER = {
  type: 'object',
  properties: { id: { type: 'string' }, from: POINT, to: POINT, profile: { type: 'string', description: 'A catalogue profile: "IPE 300", "HEB 200", "CF SHS 80x80x3"' }, type: { type: 'string', enum: ['frame', 'truss'] }, role: { type: 'string', enum: [...MEMBER_ROLES] } },
  required: ['id', 'from', 'to', 'profile'],
};

export function systemToolDefinition(interpretation: Record<string, unknown>) {
  return {
    name: CREATE_SYSTEM_TOOL,
    description: 'Build a steel structure as systems on a named grid, each made by one of the app\'s tested generators: a truss between two points, a portal frame along a line, a shed over a rectangle of grid lines, or one of the generated structures at a point; and named changes to them (take out a member, change a profile or a support, add a member). It is placed beside what the person drew by hand, which stays; sent again with the same id, each system is rebuilt where it stands and the changes are applied again. Members the generators cannot make go in members, on the grid. Prefer it to create_model to combine systems (a shed with a mezzanine, a roof of several spans, a special sector)',
    input_schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'A short name for the structure; the same one to change it later' },
        grid: {
          type: 'object',
          properties: {
            x: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, at: { type: 'number' } }, required: ['name', 'at'] }, description: 'Grid lines across X, by name and position, m' },
            y: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, at: { type: 'number' } }, required: ['name', 'at'] }, description: 'Grid lines across Y' },
          },
        },
        levels: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, z: { type: 'number' } }, required: ['name', 'z'] } },
        systems: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              kind: { type: 'string', enum: ['truss', 'portal', 'shed', 'structure'] },
              from: POINT, to: POINT, at: POINT,
              x: { type: 'array', items: { type: 'string' }, description: 'shed: the two x grid lines it spans' },
              y: { type: 'array', items: { type: 'string' }, description: 'shed: the two y grid lines it runs between' },
              level: { type: 'string' },
              bays: { type: 'integer', description: 'portal: bays along from→to' },
              storeys: { type: 'array', items: { type: 'number' }, description: 'portal: storey heights, m' },
              fixed_base: { type: 'boolean' },
              structure: { type: 'string', enum: [...STRUCTURE_KINDS] },
              rotation_deg: { type: 'number' },
              params: { type: 'object', description: 'truss: create_roof_truss\'s parameters but the span; shed: create_shed\'s but the span, frames and length; structure: create_structure\'s params' },
            },
            required: ['id', 'kind'],
          },
        },
        members: { type: 'array', items: MEMBER },
        modifications: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              op: { type: 'string', enum: ['remove', 'profile', 'support', 'add'] },
              target: SELECTOR,
              profile: { type: 'string' },
              at: POINT,
              type: { type: 'string', enum: [...SUPPORT_KINDS] },
              member: MEMBER,
            },
            required: ['id', 'op'],
          },
        },
        interpretation,
      },
      required: ['id', 'grid', 'levels', 'interpretation'],
    },
  };
}
