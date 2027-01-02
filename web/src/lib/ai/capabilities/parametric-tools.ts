import { ARCH_CURVES, TRUSS_KINDS, WEB_PATTERNS } from '../../engine/generators/truss-topology';
import { STRUCTURE_FIELDS, STRUCTURE_KINDS } from '../../engine/generators/structures';
import { FOOTBRIDGE_WEBS } from '../../engine/generators/footbridge';
import type { MemberRole } from '../../engine/generators/member-roles';
import { structuralGradeSource } from '../../grades/catalogue';
import { projectAids, type ProjectAids } from '../project-aids';
import { siteSchema } from '../site';
import { CREATE_FOOTBRIDGE_TOOL, CREATE_SHED_TOOL, CREATE_STRUCTURE_TOOL, CREATE_TRUSS_TOOL } from './parametric';
import { COLUMN_TAPER_SCHEMA, RAFTER_TAPER_SCHEMA } from './shed-taper';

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
const CONTINUITY = {
  chords: { type: 'string', enum: ['continuous', 'pinned'], description: 'Chords through their nodes, or pinned at each. Default continuous' },
  web_ends: { type: 'string', enum: ['pinned', 'rigid'], description: 'Posts and diagonals pinned to the chords, or rigid. Default pinned' },
};
const TRUSS_SHAPE = {
  kind: { type: 'string', enum: [...TRUSS_KINDS], description: 'trapezoidal: sloped top chord over a flat bottom chord (an apex, or a flat top with plateau_m); parallelChord: both chords sloped and parallel; pratt: flat parallel chords (a girder); arch: curved top chord; rolledPortal: a solid-web rafter instead of a truss (portal frame)' },
  web: { type: 'string', enum: [...WEB_PATTERNS], description: 'Web members: pratt (diagonals in tension under gravity), howe, warren (no posts), warrenPosts, x (cross-braced panels), k' },
  rise_m: { type: 'number', description: 'Ridge above eaves on the top chord, m (sets the roof slope with the span). Default span/10' },
  end_depth_m: { type: 'number', description: 'Depth between chords at the support, m (trapezoidal, arch). Default span/20' },
  depth_m: { type: 'number', description: 'Constant depth between chords, m (parallelChord, pratt). Default span/12' },
  plateau_m: { type: 'number', description: 'Flat length of top chord at the ridge, m (trapezoidal). Default 0' },
  panels_per_half: { type: 'integer', description: 'Panels in each half of the span, or in the whole of it with monopitch: a purlin sits at each of their points, on a truss\'s top chord or on a solid-web rafter. Default about 1.5 m panels' },
  monopitch: { type: 'boolean', description: 'One slope across the span' },
  arch_curve: { type: 'string', enum: [...ARCH_CURVES] },
  subdivide_diagonals: { type: 'boolean', description: 'A strut from the middle of each diagonal to the top chord, which halves its panels: for heavy roofs and deep trusses. Default false' },
  ...CONTINUITY,
  taper: RAFTER_TAPER_SCHEMA,
  flange_stays: { type: 'boolean', description: 'Solid web: stays from the purlins hold its inner flange; not drawn, to be detailed' },
};

/** The actions a site brings, each with the code it is computed by: "the wind (ASCE 7-22) and the snow (ASCE 7-22)". */
export function siteActions(aids: ProjectAids): string {
  const { wind, snow, seismic } = aids.site.titles;
  const list = [wind && `the wind (${wind})`, snow && `the snow or hail (${snow})`, seismic && `the earthquake (${seismic})`].filter((x): x is string => !!x);
  return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? 'the wind';
}

/** The generators of space structures, left out of a plane workspace, where what they draw cannot be solved. A truss on its own lies in a plane and is not one of them. */
export const SPACE_GENERATORS: readonly string[] = [CREATE_SHED_TOOL, CREATE_STRUCTURE_TOOL, CREATE_FOOTBRIDGE_TOOL];

/** The three tools, for a space model (the shed and the structures) or any (the truss). */
export function parametricToolDefinitions(space: boolean, interpretation: Record<string, unknown>, pro = true, aids: ProjectAids = projectAids()) {
  const shed = {
    name: CREATE_SHED_TOOL,
    description: `Build a complete steel shed or warehouse (galpón, nave industrial) with the app's tested generator: transverse frames along Y spaced bay_m, each a roof truss (or a solid-web rafter) on two columns, with purlins, wall, roof and between-truss bracing and fixed bases. Use it for any shed, warehouse, hangar or industrial building; prefer it to create_model. Spans, heights and spacings are in metres. Then use edit_model for what the generator does not place (mezzanines, openings, a crane asked for later). ${pro ? `Give site whenever the place is known: the app then loads the shed with ${siteActions(aids)} there and combines them by ${aids.site.titles.basis ?? 'the project\'s basis code'}. ` : ''}Replaces the model on the canvas`,
    input_schema: {
      type: 'object',
      properties: {
        span_m: { type: 'number', description: 'Transverse span between column centrelines, m: of each span when there are several' },
        spans: { type: 'integer', description: 'Equal spans side by side, sharing their interior columns (naves múltiples): the building is spans × span_m wide. Default 1' },
        bay_m: { type: 'number', description: 'Spacing between frames along the building, m' },
        frames: { type: 'integer', description: 'Number of transverse frames (length = bay_m × (frames − 1))' },
        clear_height_m: { type: 'number', description: 'Ground to the underside of the roof structure, m' },
        columns: { type: 'object', description: 'solid: a rolled steel profile. lattice: two steel chords and their lacing. concrete: reinforced concrete, rectangular, with the steel roof on it', properties: { kind: { type: 'string', enum: ['solid', 'lattice', 'concrete'] }, b: { type: 'number', description: 'Concrete column: width along the shed, m. Default 0.30 or height/20' }, h: { type: 'number', description: 'Concrete column: depth in the frame plane, m. Default 0.30 or height/12' }, concrete: { type: 'string', description: 'Concrete column: grade by designation. Default the project\'s' }, taper: COLUMN_TAPER_SCHEMA, width_m: { type: 'number', description: 'Lattice column width, m' }, lacing: { type: 'string', enum: ['zigzag', 'parallel'] }, panels: { type: 'integer', description: 'Lattice column: panels up its height. Default 6' } } },
        truss: { type: 'object', properties: TRUSS_SHAPE },
        purlins: { type: 'boolean', description: 'Purlins between frames at the top-chord panel points. Default true; only a solid-web rafter stands without them' },
        purlins_seated: { type: 'boolean', description: 'Purlins resting on top of what carries them, off its axis by half of each section, and free to turn over it. Default false: they meet on the axes' },
        eave_beams: { type: 'boolean', description: 'Longitudinal beams tying the column heads to the wall bracing. Default true' },
        bracing: { type: 'object', properties: { walls: { type: 'boolean' }, roof: { type: 'boolean' }, between_trusses: { type: 'boolean' }, bays: { type: 'string', enum: ['end', 'all'] }, crane_line: { type: 'string', enum: ['interior', 'exterior', 'both'], description: 'Crosses under the runway beams too, on the interior columns, the wall columns or both' } }, description: 'All on in the end bays by default' },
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
