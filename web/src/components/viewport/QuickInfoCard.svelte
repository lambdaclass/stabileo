<script lang="ts">
  /**
   * The quick card: with it on, clicking one node or one member shows what it is and what it
   * carries, in the units chosen, without opening an editor. A node: its coordinates, support,
   * displacement and reaction. A member: its ends, length, section, material and its largest
   * end forces in the result set on screen.
   */
  import { forceSymbol } from '../../lib/i18n/force-symbols';
  import { modelStore, resultsStore, uiStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  import { viewState } from '../../lib/store/view-state.svelte';
  import { fmtQ, fmtCoord, unitQ, toQ } from '../../lib/store/display-units.svelte';
  import { certificateStore } from '../../lib/store/certificate.svelte';
  import { boundBeside } from '../../lib/utils/certificate-format';
  import { forceReactionBound } from '../../lib/engine/certificate-read';
  import { axesStore } from '../../lib/axes/axes.svelte';
  import { resultComponents } from '../../lib/axes/result-components';
  import { nodeShown3D } from '../../lib/axes/node-coords';
  import { supportTypeShown } from '../../lib/axes/user-names';
  import type { ReactionBound3D } from '../../lib/engine/wasm-solver';

  const node = $derived(viewState.quickInfo && uiStore.selectedNodes.size === 1 && uiStore.selectedElements.size === 0 ? modelStore.nodes.get([...uiStore.selectedNodes][0]!) : undefined);
  const elem = $derived(viewState.quickInfo && uiStore.selectedElements.size === 1 && uiStore.selectMode !== 'shells' ? modelStore.elements.get([...uiStore.selectedElements][0]!) : undefined);
  const r = $derived(resultsStore.results3D);
  const components = $derived(resultComponents(axesStore.frame, r));
  const disp = $derived(node && r ? r.displacements.find((d) => d.nodeId === node.id) : undefined);
  const reac = $derived(node && r ? r.reactions.find((d) => d.nodeId === node.id) : undefined);
  /** The certified bound on the reaction forces shown (the largest of the three), when there is one. */
  const reacBound = $derived(node && reac ? forceReactionBound(certificateStore.reactionBound<ReactionBound3D>(true, node.id)) : null);
  const support = $derived(node ? [...modelStore.supports.values()].find((s) => s.nodeId === node.id) : undefined);
  const ef = $derived(elem && r ? r.elementForces.find((f) => f.elementId === elem.id) : undefined);
  const length = $derived.by(() => {
    if (!elem) return 0;
    const a = modelStore.nodes.get(elem.nodeI), b = modelStore.nodes.get(elem.nodeJ);
    return a && b ? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) : 0;
  });
  const peak = (a: number, b: number) => (Math.abs(a) >= Math.abs(b) ? a : b);
</script>

{#if node || elem}
  <div class="qi" data-testid="quick-info">
    {#if node}
      <div class="qi-title">{t('quick.node')} {node.id}</div>
      <div>x, y, z = {nodeShown3D(node).map((c) => fmtCoord(c)).join('; ')} {unitQ('length')}</div>
      {#if support}<div>{t('quick.support')}: {supportTypeShown(support.type, uiStore.is3DWorkspace)}</div>{/if}
      {#if disp}<div>u = {components.vec(disp.ux, disp.uy, disp.uz).map((c) => fmtQ(c, 'displacement')).join('; ')} {unitQ('displacement')}</div>{/if}
      {#if reac}
        {@const shown = components.vec(reac.fx, reac.fy, reac.fz).map((c) => fmtQ(c, 'force'))}
        <div>R = {shown.join('; ')}{boundBeside(shown[2]!, reacBound === null ? null : toQ(reacBound, 'force'))} {unitQ('force')}</div>
      {/if}
    {:else if elem}
      <div class="qi-title">{t('quick.member')} {elem.id} · {elem.type}</div>
      <div>{elem.nodeI} → {elem.nodeJ} · L = {fmtCoord(length)} {unitQ('length')}</div>
      <div>{modelStore.sections.get(elem.sectionId)?.name ?? elem.sectionId} · {modelStore.materials.get(elem.materialId)?.name ?? elem.materialId}</div>
      {#if ef}
        <div>{forceSymbol('N')} = {fmtQ(peak(ef.nStart, ef.nEnd), 'force')} · {forceSymbol('Vy')} = {fmtQ(peak(ef.vyStart, ef.vyEnd), 'force')} · {forceSymbol('Vz')} = {fmtQ(peak(ef.vzStart, ef.vzEnd), 'force')} {unitQ('force')}</div>
        <div>My = {fmtQ(peak(ef.myStart, ef.myEnd), 'moment')} · Mz = {fmtQ(peak(ef.mzStart, ef.mzEnd), 'moment')} · {forceSymbol('T')} = {fmtQ(peak(ef.mxStart, ef.mxEnd), 'moment')} {unitQ('moment')}</div>
        <div class="qi-hint">{t('quick.endsHint')}</div>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .qi { position: absolute; left: 12px; top: 12px; z-index: 20; max-width: 300px; padding: 8px 10px; border-radius: 6px;
    background: color-mix(in srgb, var(--st-surface) 92%, transparent); border: 1px solid color-mix(in srgb, var(--st-text) 14%, transparent); color: var(--st-text); font-size: 11px; line-height: 1.45; pointer-events: none; }
  .qi-title { font-weight: 600; margin-bottom: 2px; }
  .qi-hint { opacity: 0.6; font-size: 10px; }
</style>
