import { editModelSchema } from './edit-model';
import { MATERIAL_INPUT_DOC } from './changes/define-material';
import { SECTION_INPUT_DOC } from './changes/define-section';
import { CREATE_SHED_TOOL } from './parametric';
import { parametricToolDefinitions, SPACE_GENERATORS } from './parametric-tools';
import { bridgeToolDefinition } from './bridge-tool';
import { briefToolDefinition } from '../knowledge/brief';
import { projectAids, type ProjectAids } from '../project-aids';
import { systemToolDefinition } from '../knowledge/system-tool';
import { compareToolDefinition } from './compare';
import { askToolDefinition } from './ask';
import { appToolDefinition, type AppCommandDoc } from './app-tool';
import { type AnalysisMode, isSpaceProtocol, supportTypesFor } from './protocol';
import { SECTIONS } from './sections';
import { REPEAT_SCHEMA } from './repeat';

export { type AnalysisMode, isSpaceProtocol, supportTypesFor };


export interface ToolDef {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  strict?: boolean;
}

type ParamType = 'f64' | 'u32' | 'string' | 'bool' | '[f64]' | '[u32]';

interface ParamDef {
  name: string;
  type: ParamType;
  required: boolean;
  default?: unknown;
  description: string;
}

export interface GeneratorDef {
  action: string;
  description: string;
  params: ParamDef[];
}

const preq = (name: string, type: ParamType, description: string): ParamDef => ({ name, type, required: true, description });
const popt = (name: string, type: ParamType, description: string): ParamDef => ({ name, type, required: false, description });
const pdef = (name: string, type: ParamType, def: unknown, description: string): ParamDef => ({ name, type, required: false, default: def, description });

const UNITS = { length: 'm', force: 'kN', distributed: 'kN/m', moment: 'kN·m', stress: 'MPa' };

const ELEMENT_TYPES = [
  { name: 'frame', modes: ['2d', '3d'], description: 'Beam-column, transmits moment. 3 DOF/node (2D), 6 DOF/node (3D).' },
  { name: 'truss', modes: ['2d', '3d'], description: 'Axial-only member. 2 DOF/node (2D), 3 DOF/node (3D).' },
];


const LOAD_TYPES: Record<AnalysisMode, Array<{ name: string; fields: string[]; description: string }>> = {
  '2d': [
    { name: 'nodal', fields: ['nodeId', 'fx', 'fz', 'my'], description: 'Point forces and moment at a node (kN, kN, kN·m)' },
    { name: 'distributed', fields: ['elementId', 'qI', 'qJ'], description: 'Linearly varying load along element (kN/m), perpendicular to the member: negative pushes down on any member that is not vertical, whichever of its ends is node I, and on a vertical member positive pushes toward +x. On a sloping member that is across the member, not straight down. Frame members only, never a truss member.' },
  ],
  '3d': [
    { name: 'nodal3d', fields: ['nodeId', 'fx', 'fy', 'fz', 'mx', 'my', 'mz'], description: 'Forces and moments at a node in 3D (kN, kN·m)' },
    { name: 'distributed3d', fields: ['elementId', 'qYI', 'qYJ', 'qZI', 'qZJ', 'frame'], description: 'Distributed load along element (kN/m). With frame "global", qZ is along global Z (up), so gravity is negative qZI/qZJ; without it the axes are the member local ones, where local z is up for a horizontal member and local y is horizontal. Frame members only, never a truss member.' },
  ],
};

const SELF_WEIGHT = "Count the members' own weight on top of the loads (true) or not (false); only when the person says which. A load plus self-weight is true; a load that already includes it is false";

