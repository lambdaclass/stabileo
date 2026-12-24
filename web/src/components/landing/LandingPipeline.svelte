<script lang="ts">
  import { tPublic as t, publicI18n } from '../../lib/i18n/store.svelte';
  import type { Census } from '../../lib/coverage/types';
  import PublicLink from './PublicLink.svelte';

  const steps = [1, 2, 3, 4, 5];
  let design = $state<{ codes: number; places: number } | null>(null);

  $effect(() => {
    let live = true;
    void import('virtual:coverage-census').then(
      (m) => { if (live) design = designCodes(m.default as Census); },
      () => {},
    );
    return () => { live = false; };
  });

  function designCodes(census: Census) {
    const codes = new Set<string>(), places = new Set<string>();
    for (const area of ['concrete', 'steel'] as const) {
      for (const e of census[area].filter((x) => !x.state)) {
        codes.add(e.name ?? e.key);
        if (e.country) places.add(e.country);
      }
    }
    return { codes: codes.size, places: places.size };
  }

  const format = (n: number) => new Intl.NumberFormat(publicI18n.locale).format(n);
  const codesLink = $derived(design
    ? t('landing.showPipe3Link').replace('{codes}', format(design.codes)).replace('{places}', format(design.places))
    : t('landing.showPipe3LinkPlain'));
</script>

<section class="sec sec--ink pipeline" data-section="pipeline" aria-labelledby="pipeline-title">
  <h2 id="pipeline-title" class="sr-only">{t('landing.showPipeAria')}</h2>
  <ol class="wrap pipe">
    {#each steps as n (n)}
      <li class="pipe-step" data-step={n}>
        <span class="pipe-n" aria-hidden="true">{n}</span>
        <h3 class="pipe-h"><span class="pipe-dot" aria-hidden="true"></span>{t(`landing.showPipe${n}H`)}</h3>
        {#if n === 1}
          <p class="pipe-p pipe-lines"><span>{t('landing.showPipe1L1')}</span><span>{t('landing.showPipe1L2')}</span><span>{t('landing.showPipe1L3')}</span></p>
        {:else if n === 3}
          <p class="pipe-p">{t('landing.showPipe3Pre')} <PublicLink to="/coverage" class="pipe-link">{codesLink}</PublicLink></p>
        {:else if n === 5}
          <p class="pipe-p">{t('landing.showPipe5Pre')} <PublicLink to="/integrations" class="pipe-link pipe-link--blue">{t('landing.showPipe5Link')}</PublicLink> {t('landing.showPipe5Post')}</p>
        {:else}
          <p class="pipe-p">{t(`landing.showPipe${n}P`)}</p>
        {/if}
      </li>
    {/each}
  </ol>
</section>

<style>
  .pipeline {
    padding: 0 0 clamp(3rem, 6vw, 5rem);
  }
  .pipe {
    list-style: none;
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr));
    gap: 1.5rem;
    position: relative;
  }
  .pipe::before {
    content: '';
    position: absolute;
    top: 1.05rem;
    left: calc(var(--lp-gut) + 10%);
    right: calc(var(--lp-gut) + 10%);
    border-top: 1px solid var(--hair);
  }
  .pipe-step {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    position: relative;
  }
  .pipe-n {
    width: 2.1rem;
    height: 2.1rem;
    border-radius: 50%;
    border: 1px solid var(--hair);
    background: var(--bg);
    display: grid;
    place-items: center;
    font-family: var(--lp-mono);
    font-size: 0.85rem;
    color: var(--fg);
    margin-bottom: 1rem;
  }
  .pipe-h {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-family: var(--lp-mono);
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin: 0 0 0.4rem;
    color: var(--fg);
  }
  .pipe-dot {
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 2px;
    background: var(--step);
    flex: none;
  }
  .pipe-step[data-step='1'] { --step: var(--st-amber, #b8860b); }
  .pipe-step[data-step='2'] { --step: var(--dev); }
  .pipe-step[data-step='3'] { --step: var(--ok); }
  .pipe-step[data-step='4'] { --step: var(--lp-accent); }
  .pipe-step[data-step='5'] { --step: var(--fg-2); }
  .pipe-p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.45;
    color: var(--fg-2);
    max-width: 24ch;
  }
  .pipe-lines { display: flex; flex-direction: column; max-width: none; }
  @media (min-width: 1201px) {
    .pipe-lines > span { white-space: nowrap; }
  }
  .pipe-p :global(.pipe-link) {
    color: var(--accent-text);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent-dim);
    text-underline-offset: 3px;
  }
  .pipe-p :global(.pipe-link:hover) { text-decoration-color: currentColor; }
  .pipe-p :global(.pipe-link--blue) { color: var(--dev); text-decoration-color: color-mix(in srgb, var(--dev) 45%, transparent); }
  @media (max-width: 1200px) {
    .pipe {
      grid-template-columns: 1fr;
      gap: 1.1rem;
    }
    .pipe::before {
      display: none;
    }
    .pipe-step {
      display: grid;
      grid-template-columns: auto 1fr;
      column-gap: 0.9rem;
      align-items: start;
      text-align: left;
    }
    .pipe-n {
      grid-row: span 2;
      margin: 0;
    }
    .pipe-p {
      max-width: none;
    }
  }
</style>
