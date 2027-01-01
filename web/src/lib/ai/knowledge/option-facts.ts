import { buildGenerated, topologyOf, type GeneratedSpec } from '../capabilities/parametric';
import { shedStays, type ShedParams } from '../../engine/generators/shed';
import { staysStand, type Topology, type TrussParams } from '../../engine/generators/truss-topology';
import { findProfile } from '../../engine/generators/profile-resolve';
import { gradeById } from '../../data/structural-grades';
import type { ProfileFamily, SteelProfile } from '../../data/steel-profiles';
import { overDeflection, type OptionRow } from '../../review/compare-run';
import { lightestProfile } from './predimension';
import type { KnowledgeBrief, Objective } from './brief';
import type { Alternative } from './alternatives';

export type Adaptation = 'depth' | 'steel' | 'interpolated';

/** A condition of the brief the built model does not carry: nothing computed on it answers the brief whole. Only PRO loads a lone truss with its suction. */
export type Unmodelled = 'suction' | 'bottomBracing';

export function unmodelledConditions(b: KnowledgeBrief, inPro = true): Unmodelled[] {
  return [
    ...((b.kind === 'shed' ? !b.site : !inPro) && (b.suctionKnM2 ?? 0) > 0 ? ['suction' as const] : []),
    ...(b.kind === 'shed' && b.bottomBracing && b.bottomBracing !== 'each' ? ['bottomBracing' as const] : []),
  ];
}

/** The lightest tube of the same family with `factor` times the area and no smaller a side; the largest one when none has it. */
export function enlarged(name: string, factor: number): string {
  const p = findProfile(name);
  if (!p || factor <= 1 + 1e-9) return name;
  return lightestProfile(p.family as ProfileFamily, (q: SteelProfile) => q.a >= p.a * factor - 1e-9 && q.h >= p.h && q.b >= p.b).name;
}

const trussOf = (spec: GeneratedSpec): Omit<TrussParams, 'spanM'> => (spec.generator === 'shed' ? (spec.params as ShedParams).truss : (spec.params as TrussParams));

export interface BuiltShape { depthM: number | null; panels: number | null; steel: string }

export function builtShape(spec: GeneratedSpec): BuiltShape {
  const p = trussOf(spec);
  const depthM = p.kind === 'pratt' || p.kind === 'parallelChord' ? p.depthM : p.kind === 'trapezoidal' ? p.endDepthM + p.riseM : null;
  return { depthM, panels: depthM === null ? null : p.panelsPerHalf * (p.halfTruss ? 1 : 2), steel: gradeById(spec.gradeId)?.designation ?? spec.gradeId };
}

/** Every steel member of the model an option builds, kg per square metre of roof. */
export function startingKgM2(spec: GeneratedSpec, topology: Topology = topologyOf(spec)): number | null {
  const { json } = buildGenerated(spec, topology, '');
  const at = new Map(json.nodes.map((n) => [n.id, n]));
  const area = new Map(json.sections.map((s) => [s.id, s.a as number | undefined]));
  const rho = gradeById(spec.gradeId)?.rho ?? 78.5;
  let kg = 0;
  for (const e of json.elements) {
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!, A = area.get(e.sectionId);
    if (!A) return null;
    kg += ((A * rho * 1000) / 9.80665) * Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
  }
  const p = spec.params as ShedParams;
  const plan = spec.generator === 'shed' ? p.spanM * (p.spans ?? 1) * p.bayM * (p.frames - 1) : (spec.params as TrussParams).spanM * (spec.spacingM ?? 0);
  return plan > 0 ? kg / plan : null;
}

/**
 * The option the first button builds under an objective, and whether the objective is settled
 * before anything is computed. The studied options are weighed at their profiles, the joints
 * counted on their geometry; how many profiles sizing leaves and how much a roof deflects are known
 * by comparing only, and until then the lightest studied option stands, or the lightest at its
 * starting profiles where none was studied. One that counts on stays is for the person to ask for.
 */
export function optionToUse(options: readonly Alternative[], objective: Objective): { index: number; settled: boolean } {
  const all = options.map((a, index) => ({ a, index })), whole = all.filter(({ a }) => !hasStays(a.spec)), from = whole.length ? whole : all;
  const studied = from.filter(({ a }) => a.source === 'atlas');
  const weigh = ({ a, index }: { a: Alternative; index: number }) => ({ index, kg: a.startingKgM2 ?? Infinity, joints: topologyOf(a.spec).nodes.length });
  if (objective === 'joints') {
    const fewest = from.map(weigh).sort((x, y) => x.joints - y.joints || x.kg - y.kg || x.index - y.index);
    return { index: fewest[0]?.index ?? 0, settled: true };
  }
  const byWeight = (studied.length ? studied : from).map(weigh).sort((x, y) => x.kg - y.kg || x.index - y.index);
  return { index: byWeight[0]?.index ?? 0, settled: objective === 'weight' && studied.length > 0 };
}

/** The keys of what these options take as given, to say with them. */
export const hypothesisKeys = (alts: readonly Alternative[]): string[] => [
  ...(alts.some((a) => a.spec.tubeJoints) ? ['knowledge.tubeJoints'] : []),
  ...(alts.some((a) => hasStays(a.spec)) ? ['generator.assume.rafterStays'] : []),
];

const roofOf = (s: GeneratedSpec): Omit<TrussParams, 'spanM'> | null => (s.generator === 'shed' ? (s.params as ShedParams).truss : s.generator === 'truss' ? s.params as TrussParams : null);

/** A solid-web rafter whose inner flange is taken as held by stays. */
export const hasStays = (s: GeneratedSpec): boolean =>
  (s.generator === 'shed' ? shedStays(s.params as ShedParams) : s.generator === 'truss' && staysStand(s.params as TrussParams));

/**
 * The steel of the portal without stays and with them, kg/m², when the stays take some off and are all the
 * lighter one still needs: the one without them verified whole, the other held on them alone, and the
 * deflection asked for met by both.
 */
export function staysSaving(alts: readonly Alternative[], results: readonly OptionRow[]): { from: number; to: number } | null {
  const of = (stays: boolean) => {
    const r = results[alts.findIndex((a) => roofOf(a.spec)?.kind === 'rolledPortal' && hasStays(a.spec) === stays)];
    return r?.perM2 && !r.unsized && !r.unresolved.length && !r.deflectionUnread && !overDeflection(r) && (stays ? r.onStays === 'only' : r.converged) ? r.perM2 : null;
  };
  const from = of(false), to = of(true);
  return from && to && to < from ? { from, to } : null;
}
