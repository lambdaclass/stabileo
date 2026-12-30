<script lang="ts">
  import CodeCombinationsNotice from '../CodeCombinationsNotice.svelte';
  import { t } from '../../../lib/i18n';
  import { uiStore, resultsStore } from '../../../lib/store';
  import { fullScreenWorkspace } from '../../../lib/store/fullscreen-workspace.svelte';
  import { downloadOtherWorkbook, otherSheets } from '../../../lib/store/other-sheets.svelte';
  import { OTHER_TABS, otherTabLabel } from '../../../lib/other-sheets/tabs';
  import { solveAsking } from '../../../lib/actions/solve';
  import SheetNotices from '../sheet-notices/SheetNotices.svelte';
  import SheetNoticesChip from '../sheet-notices/SheetNoticesChip.svelte';
  import { testingNotice } from '../../../lib/rc-sheets/sheet-notices';
  import TimberEditor from '../desk/materials/TimberEditor.svelte';
  import MaterialResults from '../desk/materials/MaterialResults.svelte';
  import SpecialFloorsEditor from '../desk/special/SpecialFloorsEditor.svelte';
  import PostTensionEditor from '../desk/pt/PostTensionEditor.svelte';
  import ElementsEditor from '../desk/elements/ElementsEditor.svelte';
  import FireEditor from '../desk/fire/FireEditor.svelte';
  import SeismicEditor from '../desk/seismic/SeismicEditor.svelte';

  const solved = $derived(!!resultsStore.results3D);
  const tab = $derived(otherSheets.tab);
  const notices = $derived([testingNotice(t)]);
  let note = $state('');
  let busy = $state(false);

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }
  $effect(() => fullScreenWorkspace.enter(() => otherSheets.close()));
  async function exportAll() { note = (await downloadOtherWorkbook()) ? '' : t('mat.none'); }
  async function solve() {
    busy = true;
    try { const r = await solveAsking(); note = r.ok ? '' : (r.error ?? ''); } finally { busy = false; }
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) otherSheets.close(); }} />

<div class="osw st-pro-surface" class:st-panel-scrollbars={uiStore.panelScrollbars && !uiStore.isMobile} use:portal role="dialog" aria-modal="true" aria-label={t('otherSheet.cmd')} data-testid="other-sheets-workspace">
  <header class="osw-head">
    <strong>{t('otherSheet.cmd')}</strong>
    <div class="osw-tabs" role="tablist">
      {#each OTHER_TABS as k (k)}
        <button type="button" role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => { otherSheets.tab = k; note = ''; }} data-testid="other-tab-{k}">{t(otherTabLabel(k))}</button>
      {/each}
    </div>
    <SheetNoticesChip {notices} />
    <button type="button" class="osw-btn" onclick={exportAll} disabled={!solved} data-testid="other-export">{t('steelSheet.exportXlsx')}</button>
    <button type="button" class="osw-btn" onclick={() => otherSheets.close()} aria-label={t('steelSheet.close')} data-testid="other-sheets-close">✕</button>
  </header>
  <div class="osw-body">
    <CodeCombinationsNotice />
    <SheetNotices {notices} />
    {#if !solved}
      <p class="osw-note" data-testid="other-need-solve">{t('steelSheet.needSolve')}</p>
      <button type="button" class="osw-btn primary" onclick={solve} disabled={busy} data-testid="other-solve">{t('pro.solve')}</button>
    {/if}
    {#if note}<p class="osw-note" role="status">{note}</p>{/if}
    <div class="osw-page" data-testid="other-page-{tab}">
      {#if tab === 'timber'}<TimberEditor /><MaterialResults families={['timber']} sheet />
      {:else if tab === 'aluminium'}<MaterialResults families={['aluminium']} sheet />
      {:else if tab === 'floors'}<SpecialFloorsEditor only={['waffle', 'hollowCore']} />
      {:else if tab === 'pt'}<PostTensionEditor />
      {:else if tab === 'elements'}<ElementsEditor />
      {:else if tab === 'fire'}<FireEditor />
      {:else}<SeismicEditor sheets />{/if}
    </div>
  </div>
</div>

<style>
  .osw { position: fixed; inset: 0; z-index: 1000; background: var(--st-surface); color: var(--st-text); display: flex; flex-direction: column; }
  .osw-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 8px 12px; border-bottom: 1px solid var(--st-hair); }
  .osw-tabs { display: flex; gap: 2px; margin-left: auto; overflow-x: auto; }
  .osw-tabs button { font: inherit; font-size: 0.76rem; padding: 5px 10px; background: none; border: 0; border-bottom: 2px solid transparent; color: var(--st-text-2); cursor: pointer; white-space: nowrap; }
  .osw-tabs button.on { color: var(--st-text); border-bottom-color: var(--st-interactive); }
  .osw-btn { align-self: flex-start; font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 4px 10px; cursor: pointer; white-space: nowrap; }
  .osw-btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .osw-btn:disabled { opacity: 0.5; cursor: default; }
  .osw-btn:focus-visible, .osw-tabs button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .osw-body { flex: 1; min-height: 0; overflow: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
  .osw-page { display: flex; flex-direction: column; gap: 10px; max-width: 1100px; }
  .osw-note { margin: 0; font-size: 0.76rem; color: var(--st-text-2); }
  @media (max-width: 720px) { .osw-tabs { margin-left: 0; width: 100%; } }
</style>
