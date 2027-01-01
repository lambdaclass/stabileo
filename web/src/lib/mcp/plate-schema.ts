/** How a call describes plates and their loads, shared by create_model and edit_plates. */
import { PLATE_DIRECTIONS } from './plates';

export const POINT = { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, required: ['x', 'y', 'z'] } as const;
const CORNERS = { type: 'array', items: POINT } as const;
const NODES = { type: 'array', items: { type: 'integer' } } as const;
export const HOLD = {
  type: 'array',
  description: 'Sides held all along, at every node of the mesh: pinned (x, y, z), vertical (z only) or fixed (rotations too). Side 1 goes from corner 1 to corner 2; without sides, all of them',
  items: { type: 'object', properties: { sides: { type: 'array', items: { type: 'integer' } }, type: { type: 'string', enum: ['pinned', 'vertical', 'fixed'] } }, required: ['type'] },
} as const;
export const SOIL = {
  type: 'object', description: 'On elastic soil (a raft, a ground slab): Winkler springs under the plate',
  properties: { ks: { type: 'number', description: 'Subgrade modulus, kN/m³' }, uplift_free: { type: 'boolean', description: 'The soil only pushes. Default false' }, hold_horizontal: { type: 'boolean', description: 'Default true' } }, required: ['ks'],
} as const;

export const PLATE_ITEM = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Default L1, L2… for slabs, M1… for walls' },
    corners: { ...CORNERS, description: 'In order, m; a corner on a node of the model takes that node' },
    nodes: { ...NODES, description: 'Or the corners as node ids' },
    openings: { type: 'array', items: { type: 'object', properties: { corners: CORNERS, nodes: NODES } } },
    thickness_m: { type: 'number' },
    material: { type: 'string', description: 'Id or name; needed when the model has several' },
    mesh_m: { type: 'number', description: 'Size of the elements. Default 0.5' },
    hold: HOLD, soil: SOIL,
  },
  required: ['thickness_m'],
} as const;

export const KEYS = { type: 'array', items: { type: 'string' } } as const;
export const PLATE_LOAD_ITEM = {
  type: 'object',
  properties: {
    plates: { ...KEYS, description: 'Ids or names. Default: the ones added in this call' },
    q: { type: 'number', description: 'kN/m², above zero' },
    direction: { type: 'string', enum: PLATE_DIRECTIONS, description: 'Default down' },
    per_plan_area: { type: 'boolean', description: 'q per m² of plan, on a sloping plate (snow). Default per m² of plate' },
    case: { type: 'string' },
  },
  required: ['q'],
} as const;