export function generatorCatalog(): GeneratorDef[] {
  return [
    { action: 'create_beam', description: 'Simply supported beam', params: [
      preq('span', 'f64', 'Beam length (m)'),
      popt('q', 'f64', 'Distributed load (kN/m, negative = down)'),
      pdef('support_left', 'string', 'pinned', 'Left support type'),
      pdef('support_right', 'string', 'rollerX', 'Right support type'),
      popt('section', 'string', "Section name (e.g. 'IPE 300', or 'H.A. Rect 30x60 cm' for concrete)"),
      popt('p_tip', 'f64', 'Point load on the right end node, on its support (kN, negative = down); within the span use p_mid or p'),
      popt('p_mid', 'f64', 'Point load at midspan (kN, negative = down)'),
      popt('p', 'f64', 'Point load at p_at (kN, negative = down)'),
      popt('p_at', 'f64', 'Distance of p from the left end (m), 0 to span'),
      popt('self_weight', 'bool', SELF_WEIGHT),
    ] },
    { action: 'create_cantilever', description: 'Cantilever beam (fixed at left, free at right)', params: [
      preq('length', 'f64', 'Cantilever length (m)'),
      popt('p_tip', 'f64', 'Point load at tip (kN, negative = down)'),
      popt('q', 'f64', 'Distributed load (kN/m)'),
      popt('section', 'string', 'Section name'),
      popt('p', 'f64', 'Point load at p_at (kN, negative = down)'),
      popt('p_at', 'f64', 'Distance of p from the fixed end (m), 0 to length'),
      popt('self_weight', 'bool', SELF_WEIGHT),
    ] },
    { action: 'create_continuous_beam', description: 'Multi-span continuous beam', params: [
      preq('spans', '[f64]', 'Array of span lengths (m)'),
      popt('q', 'f64', 'Uniform distributed load on all spans (kN/m)'),
      popt('section', 'string', 'Section name'),
    ] },
    { action: 'create_portal_frame', description: 'Single-bay portal frame (2 columns + 1 beam)', params: [
      preq('width', 'f64', 'Beam span (m)'),
      preq('height', 'f64', 'Column height (m)'),
      popt('q_beam', 'f64', 'Distributed load on beam (kN/m)'),
      popt('h_lateral', 'f64', 'Horizontal load at top-left (kN)'),
      pdef('base_support', 'string', 'fixed', 'Column base support'),
      popt('beam_section', 'string', 'Beam section name'),
      popt('column_section', 'string', 'Column section name'),
    ] },
    { action: 'create_truss', description: 'Planar truss (Pratt, Warren, or Howe pattern)', params: [
      preq('span', 'f64', 'Total span (m)'),
      preq('height', 'f64', 'Truss height (m)'),
      pdef('n_panels', 'u32', 4, 'Number of panels (>= 2)'),
      pdef('pattern', 'string', 'pratt', 'pratt | warren | howe'),
      pdef('top_load', 'f64', -10, 'Point load at each top node (kN, negative = down; 0 for none)'),
    ] },
    { action: 'create_multi_story_frame', description: 'Multi-bay, multi-story 2D frame', params: [
      preq('n_bays', 'u32', 'Number of bays'),
      preq('n_floors', 'u32', 'Number of floors'),
      preq('bay_width', 'f64', 'Width of each bay (m)'),
      preq('floor_height', 'f64', 'Height of each floor (m)'),
      popt('q_beam', 'f64', 'Distributed load on beams (kN/m)'),
      popt('h_lateral', 'f64', 'Lateral load per floor at left column (kN)'),
      popt('beam_section', 'string', 'Beam section name'),
      popt('column_section', 'string', 'Column section name'),
    ] },
    { action: 'create_multi_story_frame_3d', description: 'Multi-story 3D space frame with X-bracing on perimeter', params: [
      preq('n_bays_x', 'u32', 'Bays in X direction'),
      preq('n_bays_z', 'u32', 'Bays in Y (plan depth); floors stack along Z'),
      preq('n_floors', 'u32', 'Number of floors'),
      preq('bay_width', 'f64', 'Bay width (m)'),
      preq('floor_height', 'f64', 'Floor height (m)'),
      popt('q_beam', 'f64', 'Distributed load on beams (kN/m)'),
      popt('h_lateral', 'f64', 'Total lateral load per floor, shared equally by the nodes of the x=0 face (kN)'),
      pdef('base_support', 'string', 'fixed3d', 'Base support type'),
      popt('beam_section', 'string', 'Beam section name'),
      popt('column_section', 'string', 'Column section name'),
    ] },
    { action: 'create_portal_frame_3d', description: 'Simple 3D portal frame (4 columns + 4 beams)', params: [
      preq('width', 'f64', 'X span (m)'),
      preq('depth', 'f64', 'Y plan depth (m)'),
      preq('height', 'f64', 'Column height (m)'),
      popt('q_beam', 'f64', 'Distributed load on each of the four beams (kN/m)'),
      pdef('base_support', 'string', 'fixed3d', 'Base support type'),
      popt('beam_section', 'string', 'Beam section name'),
      popt('column_section', 'string', 'Column section name'),
    ] },
  ];
}

