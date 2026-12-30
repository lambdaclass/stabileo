<script lang="ts">
  import CodeCombinationsNotice from './CodeCombinationsNotice.svelte';
  import InfoTip from '../InfoTip.svelte';
  import { t, tp } from '../../lib/i18n';
  import { foundationResults, openFootingSheet } from '../../lib/store/foundation-results.svelte';

  const c = $derived(foundationResults.counts);
</script>

{#if foundationResults.shown}
  <section class="fr" data-testid="foundation-results">
    <h4>{t('fdn.title')}<InfoTip text={t('fdn.results.hint')} testid="foundation-results-hint" /></h4>
    <CodeCombinationsNotice />
    <div class="fr-row">
      <p data-testid="foundation-results-state">
        {#if !c.designed}{t('fdn.results.pending')}
        {:else}<span class="ok">{tp('fdn.results.ok', { ok: c.ok, n: c.designed })}</span>{#if c.fail}<span class="bad"> · {tp('fdn.results.fail', { n: c.fail })}</span>{/if}{#if c.none}<span class="warn"> · {tp('fdn.results.none', { n: c.none })}</span>{/if}{/if}
      </p>
      <button type="button" onclick={() => openFootingSheet()} data-testid="foundation-results-open">{t('fdn.rebar.open')}</button>
    </div>
  </section>
{/if}

<style>
  .fr { margin: 8px 10px 0; padding: 10px 12px; border: 1px solid var(--st-hair); border-radius: 6px; background: var(--st-surface-2); }
  h4 { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; font-size: 0.78rem; font-weight: 500; color: var(--st-text); }
  .fr-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  p { margin: 0; font-size: 0.74rem; color: var(--st-text-2); }
  .ok { color: var(--st-ok); }
  .bad { color: var(--st-danger); }
  .warn { color: var(--st-warn); }
  button { font-size: 0.74rem; padding: 4px 10px; border-radius: 4px; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text); cursor: pointer; }
  button:hover { background: var(--st-surface-3); }
  @media (pointer: coarse) { button { min-height: 44px; } }
</style>
