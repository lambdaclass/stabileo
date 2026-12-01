import { uiStore } from './ui.svelte';
import { proNav } from './pro-nav.svelte';
import type { MassSourceReport } from '../engine/dynamics/mass-source';

export const PRO_ANALYSIS_GROUPS = [
  { id: 'dynamics', labelKey: 'proAnalysis.groupDynamics', analyses: ['modal', 'timeHistory', 'harmonic'] },
  { id: 'stability', labelKey: 'proAnalysis.groupStability', analyses: ['buckling', 'secondOrder', 'pushover'] },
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

let view = $state<ProAnalysis>('modal');
let massReport = $state<MassSourceReport | null>(null);
let loadsSection = $state<string | null>(null);

export const proAnalyses = {
  get view(): ProAnalysis { return view; },
  set view(v: ProAnalysis) { view = v; },
  open(a: ProAnalysis): void {
    view = a;
    proNav.showTab('advanced');
  },
  isOpen(a: ProAnalysis): boolean {
    return uiStore.proActiveTab === 'advanced' && view === a;
  },
  /** Loads › Mass and spectra, where the dynamic analyses' mass and the project's spectra are defined. */
  openMassAndSpectra(): void {
    loadsSection = 'dynamics';
    proNav.showTab('loads');
  },
  /** The Loads section asked for, once. */
  takeLoadsSection(): string | null { const s = loadsSection; loadsSection = null; return s; },
  get massReport(): MassSourceReport | null { return massReport; },
  set massReport(r: MassSourceReport | null) { massReport = r; },
};