export function editToolCatalog(): GeneratorDef[] {
  return [
    { action: 'add_bay', description: 'Add a bay to the right or left of an existing frame. The new members carry no loads: add them with separate load actions if the user wants them loaded', params: [
      preq('width', 'f64', 'Bay width (m)'),
      pdef('side', 'string', 'right', 'left or right'),
      popt('beam_section', 'string', 'Beam section name'),
      popt('column_section', 'string', 'Column section name'),
    ] },
    { action: 'add_story', description: 'Add a story on top of an existing frame. The new members carry no loads: add them with separate load actions if the user wants them loaded', params: [
      preq('height', 'f64', 'Story height (m)'),
      popt('beam_section', 'string', 'Beam section name'),
      popt('column_section', 'string', 'Column section name'),
    ] },
    { action: 'change_section', description: 'Change section on frame elements (all, specific IDs, or by type: beam/column)', params: [
      preq('section', 'string', "A steel profile ('HEB 400'), a concrete size ('H.A. Rect 30x50 cm') or a section already in the model, by its name; for any other shape use edit_model"),
      popt('element_ids', '[u32]', 'Specific element IDs to change'),
      popt('element_filter', 'string', "Filter: 'beam' or 'column'"),
    ] },
    { action: 'set_all_supports', description: 'Change all support types (e.g. fixed to pinned)', params: [
      preq('support_type', 'string', 'New support type (fixed, pinned, rollerX, etc.)'),
    ] },
    { action: 'set_all_beam_loads', description: 'Set uniform distributed load on all beams (horizontal frame elements), replacing their distributed loads; columns and truss members keep theirs', params: [
      preq('q', 'f64', 'Distributed load (kN/m, negative = downward)'),
    ] },
    { action: 'add_lateral_loads', description: 'Add horizontal force at each floor level (left column)', params: [
      preq('h', 'f64', 'Horizontal force per floor (kN)'),
    ] },
    { action: 'add_distributed_load', description: 'Add distributed load on a specific element', params: [
      preq('element_id', 'u32', 'Target element ID'),
      preq('q', 'f64', 'Load intensity (kN/m). 2D: perpendicular to the member, negative pushing down on any member that is not vertical, whichever way the member was drawn; on a vertical member positive pushes toward +x. 3D: along global Z on any member, negative is downward'),
    ] },
    { action: 'add_nodal_load', description: 'Add point load at a specific node', params: [
      preq('node_id', 'u32', 'Target node ID'),
      popt('fx', 'f64', 'Force along X (kN)'),
      popt('fy', 'f64', '3D: force along Y, plan depth (kN). 2D: a legacy name for fz'),
      popt('fz', 'f64', 'Vertical force along Z (kN, negative = downward)'),
      popt('mx', 'f64', 'Moment about X (kN·m), 3D only'),
      popt('my', 'f64', 'Moment about Y (kN·m)'),
      popt('mz', 'f64', '3D: moment about Z (kN·m). 2D: a legacy name for my'),
    ] },
    { action: 'delete_element', description: 'Delete an element by ID', params: [
      preq('element_id', 'u32', 'Element ID to delete'),
    ] },
    { action: 'delete_load', description: 'Delete a load by ID', params: [
      preq('load_id', 'u32', 'Load ID to delete'),
    ] },
  ];
}

const PLANAR_GENERATORS = new Set(['create_beam', 'create_cantilever', 'create_continuous_beam', 'create_portal_frame', 'create_truss', 'create_multi_story_frame']);

const offeredIn = (action: string, mode: string): boolean =>
  (isSpaceProtocol(mode) ? !PLANAR_GENERATORS.has(action) : !action.endsWith('_3d'));

/** Whether a generator is left out of a workspace for its dimension alone: a plane one in space, or a space one in the plane. */
export const ofOtherDimension = (tool: string, mode: string): boolean =>
  (generatorCatalog().some((g) => g.action === tool) && !offeredIn(tool, mode)) || (!isSpaceProtocol(mode) && SPACE_GENERATORS.includes(tool));

