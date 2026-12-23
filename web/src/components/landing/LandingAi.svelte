<script lang="ts" module>
  import { registerFeatureDictionaries } from '../../lib/i18n/store.svelte';
  import { OFFERED_LOCALES } from '../../lib/i18n/offered';
  import { aiTranslations } from './ai-translations';

  registerFeatureDictionaries(Object.fromEntries(OFFERED_LOCALES.map((l) => [l, aiTranslations[l]])));
</script>

<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import Eyebrow from './Eyebrow.svelte';
  import PublicLink from './PublicLink.svelte';
  import Shot from './Shot.svelte';

  const steps = [
    { n: 1, base: 'ai-step-ask', h: 845 },
    { n: 2, base: 'ai-step-plan', h: 845 },
    { n: 3, base: 'ai-step-review', h: 845 },
    { n: 4, base: 'ai-step-steel', h: 844 },
  ];

  let active = $state(1);
  let touched = $state(false);
  let root = $state<HTMLElement>();

  $effect(() => {
    const el = root;
    if (!el || touched || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const seen = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && !timer) timer = setInterval(() => (active = (active % steps.length) + 1), 6000);
      else if (!entry?.isIntersecting && timer) { clearInterval(timer); timer = null; }
    }, { threshold: 0.35 });
    seen.observe(el);
    return () => { seen.disconnect(); if (timer) clearInterval(timer); };
  });

  function choose(n: number) { touched = true; active = n; }
</script>

<section class="sec sec--ink ai" data-section="ai" id="ai" aria-labelledby="ai-title" bind:this={root}>
  <div class="wrap">
    <div class="ai-head">
      <div>
        <Eyebrow n="D" label={t('landingAi.ebAi')} />
        <h2 id="ai-title" class="display">{t('landingAi.headH')} <em>{t('landingAi.headH2')}</em></h2>
      </div>
      <div>
        <p class="lead">{t('landingAi.aiP')}</p>
        <span class="badge badge-dev">{t('landingAi.badgeDevPaid')}</span>
      </div>
    </div>

    <div class="ai-steps">
      <ol class="ai-list">
        {#each steps as s (s.n)}
          <li>
            <button type="button" class="ai-step" class:on={active === s.n} aria-pressed={active === s.n} onclick={() => choose(s.n)} data-step={s.n}>
              <span class="ai-n" aria-hidden="true">{String(s.n).padStart(2, '0')}</span>
              <span class="ai-words">
                <span class="ai-h">{t(`landingAi.step${s.n}H`)}</span>
                <span class="ai-p">{t(`landingAi.step${s.n}P`)}</span>
              </span>
            </button>
          </li>
        {/each}
      </ol>
      <figure class="ai-shot">
        {#each steps as s (s.n)}
          <div class="ai-frame" class:on={active === s.n} aria-hidden={active !== s.n}>
            <Shot base={s.base} w={1600} h={s.h} alt={t(`landingAi.step${s.n}Alt`)} sizes="(max-width: 900px) 92vw, 58vw" />
          </div>
        {/each}
      </figure>
    </div>

    <div class="ai-foot">
      <p class="mode-note">{t('landingAi.aiStatus')}</p>
      <p class="ai-paper-link"><PublicLink to="/paper" class="link-arrow">{t('landingAi.aiPaper')}</PublicLink></p>
    </div>
  </div>
</section>

<style>
  .ai-head {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 1.25rem 3.5rem;
    align-items: end;
  }
  .ai-head h2 { margin: 0; font-size: clamp(2.1rem, 4.4vw, 3.6rem); line-height: 1.03; letter-spacing: -0.025em; max-width: 17ch; }
  .ai-head .lead { margin: 0 0 0.9rem; }
  .ai-steps {
    display: grid;
    grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.4fr);
    gap: clamp(1.25rem, 3vw, 2.5rem);
    align-items: center;
    margin-top: clamp(2rem, 4vw, 3rem);
  }
  .ai-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
  .ai-step {
    width: 100%;
    display: flex;
    gap: 0.9rem;
    align-items: flex-start;
    padding: 0.9rem 1rem;
    border: 1px solid transparent;
    border-radius: 14px;
    background: none;
    color: var(--fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 0.25s, border-color 0.25s;
  }
  .ai-step:hover { background: var(--card); }
  .ai-step.on { background: var(--card); border-color: var(--card-hair); box-shadow: inset 3px 0 0 var(--lp-accent); }
  .ai-step:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: 2px; }
  .ai-n { flex: none; width: 2rem; height: 2rem; display: grid; place-items: center; border-radius: 50%; border: 1px solid var(--hair); font-family: var(--lp-mono); font-size: 0.72rem; color: var(--fg-2); }
  .ai-step.on .ai-n { border-color: var(--lp-accent); color: var(--accent-text); }
  .ai-words { display: flex; flex-direction: column; gap: 0.25rem; }
  .ai-h { font-family: var(--lp-display); font-weight: 600; font-size: 1.05rem; line-height: 1.3; }
  .ai-p { font-size: 0.88rem; line-height: 1.5; color: var(--fg-2); }
  .ai-step:not(.on) .ai-p { display: -webkit-box; -webkit-line-clamp: 1; line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
  .ai-shot {
    position: relative;
    margin: 0;
    aspect-ratio: 1600 / 845;
    border: 1px solid var(--card-hair);
    border-radius: 16px;
    overflow: hidden;
    background: var(--card);
    box-shadow: 0 30px 70px -30px var(--lp-lift);
  }
  .ai-frame { position: absolute; inset: 0; opacity: 0; transition: opacity 0.45s ease; }
  .ai-frame.on { opacity: 1; }
  .ai-frame :global(picture), .ai-frame :global(img) { display: block; width: 100%; height: 100%; object-fit: cover; object-position: left top; }
  .ai-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem 2rem; margin-top: 1.75rem; }
  .ai-foot .mode-note { margin: 0; max-width: 70ch; font-size: 0.88rem; color: var(--fg-2); }
  .ai-paper-link { margin: 0; }
  .ai-paper-link :global(a) { min-height: 44px; display: inline-flex; align-items: center; }
  @media (max-width: 900px) {
    .ai-head, .ai-steps { grid-template-columns: 1fr; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ai-frame, .ai-step { transition: none; }
  }
</style>
