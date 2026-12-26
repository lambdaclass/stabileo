<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { AskSpec } from '../../lib/ai/capabilities/ask';

  let {
    ask,
    active = false,
    answered = false,
    onAnswer,
  }: {
    ask: AskSpec;
    /** The person can still answer: the last question asked, nothing being built. */
    active?: boolean;
    answered?: boolean;
    onAnswer?: (answer: { reading: string[]; choices: string[]; decideForMe: boolean }) => void;
  } = $props();

  let reading = $state(ask.reading.map((r) => r.value));
  let picked = $state(ask.questions.map((q) => q.recommended));
  let other = $state(ask.questions.map(() => ''));
  const OTHER = -1;

  function submit(decideForMe: boolean) {
    const choices = ask.questions.map((q, k) => (picked[k] === OTHER ? other[k]!.trim() || q.options[q.recommended]! : q.options[picked[k]!]!));
    onAnswer?.({ reading: [...reading], choices, decideForMe });
  }
</script>

<div class="ask-card" class:answered data-testid="ai-ask-card">
  {#if ask.reading.length}
    <div class="block">
      <span class="block-title">{t('ai.ask.reading')}</span>
      <dl class="reading">
        {#each ask.reading as r, k (k)}
          <div class="row" class:estimated={r.source === 'estimated'}>
            <dt>{r.label}</dt>
            <dd>
              {#if active}
                <input type="text" bind:value={reading[k]} aria-label={r.label} data-testid="ai-ask-reading-{k}" />
              {:else}
                <span class="value">{reading[k]}</span>
              {/if}
              <span class="src src-{r.source}">{t(`ai.ask.src.${r.source}`)}</span>
            </dd>
          </div>
        {/each}
      </dl>
    </div>
  {/if}

  {#if ask.questions.length}
    <div class="block">
      <span class="block-title">{t('ai.ask.questions')}</span>
      {#each ask.questions as q, k (k)}
        <fieldset class="question" disabled={!active}>
          <legend>{q.question}</legend>
          <div class="options">
            {#each q.options as o, j (j)}
              <label class="option" class:chosen={picked[k] === j}>
                <input type="radio" name="ask-{k}" value={j} bind:group={picked[k]} data-testid="ai-ask-option-{k}-{j}" />
                <span>{o}</span>
                {#if j === q.recommended}<span class="recommended">{t('ai.ask.recommended')}</span>{/if}
              </label>
            {/each}
            <label class="option other" class:chosen={picked[k] === OTHER}>
              <input type="radio" name="ask-{k}" value={OTHER} bind:group={picked[k]} />
              <input type="text" class="other-input" placeholder={t('ai.ask.other')} bind:value={other[k]} onfocus={() => (picked[k] = OTHER)} aria-label={t('ai.ask.other')} />
            </label>
          </div>
        </fieldset>
      {/each}
    </div>
  {/if}

  {#if active}
    <div class="actions">
      <button type="button" class="build-btn" onclick={() => submit(false)} data-testid="ai-ask-build">{t('ai.ask.build')}</button>
      {#if ask.questions.length}
        <button type="button" class="decide-btn" onclick={() => submit(true)} data-testid="ai-ask-decide">{t('ai.ask.decide')}</button>
      {/if}
    </div>
  {:else if answered}
    <p class="hint">{t('ai.ask.answered')}</p>
  {/if}
</div>

<style>
  .ask-card { align-self: stretch; display: flex; flex-direction: column; gap: 0.55rem; margin-top: 0.3rem; padding: 0.55rem 0.65rem; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); font-size: 0.7rem; color: var(--st-text); }
  .ask-card.answered { border-color: var(--st-hair); background: none; }
  .block { display: flex; flex-direction: column; gap: 0.3rem; }
  .block-title { font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--st-text-3); }
  .reading { margin: 0; display: flex; flex-direction: column; gap: 0.15rem; }
  .row { display: grid; grid-template-columns: minmax(0, 38%) 1fr; gap: 0.5rem; align-items: center; }
  dt { color: var(--st-text-2); }
  dd { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
  .row input { width: 6.5rem; padding: 0.15rem 0.3rem; font: inherit; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .row.estimated input { border-color: color-mix(in srgb, var(--st-warn) 55%, var(--st-hair)); }
  .value { font-variant-numeric: tabular-nums; }
  .src { font-size: 0.58rem; padding: 0.05rem 0.4rem; border-radius: 8px; white-space: nowrap; color: var(--st-text-3); }
  .src-estimated { background: var(--st-warn-bg); color: var(--st-warn); }
  .src-written { background: var(--st-surface-3); color: var(--st-text-2); }
  .question { border: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.25rem; }
  .question legend { padding: 0; margin-bottom: 0.25rem; color: var(--st-text); font-weight: 500; }
  .options { display: flex; flex-direction: column; gap: 0.15rem; }
  .option { display: flex; align-items: center; gap: 0.4rem; padding: 0.2rem 0.4rem; border-radius: 5px; border: 1px solid transparent; cursor: pointer; color: var(--st-text-2); }
  .option.chosen { border-color: var(--st-interactive); color: var(--st-text); background: color-mix(in srgb, var(--st-interactive) 8%, transparent); }
  .option input[type='radio'] { margin: 0; accent-color: var(--st-interactive); }
  .recommended { font-size: 0.58rem; color: var(--st-ok); margin-left: auto; white-space: nowrap; }
  .other-input { flex: 1; min-width: 0; padding: 0.15rem 0.3rem; font: inherit; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; }
  .question:disabled .option { cursor: default; }
  .actions { display: flex; gap: 0.5rem; }
  .build-btn { flex: 1.4; padding: 0.35rem 0.6rem; font: inherit; font-weight: 600; border-radius: 5px; border: 1px solid var(--st-accent-fill); background: var(--st-accent-fill); color: var(--st-text-on-accent); cursor: pointer; min-height: 30px; }
  .build-btn:hover { background: var(--st-accent-fill-hover); border-color: var(--st-accent-fill-hover); }
  .decide-btn { flex: 1; padding: 0.35rem 0.6rem; font: inherit; border-radius: 5px; border: 1px solid var(--st-hair-strong); background: none; color: var(--st-text-2); cursor: pointer; min-height: 30px; }
  .decide-btn:hover { color: var(--st-text); border-color: var(--st-text-3); }
  .hint { margin: 0; font-size: 0.6rem; color: var(--st-text-3); }
  @media (pointer: coarse) { .build-btn, .decide-btn, .option { min-height: 44px; } }
  @media (max-width: 767px) {
    .row { grid-template-columns: 1fr; gap: 0.15rem; padding: 0.2rem 0; }
    .row input { flex: 1; min-width: 0; min-height: 36px; font-size: 14px; }
    .option { min-height: 38px; }
    .option input[type='radio'] { flex: none; width: 17px; height: 17px; }
    .other-input { min-height: 32px; font-size: 14px; }
  }
</style>