const modeOf = (mode: string): AnalysisMode => (isSpaceProtocol(mode) ? '3d' : '2d');

export function promptText(analysisMode: string): string {
  const mode = modeOf(analysisMode);
  let out = `Units: ${UNITS.length} (length), ${UNITS.force} (force), ${UNITS.distributed} (distributed), ${UNITS.moment} (moment), ${UNITS.stress} (stress)\n\n`;
  out += `Sections: any profile of the steel catalogue by its exact name (${SECTIONS.map((x) => x.name).join(', ')} and every other IPE, HEA, HEB, HEM, UPN, L, RHS, SHS, CHS and the regional series); a concrete section by its name with its size in cm ("H.A. Cuad 30 cm", "H.A. Rect 30x60 cm", "H.A. Circ Ø40 cm") wherever a tool takes a section name; any other shape by its dimensions in create_model and edit_model. The app fills their properties.\n`;
  out += 'Materials: any catalogued steel, concrete, timber or aluminium by its grade, or any other by its properties. A member on a concrete section is made of the project\'s concrete and one on a profile of steel, unless another material is given.\n\n';
  out += 'Element types: ';
  out += ELEMENT_TYPES.filter((e) => e.modes.includes(analysisMode))
    .map((e) => `${e.name} (${e.description})`)
    .join('; ');
  out += '\n';
  out += `Support types: ${supportTypesFor(isSpaceProtocol(mode)).join(', ')}\n`;
  for (const lt of LOAD_TYPES[mode]) {
    out += `  ${lt.name} — ${lt.description} [${lt.fields.join(', ')}]\n`;
  }
  out += '\n';
  out += 'Available generators (output as JSON action):\n';
  for (const gen of generatorCatalog()) {
    if (!offeredIn(gen.action, analysisMode)) continue;
    const params = gen.params.map((p) => {
      if (p.required) return `${p.name}: ${p.type} (required)`;
      if (p.default !== undefined) return `${p.name}: ${p.type} (default: ${JSON.stringify(p.default)})`;
      return `${p.name}: ${p.type} (optional)`;
    });
    out += `\n  ${gen.action} — ${gen.description}\n    ${params.join(', ')}\n`;
  }
  return out;
}

export const INTERPRETATION = {
  type: 'string',
  description: "Brief description of what you're building, in the user's locale",
};

function paramSchema(p: ParamDef): Record<string, unknown> {
  const prop: Record<string, unknown> =
    p.type === '[f64]' ? { type: 'array', items: { type: 'number' } }
    : p.type === '[u32]' ? { type: 'array', items: { type: 'integer' } }
    : { type: p.type === 'f64' ? 'number' : p.type === 'u32' ? 'integer' : p.type === 'bool' ? 'boolean' : 'string' };
  prop.description = p.description;
  if (p.default !== undefined) prop.default = p.default;
  return prop;
}

const CREATE_MODEL_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    analysisMode: { type: 'string', enum: ['2d', '3d'], description: 'Analysis mode' },
    nodes: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'integer' },
      x: { type: 'number' },
      y: { type: 'number', description: 'Vertical coordinate in 2D, plan depth (Y-axis) in 3D' },
      z: { type: 'number', description: 'Elevation (Z-up) in 3D models only' },
    }, required: ['id', 'x', 'y'] } },
    elements: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'integer' },
      type: { type: 'string', enum: ['frame', 'truss'] },
      nodeI: { type: 'integer' },
      nodeJ: { type: 'integer' },
      sectionId: { type: 'integer' },
      materialId: { type: 'integer' },
    }, required: ['id', 'type', 'nodeI', 'nodeJ', 'sectionId', 'materialId'] } },
    materials: { type: 'array', description: `Each with its id and ${MATERIAL_INPUT_DOC}`, items: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, grade: { type: 'string' } }, required: ['id'] } },
    sections: { type: 'array', description: `Each with its id and ${SECTION_INPUT_DOC}`, items: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, profile: { type: 'string' }, shape: { type: 'string' } }, required: ['id'] } },
    supports: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'integer' },
      nodeId: { type: 'integer' },
      type: { type: 'string' },
    }, required: ['id', 'nodeId', 'type'] } },
    loads: { type: 'array', items: { type: 'object', properties: {
      type: { type: 'string' },
      data: { type: 'object' },
    }, required: ['type', 'data'] } },
    repeat: REPEAT_SCHEMA,
    interpretation: INTERPRETATION,
  },
  required: ['analysisMode', 'nodes', 'elements', 'materials', 'sections', 'supports', 'interpretation'],
};

