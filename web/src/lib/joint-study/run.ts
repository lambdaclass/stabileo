/** The analysis of a joint study as it runs and once it is done: one result per combination. */
import type { FeCaseResult, FeJointGeometry } from '../connection/fe/types';

export interface JointRun {
  /** The input analysed, as the engine read it: what a later input is compared against. */
  key: string;
  status: 'running' | 'done' | 'failed' | 'stopped';
  geometry: FeJointGeometry | null;
  /** One per combination of the input, in its order; null until it is analysed. */
  cases: (FeCaseResult | null)[];
  /** The multiple of its forces each combination under way has carried, of the one it goes up to. */
  under: ({ multiple: number; upTo: number } | null)[];
  seconds: number;
  /** `performance.now()` when it began. */
  startedAt: number;
  message?: string;
}

/** The combination that decides: the one carrying the least of its forces, then the most used. */
export function governingCase(cases: readonly (FeCaseResult | null)[]): FeCaseResult | null {
  let worst: FeCaseResult | null = null;
  for (const c of cases) {
    if (!c) continue;
    if (!worst || c.analysis.loadFactor < worst.analysis.loadFactor - 1e-9 || (Math.abs(c.analysis.loadFactor - worst.analysis.loadFactor) <= 1e-9 && c.utilization > worst.utilization)) worst = c;
  }
  return worst;
}

/** How much of a run is behind it, each combination counting the same. */
export function jointRunShare(run: Pick<JointRun, 'cases' | 'under'>): number {
  if (run.cases.length === 0) return 1;
  const part = (i: number) => (run.cases[i] ? 1 : run.under[i] ? Math.min(1, run.under[i]!.multiple / Math.max(1, run.under[i]!.upTo)) : 0);
  return run.cases.reduce((sum, _, i) => sum + part(i), 0) / run.cases.length;
}

export type JointVerdict = 'ok' | 'bad' | 'short';

/** Whether a combination is carried and within its limits, over them, or not carried whole. */
export const verdictOf = (c: FeCaseResult): JointVerdict => (c.analysis.loadFactor >= 1 - 1e-9 ? (c.passes ? 'ok' : 'bad') : 'short');

export interface JointBadge { text: string; state: 'ok' | 'bad' | 'busy' | 'none' }

/** What a study's last analysis says in a few characters, for the lists that name it. */
export function jointBadge(run: JointRun | null): JointBadge {
  if (!run) return { text: '', state: 'none' };
  if (run.status === 'running') return { text: `${Math.round(100 * jointRunShare(run))} %`, state: 'busy' };
  if (run.status === 'failed') return { text: '!', state: 'bad' };
  const worst = governingCase(run.cases);
  if (!worst) return { text: '', state: 'none' };
  if (verdictOf(worst) === 'short') return { text: `${Math.round(100 * worst.analysis.loadFactor)} %`, state: 'bad' };
  return { text: `η ${worst.utilization.toFixed(2)}`, state: worst.passes ? 'ok' : 'bad' };
}

/**
 * What the engine says when a joint it was given cannot be analysed, in the reader's terms where
 * it is a clash of parts, with the parts it is about so they can be shown.
 */
export function explainFailure(message: string, label: (part: string) => string, tp: (key: string, params: Record<string, string>) => string): { text: string; parts: string[] } {
  const offEdge = /Weld "([^"]+)" runs off the edge of plate "([^"]+)"/.exec(message);
  if (offEdge) {
    const [plate, to] = offEdge[1]!.split('#')[0]!.split('>') as [string, string];
    return { text: tp('jointStudy.clash.weld', { part: label(plate), host: label(offEdge[2]!) }), parts: [plate, to, offEdge[2]!] };
  }
  const notOn = /Weld "([^"]+)": the edge of plate "([^"]+)" does not lie on plate "([^"]+)"/.exec(message);
  if (notOn) return { text: tp('jointStudy.clash.apart', { part: label(notOn[2]!), host: label(notOn[3]!) }), parts: [notOn[2]!, notOn[3]!] };
  const hole = /Plate "([^"]+)": Hole \d+ and its ring do not fit inside the outline/.exec(message);
  if (hole) return { text: tp('jointStudy.clash.hole', { part: label(hole[1]!) }), parts: [hole[1]!] };
  const folded = /Plate "([^"]+)": (?:A plate element is inverted|The plate could not be meshed)/.exec(message);
  if (folded) return { text: tp('jointStudy.clash.shape', { part: label(folded[1]!) }), parts: [folded[1]!] };
  const single = /Bolt "([^"]+)" clamps a single plate/.exec(message);
  if (single) return { text: tp('jointStudy.clash.boltOne', { part: label(single[1]!) }), parts: [single[1]!] };
  const along = /Bolt "([^"]+)" must cross plate "([^"]+)"/.exec(message);
  if (along) return { text: tp('jointStudy.clash.bolt', { part: label(along[2]!) }), parts: [along[1]!, along[2]!] };
  return { text: tp('jointFe.failed', { message }), parts: [] };
}
