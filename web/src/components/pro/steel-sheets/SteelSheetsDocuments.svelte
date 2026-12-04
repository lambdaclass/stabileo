<script lang="ts">
  /** What the steel sheets carry besides the checks, folded: what the code's checks assume, the documents and the steel's inventory. */
  import { untrack } from 'svelte';
  import { t } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { CIRSOC301_JS_ASSUMPTIONS } from '../../../lib/engine/design/adapters/cirsoc301-capabilities';
  import { EC3 } from '../../../lib/engine/design/other-codes/steel-codes';
  import MemoriaButton from '../design/MemoriaButton.svelte';
  import SheetsPanel from '../design/SheetsPanel.svelte';
  import ExchangePanel from '../design/ExchangePanel.svelte';
  import SteelPanel from '../steel/SteelPanel.svelte';

  /** Open the inventory at first: before the first check it is what the place has to show. It then stays as the user leaves it. */
  let { inventoryOpen = false }: { inventoryOpen?: boolean } = $props();
  let showInventory = $state(untrack(() => inventoryOpen));
  const AISC_ASSUMPTIONS = ['steelSheet.aisc.basis', 'steelSheet.aisc.loadHeight', 'steelSheet.aisc.slenderness', 'steelSheet.aisc.lv'];
  const code = $derived(steelSheets.code);
</script>

<details class="ssd" data-testid="steel-sheet-assumptions">
  <summary>{t('steelSheet.assumes')}</summary>
  {#if code === 'cirsoc301-2018'}
    <ul>{#each CIRSOC301_JS_ASSUMPTIONS as key (key)}<li>{t(key)}</li>{/each}</ul>
  {:else if code === 'aisc360-22'}
    <ul>{#each AISC_ASSUMPTIONS as key (key)}<li>{t(key)}</li>{/each}</ul>
  {:else}
    <p>{t(EC3.coverageKey)}</p>
  {/if}
</details>
<details class="ssd" data-testid="steel-sheet-documents">
  <summary>{t('steelSheet.documents')}</summary>
  <MemoriaButton />
  <SheetsPanel auditNotice={false} resolve={() => null} projectName={modelStore.model.detailing?.titleBlock?.project || t('detailing.doc.project')} />
  <ExchangePanel projectName={modelStore.model.detailing?.titleBlock?.project || modelStore.model.name} />
</details>
<details class="ssd" bind:open={showInventory} data-testid="steel-limits">
  <summary>{t('steelSheet.inventory')}</summary>
  <SteelPanel />
</details>

<style>
  .ssd { border-top: 1px solid var(--st-hair); padding-top: 6px; font-size: 0.74rem; color: var(--st-text-2); }
  .ssd summary { cursor: pointer; }
  .ssd ul { margin: 4px 0 0; padding-left: 18px; }
  .ssd p { margin: 4px 0 0; }
</style>
