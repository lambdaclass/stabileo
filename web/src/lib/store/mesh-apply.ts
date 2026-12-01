/**
 * The plates' own meshing, run in the model behind a closed dialog: the progress card at the
 * viewer's foot while it runs (`mesh-progress.svelte.ts`), the plates selected and a toast after.
 */
import { plateMeshReportMessage } from './plate-mesh-report';
import { uiStore } from './ui.svelte';
import { amendWithPlateMeshesAsync, applyPlateMeshesAsync, type PlateMeshPlan, type PlateMeshReport } from './physical-plates';
import { modelStore } from './model.svelte';
import { remeshNow, type ShapeRemesh } from './plate-shape';
import { endMeshProgress, meshProgress, setMeshProgress } from './mesh-progress.svelte';

export async function meshPlatesInModel(plans: readonly PlateMeshPlan[], ids: readonly number[]): Promise<PlateMeshReport | null> {
  if (meshProgress.now) return null;
  const total = plans.filter((p) => p.mesh).length;
  setMeshProgress('meshing', 0, total, 'plates');
  let r: PlateMeshReport;
  try {
    r = await applyPlateMeshesAsync(plans, (done, n) => setMeshProgress('meshing', done, n, 'plates'));
  } finally {
    endMeshProgress();
  }
  uiStore.selectPlates(ids);
  uiStore.toast(plateMeshReportMessage(r), r.refused.length || r.analysisBlock ? 'error' : 'success');
  return r;
}

/** A shape edit's plate meshed behind the progress card, into the edit's undo step, so the click that made it returns at once. */
export const remeshInBackground: ShapeRemesh = (plan, then) => {
  if (meshProgress.now) {
    modelStore.settlePending('read');
    remeshNow(plan, then);
    return;
  }
  setMeshProgress('meshing', 0, 1, 'plates');
  void amendWithPlateMeshesAsync([plan], (done, n) => setMeshProgress('meshing', done, n, 'plates'))
    .then((r) => {
      if (r && !r.refused.some((x) => x.reason === 'interrupted')) modelStore.amendLastStep(then);
      if (r && (r.refused.length || r.analysisBlock)) uiStore.toast(plateMeshReportMessage(r), 'error');
    })
    .catch((err: unknown) => {
      console.error(err);
      uiStore.toast(plateMeshReportMessage({ plates: 0, cells: 0, refused: [{ id: plan.id, reason: 'cannotMesh' }], droppedLocalLoads: 0, keptNodes: 0 }), 'error');
    })
    .finally(endMeshProgress);
};