const pair = { type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 2 };
const span = (what: string) => ({
  type: 'array',
  description: `${what}, each along one axis between two intersections (same i or same j); a run over several bays is split at every axis it crosses`,
  items: { type: 'object', properties: { from: pair, to: pair }, required: ['from', 'to'] },
});
const rect = (what: string) => ({
  type: 'object',
  description: `${what} cross-section, metres: b the width, h the depth`,
  properties: { b: { type: 'number' }, h: { type: 'number' } },
  required: ['b', 'h'],
});

export const CREATE_BUILDING_TOOL = 'create_building';

const CREATE_BUILDING_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    axes_x: { type: 'array', items: { type: 'number' }, description: 'Grid axes along X, increasing positions in metres (named 1, 2, 3… in that order). An intersection [i, j] is (axes_x[i], axes_y[j]), indices from 0' },
    axes_y: { type: 'array', items: { type: 'number' }, description: 'Grid axes along Y (plan depth), increasing positions in metres (named A, B, C…)' },
    levels: {
      type: 'array',
      description: 'Levels from the lowest up. The first is the foundation: it holds nothing and the columns and walls of the next level rise from it, fixed. Every other level lists what reaches it: the columns and walls of the storey below it, and the beams and slabs at its elevation',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          elevation: { type: 'number', description: 'm' },
          columns: { type: 'array', items: pair, description: 'Intersections [i, j] where a column rises from the level below to this one' },
          beams: span('Beams at this level'),
          slabs: { type: 'array', items: pair, description: 'Bays [i, j] holding a slab at this level: the bay between axes_x[i]..axes_x[i+1] and axes_y[j]..axes_y[j+1]. All four of its edges must have a beam at this level' },
          walls: span('Concrete walls from the level below up to this one'),
          same_as: { type: 'string', description: 'The name of a level below whose columns, beams, slabs and walls this one repeats (a typical floor written once); any list given here replaces that one' },
        },
        required: ['name', 'elevation'],
      },
    },
    column_section: rect('Every column\'s'),
    beam_section: rect('Every beam\'s'),
    slab_thickness: { type: 'number', description: 'm' },
    wall_thickness: { type: 'number', description: 'm' },
    dead_load: { type: 'number', description: 'Superimposed dead load on the slabs, kN/m² (self-weight is the app\'s own)' },
    live_load: { type: 'number', description: 'Live load on the slabs, kN/m²' },
    interpretation: INTERPRETATION,
  },
  required: ['axes_x', 'axes_y', 'levels', 'interpretation'],
};

export function buildingToolDefinition(): ToolDef {
  return {
    name: CREATE_BUILDING_TOOL,
    description: 'Build a reinforced-concrete building on a structural grid in PRO: columns at axis intersections, beams along the axes, slabs in the bays and walls, level by level, fixed at the base, with the floor loads on the slabs. Use it to build what a floor plan shows; it replaces the model on the canvas',
    input_schema: structuredClone(CREATE_BUILDING_SCHEMA),
  };
}

export const CREATE_BUILDING_ON_PLAN_TOOL = 'create_building_on_plan';

const INPRES_ZONE = { type: 'integer', minimum: 0, maximum: 4, description: 'INPRES-CIRSOC 103 seismic zone of the site (0 to 4) when the place is known; from 2 the sizing and the design review take the seismic minimums' };
const SEISMIC_DESIGN = (code: string) => ({ type: 'boolean', description: `true when the place is known and ${code} asks there for ductile concrete frames or walls (moderate seismicity and up): the sizing and the design review then take the seismic minimums` });

const pt = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: '[x, y] in metres, in the template\'s coordinates' };
const REPEAT_LEVELS = { type: 'array', items: { type: 'string' }, description: 'Every level it is on, instead of level: a typical floor written once' };

