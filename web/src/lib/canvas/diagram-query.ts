import type { SelectMode } from '../store/ui.svelte';
import type { DiagramType } from '../store/results.svelte';
import type { AnalysisResults, ElementForces, FullEnvelope } from '../engine/types';
import { computeDiagramValueAt } from '../engine/diagrams';
import { DIAGRAM_EXTREMA_UNAVAILABLE } from '../engine/member-diagram';
import { envelopeRangeAt, type DiagramKind } from './draw-diagrams';

export interface DiagramQuery {
  elementId: number;
  t: number;
  value: number;
  bounds?: [number, number];
  worldX: number;
  worldY: number;
  mode: SelectMode;
  diagram: DiagramType;
}

export function queryInMode(query: DiagramQuery | null, mode: SelectMode, drawn: DiagramType): DiagramQuery | null {
  return query && query.mode === mode && query.diagram === drawn ? query : null;
}

export interface DiagramSource {
  forces: (elementId: number) => ElementForces | undefined;
  envelope: FullEnvelope | null;
  envelopeStates: Iterable<Pick<AnalysisResults, 'elementForces'>>;
  moving: boolean;
}

/**
 * The value under a point of a drawn force diagram. Over an envelope it is the displayed
 * (sagging-positive) Min/Max range from the envelope's own states, never one value integrated
 * from the envelope's end forces, which mix combinations. `value` null means not available.
 */
export function readDiagram(kind: DiagramKind, elementId: number, t: number, source: DiagramSource): { value: number | null; bounds?: [number, number] } | null {
  if (source.envelope) {
    const bounds = envelopeRangeAt(source.envelope[kind], elementId, t, source.envelopeStates, source.moving);
    return bounds ? { value: bounds[0], bounds } : { value: null };
  }
  const forces = source.forces(elementId);
  if (!forces) return null;
  try {
    return { value: computeDiagramValueAt(kind, t, forces) };
  } catch (error) {
    if (!(error instanceof Error) || error.message !== DIAGRAM_EXTREMA_UNAVAILABLE) throw error;
    return { value: null };
  }
}
