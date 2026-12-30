<script lang="ts">
  import { untrack } from 'svelte';
  import { authStore } from '../../lib/store/auth.svelte';
  import { privacyApi, type ErasureImpact, type ErasureReceipt } from '../../lib/api/privacy';
  import { errorText } from '../../lib/api/error-text';
  import { ApiError } from '../../lib/api/client';
  import { GoogleSignInError } from '../../lib/auth/google-popup';
  import { receiptText, downloadText } from '../../lib/privacy/receipt';
  import { t, tp, i18n } from '../../lib/i18n';

  let {
    open = $bindable(false),
    ondownloadprojects,
  }: { open?: boolean; ondownloadprojects?: () => void } = $props();

  type Step =
    | { kind: 'loading' }
    | { kind: 'review'; impact: ErasureImpact }
    | { kind: 'waiting'; impact: ErasureImpact; cancel: () => void }
    | { kind: 'done'; receipt: ErasureReceipt }
    | { kind: 'failed'; message: string };

  let step = $state<Step>({ kind: 'loading' });
  let understood = $state(false);
  let error = $state<string | null>(null);
  let email = $state('');

  $effect(() => {
    if (!open) return;
    untrack(() => {
      understood = false;
      error = null;
      email = authStore.account?.email ?? '';
      step = { kind: 'loading' };
      privacyApi.impact().then(
        (impact) => { if (open) step = { kind: 'review', impact }; },
        (e) => { if (open) step = { kind: 'failed', message: errorText(e) }; },
      );
    });
  });

  const count = (impact: ErasureImpact, key: string) => impact.categories.find((c) => c.key === key)?.count ?? 0;

  const lines = (impact: ErasureImpact) =>
    [
      ['projects', count(impact, 'projects_active')],
      ['assignments', count(impact, 'assignments')],
      ['feedback', count(impact, 'feedback')],
      ['sessions', count(impact, 'sessions')],
    ].filter(([, n]) => (n as number) > 0) as [string, number][];

  const shared = (impact: ErasureImpact) =>
    impact.reviews.some((r) => r === 'third_party_attempts' || r === 'attempts_in_other_assignments');

  const finished = (r: ErasureReceipt) => r.confirmed && (r.status === 'executed' || r.status === 'closed');
  const canErase = (impact: ErasureImpact) => impact.self_service && impact.account.google && !impact.blockers.length;

  function close() {
    if (step.kind === 'waiting') step.cancel();
    open = false;
  }

  async function confirm() {
    if (step.kind !== 'review' || !understood) return;
    error = null;
    const impact = step.impact;
    const attempt = authStore.reauthenticate();
    step = { kind: 'waiting', impact, cancel: attempt.cancel };
    try {
      const code = await attempt.result;
      const receipt = await authStore.eraseAccount(code);
      step = { kind: 'done', receipt };
    } catch (e) {
      step = { kind: 'review', impact };
      if (e instanceof GoogleSignInError && e.code === 'cancelled') return;
      if (e instanceof GoogleSignInError || (e instanceof ApiError && e.code === 'reauth_required')) error = t('account.delete.err.reauth');
      else if (e instanceof ApiError && e.code === 'blocked') error = t('account.delete.blocked');
      else error = errorText(e);
    }
  }

  function download(receipt: ErasureReceipt) {
    downloadText(
      `stabileo-${receipt.reference}.txt`,
      receiptText({
        title: t('account.delete.receiptTitle'),
        reference: receipt.reference,
        receivedAt: receipt.received_at,
        status: t(`account.delete.status.${receipt.status === 'executed' && !receipt.confirmed ? 'restricted' : receipt.status}`),
        email,
        locale: i18n.locale,
        extra: [t('account.delete.otherDevices')],
      }),
    );
  }
</script>