const CREATE_BUILDING_ON_PLAN_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    levels: { type: 'array', description: 'Levels from the lowest up; the first is the foundation, where the columns and walls that start on it are fixed', items: { type: 'object', properties: { name: { type: 'string' }, elevation: { type: 'number', description: 'm' } }, required: ['name', 'elevation'] } },
    columns: { type: 'array', description: 'Columns by their centre, rising from one level to another', items: { type: 'object', properties: { at: pt, b: { type: 'number', description: 'Side along the angle, m' }, h: { type: 'number', description: 'm' }, angle: { type: 'number', description: 'Degrees from X; 0 by default' }, from: { type: 'string', description: 'Level name' }, to: { type: 'string', description: 'Level name' } }, required: ['at', 'b', 'h', 'from', 'to'] } },
    walls: { type: 'array', description: 'Walls along their axis, from a level up to another: concrete, load-bearing masonry, a masonry infill of a frame bay (its weight on the beam under it and struts in the bay), or a partition that carries nothing (its weight on the beam or slab under it)', items: { type: 'object', properties: { from: pt, to: pt, thickness: { type: 'number', description: 'm' }, bottom: { type: 'string' }, top: { type: 'string' }, type: { type: 'string', enum: ['concrete', 'masonry', 'infill', 'partition'] } }, required: ['from', 'to', 'thickness', 'bottom', 'top'] } },
    beams: { type: 'array', description: 'Beams along their axis at a level, their top on it; an end inside a column frames into it. A beam repeated on several floors is one entry with levels', items: { type: 'object', properties: { level: { type: 'string' }, levels: REPEAT_LEVELS, from: pt, to: pt, b: { type: 'number', description: 'Width, m' }, h: { type: 'number', description: 'Depth, m' }, flat: { type: 'boolean', description: 'A flat beam within the slab' } }, required: ['from', 'to', 'b', 'h'] } },
    slabs: { type: 'array', description: 'Slabs at a level: a point inside the panel closed by beams and walls (at), or the outline when it has free edges. A slab repeated on several floors is one entry with levels', items: { type: 'object', properties: { level: { type: 'string' }, levels: REPEAT_LEVELS, at: pt, outline: { type: 'array', items: pt }, thickness: { type: 'number', description: 'm; a joist or waffle slab\'s total depth' }, type: { type: 'string', enum: ['solid', 'joist', 'waffle', 'hollowCore'] }, direction: { type: 'number', description: 'Degrees from X the joists or planks run' } }, required: ['thickness'] } },
    stairs: { type: 'array', description: 'Stairs by their walking line, corner by corner, from a level up to another, modelled as inclined plates joined to the beams or slab edges at their foot and head. landing: what a landing rests on at its outer side, the stairwell wall (wall) or a beam at its height between the columns at its ends (beam); free by default. plates: false puts them on their supports as loads instead. No slab of a level a stair climbs to may lie over its plan: leave its panel without a slab, or write that slab by an outline around it', items: { type: 'object', properties: { path: { type: 'array', items: pt }, width: { type: 'number', description: 'm' }, bottom: { type: 'string' }, top: { type: 'string' }, landing: { type: 'string', enum: ['free', 'wall', 'beam'] }, plates: { type: 'boolean' }, risers: { type: 'array', description: 'Per side of the path, the risers of that flight, 0 for a side crossed on a landing; as a confirmed plan reading gives them, else leave out', items: { type: 'integer' } }, landing_run: { type: 'number', description: 'How deep the landings are along the flights, m; as a confirmed plan reading gives it, else leave out (as deep as the stair is wide)' } }, required: ['path', 'width', 'bottom', 'top'] } },
    dead_load: { type: 'number', description: 'Superimposed dead load on the slabs, kN/m²' },
    live_load: { type: 'number', description: 'Live load on the slabs, kN/m²' },
    interpretation: INTERPRETATION,
  },
  required: ['levels', 'columns', 'beams', 'slabs', 'interpretation'],
};

export function planBuildingToolDefinition(): ToolDef {
  return {
    name: CREATE_BUILDING_ON_PLAN_TOOL,
    description: 'Build a reinforced-concrete building over the drawing loaded as a template in PRO, by coordinates in metres on the template: columns where the drawing puts them or on a logical grid hidden in its walls, beams from column to column, concrete walls only where the drawing gives them a place, slabs in the panels the beams close, stairs by their walking line, the roof closed. Use it when a DXF template is loaded; it replaces the model on the canvas and keeps the template',
    input_schema: structuredClone(CREATE_BUILDING_ON_PLAN_SCHEMA),
  };
}

