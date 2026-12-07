/**
 * Delete what is selected — the one implementation behind the Delete key and
 * the on-screen delete button.
 *
 * There were two copies (the keyboard layer and App's PRO handler), and a
 * phone has neither: without a keyboard, a selection could be made but never
 * removed. The button needs the same operation, so there is now one.
 *
 * Everything selected goes, every kind at once, as one undo step. The keyboard
 * used to take supports first and stop there, so a mixed selection needed as
 * many presses as it had kinds.
 */
import { modelStore, uiStore, resultsStore } from '../store';
import { resolveDeleteTargets } from '../store/delete-selection';
import { isDefinedLoad } from '../model/loads/floor-definitions';
import { t } from '../i18n';
import { deleteElements, selectedPhysical, type Picked } from '../model/building/edit-physical';

export type SelectionKind = 'elements' | 'nodes' | 'supports' | 'loads' | 'shells';

/** How many of each kind are selected, in a fixed order, zeros left out. */
export function selectionSummary(): Array<{ kind: SelectionKind; n: number }> {
  const counts: Array<{ kind: SelectionKind; n: number }> = [
    { kind: 'elements', n: [...uiStore.selectedElements].filter((id) => modelStore.elements.has(id)).length },
    { kind: 'nodes', n: uiStore.selectedNodes.size },
    // Only what the model still has: a support or load deleted under the selection is not counted.
    { kind: 'supports', n: [...uiStore.selectedSupports].filter((id) => modelStore.supports.has(id)).length },
    { kind: 'loads', n: uiStore.selectedLoads.size === 0 ? 0 : modelStore.loads.filter((l) => uiStore.selectedLoads.has(l.data.id)).length },
    // A plate or stair picked whole may have no shells of its own yet: it counts as one.
    { kind: 'shells', n: Math.max(uiStore.selectedShells.size, [...uiStore.selectedPlates].filter((id) => modelStore.model.groups.has(id)).length) },
  ];
  return counts.filter((c) => c.n > 0);
}

export function hasDeletableSelection(): boolean {
  return selectionSummary().length > 0;
}

/**
 * The physical elements picked whole (PRO): they go as their lists delete them, a plate with its
 * mesh and a stair with its loads, leaving no empty element. One bar of a longer beam is deleted
 * as a bar.
 */
function pickedWhole(): Picked[] {
  if (uiStore.analysisMode !== 'pro') return [];
  const els = uiStore.selectedElements, shells = uiStore.selectedShells, plates = uiStore.selectedPlates;
  return selectedPhysical().filter((g) => {
    if (plates.has(g.id)) return true;
    const bars = g.members.elements ?? [], quads = g.members.quads ?? [];
    return bars.length + quads.length > 0 && bars.every((id) => els.has(id)) && quads.every((q) => shells.has(`q${q}`));
  });
}

/**
 * Delete every selected entity as one undo step. Returns whether anything went.
 *
 * A load a floor-load definition wrote stays, and the user is told why: the definition writes it
 * again, so it is the definition that is removed (`store/defined-loads.ts`).
 */
export function deleteSelection(): boolean {
  if (!hasDeletableSelection()) return false;
  const whole = pickedWhole();
  const taken = new Set(whole.flatMap((g) => g.members.elements ?? []));
  const takenShells = new Set(whole.flatMap((g) => [...(g.members.quads ?? []).map((q) => `q${q}`), ...(g.members.plates ?? []).map((q) => `p${q}`)]));
  const supports = [...uiStore.selectedSupports];
  const defined = new Set(modelStore.loads.filter((l) => uiStore.selectedLoads.has(l.data.id) && isDefinedLoad(l)).map((l) => l.data.id));
  const loads = [...uiStore.selectedLoads].filter((id) => !defined.has(id));
  if (defined.size > 0) uiStore.toast(t('floorLoad.readOnlyLoad'), 'info');
  const targets = resolveDeleteTargets(
    {
      nodes: uiStore.selectedNodes,
      elements: new Set([...uiStore.selectedElements].filter((id) => !taken.has(id))),
      shells: new Set([...uiStore.selectedShells].filter((k) => !takenShells.has(k))),
    },
    (id) => modelStore.elements.has(id),
  );
  const nothingElse = whole.length === 0 && loads.length === 0 && supports.length === 0 && Object.values(targets).every((v) => !Array.isArray(v) || v.length === 0);
  if (defined.size > 0 && nothingElse) return false;
  modelStore.batch(() => {
    /* Loads and supports first: a node going with them would take them anyway. */
    for (const id of loads) modelStore.removeLoad(id);
    for (const id of supports) if (modelStore.supports.has(id)) modelStore.removeSupport(id);
    if (whole.length) deleteElements(whole);
    modelStore.deleteEntities(targets);
  });
  uiStore.clearSelection();
  resultsStore.clear();
  return true;
}
