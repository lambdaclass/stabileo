import { envelopeExtrema } from '../engine/diagrams';
import { computeDiagram3D, type Diagram3DKind } from '../engine/diagrams-3d';
import type { ElementForces3D, EnvelopeDiagramData3D, FullEnvelope3D } from '../engine/types-3d';
import { mapStressModel, type SectionStressModel } from '../engine/member-stresses';
import { modelStore, resultsStore } from '../store';
import { HEATMAP_SEGMENTS, sampleElementValues, sampleValue } from '../three/stress-heatmap';
import { signedAxialRange } from '../viewport/axial-paint';
import { isStressKind, stressModelKey, type MemberMapKind } from '../viewport/member-map';

/** What the element's normal stress is read on; null when its section has nothing to read it on. */
function elementStressModel(elemId: number): SectionStressModel | null {
  const elem = (resultsStore.screen.model?.elements ?? modelStore.elements).get(elemId);
  const sec = elem && (resultsStore.screen.model?.sections ?? modelStore.sections).get(elem.sectionId);
  return sec ? mapStressModel(sec, 4) : null;
}

/** Build section props for an element */
export function getSectionProps(elemId: number) {
  const elem = (resultsStore.screen.model?.elements ?? modelStore.elements).get(elemId);
  if (!elem) return null;
  const sec = (resultsStore.screen.model?.sections ?? modelStore.sections).get(elem.sectionId);
  if (!sec) return null;
  const mat = (resultsStore.screen.model?.materials ?? modelStore.materials).get(elem.materialId);
  return {
    A: sec.a,
    Iz: sec.iz,
    Iy: sec.iy ?? sec.iz,
    h: sec.h ?? 0,
    b: sec.b ?? 0,
    /*
     * fy arrives in MPa (the model store's unit) and the section-stress
     * evaluation works in kPa (kN/m²) — feeding one into the other made every
     * utilisation a thousand times too small. Null when the material has no
     * yield strength: the stressRatio painter skips the member rather than
     * grade it against a steel strength nobody entered.
     */
    fy: mat?.fy ? mat.fy * 1000 : null,
  };
}

const known = new WeakMap<ElementForces3D, Map<string, number>>();

const CARRIERS: Partial<Record<MemberMapKind, Diagram3DKind[]>> = { moment: ['momentY', 'momentZ'], shear: ['shearY', 'shearZ'] };

/** The largest value where the member's own diagrams peak, which may fall between the map's stations. */
function memberPeak(ef: ElementForces3D, kind: MemberMapKind, sec: NonNullable<ReturnType<typeof getSectionProps>>, section: SectionStressModel | null): number {
  const key = isStressKind(kind) ? [kind, ...Object.values(sec), stressModelKey(section)].join('|') : kind;
  let own = known.get(ef);
  if (!own) known.set(ef, own = new Map());
  const before = own.get(key);
  if (before !== undefined) return before;
  let peak = 0;
  for (const d of isStressKind(kind) ? ['momentY', 'momentZ'] as const : CARRIERS[kind] ?? [kind as Diagram3DKind]) {
    signedAxialRange(() => {
      const diagram = computeDiagram3D(ef, d);
      const at = diagram.extrema === 'bounded' ? undefined : diagram.points.find((p) => p.value === diagram.maxAbsValue);
      if (at) peak = Math.max(peak, sampleValue(ef, kind, at.t, sec, section), sampleValue(ef, kind, Math.min(1, at.t + 1e-6), sec, section));
      return diagram;
    });
  }
  own.set(key, peak);
  return peak;
}

type Curve = (t: number) => number;

/** Each member's largest magnitude at a station over the envelope's two curves. */
function envelopeCurves(data: EnvelopeDiagramData3D): Map<number, Curve> {
  const valid = envelopeExtrema(data);
  return new Map(data.elements.filter((e) => valid.has(e.elementId)).map((e) => [e.elementId, (t: number) => {
    const { tPositions: at, posValues, negValues } = e;
    const size = (i: number) => Math.max(posValues[i]!, -negValues[i]!);
    let j = at.findIndex((x) => x >= t);
    if (j < 0) j = at.length - 1;
    if (j === 0 || at[j] === t || at[j] === at[j - 1]) return size(j);
    const k = (t - at[j - 1]!) / (at[j]! - at[j - 1]!);
    return size(j - 1) + k * (size(j) - size(j - 1));
  }]));
}

function envelopeSampler(envelope: FullEnvelope3D, kind: MemberMapKind): (id: number) => { values: number[]; peak: number } | null {
  const parts = (kind === 'moment' ? ['momentY', 'momentZ'] : kind === 'shear' ? ['shearY', 'shearZ'] : [kind]) as Array<'momentY'>;
  const curves = parts.map((p) => envelopeCurves(envelope[p]));
  const extrema = parts.map((p) => envelopeExtrema(envelope[p]));
  const join = (v: number[]) => (kind === 'shear' ? Math.hypot(...v) : Math.max(...v));
  return (id) => {
    const own = curves.map((c) => c.get(id));
    if (!own.every((c): c is Curve => !!c)) return null;
    const values = Array.from({ length: HEATMAP_SEGMENTS + 1 }, (_, i) => join(own.map((c) => c(i / HEATMAP_SEGMENTS))));
    return { values, peak: join(extrema.map((e) => { const r = e.get(id)!; return Math.max(r.maxValue, -r.minValue); })) };
  };
}

export interface MemberMapSamples {
  /** Magnitudes at the map's stations along each member; stresses in kPa. */
  samples: Map<number, number[]>;
  /** The largest along each member. */
  peaks: Map<number, number>;
  max: number;
  /** Members whose stress is read over their section's bounding rectangle, and members with nothing to read it on. */
  bounds: number;
  unread: number;
}

/**
 * What a colour map paints on `ids`. An envelope's end forces are no load state, so its forces
 * come from its station curves, and it has no stresses.
 */
export function sampleMemberMap(
  ids: Iterable<number>, forces: ReadonlyMap<number, ElementForces3D>, kind: MemberMapKind, envelope?: FullEnvelope3D | null,
): MemberMapSamples {
  const samples = new Map<number, number[]>();
  const peaks = new Map<number, number>();
  const fromEnvelope = envelope && !isStressKind(kind) ? envelopeSampler(envelope, kind) : null;
  const readsSigma = isStressKind(kind) && kind !== 'tauMax';
  let max = 0, bounds = 0, unread = 0;
  for (const id of envelope && isStressKind(kind) ? [] : ids) {
    const ef = forces.get(id);
    const sec = ef && getSectionProps(id);
    if (!ef || !sec || (kind === 'stressRatio' && sec.fy === null)) continue;
    const section = readsSigma ? elementStressModel(id) : null;
    if (readsSigma && !section) { unread++; continue; }
    if (section?.basis === 'bounds') bounds++;
    const own = fromEnvelope ? fromEnvelope(id) : { values: sampleElementValues(ef, kind, sec, section), peak: memberPeak(ef, kind, sec, section) };
    if (!own) continue;
    const peak = own.values.reduce((a, b) => Math.max(a, b), own.peak);
    samples.set(id, own.values);
    peaks.set(id, peak);
    max = Math.max(max, peak);
  }
  return { samples, peaks, max: kind === 'stressRatio' ? 1 : max, bounds, unread };
}
