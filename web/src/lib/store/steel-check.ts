/**
 * The CIRSOC 301 check of every steel member against the analysis on hand, published to the
 * verification store, so each steel bar's utilisation shows in the design table and colours the
 * 3D view like a concrete member's. The same demands, lengths and unbraced lengths the profile
 * optimiser reads.
 */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { verificationStore } from './verification.svelte';
import { steelDemandBasis } from './steel-demand-basis';
import { computeStationDemands, amplifiedByCompression, gateSteelDemands, runSteelVerification } from '../engine/verification-service';
import { steelLengthsOnLocalZ } from '../engine/steel/flange-bracing';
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
  const { perCombo, combinations: combos, withheld, stiffness } = steelDemandBasis();
  if (!results3D || withheld) return { refused: 'noResults' };
  const md = { elements: modelStore.elements, nodes: modelStore.nodes, sections: modelStore.sections, materials: modelStore.materials, supports: modelStore.supports, designData: modelStore.designData };
  const { demands, stations } = computeStationDemands(perCombo, combos, md as never);
  /*
   * The whole of each member's lengths: `chain`, so F.1.1 reads the diagram over the unbraced
   * segment (`steelSegmentDiagram`), and `freeEnd`, so a cantilever takes Cb = 1. Both were dropped
   * here, and the desk's check read Cb from the element's own diagram: 2,3 on a cantilever.
   */
  const lengths = new Map([...steelLengthsOnLocalZ(modelStore.model as never)].map(([id, l]) => [id, { L: l.L, Lb: l.Lb, chain: l.chain, freeEnd: l.freeEnd, flanges: l.flanges }]));
  const amplified = amplifiedByCompression(perCombo.values());
  gateSteelDemands(results3D, md as never, demands);
  const forces = results3D.elementForces.filter((ef) => md.elements.has(ef.elementId));
  const out: SteelVerification[] = [];
  yield { done: 0, total: forces.length };
  for (let i = 0; i < forces.length; i += STEP) {
    const slice = forces.slice(i, i + STEP);
    out.push(...runSteelVerification({ ...results3D, elementForces: slice }, md as never, demands, stations, lengths, amplified, spec, new Set(slice.map((ef) => ef.elementId)), stiffness));
    yield { done: Math.min(i + STEP, forces.length), total: forces.length };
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
