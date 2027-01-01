import { computeDiagramValueAt, computeElementDiagram, envelopeExtrema } from '../engine/diagrams';
import { t } from '../i18n';
import { fmtQ, unitQ } from '../store/display-units.svelte';
import { computeElementStress } from '../store/results.svelte';
import { mapStressModel, type SectionStressModel } from '../engine/member-stresses';
import type { ElementForces, FullEnvelope } from '../engine/types';
import type { Material, Section } from '../store/model.svelte';
import type { Quantity } from '../utils/units';
import { signedAxialRange } from './axial-paint';

export type MemberMapKind =
  | 'moment' | 'shear' | 'axial'
  | 'momentY' | 'momentZ' | 'shearY' | 'shearZ' | 'torsion'
  | 'stressRatio' | 'vonMises' | 'sigmaMax' | 'tauMax';

type PlanarForce = 'moment' | 'shear' | 'axial';

const STRESS_KINDS: ReadonlySet<string> = new Set(['stressRatio', 'vonMises', 'sigmaMax', 'tauMax']);

export const isStressKind = (kind: MemberMapKind): boolean => STRESS_KINDS.has(kind);

/** The member quantity a colour map paints: Von Mises for the shell contours, the plane's own M, V or N in 2D. */
export function memberMapKind(kind: string, space: boolean): MemberMapKind {
  if (kind === 'stress' || kind === 'shellVonMises' || kind === 'shellBending') return 'vonMises';
  if (space || STRESS_KINDS.has(kind)) return kind as MemberMapKind;
  return planarForce(kind);
}

function planarForce(kind: string): PlanarForce {
  if (kind === 'moment' || kind === 'momentY' || kind === 'momentZ') return 'moment';
  if (kind === 'shear' || kind === 'shearY' || kind === 'shearZ') return 'shear';
  return 'axial';
}

function quantityOf(kind: MemberMapKind): Quantity | null {
  if (kind === 'stressRatio') return null;
  if (isStressKind(kind)) return 'stress';
  return kind === 'moment' || kind === 'momentY' || kind === 'momentZ' || kind === 'torsion' ? 'moment' : 'force';
}

export function memberMapName(kind: MemberMapKind): string {
  switch (kind) {
    case 'moment': return t('figures.moment');
    case 'shear': return t('figures.shear');
    case 'axial': return t('figures.axial');
    case 'momentY': return 'My';
    case 'momentZ': return 'Mz';
    case 'shearY': return 'Vy';
    case 'shearZ': return 'Vz';
    case 'torsion': return 'T';
    case 'stressRatio': return t('results.resistance');
    case 'vonMises': return 'Von Mises (σ)';
    case 'sigmaMax': return 'σ';
    case 'tauMax': return 'τ';
  }
}

export function memberMapUnit(kind: MemberMapKind): string {
  const q = quantityOf(kind);
  return q ? unitQ(q) : '';
}

/** A map's value as written beside its member. Stresses are taken in MPa. */
export function memberMapText(kind: MemberMapKind, value: number): string {
  const q = quantityOf(kind);
  return q ? `${fmtQ(value, q)} ${unitQ(q)}` : `${(value * 100).toFixed(0)} %`;
}

const modelIds = new WeakMap<SectionStressModel, number>();
let modelCount = 0;

/** Names what a stress is read on: two sections of the same area and inertias can have different outlines. */
export function stressModelKey(model: SectionStressModel | null): number {
  if (!model) return 0;
  let id = modelIds.get(model);
  if (id === undefined) modelIds.set(model, id = ++modelCount);
  return id;
}

const peaks = new WeakMap<ElementForces, Map<string, number>>();

function remembered(ef: ElementForces, key: string, compute: () => number): number {
  let byKey = peaks.get(ef);
  if (!byKey) peaks.set(ef, byKey = new Map());
  let v = byKey.get(key);
  if (v === undefined) byKey.set(key, v = compute());
  return v;
}

