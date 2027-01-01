import { AiActionError } from '../capabilities/limits';
import { isPlainObject } from '../capabilities/actions';
import { parseSite, siteSchema, type Site } from '../site';
import { projectAids, type ProjectAids } from '../project-aids';

export const KNOWLEDGE_BRIEF_TOOL = 'knowledge_brief';
export const OBJECTIVES = ['weight', 'profiles', 'joints', 'deflection'] as const;
export type Objective = (typeof OBJECTIVES)[number];

/** How the person goes on from a brief. */
export type KnowledgeChoice = 'use' | 'compare' | 'optimize' | 'explore' | 'plain';

/** What the AI reads of a request for a shed or a truss: the data the app builds its options from. */
export interface KnowledgeBrief {
  kind: 'shed' | 'truss';
  spanM: number;
  /** A shed's length along its frames, m. */
  lengthM?: number;
  clearHeightM?: number;
  /** Between frames or trusses, m; absent, the rules choose it. */
  spacingM?: number;
  liveKnM2: number;
  deadKnM2: number;
  /** The deflection limit as a divisor of the span; 0 for none. */
  deflection: number;
  objective: Objective;
  site?: Site;
  /** Wind suction on the roof, kN/m², when the request or the site gives it. */
  suctionKnM2?: number;
  bottomBracing?: 'each' | 'every2' | 'supports';
  /** The roof's slope when it is asked for pitched, degrees. */
  roofSlopeDeg?: number;
  /** The deepest truss that can travel whole, m. */
  maxDepthM?: number;
}

const fail = (detail: string): never => { throw new AiActionError(`knowledge brief: ${detail}`); };

function num(v: unknown, name: string, lo: number, hi: number, fallback?: number): number {
  if (v === undefined || v === null) {
    if (fallback === undefined) fail(`${name} is required`);
    return fallback!;
  }
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) fail(`${name} must be a number between ${lo} and ${hi}`);
  return v as number;
}

export function parseBrief(input: unknown, aids: ProjectAids = projectAids()): KnowledgeBrief {
  const o = isPlainObject(input) ? input : fail('must be an object');
  const kind = o.kind === 'shed' || o.kind === 'truss' ? o.kind : fail('kind must be shed or truss');
  const objective = (OBJECTIVES as readonly string[]).includes(o.objective as string) ? (o.objective as Objective) : 'weight';
  const deflection = o.deflection === undefined ? 300 : num(o.deflection, 'deflection', 0, 1000);
  const site = kind === 'shed' && o.site !== undefined ? parseSite(o.site, aids.site.codes) : undefined;
  return {
    kind, spanM: num(o.span_m, 'span_m', 3, 120),
    ...(kind === 'shed' ? { lengthM: num(o.length_m, 'length_m', 3, 400), clearHeightM: num(o.clear_height_m, 'clear_height_m', 2, 30, 6) } : {}),
    ...(o.spacing_m !== undefined ? { spacingM: num(o.spacing_m, 'spacing_m', 1, 15) } : {}),
    liveKnM2: num(o.live_load, 'live_load', 0, 10, aids.roofLive.kNm2),
    deadKnM2: num(o.dead_load, 'dead_load', 0, 10, 0.25),
    deflection, objective,
    ...(site ? { site } : {}),
    ...(o.wind_suction_kn_m2 !== undefined ? { suctionKnM2: num(o.wind_suction_kn_m2, 'wind_suction_kn_m2', 0, 5) } : {}),
    ...(o.bottom_chord_bracing === 'each' || o.bottom_chord_bracing === 'every2' || o.bottom_chord_bracing === 'supports' ? { bottomBracing: o.bottom_chord_bracing } : {}),
    ...(num(o.roof_slope_deg, 'roof_slope_deg', 0, 60, 0) > 0 ? { roofSlopeDeg: o.roof_slope_deg as number } : {}),
    ...(o.max_depth_m !== undefined ? { maxDepthM: num(o.max_depth_m, 'max_depth_m', 0.3, 10) } : {}),
  };
}

