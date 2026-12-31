<script lang="ts">
  import InfoTip from '../components/InfoTip.svelte';
  import type { AiProviderCard, AiProviderStatus } from '../lib/api/admin';
  import { ApiError } from '../lib/api/client';
  import { i18n } from '../lib/i18n';
  import { adminProvider } from './admin-provider.svelte';
  import { adminToast } from './admin-toast.svelte';
  import { fillCopy } from './autoresearch-copy';
  import { limitCopy } from './limit-copy';
  import { dollarsToMicros, planLimit } from './limit-plan';
  import { providerCopy } from './provider-copy';
  import { limitErrorText } from './provider-error';
  import { usd } from './provider-text';
  import SignInAgain from './SignInAgain.svelte';

  let { card, account, access, onclose }: {
    card: AiProviderCard;
    account: AiProviderStatus['account'];
    access: AiProviderStatus['limits']['access'];
    onclose: () => void;
  } = $props();

  const copy = $derived(limitCopy(i18n.locale));
  const shared = $derived(providerCopy(i18n.locale));
  const environment = $derived(shared.environments[card.environment] ?? card.environment);
  const id = $derived(`limit-${card.environment}`);

  let dollars = $state<number | null>(null);
  let touched = $state(false);
  let failed = $state<string | null>(null);
  /** What the person is asked to confirm, as it was when they were asked. */
  let review = $state<{ from: number | null; to: number } | null>(null);

  const wanted = $derived(dollarsToMicros(dollars));
  const plan = $derived(planLimit(card, account, access.maximum_micros, review?.to ?? wanted));
  const words = $derived({
    amount: usd(access.maximum_micros),
    left: usd(plan.left),
    reserve: usd(card.outlook.reserve_micros),
  });
  const limitText = (micros: number | null) => (micros === null ? copy.none : usd(micros));
  const focus = (node: HTMLElement) => node.focus();

  function ask(e: SubmitEvent) {
    e.preventDefault();
    touched = true;
    failed = null;
    if (!plan.problem && wanted !== null) review = { from: plan.current, to: wanted };
  }

  async function confirm() {
    if (!review) return;
    const { from, to } = review;
    failed = null;
    const outcome = await adminProvider.changeLimit({ environment: card.environment, currency: 'usd', expected_limit_micros: from, limit_micros: to });
    if (!outcome) return;
    if ('error' in outcome) {
      failed = limitErrorText(outcome.error, copy);
      if (outcome.error instanceof ApiError) review = null;
      return;
    }
    if (outcome.made === 'confirmed') adminToast.push(fillCopy(copy.made, { amount: usd(to) }));
    else adminToast.push(copy.uncertain, 'error');
    onclose();
  }
</script>

