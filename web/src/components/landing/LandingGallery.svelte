<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import { ROLE_COLOURS } from '../../lib/viewport3d/role-palette';
  import Eyebrow from './Eyebrow.svelte';
  import OpenEditorButton from './OpenEditorButton.svelte';
  import PublicLink from './PublicLink.svelte';
  import Shot from './Shot.svelte';

  type Shape = 'hero' | 'wide' | 'tall' | 'unit';
  type Model = { key: string; image: string; shape: Shape; example?: string; ai?: boolean };

  const models: Model[] = [
    { key: 'cableStayed', image: 'gallery-cable-stayed', shape: 'hero', example: 'cable-stayed-bridge' },
    { key: 'stadium', image: 'gallery-stadium', shape: 'wide', example: 'full-stadium' },
    { key: 'rc7', image: 'gallery-rc-7', shape: 'unit', example: 'pro-edificio-7p' },
    { key: 'dome', image: 'gallery-geodesic-dome', shape: 'unit', example: 'geodesic-dome' },
    { key: 'shed', image: 'gallery-ai-shed', shape: 'wide', ai: true },
    { key: 'setbackTower', image: 'gallery-setback-tower', shape: 'tall', example: 'torre-irregular-con-retiros' },
    { key: 'jacket', image: 'gallery-jacket', shape: 'tall', example: 'offshore-platform' },
    { key: 'pipeRack', image: 'gallery-pipe-rack', shape: 'wide', example: 'pipe-rack' },
  ];

  const SIZE: Record<Shape, { w: number; h: number; sizes: string }> = {
    hero: { w: 1600, h: 1280, sizes: '(max-width: 760px) 92vw, 50vw' },
    wide: { w: 1600, h: 640, sizes: '(max-width: 760px) 92vw, 50vw' },
    unit: { w: 1000, h: 800, sizes: '(max-width: 760px) 46vw, 25vw' },
    tall: { w: 960, h: 1600, sizes: '(max-width: 760px) 46vw, 25vw' },
  };

  const legend = [
    { key: 'Column', colour: ROLE_COLOURS.column },
    { key: 'Beam', colour: ROLE_COLOURS.beam },
    { key: 'Brace', colour: ROLE_COLOURS.brace },
    { key: 'Cable', colour: ROLE_COLOURS.cable },
    { key: 'Slab', colour: ROLE_COLOURS.slab },
    { key: 'Wall', colour: ROLE_COLOURS.wall },
  ];

  const cap = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);
  const title = (m: Model) => t(`landing.show${cap(m.key)}H`);
  const desc = (m: Model) => t(`landing.show${cap(m.key)}P`);
  const toCase = () => document.getElementById('ai-case')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
</script>

