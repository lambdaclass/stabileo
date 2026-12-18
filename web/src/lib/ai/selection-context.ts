/**
 * What the person has selected, for the AI: each member as it is (section, length, ends) and as it
 * works (its forces, and its CIRSOC 301 check where it is steel), so that "this beam" and "why does
 * this fail" are about these members and answered from their numbers.
 */
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { uiStore } from '../store/ui.svelte';
import { catalogueProfileOf, candidateSection, membersFor } from '../store/steel-optimise.svelte';
import { checkSteelMember } from '../engine/verification-service';
import { MAX_SELECTED, type SelectedMember, type SelectionContext } from './selection-prompt';

export { selectionSection, type SelectionContext } from './selection-prompt';

const r = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

function steelOf(id: number): SelectedMember['steel'] {
  const e = modelStore.elements.get(id);
  const sec = e && modelStore.sections.get(e.sectionId);
  const profile = catalogueProfileOf(sec);
  const material = e && modelStore.materials.get(e.materialId);
  if (!profile || !material || !(material.fy && material.fy > 100)) return undefined;
  try {
    const m = membersFor([id]).members[0];
    if (!m) return undefined;
    const v = checkSteelMember(id, m.demand, candidateSection(profile, sec!.rotation ?? 0) as never, material as never, m.lengths, m.segment, { screen: true });
    if (!v) return undefined;
    const checks = { tension: v.tension, compression: v.compression, flexureStrong: v.flexureZ, flexureWeak: v.flexureY, shear: v.shear, interaction: v.interaction };
    const [governs, c] = Object.entries(checks).filter(([, c]) => c && Number.isFinite(c.ratio)).reduce((a, b) => ((b[1]!.ratio > a[1]!.ratio) ? b : a), ['none', { ratio: 0 }] as [string, { ratio: number } | undefined]);
    return { ratio: r(c!.ratio, 3), governs };
  } catch {
    return undefined;
  }
}

/** The selection, or null when nothing is selected. */
export function selectionContext(): SelectionContext | null {
  const ids = [...uiStore.selectedElements].filter((id) => modelStore.elements.has(id));
  const nodes = [...uiStore.selectedNodes].filter((id) => modelStore.nodes.has(id));
  if (!ids.length && !nodes.length) return null;
  const forces = new Map((resultsStore.results3D?.elementForces ?? []).map((f) => [f.elementId, f]));
  const members = ids.slice(0, MAX_SELECTED).map((id): SelectedMember => {
    const e = modelStore.elements.get(id)!;
    const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    const f = forces.get(id);
    return {
      id, section: modelStore.sections.get(e.sectionId)?.name ?? '?', type: e.type,
      length: r(Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0))), nodes: [e.nodeI, e.nodeJ],
      ...(e.behaviour ? { behaviour: e.behaviour } : {}),
      ...(f ? { forces: {
        nMax: r(Math.max(f.nStart, f.nEnd)), nMin: r(Math.min(f.nStart, f.nEnd)),
        my: r(Math.max(Math.abs(f.myStart), Math.abs(f.myEnd))), mz: r(Math.max(Math.abs(f.mzStart), Math.abs(f.mzEnd))),
        v: r(Math.max(Math.abs(f.vyStart), Math.abs(f.vyEnd), Math.abs(f.vzStart), Math.abs(f.vzEnd))),
      } } : {}),
      ...(() => { const s = steelOf(id); return s ? { steel: s } : {}; })(),
    };
  });
  return { members, nodes: nodes.slice(0, 40), more: Math.max(0, ids.length - MAX_SELECTED) };
}
