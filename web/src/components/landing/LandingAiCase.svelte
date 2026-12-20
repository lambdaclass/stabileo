<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import Shot from './Shot.svelte';

  const steps = [1, 2, 3, 4];
</script>

<div class="ai-case" id="ai-case">
  <div class="case-text">
    <h3 class="case-h">{t('landing.showCaseH')}</h3>
    <p class="case-p">{t('landing.showCaseP')}</p>
    <ol class="case-chat">
      <li class="msg msg-ask">
        <span class="who">{t('landing.showCaseAsk')}</span>
        <span>{t('landing.showCaseReq')}</span>
      </li>
      {#each steps as n (n)}
        <li class="msg msg-step" data-step={n}>
          <span class="step-h"><span class="step-n" aria-hidden="true">{n}</span>{t(`landing.showCase${n}H`)}</span>
          <span class="step-p">{t(`landing.showCase${n}P`)}</span>
        </li>
      {/each}
    </ol>
  </div>
  <figure class="case-shot">
    <Shot base="ai-case-draft" w={1050} h={1312} alt={t('landing.showCaseShotAlt')} sizes="(max-width: 760px) 92vw, 34vw" />
    <figcaption>{t('landing.showCaseShotTitle')}</figcaption>
  </figure>
</div>

<style>
  .ai-case {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
    gap: clamp(1.5rem, 4vw, 3.5rem);
    margin-top: clamp(3rem, 6vw, 5rem);
    padding-top: clamp(2rem, 4vw, 3rem);
    border-top: 1px solid var(--hair);
    scroll-margin-top: 1.5rem;
  }
  .case-h {
    font-family: var(--lp-display);
    font-size: clamp(1.4rem, 2.4vw, 1.9rem);
    letter-spacing: -0.02em;
    margin: 0 0 0.6rem;
    color: var(--fg);
  }
  .case-p {
    margin: 0 0 1.5rem;
    color: var(--fg-2);
    max-width: 52ch;
  }
  .case-chat {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .msg {
    border-radius: 8px;
    padding: 0.8rem 1rem;
    font-size: 0.92rem;
    line-height: 1.5;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .msg-ask {
    align-self: flex-end;
    max-width: 85%;
    background: var(--lp-accent-dim);
    color: var(--fg);
  }
  .who {
    font-family: var(--lp-mono);
    font-size: 0.7rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    opacity: 0.7;
  }
  .msg-step {
    max-width: 92%;
    background: var(--card);
    border: 1px solid var(--card-hair);
    color: var(--fg);
  }
  .step-h {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    font-weight: 600;
  }
  .step-n {
    width: 1.35rem;
    height: 1.35rem;
    flex: none;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-family: var(--lp-mono);
    font-size: 0.7rem;
    border: 1px solid var(--card-hair);
  }
  .msg-step[data-step='3'] .step-n { border-color: var(--warn); color: var(--warn); }
  .msg-step[data-step='4'] .step-n { border-color: var(--ok); color: var(--ok); }
  .step-p {
    color: var(--fg-2);
  }
  .case-shot {
    margin: 0;
    align-self: start;
    position: sticky;
    top: 1.5rem;
  }
  .case-shot :global(img) {
    display: block;
    width: 100%;
    height: auto;
    border: 1px solid var(--card-hair);
    border-radius: 8px;
  }
  .case-shot figcaption {
    margin-top: 0.6rem;
    font-size: 0.85rem;
    color: var(--fg-2);
  }
  @media (max-width: 860px) {
    .ai-case { grid-template-columns: 1fr; }
    .case-shot { position: static; }
    .msg-ask, .msg-step { max-width: none; }
  }
</style>
