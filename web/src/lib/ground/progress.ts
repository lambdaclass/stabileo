/** An analysis under way as the steps a reader follows: the study's stages by name, with the one it is on. */
import type { GroundProgress } from '../store/ground-studies.svelte';
import type { SoilInput } from './engine-types';
import type { GroundStudy } from './study';
import { stageLabel } from './stage-names';

type T = (key: string) => string;
type Tp = (key: string, params: Record<string, string | number>) => string;

export interface GroundStep { label: string; state: 'done' | 'now' | 'next'; note?: string }

export function groundSteps(study: GroundStudy, input: SoilInput, at: GroundProgress | null, t: T, tp: Tp): GroundStep[] {
  return input.stages.map((stage, k) => {
    const label = stageLabel(study, stage.id, t);
    if (!at || k > at.stage) return { label, state: 'next' as const };
    if (k < at.stage) return { label, state: 'done' as const };
    const note = at.fraction !== null ? `${Math.round(100 * at.fraction)} %` : at.factor !== null ? tp('ground.progress.holds', { factor: at.factor.toFixed(2) }) : undefined;
    return { label, state: 'now' as const, ...(note ? { note } : {}) };
  });
}
