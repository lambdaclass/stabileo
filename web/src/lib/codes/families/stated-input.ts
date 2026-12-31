import type { LoadPlanInput } from '../../engine/loads/load-plan';
import type { CombinationCode } from './load-codes';

/** The settings a project saved for its basis code, as a plan carries them: only for a code whose combinations read them on their own. */
export function statedInput(code: CombinationCode, settings: unknown): LoadPlanInput | undefined {
  const saved = code.today && (settings as { codeInput?: Record<string, unknown> } | undefined)?.codeInput;
  return saved ? ({ codeInputs: { [code.adapterId]: saved } } as unknown as LoadPlanInput) : undefined;
}
