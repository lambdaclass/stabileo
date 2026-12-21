import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { insertFragment } from '../../model/edit/transformed-copy';
import { t } from '../../i18n';
import { RECIPES } from './recipes';
import { platesForPlacedShells } from '../../store/plates-from-shells';

export function stageRecipe(id: string, contents: boolean): () => void {
  const build = RECIPES[id];
  const pieces = build?.({ contents, names: { contents: t('surface.contentsCase'), columnSection: t('surface.columnSection'), dead: t('selfWeight.caseName') } });
  if (!pieces) throw new Error(`recipe ${id} did not build`);
  return () => {
    modelStore.clear();
    if (!pieces.some((p) => p.fragment.loadCases.some((c) => c.type === 'D'))) modelStore.addLoadCase(t('selfWeight.caseName'), 'D');
    const quads: number[] = [], plates: number[] = [];
    for (const p of pieces) {
      const r = insertFragment(p.fragment, p.at, { withSupports: true, withLoads: true });
      quads.push(...r.quads); plates.push(...r.plates);
    }
    for (const c of pieces.filter((p) => p.combineEach).flatMap((p) => p.fragment.loadCases)) {
      const placed = modelStore.model.loadCases.find((m) => m.name === c.name);
      if (placed) modelStore.addCombination(placed.name, [{ caseId: placed.id, factor: 1 }]);
    }
    modelStore.refreshCanonicalSections();
    platesForPlacedShells(quads, plates);
    uiStore.useNative3DPresentation();
  };
}
