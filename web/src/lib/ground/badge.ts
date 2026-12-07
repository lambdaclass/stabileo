/** What a study's last analysis says in a few characters, for the lists that name it. */
import type { GroundRun } from '../store/ground-studies.svelte';

export interface GroundBadge { text: string; state: 'ok' | 'bad' | 'busy' | 'none' }

export function groundBadge(run: GroundRun | null): GroundBadge {
  if (!run) return { text: '', state: 'none' };
  if (run.status === 'running') return { text: run.progress ? `${run.progress.stage + 1}/${run.progress.stages}` : '…', state: 'busy' };
  if (run.status === 'failed') return { text: '!', state: 'bad' };
  const stages = run.result?.stages ?? [];
  const factors = stages.flatMap((s) => (s.safety ? [s.safety.factor] : []));
  if (factors.length) {
    const least = Math.min(...factors);
    return { text: `FS ${least.toFixed(2)}`, state: least < 1 ? 'bad' : 'ok' };
  }
  return { text: stages.length ? '✓' : '', state: stages.length ? 'ok' : 'none' };
}