<section class="sec sec--paper gallery" data-section="gallery" id="gallery" aria-labelledby="gallery-title">
  <div class="wrap">
    <div class="gal-head">
      <div>
        <Eyebrow n="" label={t('landing.showGalEb')} />
        <h2 id="gallery-title" class="display">{t('landing.showGalH')}</h2>
      </div>
      <div class="gal-intro">
        <p class="lead">{t('landing.showGalP')}</p>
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
        <li class="gal-card is-{m.shape}" class:is-ai={m.ai} data-model={m.key}>
          {#snippet face()}
            <Shot base={m.image} w={SIZE[m.shape].w} h={SIZE[m.shape].h} alt={`${title(m)}. ${desc(m)}`} sizes={SIZE[m.shape].sizes} />
            <span class="gal-index" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
            {#if m.ai}<span class="gal-badge">{t('landing.showGalAiBadge')}</span>{/if}
            <span class="gal-caption">
              <span class="gal-words">
                <span class="gal-title">{title(m)}</span>
                <span class="gal-desc">{desc(m)}</span>
              </span>
              <span class="gal-cta">{m.example ? t('landing.showGalOpen') : t('landing.showCaseH')}</span>
              <span class="gal-arrow" aria-hidden="true">→</span>
            </span>
          {/snippet}
          {#if m.example}
            <a class="gal-open" href={`/app/pro?example=${m.example}`}>{@render face()}</a>
          {:else}
            <button type="button" class="gal-open" onclick={toCase}>{@render face()}</button>
          {/if}
        </li>
      {/each}
    </ul>
    </div>

    <div class="gal-foot">
      <p class="gal-note">{t('landing.showLegNote')}</p>
      <div class="gal-actions">
        <OpenEditorButton class="btn btn-primary">{t('landing.heroCtaPrimary')}</OpenEditorButton>
        <PublicLink to="/examples" class="btn btn-ghost">{t('landing.navExamples')} →</PublicLink>
      </div>
    </div>
  </div>
</section>

<style>
  .gallery {
    --tile-bg: #eef2f5;
    --tile-ink: #0f1b2d;
    --tile-ink-2: #44546a;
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
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);
  }
  .gal-bento {
    --cols: 4;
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
  .gal-card.is-hero { grid-column: span 2; grid-row: span 2; }
  .gal-card.is-wide { grid-column: span 2; }
  .gal-card.is-tall { grid-row: span 2; }
  .gal-open {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    padding: 0;
    border: 1px solid rgba(15, 27, 45, 0.08);
    border-radius: 14px;
    overflow: hidden;
    background: var(--tile-bg);
    color: var(--tile-ink);
    text-align: left;
    text-decoration: none;
    font: inherit;
    cursor: pointer;
    isolation: isolate;
    box-shadow: 0 1px 2px rgba(15, 27, 45, 0.06);
    transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1), box-shadow 0.35s ease, border-color 0.35s ease;
  }
  .gal-open :global(picture) { position: absolute; inset: 0; display: block; }
  .gal-open :global(img) {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  .gal-open:hover,
  .gal-open:focus-visible {
    transform: translateY(-3px);
    border-color: color-mix(in srgb, var(--lp-accent) 55%, transparent);
    box-shadow: 0 18px 40px -18px rgba(15, 27, 45, 0.35);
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
  .gal-badge {
    position: absolute;
    top: 0.7rem;
    right: 0.8rem;
    padding: 0.28rem 0.65rem;
    border-radius: 999px;
    background: var(--lp-accent);
    color: #fff;
    font-family: var(--lp-mono);
    font-size: 0.68rem;
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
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
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    box-shadow: 0 6px 20px -12px rgba(15, 27, 45, 0.4);
  }
  .gal-words { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; flex: 1; }
  .gal-title {
    font-family: var(--lp-sans);
    font-size: 0.95rem;
    font-weight: 600;
    line-height: 1.25;
    color: var(--tile-ink);
  }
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
  .is-hero .gal-desc { -webkit-line-clamp: 2; line-clamp: 2; }
  .is-unit .gal-desc,
  .is-tall .gal-desc { display: none; }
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
    color: #fff;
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
  @media (max-width: 1100px) {
    .gal-bento { --cols: 2; }
    .gal-head { grid-template-columns: 1fr; }
  }
  @media (max-width: 560px) {
    .gal-caption { left: 0.4rem; right: 0.4rem; bottom: 0.4rem; gap: 0.5rem; padding: 0.4rem 0.4rem 0.4rem 0.6rem; }
    .gal-title { font-size: 0.8rem; }
    .is-hero .gal-title { font-size: 1rem; }
    .gal-desc, .gal-index { display: none; }
    .is-hero .gal-desc { display: -webkit-box; }
    .gal-arrow { width: 1.6rem; height: 1.6rem; font-size: 0.8rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    .gal-open, .gal-open :global(img), .gal-arrow { transition: none; }
    .gal-open:hover, .gal-open:focus-visible { transform: none; }
    .gal-open:hover :global(img), .gal-open:focus-visible :global(img) { transform: none; }
  }
</style>
