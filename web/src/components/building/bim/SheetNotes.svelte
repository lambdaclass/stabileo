<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { architecture } from '../../../lib/store/architecture';
  import { currentBuilding } from '../../../lib/building/project';
  import { addNote, editNote, lostNotes, removeNote } from '../../../lib/building/revisions/notes';

  let { pointing = $bindable(), noting = $bindable() }: { pointing: boolean; noting: { drawing: string; x: number; y: number } | null } = $props();
  let text = $state('');
  const notes = $derived(architecture().notes ?? []);
  const lost = $derived(new Set(lostNotes(currentBuilding()).map((n) => n.id)));
  function add(e: SubmitEvent): void { e.preventDefault(); if (noting && addNote(noting.drawing, noting, text)) { noting = null; text = ''; } }
</script>

<section data-testid="sheet-notes">
  <p class="lb">{t('bim.rev.note.title')}</p>
  {#each notes as n (n.id)}<div class="row"><input value={n.text} onchange={(e) => editNote(n.id, e.currentTarget.value)} aria-label={t('bim.rev.note.text')} /><button onclick={() => removeNote(n.id)} aria-label={t('bim.delete')}>×</button></div>{#if lost.has(n.id)}<p class="warn">{t('bim.rev.note.lost')}</p>{/if}{/each}
  {#if noting}<form onsubmit={add}><!-- svelte-ignore a11y_autofocus --><input bind:value={text} placeholder={t('bim.rev.note.text')} autofocus maxlength="160" data-testid="note-text" /><div class="two"><button class="main" disabled={!text.trim()} data-testid="note-save">{t('bim.rev.note.add')}</button><button type="button" onclick={() => (noting = null)}>{t('bim.picture.cancel')}</button></div></form>
  {:else if pointing}<p class="sub">{t('bim.rev.note.tap')}</p><button onclick={() => (pointing = false)}>{t('bim.picture.cancel')}</button>
  {:else}<button onclick={() => (pointing = true)} data-testid="note-add">{t('bim.rev.note.add')}</button>{/if}
</section>

<style>
  .row { display: flex; gap: 6px; } .row input { flex: 1; } form { display: flex; flex-direction: column; gap: 8px; }
</style>
