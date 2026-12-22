<script lang="ts">
  import { onMount } from 'svelte';
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import type { ExamplePreview as PreviewData } from '../../lib/examples/preview-geometry';
  import ExamplePreview from '../library/ExamplePreview.svelte';
  import Eyebrow from './Eyebrow.svelte';
  import { LANDING_COLLECTIONS, LANDING_LIBRARY } from './landing-library';

  let previews = $state<Record<string, PreviewData> | null>(null);
  let root = $state<HTMLElement>();

  onMount(() => {
    const load = () => import('../../lib/examples/landing-previews.generated.json').then((m) => { previews = m.default as Record<string, PreviewData>; });
    if (!root || !('IntersectionObserver' in window)) { void load(); return; }
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      seen.disconnect();
      void load();
    }, { rootMargin: '600px' });
    seen.observe(root);
    return () => seen.disconnect();
  });
</script>

<section class="sec sec--ink library" data-section="library" id="library" aria-labelledby="library-title" bind:this={root}>
  <div class="wrap">
    <div class="lib-head">
      <div>
        <Eyebrow n="" label={t('landing.libEb')} />
        <h2 id="library-title" class="display">{t('landing.libH')}</h2>
      </div>
      <p class="lead">{t('landing.libP')}</p>
    </div>

    <ul class="lib-cols" aria-label={t('landing.libColsAria')}>
      {#each LANDING_COLLECTIONS as c (c)}<li>{t(c)}</li>{/each}
    </ul>

    <ul class="lib-grid">
      {#each LANDING_LIBRARY as ex (ex.id)}
        <li class="lib-card" data-example={ex.id}>
          <a class="lib-open" href={`/app/pro?example=${ex.id}`}>
            <span class="lib-thumb">
              {#if previews?.[ex.id]}<ExamplePreview id={ex.id} preview={previews[ex.id]} />{/if}
            </span>
            <span class="lib-text">
              <span class="lib-col">{t(ex.col)}</span>
              <span class="lib-name">{t(ex.name)}</span>
              <span class="lib-purpose">{t(ex.purpose)}</span>
            </span>
            <span class="lib-cta">{t('landing.showGalOpen')} <span aria-hidden="true">→</span></span>
          </a>
        </li>
      {/each}
    </ul>

    <div class="lib-foot">
      <p class="lib-note">{t('landing.libNote')}</p>
      <a class="btn btn-primary" href="/app/pro">{t('landing.libAll')} →</a>
    </div>
  </div>
</section>

<style>
  .lib-head {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 1.25rem 3.5rem;
    align-items: end;
  }
  .lib-head h2 {
    margin: 0;
    font-size: clamp(2.1rem, 4.4vw, 3.6rem);
    line-height: 1.03;
    letter-spacing: -0.025em;
  }
  .lib-head .lead { margin: 0; color: var(--fg-2); }
  .lib-cols {
    list-style: none;
    padding: 0;
    margin: clamp(1.5rem, 3vw, 2.25rem) 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  .lib-cols li {
    padding: 0.3rem 0.75rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    font-family: var(--lp-mono);
    font-size: 0.72rem;
    letter-spacing: 0.02em;
    color: var(--fg-2);
  }
  .lib-grid {
    list-style: none;
    padding: 0;
    margin: 1.5rem 0 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.9rem;
  }
  .lib-open {
    display: flex;
    flex-direction: column;
    height: 100%;
    border: 1px solid var(--card-hair);
    border-radius: 12px;
    overflow: hidden;
    background: var(--card);
    color: var(--fg);
    text-decoration: none;
    transition: transform 0.3s cubic-bezier(0.2, 0.7, 0.2, 1), border-color 0.3s ease;
  }
  .lib-open:hover,
  .lib-open:focus-visible {
    transform: translateY(-3px);
    border-color: color-mix(in srgb, var(--lp-accent) 55%, transparent);
  }
  .lib-open:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: 3px; }
  .lib-thumb { display: block; aspect-ratio: 16 / 10; border-bottom: 1px solid var(--card-hair); background: var(--bg); }
  .lib-text { display: flex; flex-direction: column; gap: 0.3rem; padding: 0.85rem 0.95rem 0.4rem; flex: 1; }
  .lib-col { font-family: var(--lp-mono); font-size: 0.68rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--accent-text); }
  .lib-name { font-weight: 600; font-size: 0.98rem; line-height: 1.3; }
  .lib-purpose { font-size: 0.82rem; line-height: 1.4; color: var(--fg-2); }
  .lib-cta { padding: 0.5rem 0.95rem 0.85rem; font-family: var(--lp-mono); font-size: 0.72rem; color: var(--fg-2); }
  .lib-open:hover .lib-cta, .lib-open:focus-visible .lib-cta { color: var(--accent-text); }
  .lib-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem 2rem;
    margin-top: clamp(1.25rem, 2.5vw, 2rem);
  }
  .lib-note { margin: 0; max-width: 62ch; font-size: 0.88rem; color: var(--fg-2); }
  @media (max-width: 1100px) {
    .lib-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .lib-head { grid-template-columns: 1fr; }
  }
  @media (max-width: 760px) { .lib-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 480px) { .lib-grid { grid-template-columns: 1fr; } }
  @media (prefers-reduced-motion: reduce) {
    .lib-open { transition: none; }
    .lib-open:hover, .lib-open:focus-visible { transform: none; }
  }
</style>