<section class="le" aria-labelledby={id} data-testid="admin-limit-editor">
  <h3 {id}>{review ? fillCopy(copy.review, { environment }) : fillCopy(copy.title, { environment })} <InfoTip text={copy.help} /></h3>

  {#if !access.recent}
    <SignInAgain minutes={access.recent_minutes} />
    <button type="button" class="ins-btn" onclick={onclose}>{copy.cancel}</button>
  {:else if review}
    <p class="le-change" data-testid="admin-limit-review"><span>{limitText(review.from)}</span> <span aria-hidden="true">→</span> <strong>{usd(review.to)}</strong> <small>{shared.resets[card.key_limit?.reset ?? 'none']}</small></p>
    <dl>
      <div><dt>{copy.after}</dt><dd>{usd(plan.left)}</dd></div>
      <div><dt>{copy.reserve}</dt><dd>{usd(card.outlook.reserve_micros)}</dd></div>
    </dl>
    {#each plan.notes as note (note)}
      <p class="le-note" data-testid={`admin-limit-note-${note}`}>
        {note === 'other_budget'
          ? fillCopy(copy.otherBudget, { scope: shared.scopes[card.limit!.scope] ?? shared.scopes.other!, left: usd(card.limit!.remaining_micros) })
          : note === 'balance_short'
            ? fillCopy(copy.balanceShort, { balance: usd(account.balance_micros) })
            : fillCopy(copy.stillShort, words)}
      </p>
    {/each}
    {#if failed}<p class="le-bad" role="alert" data-testid="admin-limit-error">{failed}</p>{/if}
    <div class="le-foot">
      <button type="button" class="ins-btn on" onclick={confirm} disabled={!!adminProvider.busy} use:focus data-testid="admin-limit-confirm">{adminProvider.busy === 'limit' ? copy.sending : fillCopy(copy.confirm, { environment })}</button>
      <button type="button" class="ins-btn" onclick={() => (review = null)} disabled={adminProvider.busy === 'limit'} data-testid="admin-limit-back">{copy.back}</button>
    </div>
  {:else}
    <dl>
      <div><dt>{copy.current}</dt><dd data-testid="admin-limit-current">{limitText(plan.current)}</dd></div>
      <div><dt>{copy.period}</dt><dd>{shared.resets[card.key_limit?.reset ?? 'none']}</dd></div>
      <div><dt>{copy.used}</dt><dd>{usd(plan.used)}</dd></div>
      <div><dt>{copy.reserve}</dt><dd>{usd(card.outlook.reserve_micros)}</dd></div>
      {#if account.balance_micros !== null}<div><dt>{copy.balance}</dt><dd>{usd(account.balance_micros)}</dd></div>{/if}
    </dl>
    <form onsubmit={ask} novalidate>
      <label for={`${id}-amount`}>{copy.amount}</label>
      <div class="le-row">
        <input id={`${id}-amount`} class="ins-input" type="number" min="0" step="any" inputmode="decimal" bind:value={dollars} oninput={() => (failed = null)}
          use:focus aria-invalid={touched && !!plan.problem} aria-describedby={`${id}-says`} data-testid="admin-limit-amount" />
        <button type="submit" class="ins-btn on" disabled={!!adminProvider.busy} data-testid="admin-limit-next">{copy.next}</button>
        <button type="button" class="ins-btn" onclick={onclose} data-testid="admin-limit-cancel">{copy.cancel}</button>
      </div>
      <p id={`${id}-says`} class:le-bad={!!failed || (touched && !!plan.problem)} role="status" data-testid="admin-limit-says">
        {#if failed}{failed}
        {:else if plan.problem && (touched || (wanted !== null && plan.problem !== 'same'))}{fillCopy(copy.invalid[plan.problem], words)}
        {:else if wanted !== null}{copy.after}: {usd(plan.left)}
        {:else if access.maximum_micros !== null}{fillCopy(copy.maximum, words)}{/if}
      </p>
    </form>
  {/if}
</section>

<style>
  .le { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 12px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .le h3 { display: flex; align-items: center; gap: 5px; margin: 0; font-size: 0.82rem; font-weight: 600; color: var(--st-text); }
  .le dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px 14px; width: 100%; margin: 0; }
  .le dt { font-size: 0.7rem; color: var(--st-text-2); }
  .le dd { margin: 1px 0 0; font-size: 0.85rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .le form { display: flex; flex-direction: column; gap: 5px; width: 100%; }
  .le label { font-size: 0.74rem; color: var(--st-text-2); }
  .le-row, .le-foot { display: flex; flex-wrap: wrap; gap: 8px; }
  .le-row .ins-input { flex: 0 1 140px; width: 140px; }
  .le .ins-input[aria-invalid='true'] { border-color: var(--st-danger); }
  .le p { margin: 0; font-size: 0.76rem; line-height: 1.5; color: var(--st-text-2); }
  .le .le-bad { color: var(--st-danger); }
  .le .le-note { padding-left: 9px; border-left: 2px solid var(--st-warn); color: var(--st-text); }
  .le .le-change { font-family: var(--st-display); font-size: 1.3rem; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .le-change strong { font-weight: 600; color: var(--st-text); }
  .le-change small { font-family: var(--st-font, inherit); font-size: 0.76rem; }
</style>
