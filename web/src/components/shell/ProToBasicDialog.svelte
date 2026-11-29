<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { modelStore } from '../../lib/store';
  import { proOnlyContent } from '../../lib/store/workspace-switch';
  import { shellsAsMembers } from '../../lib/model/shells-as-members';
  import ShellDialog from './ShellDialog.svelte';

  type Props = { target: 'space' | 'plane'; onView: () => void; onCopy: () => void; onStay: () => void };
  let { target, onView, onCopy, onStay }: Props = $props();

  const pro = proOnlyContent();
  const conv = shellsAsMembers(modelStore.snapshot(), { on: false, caseId: null });
  const thermal = modelStore.loads.filter((l) => l.type === 'thermalQuad3d').length;
  const simplified = [
    conv.slabShells && tp('downgrade.slabsAsGrillage', { n: conv.slabShells }),
    conv.wallShells && tp('downgrade.wallsAsColumns', { n: conv.wallShells }),
    conv.shellLoads && tp('downgrade.shellLoadsAsMember', { n: conv.shellLoads }),
  ].filter((x): x is string => !!x);
  const drops = [
    thermal && tp('downgrade.shellThermal', { n: thermal }),
    pro.constraints && tp('downgrade.constraints', { n: pro.constraints }),
    pro.connectors && tp('downgrade.connectors', { n: pro.connectors }),
    pro.selfWeightRule && t('downgrade.selfWeight'),
  ].filter((x): x is string => !!x);
  const keeps = tp('downgrade.keepsLine', {
    nodes: modelStore.nodes.size,
    members: modelStore.elements.size,
    supports: modelStore.supports.size,
    loads: modelStore.loads.length - pro.shellLoads,
  });
</script>

<ShellDialog title={target === 'space' ? t('downgrade.titleSpace') : t('downgrade.titlePlane')} closeLabel={t('downgrade.stay')} testid="pro-to-basic" onClose={onStay}>
  <p class="dg-intro">{t('downgrade.intro')}</p>

  <p class="dg-head ok">{t('downgrade.keeps')}</p>
  <p class="dg-line">{keeps}</p>

  {#if simplified.length}
    <p class="dg-head simp">{t('downgrade.simplifiedHead')}</p>
    <ul class="dg-list" data-testid="pro-to-basic-simplified">
      {#each simplified as d (d)}<li>{d}</li>{/each}
    </ul>
  {/if}

  {#if drops.length}
    <p class="dg-head warn">{t('downgrade.drops')}</p>
    <ul class="dg-list" data-testid="pro-to-basic-drops">
      {#each drops as d (d)}<li>{d}</li>{/each}
    </ul>
  {/if}

  <p class="dg-note">{t('downgrade.rest')}</p>

  <div class="sd-actions">
    <button class="sd-btn" onclick={onStay} data-testid="pro-to-basic-stay">{t('downgrade.stay')}</button>
    <button class="sd-btn" onclick={onCopy} data-testid="pro-to-basic-copy">{t('downgrade.copy')}</button>
    <button class="sd-btn sd-go" onclick={onView} data-testid="pro-to-basic-view">
      {target === 'space' ? t('downgrade.viewSpace') : t('downgrade.viewPlane')}
    </button>
  </div>
</ShellDialog>

<style>
  .dg-intro { margin: 0 0 6px; font-size: 0.82rem; line-height: 1.45; color: var(--st-text-2); }
  .dg-head { margin: 6px 0 0; font-family: var(--st-mono); font-size: 0.64rem; letter-spacing: 0.12em; text-transform: uppercase; }
  .dg-head.ok { color: var(--st-ok, #3fb68b); }
  .dg-head.warn { color: var(--st-warn); }
  .dg-head.simp { color: var(--st-accent); }
  .dg-line { margin: 0; font-size: 0.8rem; color: var(--st-text); }
  .dg-list { margin: 0; padding-left: 1.1rem; font-size: 0.8rem; color: var(--st-text); display: flex; flex-direction: column; gap: 2px; }
  .dg-note { margin: 6px 0 0; font-size: 0.74rem; color: var(--st-text-3); }
</style>
