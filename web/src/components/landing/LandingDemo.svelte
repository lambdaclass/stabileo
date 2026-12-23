<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import Eyebrow from './Eyebrow.svelte';
  import LoopVideo from './LoopVideo.svelte';
  import { scrollToId } from './landing-utils';

  const steps = [1, 2, 3];
  const address = 'stabileo.com/app/pro';
</script>

<section class="sec sec--ink demo" data-section="demo" id="demo" aria-labelledby="demo-title">
  <div class="wrap">
    <div class="demo-head">
      <Eyebrow n="" label={t('landing.demoEb')} />
      <h2 id="demo-title" class="display">{t('landing.demoH')} <em>{t('landing.demoH2')}</em></h2>
      <p class="lead">{t('landing.demoP')}</p>
    </div>

    <figure class="demo-window">
      <div class="demo-bar" aria-hidden="true">
        <span class="demo-dot"></span><span class="demo-dot"></span><span class="demo-dot"></span>
        <span class="demo-url">{address}</span>
      </div>
      <LoopVideo src="/videos/ai-demo.mp4" poster="/screenshots/ai-demo-1600.webp" w={1600} h={844} label={t('landing.demoAlt')} />
    </figure>

    <ol class="demo-steps">
      {#each steps as n (n)}
        <li><span class="demo-n">{String(n).padStart(2, '0')}</span><span class="demo-step">{t(`landing.demoStep${n}`)}</span></li>
      {/each}
    </ol>

    <div class="demo-foot">
      <a class="btn btn-ghost demo-more" href="#ai" onclick={(e) => { if (!document.getElementById('ai')) return; e.preventDefault(); scrollToId('ai'); }}>{t('landing.demoMore')} <span aria-hidden="true">↓</span></a>
    </div>
  </div>
</section>

<style>
  .demo { padding-top: clamp(1rem, 3vw, 2.5rem); }
  .demo-head {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    max-width: 52rem;
    margin: 0 auto;
  }
  .demo-head h2 {
    margin: 0.25rem 0 0;
    font-size: clamp(2rem, 4.4vw, 3.6rem);
    line-height: 1.04;
    letter-spacing: -0.025em;
  }
  .demo-head .lead { margin: 1.1rem 0 0; max-width: 44rem; color: var(--fg-2); }
  .demo-window {
    margin: clamp(2rem, 4vw, 3rem) auto 0;
    max-width: 68rem;
    border: 1px solid var(--card-hair);
    border-radius: 16px;
    overflow: hidden;
    background: var(--card);
    box-shadow: 0 30px 70px -30px var(--lp-lift);
  }
  .demo-bar {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.6rem 0.9rem;
    border-bottom: 1px solid var(--card-hair);
  }
  .demo-dot { width: 0.6rem; height: 0.6rem; border-radius: 50%; background: var(--hair); }
  .demo-url {
    margin: 0 auto;
    padding: 0.15rem 0.9rem;
    border-radius: 999px;
    background: var(--bg);
    font-family: var(--lp-mono);
    font-size: 0.72rem;
    color: var(--fg-2);
  }
  .demo-window :global(.loop-video) { display: block; width: 100%; height: auto; aspect-ratio: 1600 / 844; background: var(--bg); }
  .demo-steps {
    list-style: none;
    padding: 0;
    margin: 1.5rem auto 0;
    max-width: 68rem;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
  }
  .demo-steps li {
    display: flex;
    gap: 0.75rem;
    align-items: baseline;
    padding-top: 0.9rem;
    border-top: 1px solid var(--hair);
  }
  .demo-n { font-family: var(--lp-mono); font-size: 0.78rem; color: var(--accent-text); }
  .demo-step { font-size: 0.95rem; line-height: 1.45; }
  .demo-foot { margin-top: clamp(1.5rem, 3vw, 2.25rem); display: flex; justify-content: center; }
  @media (max-width: 760px) {
    .demo-steps { grid-template-columns: 1fr; }
  }
</style>
