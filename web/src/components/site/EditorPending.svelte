<script lang="ts">
  import { publicI18n, tPublic as t, tpPublic as tp } from '../../lib/i18n/store.svelte';
  import BrandMark from '../landing/BrandMark.svelte';
  import { untrack } from 'svelte';
  import { arrivedPaths, editorProgress, parseEditorFiles, type EditorFiles } from '../../lib/editor-progress';

  let { failed = false }: { failed?: boolean } = $props();

  const SLOW_MS = 8000;
  let files = $state<EditorFiles | null>(null);
  let share = $state(0);
  let slow = $state(false);

  $effect(() => {
    if (failed) return;
    return untrack(() => {
      let live = true;
      let list: EditorFiles | null = null;
      const arrived = new Set<string>(arrivedPaths(performance.getEntriesByType('resource')));
      const tally = () => { if (live && list) share = editorProgress(list, arrived); };
      const take = (found: EditorFiles | null) => { if (!live || !found) return; list = found; files = found; tally(); };
      const inline = document.getElementById('editor-chunks');
      if (inline) take(parseEditorFiles(inline.textContent));
      else void fetch(`${import.meta.env.BASE_URL}editor-chunks.json`).then((r) => (r.ok ? r.text() : null)).then((text) => take(parseEditorFiles(text))).catch(() => {});
      const observer = typeof PerformanceObserver === 'undefined' ? null : new PerformanceObserver((entries) => {
        for (const path of arrivedPaths(entries.getEntries() as PerformanceResourceTiming[])) arrived.add(path);
        tally();
      });
      observer?.observe({ type: 'resource', buffered: true });
      const slowly = setTimeout(() => { if (live) slow = true; }, SLOW_MS);
      return () => { live = false; observer?.disconnect(); clearTimeout(slowly); };
    });
  });

  const percent = $derived(Math.round(share * 100));
  const downloaded = $derived(!!files && share >= 1);
</script>

<main data-editor-loading lang={publicI18n.locale}>
  <div class="mark" class:pulse={!failed} aria-hidden="true"><BrandMark /></div>
  {#if failed}
    <p role="alert">{t('landing.loadFailed')}</p>
    <button type="button" onclick={() => location.reload()}>{t('landing.reload')}</button>
  {:else}
    <p role="status">{t('landing.openingEditor')}</p>
    {#if files}<p class="detail" data-testid="editor-loading-detail">{downloaded ? t('landing.editorStarting') : tp('landing.editorDownloading', { percent })}</p>{/if}
    <div class="bar" class:indeterminate={!files || downloaded} role="progressbar" aria-label={t('landing.openingEditor')}
      aria-valuemin="0" aria-valuemax="100" aria-valuenow={files && !downloaded ? percent : undefined} data-testid="editor-loading-bar">
      <span style:width={files && !downloaded ? `${percent}%` : undefined}></span>
    </div>
    {#if slow}<p class="slow" data-testid="editor-loading-slow">{t('landing.editorSlow')}</p>{/if}
  {/if}
</main>

<style>
  main {
    position: fixed;
    inset: 0;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 0.75rem;
    padding: 1rem;
    text-align: center;
    background: var(--st-bg);
    color: var(--st-text);
  }

  .mark {
    width: 3rem;
    color: var(--st-text-3);
  }

  .mark :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }

  .pulse {
    animation: pulse 1.5s ease-in-out infinite alternate;
  }

  p { margin: 0; }

  .bar {
    position: relative;
    width: min(16rem, 70vw);
    height: 4px;
    overflow: hidden;
    border-radius: 2px;
    background: var(--st-hair);
  }

  .bar span {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--st-accent);
    transition: width 0.25s ease-out;
  }

  .bar.indeterminate span {
    width: 35%;
    animation: sweep 1.2s ease-in-out infinite;
  }

  .detail {
    font-size: 0.875rem;
    font-variant-numeric: tabular-nums;
    color: var(--st-text-2);
  }

  .slow {
    max-width: 22rem;
    font-size: 0.875rem;
    color: var(--st-text-2);
  }

  @keyframes pulse {
    from { opacity: 0.6; }
    to { opacity: 1; }
  }

  @keyframes sweep {
    from { transform: translateX(-100%); }
    to { transform: translateX(290%); }
  }

  @media (prefers-reduced-motion: reduce) {
    .pulse { animation: none; }
    .bar.indeterminate span { animation: none; width: 100%; opacity: 0.4; }
  }
</style>