const floorFields = (aids: ProjectAids) => ({
  spans_x: { type: 'array', items: { type: 'number' }, description: 'Required for a building: its spans along X, m' },
  spans_y: { type: 'array', items: { type: 'number' }, description: 'Required for a building: along Y, m' },
  storeys: { type: 'integer', description: 'Required for a building: above the base' },
  storey_height_m: { type: 'number', description: 'Default 3' },
  ...(aids.inpresZones ? { seismic_zone: { type: 'integer', description: 'INPRES-CIRSOC 103, 0 to 4' } }
    : aids.site.titles.seismic ? { seismic_design: { type: 'boolean', description: `${aids.site.titles.seismic} asks there for ductile concrete` } } : {}),
});

export function briefToolDefinition(interpretation: Record<string, unknown>, aids: ProjectAids = projectAids()) {
  return {
    name: KNOWLEDGE_BRIEF_TOOL,
    description: 'The brief of a steel shed, warehouse or roof truss, instead of the structure: the app builds, sizes, checks and ranks the options from solutions computed ahead, and the person chooses' + (__PUBLIC_FEATURES__.aiFloors ? '. Or, with kind "building", of a concrete building given by its spans: the app proposes and sizes its floors' : ''),
    input_schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['shed', 'truss', ...(__PUBLIC_FEATURES__.aiFloors ? ['building'] : [])] },
        ...(__PUBLIC_FEATURES__.aiFloors ? floorFields(aids) : {}),
        span_m: { type: 'number', description: 'Span, m' + (__PUBLIC_FEATURES__.aiFloors ? '. Required for a shed or a truss' : '') },
        length_m: { type: 'number', description: 'A shed\'s length, m' },
        clear_height_m: { type: 'number', description: 'A shed\'s clear height, m. Default 6' },
        spacing_m: { type: 'number', description: 'Between frames or trusses, m; leave it out for the app to choose' },
        live_load: { type: 'number', description: `Roof live load of maintenance${aids.roofLive.code ? ` by ${aids.roofLive.code}` : ''}, kN/m². Default ${aids.roofLive.kNm2}` + (__PUBLIC_FEATURES__.aiFloors ? '; a building\'s: on its floors, 2 when it is left out' : '') },
        dead_load: { type: 'number', description: 'Superimposed dead load, kN/m². Default 0.25' + (__PUBLIC_FEATURES__.aiFloors ? '; a building\'s: on its floors, 1.5 when it is left out' : '') },
        deflection: { type: 'number', description: 'Deflection limit as the divisor of the span (300 for L/300, 0 for none). Default 300' },
        wind_suction_kn_m2: { type: 'number', description: 'Net wind suction on the roof, kN/m², when known; leave it out for gravity alone' },
        bottom_chord_bracing: { type: 'string', enum: ['each', 'every2', 'supports'], description: 'Where the bottom chord is braced out of plane: at every node (default), every second node, or only at the supports' },
        roof_slope_deg: { type: 'number', description: 'Slope of a pitched roof, degrees (10 % is 5.7); leave it out for flat parallel chords' },
        max_depth_m: { type: 'number', description: 'The deepest truss that can be transported whole, m (often 3)' + (__PUBLIC_FEATURES__.aiFloors ? '; a building\'s: the deepest floor allowed, beams included' : '') },
        objective: { type: 'string', enum: [...OBJECTIVES, ...(__PUBLIC_FEATURES__.aiFloors ? ['concrete', 'depth'] : [])], description: 'What to rank the options by: least steel, fewest distinct profiles, fewest joints, least deflection. Default weight' + (__PUBLIC_FEATURES__.aiFloors ? '; a building\'s: concrete (default), depth or weight' : '') },
        site: siteSchema(aids.site.codes, aids.site.titles),
        interpretation,
      },
      required: ['kind', ...(__PUBLIC_FEATURES__.aiFloors ? [] : ['span_m']), 'interpretation'],
    },
  };
}
