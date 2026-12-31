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

export function briefToolDefinition(interpretation: Record<string, unknown>, aids: ProjectAids = projectAids()) {
  return {
    name: KNOWLEDGE_BRIEF_TOOL,
    description: 'For a steel shed, warehouse or roof truss, write the brief instead of the structure: the app looks up the solutions computed ahead for similar trusses, builds two or three options with its generators, sizes and checks them with the steel sheet in the project\'s code and ranks them by the objective, with no rule of thumb. The person chooses how to go on. Use create_shed or create_roof_truss only when they ask to skip it',
    input_schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['shed', 'truss'] },
        span_m: { type: 'number', description: 'Span, m' },
        length_m: { type: 'number', description: 'A shed\'s length, m' },
        clear_height_m: { type: 'number', description: 'A shed\'s clear height, m. Default 6' },
        spacing_m: { type: 'number', description: 'Between frames or trusses, m; leave it out for the app to choose' },
        live_load: { type: 'number', description: `Roof live load of maintenance${aids.roofLive.code ? ` by ${aids.roofLive.code}` : ''}, kN/m². Default ${aids.roofLive.kNm2}` },
        dead_load: { type: 'number', description: 'Superimposed dead load, kN/m². Default 0.25' },
        deflection: { type: 'number', description: 'Deflection limit as the divisor of the span (300 for L/300, 0 for none). Default 300' },
        wind_suction_kn_m2: { type: 'number', description: 'Net wind suction on the roof, kN/m², when known; leave it out for gravity alone' },
        bottom_chord_bracing: { type: 'string', enum: ['each', 'every2', 'supports'], description: 'Where the bottom chord is braced out of plane: at every node (default), every second node, or only at the supports' },
        roof_slope_deg: { type: 'number', description: 'Slope of a pitched roof, degrees (10 % is 5.7); leave it out for flat parallel chords' },
        max_depth_m: { type: 'number', description: 'The deepest truss that can be transported whole, m (often 3)' },
        objective: { type: 'string', enum: [...OBJECTIVES], description: 'What to rank the options by: least steel, fewest distinct profiles, fewest joints, least deflection. Default weight' },
        site: siteSchema(aids.site.codes, aids.site.titles),
        interpretation,
      },
      required: ['kind', 'span_m', 'interpretation'],
    },
  };
}
