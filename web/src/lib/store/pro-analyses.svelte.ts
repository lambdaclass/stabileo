import { uiStore } from './ui.svelte';
import { proNav } from './pro-nav.svelte';
import { modelStore } from './model.svelte';
import type { MassSourceReport } from '../engine/dynamics/mass-source';
import { stagesWithDrafts, stageIdsBad, type PanelStage, type StageDrafts, type StageIdField } from '../engine/advanced-analyses';

export const PRO_ANALYSIS_GROUPS = [
  { id: 'dynamics', labelKey: 'proAnalysis.groupDynamics', analyses: ['modal', 'timeHistory', 'harmonic'] },
  { id: 'stability', labelKey: 'proAnalysis.groupStability', analyses: ['buckling', 'secondOrder', 'pushover', 'staged'] },
  { id: 'movingLoads', labelKey: 'proAnalysis.groupMoving', analyses: ['influenceLines', 'movingLoads'] },
] as const;

export type ProAnalysisGroup = (typeof PRO_ANALYSIS_GROUPS)[number]['id'];
export type ProAnalysis = (typeof PRO_ANALYSIS_GROUPS)[number]['analyses'][number];

export const PRO_ANALYSES: readonly ProAnalysis[] = PRO_ANALYSIS_GROUPS.flatMap((g) => g.analyses);

export function analysisGroup(a: ProAnalysis): ProAnalysisGroup {
  return PRO_ANALYSIS_GROUPS.find((g) => (g.analyses as readonly string[]).includes(a))!.id;
}

export function analysisGroupLabel(a: ProAnalysis): string {
  return PRO_ANALYSIS_GROUPS.find((g) => g.id === analysisGroup(a))!.labelKey;
}

const TAKES_OFFSETS: readonly ProAnalysis[] = ['modal', 'timeHistory', 'harmonic', 'buckling', 'movingLoads'];

/** Whether an analysis solves the model with its member and shell offsets; the others refuse a model that has them. */
export function analysisTakesOffsets(a: ProAnalysis, secondOrder: 'pdelta' | 'corotational'): boolean {
  return TAKES_OFFSETS.includes(a) || (a === 'secondOrder' && secondOrder === 'pdelta');
}

const modelAt = () => `${modelStore.loadEpoch}:${modelStore.modelVersion}`;

let view = $state<ProAnalysis>('modal');
let mass = $state<{ at: string; report: MassSourceReport } | null>(null);
let staged = $state<{ epoch: number; stages: PanelStage[]; drafts: StageDrafts }>({ epoch: -1, stages: [], drafts: {} });
const stagedNow = () => (staged.epoch === modelStore.loadEpoch ? staged : { stages: [], drafts: {} });

export function stageKnownIds(f: StageIdField): Set<number> {
  return new Set(f.startsWith('elements') ? modelStore.elements.keys() : f.startsWith('plates') ? modelStore.plates.keys() : modelStore.quads.keys());
}
let loadsSection = $state<string | null>(null);

export const proAnalyses = {
  get view(): ProAnalysis { return view; },
  set view(v: ProAnalysis) { view = v; },
  open(a: ProAnalysis): void {
    view = a;
    proNav.showTab('advanced');
  },
  isOpen(a: ProAnalysis): boolean {
    return uiStore.proPanelVisible && uiStore.proActiveTab === 'advanced' && view === a;
  },
  openMassAndSpectra(): void {
    loadsSection = 'dynamics';
    proNav.showTab('loads');
  },
  takeLoadsSection(): string | null { const s = loadsSection; loadsSection = null; return s; },
  get massReport(): MassSourceReport | null { return mass && mass.at === modelAt() ? mass.report : null; },
  set massReport(r: MassSourceReport | null) { mass = r ? { at: modelAt(), report: r } : null; },
  get stages(): PanelStage[] { const now = stagedNow(); return stagesWithDrafts(now.stages, now.drafts, stageKnownIds); },
  set stages(s: PanelStage[]) { staged = { epoch: modelStore.loadEpoch, stages: s, drafts: stagedNow().drafts }; },
  get stageDrafts(): StageDrafts { return stagedNow().drafts; },
  get stagedRunKey(): string { const stages = this.stages; return JSON.stringify([stages, stageIdsBad(stages, stagedNow().drafts, stageKnownIds)]); },
  set stageDrafts(d: StageDrafts) { staged = { epoch: modelStore.loadEpoch, stages: stagedNow().stages, drafts: d }; },
};
