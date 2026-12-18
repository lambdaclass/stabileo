<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import { ROLE_COLOURS } from '../../lib/viewport3d/role-palette';
  import Eyebrow from './Eyebrow.svelte';
  import Shot from './Shot.svelte';

  const models: { key: string; image: string; example?: string }[] = [
    { key: 'rc7', image: 'gallery-rc-7', example: 'pro-edificio-7p' },
    { key: 'setbackTower', image: 'gallery-setback-tower', example: 'torre-irregular-con-retiros' },
    { key: 'shed', image: 'gallery-ai-shed' },
    { key: 'pipeRack', image: 'gallery-pipe-rack', example: 'pipe-rack' },
    { key: 'cableStayed', image: 'gallery-cable-stayed', example: 'cable-stayed-bridge' },
    { key: 'dome', image: 'gallery-geodesic-dome', example: 'geodesic-dome' },
    { key: 'jacket', image: 'gallery-jacket', example: 'offshore-platform' },
    { key: 'stadium', image: 'gallery-stadium', example: 'full-stadium' },
  ];

  const legend = [
    { key: 'Column', colour: ROLE_COLOURS.column },
    { key: 'Beam', colour: ROLE_COLOURS.beam },
    { key: 'Brace', colour: ROLE_COLOURS.brace },
    { key: 'Cable', colour: ROLE_COLOURS.cable },
    { key: 'Slab', colour: ROLE_COLOURS.slab },
    { key: 'Wall', colour: ROLE_COLOURS.wall },
  ];

  const cap = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);
</script>

<section class="sec sec--paper gallery" data-section="gallery" id="gallery" aria-labelledby="gallery-title">
  <div class="wrap">
    <Eyebrow n="05" label={t('landing.showGalEb')} />
    <div class="gal-head">
      <h2 id="gallery-title" class="display">{t('landing.showGalH')}</h2>
      <p class="lead">{t('landing.showGalP')}</p>
    </div>

    <ul class="gal-legend" aria-label={t('landing.showLegNote')}>
      {#each legend as l (l.key)}
        <li><span class="swatch" style:background={l.colour} aria-hidden="true"></span>{t(`landing.showLeg${l.key}`)}</li>
      {/each}
    </ul>

    <ul class="gal-grid">
      {#each models as m (m.key)}
        <li class="gal-card" data-model={m.key}>
          <Shot base={m.image} w={1600} h={1200} alt={`${t(`landing.show${cap(m.key)}H`)}. ${t(`landing.show${cap(m.key)}P`)}`} sizes="(max-width: 760px) 92vw, (max-width: 1100px) 45vw, 22vw" />
          <div class="gal-body">
            <h3>{t(`landing.show${cap(m.key)}H`)}</h3>
            <p>{t(`landing.show${cap(m.key)}P`)}</p>
            {#if m.example}
              <a class="link-arrow gal-open" href={`/app/pro?example=${m.example}`}>{t('landing.showGalOpen')}</a>
            {:else}
              <button type="button" class="link-arrow gal-open" onclick={() => document.getElementById('ai-case')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{t('landing.showCaseH')}</button>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
    <p class="gal-note">{t('landing.showLegNote')}</p>
  </div>
</section>

<style>
  .gal-head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 1rem 3rem;
    align-items: end;
  }
  .gal-legend {
    list-style: none;
    padding: 0;
    margin: 2rem 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.4rem;
    font-family: var(--lp-mono);
    font-size: 0.75rem;
    letter-spacing: 0.04em;
    color: var(--fg-2);
  }
  .gal-legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
  }
  .swatch {
    width: 1.4rem;
    height: 0.3rem;
    border-radius: 2px;
  }
  .gal-grid {
    list-style: none;
    padding: 0;
    margin: 1.5rem 0 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1rem;
  }
  .gal-card {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    overflow: hidden;
    background: var(--card);
  }
  .gal-card :global(img) {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 4 / 3;
    object-fit: cover;
  }
  .gal-body {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.8rem 1rem 1rem;
    border-top: 1px solid var(--card-hair);
    flex: 1;
  }
  .gal-body h3 {
    font-family: var(--lp-sans);
    font-size: 0.95rem;
    font-weight: 600;
    line-height: 1.3;
    margin: 0;
    color: var(--fg);
  }
  .gal-body p {
    margin: 0;
    font-size: 0.83rem;
    line-height: 1.45;
    color: var(--fg-2);
    flex: 1;
  }
  .gal-open {
    align-self: flex-start;
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
    margin-top: 0.4rem;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    font-size: 0.75rem;
  }
  .gal-note {
    margin: 1.25rem 0 0;
    font-size: 0.85rem;
    color: var(--fg-2);
  }
  @media (max-width: 1100px) {
    .gal-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 760px) {
    .gal-head { grid-template-columns: 1fr; }
    .gal-grid { grid-template-columns: 1fr; }
  }
</style>