{#if open}
  <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
  <div class="del-overlay" onclick={() => step.kind !== 'waiting' && close()} onkeydown={(e) => e.key === 'Escape' && close()}>
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
    <div class="del" onclick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="del-title" data-testid="delete-account-dialog">
      {#if step.kind === 'done'}
        {@const r = step.receipt}
        <h3 class="del-title" id="del-title">{finished(r) ? t('account.delete.done.title') : t('account.delete.partial.title')}</h3>
        <p class="del-lede" data-testid="delete-account-result" data-status={r.status} data-confirmed={r.confirmed}>
          {finished(r) ? t('account.delete.done.body') : r.status === 'needs_review' && r.review_reasons.some((x) => x !== 'ai_purchases') ? t('account.delete.review.body') : t('account.delete.pending.body')}
        </p>
        <p class="del-ref">{t('account.delete.reference')} <strong data-testid="delete-account-reference">{r.reference}</strong></p>
        <p class="del-hint">{t('account.delete.otherDevices')}</p>
        <div class="del-footer">
          <button type="button" class="del-btn" onclick={() => download(r)} data-testid="delete-account-receipt">{t('account.delete.downloadReceipt')}</button>
          <button type="button" class="del-btn del-primary" onclick={close}>{t('account.close')}</button>
        </div>
      {:else}
        <h3 class="del-title" id="del-title">{t('account.delete.title')}</h3>
        <p class="del-lede">{t('account.delete.lede')}</p>

        {#if step.kind === 'loading'}
          <p class="del-hint" role="status">{t('account.delete.loading')}</p>
        {:else if step.kind === 'failed'}
          <p class="del-error" role="alert">{step.message}</p>
          <p class="del-hint">{t('account.delete.alternative')}</p>
        {:else}
          {@const impact = step.impact}
          {#if lines(impact).length}
            <ul class="del-list" data-testid="delete-account-counts">
              {#each lines(impact) as [key, n] (key)}<li>{tp(`account.delete.count.${key}`, { count: n })}</li>{/each}
            </ul>
          {/if}
          {#if shared(impact)}<p class="del-note" data-testid="delete-account-shared">{t('account.delete.shared')}</p>{/if}
          {#if impact.warnings.some((code) => code === 'subscription_ends_now')}<p class="del-note" data-testid="delete-account-subscription">{t('account.delete.subscription')}</p>{/if}
          {#if impact.reviews.includes('ai_purchases')}<p class="del-note" data-testid="delete-account-purchases">{t('account.delete.purchases')}</p>{/if}
          {#if impact.blockers.length}
            <p class="del-error" role="alert" data-testid="delete-account-blocked">{t('account.delete.blocked')}</p>
          {:else if !impact.self_service}
            <p class="del-note" data-testid="delete-account-by-mail">{t('account.delete.byMail')}</p>
          {:else if !impact.account.google}
            <p class="del-note" data-testid="delete-account-no-google">{t('account.delete.noGoogle')}</p>
          {:else}
            <p class="del-hint">{t('account.delete.keeps')}</p>
            {#if ondownloadprojects && count(impact, 'projects_active') > 0}
              <button type="button" class="del-link" onclick={ondownloadprojects} data-testid="delete-account-download-projects">{t('account.delete.downloadFirst')}</button>
            {/if}
            <label class="del-check">
              <input type="checkbox" bind:checked={understood} disabled={step.kind === 'waiting'} data-testid="delete-account-understood" />
              <span>{t('account.delete.confirm')}</span>
            </label>
          {/if}
          {#if step.kind === 'waiting'}<p class="del-hint" role="status">{t('account.delete.waiting')}</p>{/if}
          {#if error}<p class="del-error" role="alert" data-testid="delete-account-error">{error}</p>{/if}
          {#if impact.self_service}<p class="del-hint">{t('account.delete.alternative')}</p>{/if}
        {/if}

        <div class="del-footer">
          <button type="button" class="del-btn" onclick={close} data-testid="delete-account-cancel">{t('account.delete.cancel')}</button>
          {#if step.kind === 'review' || step.kind === 'waiting'}
            {#if canErase(step.impact)}
              <button type="button" class="del-btn del-danger" onclick={confirm} disabled={!understood || step.kind === 'waiting'} data-testid="delete-account-confirm">
                {step.kind === 'waiting' ? t('account.working') : t('account.delete.continue')}
              </button>
            {/if}
          {/if}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .del-overlay { position: fixed; inset: 0; background: color-mix(in srgb, var(--st-bg) 72%, transparent); display: flex; align-items: center; justify-content: center; z-index: 1000; }
  .del { width: min(480px, calc(100vw - 32px)); max-height: calc(100vh - 48px); overflow-y: auto; padding: 18px; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .del-title { margin: 0 0 6px; font-size: 0.95rem; font-weight: 600; color: var(--st-text); }
  .del-lede { margin: 0 0 12px; font-size: 0.74rem; line-height: 1.5; color: var(--st-text-2); }
  .del-list { margin: 0 0 10px; padding-left: 18px; font-size: 0.72rem; color: var(--st-text-2); line-height: 1.6; }
  .del-note { margin: 0 0 10px; padding: 8px 10px; font-size: 0.7rem; line-height: 1.5; color: var(--st-text-2); background: color-mix(in srgb, var(--st-warn) 12%, var(--st-surface-2)); border-radius: var(--st-radius); }
  .del-hint { margin: 0 0 10px; font-size: 0.66rem; line-height: 1.5; color: var(--st-text-3); }
  .del-error { margin: 0 0 10px; font-size: 0.7rem; color: var(--st-danger); }
  .del-ref { margin: 0 0 10px; font-size: 0.74rem; color: var(--st-text-2); }
  .del-ref strong { font-family: var(--st-mono, monospace); color: var(--st-text); letter-spacing: 0.04em; }
  .del-check { display: flex; align-items: flex-start; gap: 8px; margin: 6px 0 10px; font-size: 0.72rem; color: var(--st-text); line-height: 1.4; }
  .del-check input { margin-top: 2px; }
  .del-link { padding: 0; margin: 0 0 8px; background: none; border: none; color: var(--st-interactive, var(--st-accent)); font-size: 0.7rem; cursor: pointer; text-decoration: underline; }
  .del-footer { display: flex; justify-content: space-between; gap: 6px; padding-top: 12px; border-top: 1px solid var(--st-hair); }
  .del-btn { padding: 6px 11px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text-2); font-size: 0.72rem; cursor: pointer; }
  .del-btn:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .del-btn:disabled { opacity: 0.45; cursor: default; }
  .del-btn:focus-visible, .del-link:focus-visible, .del-check input:focus-visible { outline: 2px solid var(--st-accent); outline-offset: 2px; }
  .del-primary { background: color-mix(in srgb, var(--st-accent) 18%, var(--st-surface-2)); color: var(--st-text); font-weight: 600; }
  .del-danger { background: color-mix(in srgb, var(--st-danger) 22%, var(--st-surface-2)); border-color: color-mix(in srgb, var(--st-danger) 60%, transparent); color: var(--st-text); font-weight: 600; }
</style>
