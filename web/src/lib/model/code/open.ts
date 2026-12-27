import { modelStore } from '../../store/model.svelte';
import { mergeCode } from './apply';
import { codeToModel } from './format';

/** Replaces the open model with one kept as model code, as one undo step. `name` is what an error calls it. */
export function openModelCode(name: string, code: string): void {
  const parsed = codeToModel(code);
  if (!parsed.snapshot) throw new Error(`${name}: ${parsed.errors.map((e) => `line ${e.line}: ${e.message}`).join('; ')}`);
  modelStore.batch(() => {
    modelStore.clear();
    modelStore.restore(mergeCode(modelStore.snapshot(), parsed.snapshot!).snapshot);
    modelStore.refreshCanonicalSections();
  });
}
