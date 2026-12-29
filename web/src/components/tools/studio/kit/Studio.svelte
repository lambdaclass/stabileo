<script lang="ts">
  import { onDestroy, type Snippet } from 'svelte';
  import PublicLink from '../../../landing/PublicLink.svelte';
  import { tBatch as t } from '../../batch-i18n';
  import { engineState, startEngine } from './engine.svelte';
  import { publicI18n } from '../../../../lib/i18n/store.svelte';
  import { tk } from './i18n';
  import { loadStrings } from './strings';
  import './studio.css';

  let { id, pending, state: url, editor, verdict, stage, controls, below }: {
    id: string; pending: boolean;
    state: { link: string; canUndo: boolean; undo: () => void; commit: () => void };
    /** The address of the same model in the editor, or null while there is none. */
    editor: string | null;
    verdict: Snippet; stage: Snippet; controls: Snippet; below?: Snippet;
  } = $props();
  let said = $state('');

  $effect(() => { void startEngine(); });
  $effect(() => { void loadStrings(publicI18n.locale); });

  let saying: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(saying));
  async function copy() {
    url.commit();
    try { await navigator.clipboard.writeText(url.link); said = tk('studio.copied'); }
    catch { history.replaceState(history.state, '', url.link); said = tk('studio.copyFailed'); }
    clearTimeout(saying);
    saying = setTimeout(() => (said = ''), 3000);
  }
  function key(e: KeyboardEvent) {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || (e.target as HTMLElement)?.matches?.('input[type="text"], textarea')) return;
    if (url.canUndo) { e.preventDefault(); url.undo(); }
  }
</script>

<svelte:window onkeydown={key} />

<article class="studio" data-testid="studio" data-tool={id} aria-busy={pending} data-public-pending={pending ? '' : undefined}>
  <header>
    <div class="title">
      <p class="crumb"><PublicLink to="/tools">{t('tools.index')}</PublicLink></p>
      <h1>{t(`tools.${id}`)}</h1>
      <p class="lead">{t(`tools.${id}.subtitle`)}</p>
    </div>
    <div class="actions">
      <button type="button" class="act" disabled={!url.canUndo} onclick={() => url.undo()} data-testid="studio-undo">{tk('studio.undo')}</button>
      <button type="button" class="act" onclick={copy} data-testid="studio-copy">{tk('studio.copy')}</button>
      {#if editor}<a class="act go btn" href={editor} data-testid="studio-editor">{tk('studio.open')} ↗</a>{/if}
      <span class="said" role="status">{said}</span>
    </div>
  </header>
  {#if engineState.failed}
    <p class="failed" role="alert">{tk('studio.failed')} <button type="button" class="act" onclick={() => startEngine()}>{tk('studio.retry')}</button></p>
  {/if}
  <div class="board">
    <div class="show">
      <section class="verdict-slot" aria-live="polite" aria-atomic="true">{@render verdict()}</section>
      <section class="stage-slot">{@render stage()}</section>
    </div>
    <section class="controls-slot" aria-label={tk('studio.controls')}>{@render controls()}</section>
  </div>
  {#if below}<div class="below">{@render below()}</div>{/if}
</article>
