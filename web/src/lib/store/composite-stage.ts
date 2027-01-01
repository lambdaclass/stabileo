/** The moments of a composite beam by construction stage, from the load cases solved one by one, and its deflection on the composite section. */
import { namedCombinations } from '../axes/case-names';
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { designData } from './design-data';
import { activeCombinations } from './active-results';
import { engineSum } from './case-sum';
import { gravityTerms } from './gravity-sum';
import { GRAVITY_SUM_ID, serviceDeflections, serviceSets, type ServiceSets } from './service-deflection';
import { usesNbrStability } from './steel-demand-basis';
import { steelShape } from './steel-shape';
import { PSI } from '../codes/brazil/psi';
import { evaluateDiagramAt } from '../engine/diagrams-3d';
import { isCompositeCase } from '../engine/loads/combination-cases';
import { beamStrength, type BeamSpec } from '../engine/codes/brazil/nbr8800/composite-beam';
import { deflectionShares, type StageMoment } from '../engine/codes/brazil/nbr8800/composite-service';
import type { NbrStageMoments } from '../engine/codes/brazil/nbr8800/composite-rows';
import type { AnalysisResults3D } from '../engine/types-3d';

type Term = { caseId: number; factor: number };
interface TermSet { id: number; name: string; terms: Term[] }
const STATIONS = 20;

/** The load cases that act before the concrete hardens, of those the project still has. */
export function castingCases(): Set<number> {
  const listed = new Set(designData().composite?.beforeHardening ?? []);
  return new Set(modelStore.loadCases.filter((c) => listed.has(c.id)).map((c) => c.id));
}

function splittable(sets: readonly TermSet[]): boolean {
  const cases = new Map(modelStore.loadCases.map((c) => [c.id, c]));
  return sets.every((s) => s.terms.every((t) => {
    const c = cases.get(t.caseId);
    return t.factor === 0 || (!!c && !isCompositeCase(c) && resultsStore.perCase3D.has(t.caseId));
  }));
}

/** The service sets as factors of load cases; null when they are not sums of cases solved one by one. */
export function serviceTermSets(svc: ServiceSets = serviceSets()): TermSet[] | null {
  if (svc.refusal || (svc.basis !== 'service' && svc.basis !== 'gravity')) return null;
  const combos = new Map(modelStore.combinations.map((c) => [c.id, c]));
  const out: TermSet[] = [];
  for (const { id, name } of svc.sets) {
    if (id === GRAVITY_SUM_ID) {
      const g = gravityTerms(['D', 'L', 'LR', 'S', 'R']);
      if (g.refusal) return null;
      out.push({ id, name, terms: g.terms });
    } else if (id < 0) out.push({ id, name, terms: [{ caseId: -id, factor: 1 }] });
    else out.push({ id, name, terms: combos.get(id)?.factors ?? [] });
  }
  return out.length && splittable(out) ? out : null;
}

function momentsOf(elementId: number, L: number, sets: readonly TermSet[], casting: ReadonlySet<number>): StageMoment[] {
  const byCase = new Map<number, number[]>();
  for (const id of new Set(sets.flatMap((s) => s.terms.filter((t) => t.factor !== 0).map((t) => t.caseId)))) {
    const ef = resultsStore.perCase3D.get(id)?.elementForces.find((f) => f.elementId === elementId);
    if (ef) byCase.set(id, Array.from({ length: STATIONS + 1 }, (_, k) => evaluateDiagramAt(ef, 'momentY', k / STATIONS)));
  }
  return sets.flatMap((s) => Array.from({ length: STATIONS + 1 }, (_, k) => {
    const at = { before: 0, after: 0 };
    for (const t of s.terms) at[casting.has(t.caseId) ? 'before' : 'after'] += t.factor * (byCase.get(t.caseId)?.[k] ?? 0);
    return { comboName: s.name, x: k / STATIONS * L, ...at };
  }));
}

export function stageMoments(elementId: number, L: number, spec: BeamSpec): NbrStageMoments | undefined {
  const service = serviceTermSets(), ultimate = namedCombinations(activeCombinations()).map((c) => ({ id: c.id, name: c.name, terms: c.factors }));
  if (!service || !ultimate.length || !splittable(ultimate)) return undefined;
  const casting = spec.construction === 'unshored' ? castingCases() : new Set<number>();
  return { ultimate: momentsOf(elementId, L, ultimate, casting), service: momentsOf(elementId, L, service, casting) };
}

const LASTING: Readonly<Record<string, number>> = { L: PSI.storage[2], LR: PSI.storage[2], W: PSI.wind[2], T: PSI.thermal[2], E: 0, S: PSI.storage[2], R: 0 };

/** The strong-axis deflection of a sagging span on Ief of L.1.2.2, each action with the ratio of its duration; null when the span keeps the steel's own stiffness. */
export function compositeSpanDeflection(span: readonly number[], svc: ServiceSets, slice: (r: AnalysisResults3D) => AnalysisResults3D): { delta: number; steps: string[] } | null {
  if (!usesNbrStability()) return null;
  const e = modelStore.elements.get(span[0]!), spec = (e as { composite?: BeamSpec } | undefined)?.composite;
  if (!e || spec?.kind !== 'beam' || !spec.construction) return null;
  const same = (id: number) => { const o = modelStore.elements.get(id); return !!o && o.sectionId === e.sectionId && o.materialId === e.materialId && JSON.stringify((o as { composite?: unknown }).composite) === JSON.stringify(spec); };
  const section = modelStore.sections.get(e.sectionId), sets = serviceTermSets(svc);
  if (!span.every(same) || !section || !sets) return null;
  const shape = steelShape(section as never, modelStore.materials.get(e.materialId)?.fy ?? 250);
  if (shape.kind !== 'I' || !shape.tf || !shape.tw) return null;
  const casting = spec.construction === 'unshored' ? castingCases() : new Set<number>();
  if (spec.construction === 'unshored' && !casting.size) return null;
  const moments = span.flatMap((id) => momentsOf(id, 1, sets, casting)).map((m) => m.before + m.after);
  if (Math.min(...moments) < -0.05 * Math.max(...moments, 0)) return null;
  const type = new Map(modelStore.loadCases.map((c) => [c.id, (c.type ?? '').toUpperCase()])), share = deflectionShares(shape, spec, beamStrength(shape, spec));
  const cases = new Map([...resultsStore.perCase3D].map(([id, r]) => [id, slice(r)]));
  let delta = 0, governing = '';
  for (const s of sets) {
    const terms = s.terms.filter((t) => t.factor !== 0).map(({ caseId, factor }) => {
      if (casting.has(caseId)) return { caseId, factor };
      const lasting = Math.sign(factor) * Math.min(Math.abs(factor), LASTING[type.get(caseId) ?? ''] ?? Infinity);
      return { caseId, factor: lasting * share.long + (factor - lasting) * share.short };
    });
    const sum = terms.length ? engineSum(terms, cases) : null;
    if (!sum) continue;
    const d = sum.result && serviceDeflections([span[0]!], [{ id: s.id, name: s.name, results: sum.result }]).get(span[0]!);
    if (!d) return null;
    if (d.maxW > delta) { delta = d.maxW; governing = s.name; }
  }
  const cm4 = (I: number) => (I * 1e8).toFixed(0);
  return { delta, steps: [`Ia = ${cm4(shape.iy)} cm⁴, Ief = ${cm4(share.Ishort)} cm⁴, Ief (3·αE) = ${cm4(share.Ilong)} cm⁴ (NBR 8800 L.1.2.2)`, `${governing}: δ = ${(delta * 1e3).toFixed(2)} mm`] };
}
