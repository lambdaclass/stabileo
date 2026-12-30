<script lang="ts">
  import CodeCombinationsNotice from '../CodeCombinationsNotice.svelte';
  import { t } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { otherSheets } from '../../../lib/store/other-sheets.svelte';
  import { OTHER_TABS, otherTabLabel } from '../../../lib/other-sheets/tabs';
  import SheetNotices from '../sheet-notices/SheetNotices.svelte';
  import SheetNoticesChip from '../sheet-notices/SheetNoticesChip.svelte';
  import { testingNotice } from '../../../lib/rc-sheets/sheet-notices';
  import OtherSheetsWorkspace from './OtherSheetsWorkspace.svelte';

  const notices = $derived([testingNotice(t)]);
  $effect(() => () => otherSheets.close());
</script>

<div class="osp" data-testid="other-sheets-panel">
  <CodeCombinationsNotice />
  <div class="closed"><SheetNoticesChip {notices} /></div>
  <SheetNotices {notices} />
  <ul>
    {#each OTHER_TABS as k (k)}
      <li><button type="button" onclick={() => otherSheets.show(k)} data-testid="other-open-{k}">{t(otherTabLabel(k))}</button></li>
    {/each}
  </ul>
</div>

{#if otherSheets.open}
  {#key modelStore.loadEpoch}<OtherSheetsWorkspace />{/key}
{/if}

<style>
  .osp { display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; color: var(--st-text); }
  .closed { display: flex; justify-content: flex-end; }
  .closed:empty { display: none; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
  button { width: 100%; text-align: left; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 5px 8px; font: inherit; font-size: 0.76rem; cursor: pointer; }
  button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
