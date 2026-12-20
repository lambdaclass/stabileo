<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';

  const steps = [1, 2, 3, 4, 5];
</script>

<section class="sec sec--ink pipeline" data-section="pipeline" aria-labelledby="pipeline-title">
  <h2 id="pipeline-title" class="sr-only">{t('landing.showPipeAria')}</h2>
  <ol class="wrap pipe">
    {#each steps as n (n)}
      <li class="pipe-step" data-step={n}>
        <span class="pipe-n" aria-hidden="true">{n}</span>
        <h3 class="pipe-h"><span class="pipe-dot" aria-hidden="true"></span>{t(`landing.showPipe${n}H`)}</h3>
        <p class="pipe-p">{t(`landing.showPipe${n}P`)}</p>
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
    grid-template-columns: repeat(5, minmax(0, 1fr));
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
  .pipe-step[data-step='1'] { --step: var(--warn); }
  .pipe-step[data-step='2'] { --step: var(--dev); }
  .pipe-step[data-step='3'] { --step: var(--ok); }
  .pipe-step[data-step='4'] { --step: var(--lp-accent); }
  .pipe-step[data-step='5'] { --step: var(--fg-2); }
  .pipe-p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.45;
    color: var(--fg-2);
    max-width: 22ch;
  }
  @media (max-width: 760px) {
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
