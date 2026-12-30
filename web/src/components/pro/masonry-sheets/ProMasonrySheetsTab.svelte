<script lang="ts">
  import CodeCombinationsNotice from '../CodeCombinationsNotice.svelte';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, resultsStore } from '../../../lib/store';
  import { masonryCode, readMasonry } from '../../../lib/store/masonry-sheets.svelte';
  import { MASONRY_SHEET_CODES } from '../../../lib/masonry-sheets/types';
  import SheetNotices from '../sheet-notices/SheetNotices.svelte';
  import SheetNoticesChip from '../sheet-notices/SheetNoticesChip.svelte';
  import { masonryNotices } from '../../../lib/masonry-sheets/notices';
  import MasonrySheetsWorkspace from './MasonrySheetsWorkspace.svelte';

  let open = $state(false);
  const reading = $derived.by(() => { void resultsStore.results3D; void modelStore.loadEpoch; return readMasonry(); });
  const designs = $derived(reading.kind === 'read' ? reading.sheet.designs : []);
  const notices = $derived(masonryNotices(reading, t, tp));
  const failing = $derived(designs.filter((d) => d.status === 'fail').length);
</script>

<div class="msp" data-testid="masonry-panel">
  <div class="top"><p>{MASONRY_SHEET_CODES[masonryCode()].name}</p><SheetNoticesChip {notices} /></div>
  <CodeCombinationsNotice />
  <SheetNotices {notices} />
  {#if reading.kind === 'read'}<p data-testid="masonry-count">{t('masonrySheet.walls')}: {designs.length}{#if failing} · <b>{failing} ✗</b>{/if}</p>
  {:else}<p data-testid="masonry-panel-state">{t(`masonrySheet.${reading.kind}`)}</p>{/if}
  <button type="button" onclick={() => (open = true)} disabled={reading.kind === 'none'} data-testid="masonry-open">{t('steelSheet.open')}</button>
</div>
{#if open}{#key modelStore.loadEpoch}<MasonrySheetsWorkspace state={reading} onclose={() => (open = false)} />{/key}{/if}

<style>
  .msp { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 8px 10px; color: var(--st-text); }
  .msp > button { justify-self: start; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  p { margin: 0; font-size: 0.78rem; color: var(--st-text-2); }
  b { color: var(--st-danger); }
  .msp > button { font: inherit; font-size: 0.78rem; padding: 7px 14px; border: 1px solid var(--st-accent-fill); border-radius: 4px; background: var(--st-accent-fill); color: var(--st-text-on-accent); cursor: pointer; }
  .msp > button:disabled { opacity: 0.5; cursor: default; }
</style>
