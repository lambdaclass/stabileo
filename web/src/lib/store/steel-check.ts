/**
 * The CIRSOC 301 check of every steel member against the analysis on hand, published to the
 * verification store, so each steel bar's utilisation shows in the design table and colours the
 * 3D view like a concrete member's. The same demands, lengths and unbraced lengths the profile
 * optimiser reads.
 */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { verificationStore } from './verification.svelte';
import { activeCombinations, activePerCombo3D, designCombinationsWithheld } from './active-results';
import { computeStationDemands, amplifiedByCompression, gateSteelDemands, runSteelVerification } from '../engine/verification-service';
import { steelLengths } from '../engine/steel/flange-bracing';
import type { AnalysisResults3D } from '../engine/types-3d';
import type { SteelSpec, SteelVerification } from '../engine/codes/argentina/cirsoc301';

/** Every steel member checked to `spec` against the analysis on hand, without publishing it. */
export function computeSteelVerifications(spec?: SteelSpec): SteelVerification[] | { refused: 'noResults' } {
  const it = steelVerificationSteps(spec);
  for (let r = it.next(); ; r = it.next()) if (r.done) return r.value;
}

/** Members checked between two yields of `steelVerificationSteps`. */
const STEP = 2;

/** The same check a few members at a time, yielding how many are done, so a caller can let the page draw between them. */
export function* steelVerificationSteps(spec?: SteelSpec): Generator<{ done: number; total: number }, SteelVerification[] | { refused: 'noResults' }> {
  const results3D = resultsStore.results3D;
  if (!results3D || designCombinationsWithheld()) return { refused: 'noResults' };
  const md = { elements: modelStore.elements, nodes: modelStore.nodes, sections: modelStore.sections, materials: modelStore.materials, supports: modelStore.supports };
  let perCombo: Map<number, AnalysisResults3D> = activePerCombo3D();
  let combos = activeCombinations();
  if (perCombo.size === 0 && combos.length === 0) { perCombo = new Map([[0, results3D]]); combos = [{ id: 0, name: '', factors: [] }] as never; }
  const { demands, stations } = computeStationDemands(perCombo, combos, md as never);
  /*
   * The whole of each member's lengths: `chain`, so F.1.1 reads the diagram over the unbraced
   * segment (`steelSegmentDiagram`), and `freeEnd`, so a cantilever takes Cb = 1. Both were dropped
   * here, and the desk's check read Cb from the element's own diagram: 2,3 on a cantilever.
   */
  const lengths = new Map([...steelLengths(modelStore.model as never)].map(([id, l]) => [id, { L: l.L, Lb: l.Lb, chain: l.chain, freeEnd: l.freeEnd, flanges: l.flanges }]));
  const amplified = amplifiedByCompression([results3D, ...perCombo.values()]);
  gateSteelDemands(results3D, md as never, demands);
  const ids = results3D.elementForces.map((ef) => ef.elementId).filter((id) => md.elements.has(id));
  const out: SteelVerification[] = [];
  yield { done: 0, total: ids.length };
  for (let i = 0; i < ids.length; i += STEP) {
    out.push(...runSteelVerification(results3D, md as never, demands, stations, lengths, amplified, spec, new Set(ids.slice(i, i + STEP))));
    yield { done: Math.min(i + STEP, ids.length), total: ids.length };
  }
  return out;
}

/** The CIRSOC 301 check, published to the verification store (the design table, the 3D colours). */
export function runSteelCheck(): { checked: number } | { refused: 'noResults' } {
  const verifs = computeSteelVerifications();
  if (!Array.isArray(verifs)) return verifs;
  verificationStore.setSteel(verifs);
  return { checked: verifs.length };
}