export function toolDefinitions(analysisMode: string, hasModel: boolean, pro = false, aids: ProjectAids = projectAids(), commands: readonly AppCommandDoc[] = []): ToolDef[] {
  const gens = hasModel ? [...generatorCatalog(), ...editToolCatalog()] : generatorCatalog();
  const tools: ToolDef[] = [];
  for (const gen of gens) {
    if (!offeredIn(gen.action, analysisMode)) continue;
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const p of gen.params) {
      properties[p.name] = paramSchema(p);
      if (p.required) required.push(p.name);
    }
    properties.interpretation = { ...INTERPRETATION };
    required.push('interpretation');
    tools.push({
      name: gen.action,
      description: gen.description,
      input_schema: { type: 'object', properties, required },
    });
  }
  // The workspace decides the dimension: a plane model in a space workspace is refused on arrival.
  const createSchema = structuredClone(CREATE_MODEL_SCHEMA);
  const space = isSpaceProtocol(analysisMode);
  (createSchema.properties as Record<string, unknown>).analysisMode = {
    type: 'string', enum: [space ? '3d' : '2d'],
    description: space ? 'This workspace is 3D: "3d", every node with x, y and z (z up), even for a beam or a plane frame' : 'This workspace is 2D: "2d"',
  };
  tools.push({
    name: 'create_model',
    description: "Create an arbitrary structural model by specifying nodes, elements, supports, and loads directly. Use this when no predefined generator matches the user's request.",
    input_schema: createSchema,
  });
  const generators = parametricToolDefinitions(isSpaceProtocol(analysisMode), INTERPRETATION, pro, aids);
  tools.push(...generators);
  const shed = generators.find((g) => g.name === CREATE_SHED_TOOL);
  if (shed && pro) {
    const { interpretation: _, ...properties } = shed.input_schema.properties as Record<string, unknown>;
    tools.push(compareToolDefinition({ type: 'object', properties, required: shed.input_schema.required.filter((r: string) => r !== 'interpretation') }, INTERPRETATION));
  }
  if (__PUBLIC_FEATURES__.aiKnowledge && isSpaceProtocol(analysisMode)) {
    tools.push(systemToolDefinition(INTERPRETATION));
    if (pro) tools.push(briefToolDefinition(INTERPRETATION, aids));
  }
  tools.push(askToolDefinition(INTERPRETATION));
  if (commands.length) tools.push(appToolDefinition(commands, INTERPRETATION));
  if (hasModel) {
    tools.push({
      name: 'edit_model',
      description: 'Change anything in the model on the canvas: nodes, members, sections of any shape, materials, supports, loads, load cases, combinations, slabs and walls, links, groups and project settings. Send only what changes; everything else stays as it is.',
      input_schema: editModelSchema(isSpaceProtocol(analysisMode), INTERPRETATION),
    });
  }
  if (pro && isSpaceProtocol(analysisMode)) {
    const building = buildingToolDefinition();
    const onPlan = planBuildingToolDefinition();
    if (__PUBLIC_FEATURES__.aiKnowledge) {
      (building.input_schema.properties as Record<string, unknown>).predimension = { type: 'boolean', description: 'true to leave the sizes out and let the app size columns, beams and slabs from the spans and storeys by its predimensioning rules' };
      for (const t of [building, onPlan]) Object.assign(t.input_schema.properties as Record<string, unknown>, aids.inpresZones ? { seismic_zone: INPRES_ZONE } : aids.site.titles.seismic && { seismic_design: SEISMIC_DESIGN(aids.site.titles.seismic) });
      (onPlan.input_schema.properties as Record<string, unknown>).predimension = { type: 'boolean', description: 'true to let the app size every column, beam and slab from the plan by its predimensioning rules: one depth and width along each beam line but where dropping it pays, each slab panel by its spans and continuity, each column by the floors and area it carries; write sizes anyway, they are replaced' };
    }
    tools.push(building, onPlan, bridgeToolDefinition(INTERPRETATION, aids.bridgeCode));
  }
  return tools;
}
