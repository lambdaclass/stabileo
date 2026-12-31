<script lang="ts">
  import InfoTip from '../components/InfoTip.svelte';
  import type { AiLimitAccess, AiLimitRaise, AiProviderCard } from '../lib/api/admin';
  import { i18n } from '../lib/i18n';
  import { adminProvider } from './admin-provider.svelte';
  import { adminToast } from './admin-toast.svelte';
  import { fillCopy } from './autoresearch-copy';
  import { limitCopy } from './limit-copy';
  import { dollarsToMicros, endOfDay, highestRaised, localDate } from './limit-plan';
  import { providerCopy } from './provider-copy';
  import { limitErrorText } from './provider-error';
  import { day, usd } from './provider-text';
  import SignInAgain from './SignInAgain.svelte';

  let { raise, card, access, now }: { raise: AiLimitRaise; card: AiProviderCard; access: AiLimitAccess; now: string } = $props();

  const DAY_MS = 86_400_000;
  const copy = $derived(limitCopy(i18n.locale));
  const environment = $derived(providerCopy(i18n.locale).environments[card.environment] ?? card.environment);
  const dollars = (micros: number | null) => (micros === null ? null : micros / 1_000_000);
  const dateIn = (days: number) => localDate(Date.parse(now) + days * DAY_MS);

  // svelte-ignore state_referenced_locally
  let draft = $state({
    trigger: dollars(raise.trigger_micros),
    step: dollars(raise.step_micros),
    cap: dollars(raise.period_cap_micros),
    expires: raise.expires_at && raise.expires_at > now ? localDate(Date.parse(raise.expires_at)) : dateIn(30),
  });
  let touched = $state(false);
  let reviewing = $state(false);
  let failed = $state<string | null>(null);

  const terms = $derived.by(() => {
    const [trigger, step, cap] = [draft.trigger, draft.step, draft.cap].map(dollarsToMicros);
    if (!trigger || !step || !cap || Math.min(trigger, step, cap) < 1_000_000 || cap < step) return null;
    const expires_at = endOfDay(draft.expires, Date.parse(now));
    return expires_at && { trigger, step, cap, expires_at };
  });
  const words = $derived(terms && { environment, step: usd(terms.step), trigger: usd(terms.trigger), cap: usd(terms.cap), date: day(terms.expires_at) });

  function ask(e: SubmitEvent) {
    e.preventDefault();
    touched = true;
    failed = null;
    reviewing = terms !== null;
  }

  async function authorize() {
    if (!terms) return;
    const error = await adminProvider.authorizeRaise({ environment: card.environment, trigger_micros: terms.trigger, step_micros: terms.step, period_cap_micros: terms.cap, expires_at: terms.expires_at });
    reviewing = false;
    if (error) failed = limitErrorText(error, copy);
    else adminToast.push(copy.authorized);
  }

  async function stop() {
    const error = await adminProvider.stopRaise();
    if (error) adminToast.push(limitErrorText(error, copy), 'error');
    else adminToast.push(copy.stopped);
  }
</script>

<div class="lr">
  {#if raise.enabled}
    <p class="lr-now" class:warn={raise.state === 'stopped'} data-testid="admin-raise-state">
      {raise.state === 'stopped' ? fillCopy(copy.raiseStopped, { reason: copy.reasons[raise.reason ?? ''] ?? '—' }) : fillCopy(copy.raiseOn, { date: day(raise.expires_at), raised: usd(raise.raised_micros), cap: usd(raise.period_cap_micros) })}
      {#if access.allowed}<button type="button" class="ins-btn" onclick={stop} disabled={!!adminProvider.busy} data-testid="admin-raise-stop">{copy.stop}</button>{/if}
    </p>
  {/if}

  {#if !raise.possible}
    <p data-testid="admin-raise-impossible">{copy.raiseImpossible}</p>
  {:else if !access.allowed}
    <p>{copy.readOnlyPerson}</p>
  {:else if !access.recent}
    <SignInAgain minutes={access.recent_minutes} />
  {:else if reviewing && terms && words}
    <p class="lr-review" data-testid="admin-raise-review">{fillCopy(copy.raiseReview, words)}
      {#if card.key_limit}{fillCopy(copy.raiseWorst, { amount: usd(highestRaised(card.key_limit.limit_micros, terms.step, terms.cap, raise.raised_micros, access.maximum_micros)) })}{/if}</p>
    <div class="lr-foot">
      <button type="button" class="ins-btn on" onclick={authorize} disabled={!!adminProvider.busy} data-testid="admin-raise-authorize">{copy.authorize}</button>
      <button type="button" class="ins-btn" onclick={() => (reviewing = false)} disabled={!!adminProvider.busy}>{copy.back}</button>
    </div>
  {:else}
    <form onsubmit={ask} novalidate data-testid="admin-raise-form">
      <div class="lr-grid">
        {#each ['trigger', 'step', 'cap'] as const as key (key)}
          <div>
            <span class="lr-label"><label for={`raise-${key}`}>{copy.fields[key]}</label> <InfoTip text={copy.fieldsHelp[key]} /></span>
            <input id={`raise-${key}`} class="ins-input" type="number" min="1" step="any" inputmode="decimal" bind:value={draft[key]} data-testid={`admin-raise-${key}`} />
          </div>
        {/each}
        <div>
          <span class="lr-label"><label for="raise-expires">{copy.fields.expires}</label> <InfoTip text={copy.fieldsHelp.expires} /></span>
          <input id="raise-expires" class="ins-input" type="date" min={dateIn(1)} max={dateIn(89)} bind:value={draft.expires} data-testid="admin-raise-expires" />
        </div>
      </div>
      <div class="lr-foot">
        <button type="submit" class="ins-btn" disabled={!!adminProvider.busy} data-testid="admin-raise-next">{copy.next}</button>
        {#if failed}<span class="lr-bad" role="alert" data-testid="admin-raise-error">{failed}</span>
        {:else if touched && !terms}<span class="lr-bad" role="status">{copy.raiseInvalid}</span>{/if}
      </div>
    </form>
  {/if}
</div>

<style>
  .lr { display: flex; flex-direction: column; gap: 12px; }
  .lr p { margin: 0; font-size: 0.8rem; line-height: 1.5; color: var(--st-text-2); }
  .lr .lr-now { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; color: var(--st-text); }
  .lr-now button { margin-left: auto; }
  .lr .lr-now.warn { padding-left: 9px; border-left: 2px solid var(--st-warn); }
  .lr .lr-review { color: var(--st-text); }
  .lr form { display: flex; flex-direction: column; gap: 10px; }
  .lr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; align-items: end; }
  .lr-grid > div { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .lr-label { display: inline-flex; align-items: center; gap: 4px; font-size: 0.74rem; color: var(--st-text-2); }
  .lr-grid .ins-input { flex: none; width: 100%; box-sizing: border-box; }
  .lr-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .lr-bad { font-size: 0.76rem; color: var(--st-danger); }
</style>
