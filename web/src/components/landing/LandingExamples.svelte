<script lang="ts">
  import { onMount } from 'svelte';
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import type { ExamplePreview as PreviewData } from '../../lib/examples/preview-geometry';
  import ExamplePreview from '../library/ExamplePreview.svelte';
  import { LANDING_COLLECTIONS, LANDING_LIBRARY, type LandingCollection } from './landing-library';
  import { ROLE_COLOURS } from '../../lib/viewport3d/role-palette';
  import Eyebrow from './Eyebrow.svelte';
  import OpenEditorButton from './OpenEditorButton.svelte';
  import PublicLink from './PublicLink.svelte';
  import Shot from './Shot.svelte';

  type Shape = 'banner' | 'hero' | 'tall';
  type Model = { key: string; image: string; shape: Shape; example: string };

  const models: Model[] = [
    { key: 'bombonera', image: 'gallery-bombonera', shape: 'banner', example: 'la-bombonera' },
    { key: 'simpleShed', image: 'gallery-simple-shed', shape: 'hero', example: 'pro-simple-shed' },
    { key: 'partyWall', image: 'gallery-party-wall', shape: 'tall', example: 'pro-rc-party-wall' },
  ];

  const SIZE: Record<Shape, { w: number; h: number; sizes: string }> = {
    banner: { w: 1600, h: 851, sizes: '(max-width: 760px) 92vw, 90vw' },
    hero: { w: 1600, h: 1280, sizes: '(max-width: 760px) 92vw, 60vw' },
    tall: { w: 960, h: 1574, sizes: '(max-width: 760px) 92vw, 30vw' },
  };

  const legend = [
    { key: 'Column', colour: ROLE_COLOURS.column },
    { key: 'Beam', colour: ROLE_COLOURS.beam },
    { key: 'Brace', colour: ROLE_COLOURS.brace },
    { key: 'Cable', colour: ROLE_COLOURS.cable },
    { key: 'Slab', colour: ROLE_COLOURS.slab },
    { key: 'Wall', colour: ROLE_COLOURS.wall },
  ];

  let active = $state<LandingCollection>('edif');
  const shown = $derived(LANDING_LIBRARY.filter((ex) => ex.col === active));
  let previews = $state<Record<string, PreviewData> | null>(null);
  let browser = $state<HTMLElement>();

  onMount(() => {
    const load = () => import('../../lib/examples/landing-previews.generated.json').then((m) => { previews = m.default as Record<string, PreviewData>; });
    if (!browser || !('IntersectionObserver' in window)) { void load(); return; }
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      seen.disconnect();
      void load();
    }, { rootMargin: '600px' });
    seen.observe(browser);
    return () => seen.disconnect();
  });

  const cap = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);
  const title = (m: Model) => t(`landing.show${cap(m.key)}H`);
  const desc = (m: Model) => t(`landing.show${cap(m.key)}P`);
</script>

