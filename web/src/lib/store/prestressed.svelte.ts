/**
 * The prestressed girders of the model (`lib/prestressed/beam.ts`) and their checks. A girder bridge
 * mode wrote is checked from the bridge's own analysis (its stages and its influence surfaces), and
 * only while it answers the model on screen; any other from the model's solve.
 */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { uiStore } from './ui.svelte';
import { bridgeUi } from './bridge.svelte';
import { checkPrecastGirder, type GirderCheck } from '../bridge/checks';
import { bridgeData } from '../bridge/apply';
import { t } from '../i18n';
import type { CheckedMember, PrestressOutputs } from '../prestressed/outputs';
import { rebarReportTables } from './bridge-rebar.svelte';
import {
  PRESTRESSED_KIND, beamDeflection, beamEffects, beamOf, beamStations, defaultPrestressedBeam, memberChain, precastGirder, prestressedGroups,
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
  /** Why there is no check: its members are not one line, the model is not solved, or the bridge it belongs to was not analyzed as it stands. */
  problem: 'chain' | 'unsolved' | 'bridge' | null;
}

function selfWeightCase(): number | undefined {
  return modelStore.analysis?.selfWeight?.[0]?.caseId;
}

function chainOf(ids: readonly number[]) {
  return memberChain(ids, (id) => modelStore.elements.get(id));
}

function stationsOf(ids: readonly number[]): BeamStation[] | null {
  const chain = chainOf(ids);
  if (!chain || chain.some((m) => !modelStore.nodes.has(m.from) || !modelStore.nodes.has(m.to))) return null;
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
    /* Its deck strip is a member of its own in the bridge's grillage: the girder's members alone do not carry the composite section's effects. */
    if (beam.bridge) return { ...base, source: 'bridge', check: null, problem: 'bridge' };
    if (stations.length < 2) return { ...base, source: 'model', check: null, problem: 'chain' };
    if (perCase.size === 0) return { ...base, source: 'model', check: null, problem: 'unsolved' };
    const effects = beamEffects(beam, stations, cases, perCase, selfWeightCase());
    const span = beamDeflection(beam, stations, cases, perCase, selfWeightCase());
    const check = checkPrecastGirder(precastGirder(beam), effects, { line: 0, span: 0, t: 0 }, span ? { span, pedestrians: false } : undefined);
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
  const before = JSON.stringify(next.prestress), wasOwn = next.bridge?.ownStrands;
  fn(next);
  const changed = JSON.stringify(next.prestress) !== before;
  const released = wasOwn !== false && next.bridge?.ownStrands === false;
  if (next.bridge && changed && !released) next.bridge = { ...next.bridge, ownStrands: true };
  modelStore.setGroupData(groupId, next as unknown as Record<string, unknown>);
  if (next.bridge && changed) bridgeUi.recheckGirders();
}

/** What the exports read: every checked member, and the bridge while its analysis answers the model. */
export function prestressOutputs(): PrestressOutputs {
  const members: CheckedMember[] = prestressedChecks()
    .filter((b) => b.check)
    .map((b) => ({ name: b.name, from: b.beam.bridge ? 'bridge' : 'model', code: b.beam.code, check: b.check!, beam: b.beam }));
  const data = bridgeData();
  const current = !!data && bridgeUi.current && !!bridgeUi.results;
  if (current && data!.spec.deck.type !== 'girders') {
    for (const c of bridgeUi.checks) members.push({ name: `${t(`bridge.line.${c.kind}`)} ${c.t.toFixed(2)}`, from: 'bridge', code: data!.spec.code, check: c });
  }
  return { members, bridge: current ? { spec: data!.spec, results: bridgeUi.results! } : null, ...(current ? { rebar: rebarReportTables() } : {}) };
}