/** The largest magnitude of M, V or N anywhere along a plane member. */
export function planarForcePeak(kind: MemberMapKind, ef: ElementForces): number {
  const force = planarForce(kind);
  return remembered(ef, force, () => {
    const range = signedAxialRange(() => computeElementDiagram(force, ef, 0, 0, ef.length, 0));
    if (range) return range.peak;
    const [a, b] = force === 'moment' ? [ef.mStart, ef.mEnd] : force === 'shear' ? [ef.vStart, ef.vEnd] : [ef.nStart, ef.nEnd];
    return Math.max(Math.abs(a), Math.abs(b));
  });
}

/** The largest value of a stress measure anywhere along a plane member: MPa, or a ratio to fy. NaN when the section has nothing to read it on. */
export function planarStressPeak(kind: MemberMapKind, ef: ElementForces, sec: Section, mat: Material): number {
  const key = [kind, sec.a, sec.iy, sec.iz, sec.h, sec.b, sec.rotation, mat.fy, stressModelKey(mapStressModel(sec, Math.sqrt(12)))].join('|');
  return remembered(ef, key, () => {
    const measure = (at: ElementForces) => {
      const s = computeElementStress(at, sec, mat);
      return kind === 'stressRatio' ? s.ratio ?? NaN
        : kind === 'vonMises' ? Math.max(s.vonMisesStart ?? NaN, s.vonMisesEnd ?? NaN)
        : kind === 'sigmaMax' ? Math.max(s.sigmaStart ?? NaN, s.sigmaEnd ?? NaN)
        : Math.max(s.tauStart, s.tauEnd);
    };
    let peak = measure(ef);
    signedAxialRange(() => {
      const moment = computeElementDiagram('moment', ef, 0, 0, ef.length, 0);
      for (const { t: at, right } of moment.points) {
        const m = computeDiagramValueAt('moment', at, ef, right);
        const v = computeDiagramValueAt('shear', at, ef, right);
        const n = computeDiagramValueAt('axial', at, ef, right);
        peak = Math.max(peak, measure({ ...ef, mStart: m, mEnd: m, vStart: v, vEnd: v, nStart: n, nEnd: n }));
      }
      return moment;
    });
    return peak;
  });
}

export interface PlanarModel {
  elements: ReadonlyMap<number, { sectionId: number; materialId: number }>;
  sections: ReadonlyMap<number, Section>;
  materials: ReadonlyMap<number, Material>;
}

/**
 * The value behind each plane member's colour, and the top of the scale. An envelope's forces are
 * read from its curves; its stresses belong to no load state, so none are given.
 */
export function planarMemberMap(
  kind: MemberMapKind, forces: readonly ElementForces[], model: PlanarModel, envelope?: FullEnvelope | null,
): { values: Map<number, number>; max: number; bounds: number; unread: number } {
  const values = new Map<number, number>();
  let bounds = 0, unread = 0;
  if (isStressKind(kind)) {
    for (const ef of envelope ? [] : forces) {
      const elem = model.elements.get(ef.elementId);
      const sec = elem && model.sections.get(elem.sectionId);
      const mat = elem && model.materials.get(elem.materialId);
      if (!sec || !mat || (kind === 'stressRatio' && !mat.fy)) continue;
      const section = kind === 'tauMax' ? null : mapStressModel(sec, Math.sqrt(12));
      if (kind !== 'tauMax' && !section) { unread++; continue; }
      if (section?.basis === 'bounds') bounds++;
      values.set(ef.elementId, planarStressPeak(kind, ef, sec, mat));
    }
  } else if (envelope) {
    for (const [id, r] of envelopeExtrema(envelope[planarForce(kind)])) values.set(id, Math.max(r.maxValue, -r.minValue));
  } else {
    for (const ef of forces) values.set(ef.elementId, planarForcePeak(kind, ef));
  }
  const max = kind === 'stressRatio' ? 1 : [...values.values()].reduce((a, b) => Math.max(a, b), 0);
  return { values, max, bounds, unread };
}
