<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { likeOthers } from '../../../lib/rc-sheets/unify';
  import { editedKeys, setAdoptedOn, type SheetRows } from '../../../lib/store/rc-sheets.svelte';
  import { currentSheetRows } from '../../../lib/store/rc-sheets-view.svelte';

  let { rows, of }: { rows: SheetRows; of: string } = $props();
  const like = $derived(likeOthers(rows, of, editedKeys()));
  const names = $derived(like?.others.map((it) => it.name).join(', ') ?? '');
</script>

{#if like?.others.length}
  <button type="button" class="give" title={tp('rcSheets.unify.giveTitle', { names })} disabled={!currentSheetRows(rows)}
    onclick={() => setAdoptedOn([of, ...like.others.map((it) => it.key)], like.own)} data-testid="rc-give-like">{tp('rcSheets.unify.give', { n: like.others.length })}</button>
{/if}

<style>
  .give { float: right; margin: 2px 0 4px 8px; font-size: 0.72rem; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
  .give:disabled { opacity: 0.5; cursor: default; }
  .give:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
