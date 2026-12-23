<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import { tools } from '../../lib/features';
  import Eyebrow from './Eyebrow.svelte';
  import PublicLink from './PublicLink.svelte';
  import Shot from './Shot.svelte';
  import OpenEditorButton from './OpenEditorButton.svelte';

  const engines = [
    { n: '01', k: 'landing.prodBasicK', h: 'landing.prodBasicH', p: 'landing.prodBasicP', badge: 'landing.badgeFreeAlways', state: 'today', shot: { base: '3d-frame', w: 1600, h: 876 }, alt: 'landing.shot3dAlt' },
    { n: '02', k: 'landing.prodProK', h: 'landing.prodProH', p: 'landing.prodProP', badge: 'landing.badgeFreeAlways', state: 'today', shot: { base: 'pro-building-axial', w: 1600, h: 876 }, alt: 'landing.shotProAxialAlt' },
    { n: '03', k: 'landing.prodDesignK', h: 'landing.prodDesignH', p: 'landing.prodDesignP', badge: 'landing.badgeTesting', state: 'dev', shot: { base: 'ai-step-steel', w: 1600, h: 844 }, alt: 'landing.prodDesignAlt' },
    { n: '04', k: 'landing.prodDocsK', h: 'landing.prodDocsH', p: 'landing.prodDocsP', badge: 'landing.badgeTesting', state: 'dev', shot: { base: 'pro-rebar-beam', w: 2170, h: 876 }, alt: 'landing.shotRebarBeamAlt' },
  ] as const;
</script>

<section class="sec sec--paper product" data-section="product" id="basic" aria-labelledby="basic-title">
  <div class="wrap">
    <div class="prod-head">
      <div>
        <Eyebrow n="C" label={t('landing.prodEb')} />
        <h2 id="basic-title" class="display">{t('landing.prodH')} <em>{t('landing.prodH2')}</em></h2>
      </div>
      <p class="lead">{t('landing.prodP')}</p>
    </div>

    <ul class="prod-grid">
      {#each engines as e (e.n)}
        <li class="prod-card" data-state={e.state}>
          <div class="prod-shot"><Shot base={e.shot.base} w={e.shot.w} h={e.shot.h} alt={t(e.alt)} sizes="(max-width: 760px) 92vw, 24vw" /></div>
          <div class="prod-body">
            <p class="prod-k"><span class="prod-n">{e.n}</span>{t(e.k)}</p>
            <h3>{t(e.h)}</h3>
            <p class="prod-p">{t(e.p)}</p>
            <span class="badge" class:badge-today={e.state === 'today'} class:badge-dev={e.state === 'dev'}>{t(e.badge)}</span>
          </div>
        </li>
      {/each}
    </ul>

    <div class="prod-foot">
      <OpenEditorButton class="btn btn-primary">{t('landing.prodOpenApp')}</OpenEditorButton>
      <PublicLink to={tools() ? '/tools' : '/examples'} class="btn btn-ghost">{t(tools() ? 'landing.prodMoreTools' : 'landing.navExamples')}</PublicLink>
    </div>
  </div>
</section>

<style>
  .prod-head {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 1.25rem 3.5rem;
    align-items: end;
  }
  .prod-head h2 { margin: 0; font-size: clamp(2.1rem, 4.4vw, 3.6rem); line-height: 1.03; letter-spacing: -0.025em; max-width: 18ch; }
  .prod-head .lead { margin: 0; }
  .prod-foot { margin-top: clamp(1.5rem, 3vw, 2.25rem); display: flex; flex-wrap: wrap; gap: 0.75rem; justify-content: center; }
  .prod-foot :global(.btn) { min-height: 44px; box-sizing: border-box; }
  .prod-grid {
    list-style: none;
    margin: clamp(2rem, 4vw, 3rem) 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.9rem;
  }
  .prod-card {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--card-hair);
    border-radius: 16px;
    background: var(--card);
    overflow: hidden;
    transition: transform 0.3s cubic-bezier(0.2, 0.7, 0.2, 1), border-color 0.3s, box-shadow 0.3s;
  }
  .prod-card:hover { transform: translateY(-3px); border-color: var(--hair); box-shadow: 0 16px 36px var(--lp-lift); }
  .prod-shot { aspect-ratio: 16 / 10; overflow: hidden; border-bottom: 1px solid var(--card-hair); background: var(--bg); }
  .prod-shot :global(picture), .prod-shot :global(img) { display: block; width: 100%; height: 100%; object-fit: cover; object-position: left top; }
  .prod-body { display: flex; flex-direction: column; gap: 0.35rem; padding: 1.1rem 1.2rem 1.25rem; flex: 1; }
  .prod-k { margin: 0; display: flex; gap: 0.6rem; font-family: var(--lp-mono); font-size: 0.68rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent-text); }
  .prod-n { color: var(--fg-2); }
  .prod-body h3 { margin: 0.15rem 0 0; font-size: 1.2rem; }
  .prod-p { margin: 0 0 0.9rem; font-size: 0.88rem; line-height: 1.5; color: var(--fg-2); flex: 1; }
  .prod-body .badge { align-self: flex-start; }
  @media (max-width: 1100px) {
    .prod-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .prod-head { grid-template-columns: 1fr; }
  }
  @media (max-width: 620px) {
    .prod-grid { grid-template-columns: 1fr; }
  }
  @media (prefers-reduced-motion: reduce) {
    .prod-card { transition: none; }
    .prod-card:hover { transform: none; }
  }
</style>
