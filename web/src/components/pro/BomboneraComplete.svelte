<script lang="ts">
  import { modelStore, uiStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  import { openedExample } from '../../lib/store/opened-example.svelte';
  import { completeBombonera } from '../../lib/data/pro-examples';
  import { runEngineActionAsync } from '../../lib/store/engine-action';

  const HIGHLIGHT_MS = 4000;
  let building = $state(false);

  const added = () => [...modelStore.elements.values()].filter((e) => {
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
    return !!a && !!b && Math.max(a.y, b.y) > 1e-6;
  }).map((e) => e.id);

  async function complete() {
    building = true;
    try {
      if (!await runEngineActionAsync(async () => { await completeBombonera(); return true; })) return;
      const ids = added();
      uiStore.selectElements(ids);
      uiStore.toast(t('ex.la-bombonera.completed'), 'success');
      setTimeout(() => {
        const sel = uiStore.selectedElements;
        if (sel.size === ids.length && ids.every((id) => sel.has(id))) uiStore.selectElements([]);
      }, HIGHLIGHT_MS);
    } finally {
      building = false;
    }
  }
</script>

{#if openedExample.id === 'la-bombonera'}
  <button class="bbc" type="button" data-testid="bombonera-complete" disabled={building} title={t('ex.la-bombonera.completeHint')} onclick={complete}>
    <span class="bbc-ball" aria-hidden="true">⚽</span>
    <span>{building ? t('ex.la-bombonera.completing') : t('ex.la-bombonera.complete')}</span>
  </button>
{/if}

<style>
  .bbc {
    position: absolute;
    left: 14px;
    bottom: 14px;
    z-index: 40;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 6px 13px;
    border-radius: 18px;
    border: 1px solid var(--st-amber-text);
    background: color-mix(in srgb, var(--st-blue) 85%, transparent);
    color: var(--st-text-on-accent);
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 4px 18px color-mix(in srgb, var(--st-text) 30%, transparent);
    animation: bbc-in 0.3s ease-out;
  }
  .bbc:hover:not(:disabled) { background: var(--st-blue); }
  .bbc:disabled { cursor: progress; opacity: 0.8; }
  .bbc:disabled .bbc-ball { animation: bbc-spin 0.8s linear infinite; }
  .bbc-ball { line-height: 1; }
  @keyframes bbc-in {
    from { opacity: 0; transform: translateY(6px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes bbc-spin { to { transform: rotate(360deg); } }
</style>