<section class="sec sec--paper gallery" data-section="examples" id="examples" aria-labelledby="gallery-title">
  <div class="wrap">
    <div class="gal-head">
      <div>
        <Eyebrow n="A" label={t('landing.exEb')} />
        <h2 id="gallery-title" class="display">{t('landing.exH')} <em>{t('landing.exH2')}</em></h2>
      </div>
      <div class="gal-intro">
        <p class="lead">{t('landing.exP')}</p>
        <ul class="gal-legend" aria-label={t('landing.showLegNote')}>
          {#each legend as l (l.key)}
            <li><span class="swatch" style:background={l.colour} aria-hidden="true"></span>{t(`landing.showLeg${l.key}`)}</li>
          {/each}
        </ul>
      </div>
    </div>

    <div class="gal-frame">
    <ul class="gal-bento">
      {#each models as m, i (m.key)}
        <li class="gal-card is-{m.shape}" data-model={m.key}>
          <a class="gal-open" href={`/app/pro?example=${m.example}`}>
            <Shot base={m.image} w={SIZE[m.shape].w} h={SIZE[m.shape].h} alt={`${title(m)}. ${desc(m)}`} sizes={SIZE[m.shape].sizes} />
            <span class="gal-index" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
            <span class="gal-caption">
              <span class="gal-words">
                <span class="gal-title">{title(m)}</span>
                <span class="gal-desc">{desc(m)}</span>
              </span>
              <span class="gal-cta">{t('landing.showGalOpen')}</span>
              <span class="gal-arrow" aria-hidden="true">→</span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
    </div>

    <div class="xb" bind:this={browser}>
      <div class="xb-top">
        <h3 class="xb-h">{t('landing.exBrowseH')}</h3>
        <PublicLink to={`/examples#${active}`} class="link-arrow">{t('landing.exMore')}</PublicLink>
      </div>
      <div class="xb-tabs" role="tablist" aria-label={t('landing.libColsAria')}>
        {#each LANDING_COLLECTIONS as c (c.id)}
          <button type="button" role="tab" class="xb-tab" class:on={active === c.id} aria-selected={active === c.id} aria-controls="xb-panel" onclick={() => (active = c.id)} data-col={c.id}>{t(c.label)}</button>
        {/each}
      </div>
      <div id="xb-panel" role="tabpanel">
      <ul class="xb-grid">
        {#each shown as ex (ex.id)}
          <li class="xb-card" data-example={ex.id}>
            <a class="xb-open" href={`/app/pro?example=${ex.id}`}>
              <span class="xb-thumb">{#if previews?.[ex.id]}<ExamplePreview id={ex.id} preview={previews[ex.id]} />{/if}</span>
              <span class="xb-text">
                <span class="xb-name">{t(ex.name)}</span>
                <span class="xb-purpose">{t(ex.purpose)}</span>
              </span>
              <span class="xb-cta">{t('landing.showGalOpen')} <span aria-hidden="true">→</span></span>
            </a>
          </li>
        {/each}
      </ul>
      </div>
    </div>

    <div class="gal-foot">
      <p class="gal-note">{t('landing.showLegNote')} {t('landing.libNote')}</p>
      <div class="gal-actions">
        <PublicLink to="/examples" class="btn btn-primary">{t('landing.exAll')} →</PublicLink>
        <OpenEditorButton class="btn btn-ghost">{t('landing.heroCtaPrimary')}</OpenEditorButton>
      </div>
    </div>
  </div>
</section>

<style>
  .gallery {
    --gap: clamp(0.5rem, 1vw, 0.9rem);
  }
  .gal-head {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 1.25rem 3.5rem;
    align-items: end;
  }
  .gal-head h2 {
    margin: 0;
    font-size: clamp(2.2rem, 4.6vw, 3.9rem);
    line-height: 1.02;
    letter-spacing: -0.025em;
  }
  .gal-intro .lead { margin: 0; }
  .gal-legend {
    list-style: none;
    padding: 0;
    margin: 1.25rem 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  .gal-legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.32rem 0.7rem 0.32rem 0.55rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--card);
    font-family: var(--lp-mono);
    font-size: 0.72rem;
    letter-spacing: 0.03em;
    color: var(--fg);
  }
  .swatch {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px var(--swatch-edge);
  }
  .gal-bento {
    --cols: 3;
    list-style: none;
    padding: 0;
    margin: clamp(1.75rem, 3vw, 2.5rem) 0 0;
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    grid-auto-rows: var(--row, 15rem);
    grid-auto-flow: dense;
    gap: var(--gap);
  }
  .gal-frame { container-type: inline-size; }
  @supports (width: 1cqw) {
    .gal-bento { --row: calc((100cqw - (var(--cols) - 1) * var(--gap)) / var(--cols) * 0.8); }
  }
  .gal-card { position: relative; min-width: 0; }
  .gal-card.is-banner { --ar: 1.88; }
  .gal-card.is-hero { --ar: 1.25; }
  .gal-card.is-tall { --ar: 1; }
  .gal-card.is-banner { grid-column: 1 / -1; grid-row: span 2; }
  .gal-card.is-hero { grid-column: span 2; grid-row: span 2; }
  .gal-card.is-tall { grid-row: span 2; }
  .gal-open {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    padding: 0;
    border: 1px solid var(--tile-edge);
    border-radius: 14px;
    overflow: hidden;
    background: var(--tile-bg);
    color: var(--tile-ink);
    text-align: left;
    text-decoration: none;
    font: inherit;
    cursor: pointer;
    isolation: isolate;
    box-shadow: var(--tile-lift);
    transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1), box-shadow 0.35s ease, border-color 0.35s ease;
  }
  .gal-open :global(picture) { position: absolute; inset: 0; display: block; }
  .gal-open :global(img) {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    transition: transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  .gal-open:hover,
  .gal-open:focus-visible {
    transform: translateY(-3px);
    border-color: color-mix(in srgb, var(--lp-accent) 55%, transparent);
    box-shadow: var(--tile-lift-hover);
  }
  .gal-open:hover :global(img),
  .gal-open:focus-visible :global(img) { transform: scale(1.04); }
  .gal-open:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: 3px; }
  .gal-index {
    position: absolute;
    top: 0.85rem;
    left: 1rem;
    font-family: var(--lp-mono);
    font-size: 0.7rem;
    letter-spacing: 0.08em;
    color: var(--tile-ink-2);
  }
  .gal-caption {
    position: absolute;
    left: 0.65rem;
    right: 0.65rem;
    bottom: 0.65rem;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    max-width: 26rem;
    padding: 0.6rem 0.6rem 0.6rem 0.9rem;
    border-radius: 10px;
    background: var(--tile-chip);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    box-shadow: var(--tile-chip-lift);
  }
  .gal-words { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; flex: 1; }
  .gal-title {
    font-family: var(--lp-sans);
    font-size: 0.95rem;
    font-weight: 600;
    line-height: 1.25;
    color: var(--tile-ink);
  }
  .is-banner .gal-title,
  .is-hero .gal-title { font-size: 1.15rem; }
  .gal-desc {
    font-size: 0.78rem;
    line-height: 1.4;
    color: var(--tile-ink-2);
    display: -webkit-box;
    -webkit-line-clamp: 1;
    line-clamp: 1;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .is-banner .gal-desc,
  .is-hero .gal-desc { -webkit-line-clamp: 2; line-clamp: 2; }
  .gal-cta {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
  .gal-arrow {
    flex: none;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    background: var(--tile-ink);
    color: var(--tile-on-ink);
    font-size: 0.95rem;
    transition: background 0.3s ease, transform 0.3s ease;
  }
  .gal-open:hover .gal-arrow,
  .gal-open:focus-visible .gal-arrow { background: var(--lp-accent); transform: translateX(2px); }
  .gal-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem 2rem;
    margin-top: clamp(1.25rem, 2.5vw, 2rem);
  }
  .gal-note {
    margin: 0;
    max-width: 60ch;
    font-size: 0.88rem;
    color: var(--fg-2);
  }
  .gal-actions { display: flex; flex-wrap: wrap; gap: 0.75rem; }
  .xb {
    margin-top: clamp(2.5rem, 5vw, 4rem);
    padding: clamp(1.25rem, 2.5vw, 2rem);
    border: 1px solid var(--card-hair);
    border-radius: 18px;
    background: var(--card);
  }
  .xb-top { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.5rem 1.5rem; }
  .xb-h { margin: 0; font-size: clamp(1.25rem, 2vw, 1.6rem); letter-spacing: -0.02em; }
  .xb-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 1.1rem 0 1.4rem; }
  .xb-tab {
    padding: 0.4rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--bg);
    color: var(--fg-2);
    font-family: var(--lp-mono);
    font-size: 0.74rem;
    letter-spacing: 0.02em;
    cursor: pointer;
    transition: color 0.2s, border-color 0.2s, background 0.2s;
  }
  .xb-tab:hover { color: var(--fg); border-color: var(--hair); }
  .xb-tab.on { color: var(--lp-on-accent, #fff); background: var(--lp-accent); border-color: var(--lp-accent); }
  .xb-tab:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: 2px; }
  .xb-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.85rem; }
  .xb-card { min-width: 0; }
  .xb-open {
    height: 100%;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--card-hair);
    border-radius: 12px;
    overflow: hidden;
    background: var(--bg);
    color: inherit;
    text-decoration: none;
    transition: transform 0.3s cubic-bezier(0.2, 0.7, 0.2, 1), border-color 0.3s, box-shadow 0.3s;
  }
  .xb-open:hover, .xb-open:focus-visible { transform: translateY(-3px); border-color: color-mix(in srgb, var(--lp-accent) 55%, transparent); box-shadow: 0 14px 30px var(--lp-lift); }
  .xb-open:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: 2px; }
  .xb-thumb { display: block; aspect-ratio: 4 / 3; border-bottom: 1px solid var(--card-hair); }
  .xb-thumb :global(svg) { display: block; width: 100%; height: 100%; }
  .xb-text { display: flex; flex-direction: column; gap: 0.2rem; padding: 0.8rem 0.9rem 0.4rem; flex: 1; }
  .xb-name { font-weight: 600; font-size: 0.95rem; line-height: 1.3; color: var(--fg); }
  .xb-purpose { font-size: 0.8rem; line-height: 1.4; color: var(--fg-2); }
  .xb-cta { padding: 0 0.9rem 0.85rem; font-family: var(--lp-mono); font-size: 0.68rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent-text); }
  @media (max-width: 1100px) {
    .xb-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 1100px) {
    .gal-bento { grid-template-columns: 1fr; grid-auto-rows: auto; }
    .gal-card.is-banner, .gal-card.is-hero, .gal-card.is-tall { grid-column: auto; grid-row: auto; aspect-ratio: var(--ar); }
    .gal-head { grid-template-columns: 1fr; }
  }
  @media (max-width: 560px) {
    .gal-caption { left: 0.4rem; right: 0.4rem; bottom: 0.4rem; gap: 0.5rem; padding: 0.4rem 0.4rem 0.4rem 0.6rem; }
    .gal-title, .is-banner .gal-title, .is-hero .gal-title { font-size: 0.9rem; }
    .gal-desc, .gal-index { display: none; }
    .gal-arrow { width: 1.6rem; height: 1.6rem; font-size: 0.8rem; }
  }
  @media (max-width: 560px) {
    .xb-tabs { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 0.3rem; }
    .xb-tab { white-space: nowrap; }
  }
  @media (prefers-reduced-motion: reduce) {
    .xb-open, .xb-tab { transition: none; }
    .xb-open:hover, .xb-open:focus-visible { transform: none; }
    .gal-open, .gal-open :global(img), .gal-arrow { transition: none; }
    .gal-open:hover, .gal-open:focus-visible { transform: none; }
    .gal-open:hover :global(img), .gal-open:focus-visible :global(img) { transform: none; }
  }
</style>
