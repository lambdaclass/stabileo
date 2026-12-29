import { CODES, type CodeId } from '../kit/catalog';
import { listOf, number, oneOf, sectionName, type Schema } from '../kit/query';
import { LIMITS as BEAM, MAX_POINTS, pointCodec, type BeamState, type PointLoad } from '../beam/state';

export type SpanId = 'simply-supported-beam' | 'cantilever-beam';
export type SpanState = { length: number; /** kN/m on the whole beam. */ load: number; points: PointLoad[]; code: CodeId; section: string };

export const LENGTH: Record<SpanId, readonly [min: number, max: number, step: number]> = { 'simply-supported-beam': [1, 20, 0.1], 'cantilever-beam': [0.5, 8, 0.05] };
export const LOAD = BEAM.load, POINT = BEAM.point;

export const defaultState = (id: SpanId, code: CodeId): SpanState => (id === 'cantilever-beam'
  ? { length: 2.5, load: 4, points: [{ x: 2.5, p: 6 }], code, section: '' }
  : { length: 6, load: 12, points: [], code, section: '' });

export const schema = (id: SpanId): Schema<SpanState> => ({
  length: number(LENGTH[id][0], LENGTH[id][1]), load: number(LOAD[0], LOAD[1]),
  points: listOf(pointCodec, 0, MAX_POINTS, ';'), code: oneOf(CODES), section: sectionName,
});

export const settle = (s: SpanState): SpanState => ({ ...s, points: s.points.map(p => ({ ...p, x: Math.min(s.length, Math.max(0, p.x)) })) });

/** The same beam at another length, with its point loads in proportion. */
export const stretch = (s: SpanState, length: number): SpanState => ({ ...s, length, points: s.points.map(p => ({ ...p, x: p.x * length / s.length })) });

/** This beam for the tool of continuous beams: two supports at its ends, or a wall on the left. */
export const beamOf = (id: SpanId, s: SpanState): BeamState => ({
  length: s.length, supports: id === 'cantilever-beam' ? [0] : [0, s.length], left: id === 'cantilever-beam' ? 'fixed' : 'simple', right: 'simple',
  dead: s.load, live: 0, on: id === 'cantilever-beam' ? [true, true] : [true, true, true], points: s.points, code: s.code, section: s.section,
});
