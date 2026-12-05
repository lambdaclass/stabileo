/**
 * The prestressed girders of the model (`lib/prestressed/beam.ts`) and their checks. A girder bridge
 * mode wrote is checked from the bridge's own analysis while it answers the model on screen (its
 * stages and its influence surfaces); any other, and a bridge girder once that analysis is out of
 * date or the bridge was edited by hand, from the model's solve.
 */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { uiStore } from './ui.svelte';
import { bridgeUi } from './bridge.svelte';
import { checkPrecastGirder, type GirderCheck } from '../bridge/checks';
import {
  PRESTRESSED_KIND, beamEffects, beamOf, beamStations, defaultPrestressedBeam, memberChain, precastGirder, prestressedGroups,
  type BeamStation, type PrestressedBeam,
} from '../prestressed/beam';

export interface BeamCheck {
  groupId: number;
  name: string;
  beam: PrestressedBeam;
  /** Where its effects came from. */
  source: 'bridge' | 'model';
  check: GirderCheck | null;
  stations: BeamStation[];
  /** Why there is no check: its members are not one line, or the model is not solved. */
  problem: 'chain' | 'unsolved' | null;
}

function selfWeightCase(): number | undefined {
  return modelStore.analysis?.selfWeight?.[0]?.caseId;
}

function chainOf(ids: readonly number[]) {
  return memberChain(ids, (id) => modelStore.elements.get(id));
}

function stationsOf(ids: readonly number[]): BeamStation[] | null {
  const chain = chainOf(ids);
  if (!chain) return null;
  return beamStations(chain, (n) => { const p = modelStore.nodes.get(n)!; return [p.x, p.y, p.z ?? 0]; });
}

/** The bridge's check of this girder, when its analysis answers the model as it stands. */
function fromBridge(beam: PrestressedBeam): GirderCheck | null {
  if (!beam.bridge || !bridgeUi.current) return null;
  return bridgeUi.checks.find((c) => c.kind === 'girder' && c.line === beam.bridge!.line && c.span === beam.bridge!.span) ?? null;
}

/** Every prestressed girder of the model with its check. */
export function prestressedChecks(): BeamCheck[] {
  const perCase = resultsStore.perCase3D;
  const cases = modelStore.model.loadCases;
  return prestressedGroups(modelStore.model.groups.values()).map((g): BeamCheck => {
    const beam = beamOf(g);
    const ids = g.members.elements ?? [];
    const stations = stationsOf(ids) ?? [];
    const base = { groupId: g.id, name: g.name, beam, stations };
    const bridged = fromBridge(beam);
    if (bridged) return { ...base, source: 'bridge', check: bridged, problem: null };
    if (stations.length < 2) return { ...base, source: 'model', check: null, problem: 'chain' };
    if (perCase.size === 0) return { ...base, source: 'model', check: null, problem: 'unsolved' };
    const effects = beamEffects(beam, stations, cases, perCase, selfWeightCase());
    const check = checkPrecastGirder(precastGirder(beam), effects, { line: beam.bridge?.line ?? 0, span: beam.bridge?.span ?? 0, t: 0 });
    return { ...base, source: 'model', check, problem: null };
  });
}

/** Make the selected members a prestressed girder; null when they are not one unbranched line. */
export function prestressedFromSelection(name: string): number | null {
  const ids = [...uiStore.selectedElements].filter((id) => modelStore.elements.get(id)?.type !== 'truss');
  if (!chainOf(ids)) return null;
  return modelStore.addGroup(name, PRESTRESSED_KIND, { elements: ids }, { origin: 'user', data: defaultPrestressedBeam() as unknown as Record<string, unknown> });
}

/** Change a girder's data; a bridge girder's strands changed here are kept when the bridge is written again. */
export function editPrestressed(groupId: number, fn: (b: PrestressedBeam) => void): void {
  const g = modelStore.model.groups.get(groupId);
  if (!g) return;
  const next = structuredClone(beamOf(g));
  const before = JSON.stringify(next.prestress);
  fn(next);
  if (next.bridge && JSON.stringify(next.prestress) !== before) next.bridge = { ...next.bridge, ownStrands: true };
  modelStore.setGroupData(groupId, next as unknown as Record<string, unknown>);
}
