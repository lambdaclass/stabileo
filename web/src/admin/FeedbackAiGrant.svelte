<script lang="ts">
  import { adminApi, type AdminFeedback } from '../lib/api/admin';
  import { TOKEN_MICROS, formatTokens } from '../lib/ai/balance-format';
  import { adminAuth } from './admin-auth.svelte';
  import { adminErrorText } from './error-text';
  import { adminRoute, PAGE_PATHS } from './admin-route.svelte';
  import { grantRequestedTokens, TRIAL_PRESETS_TOKENS } from './feedback-ai-grant';
  import { tp, t } from '../lib/i18n';

  let { request, accountId }: { request: AdminFeedback; accountId: string } = $props();

  let balance = $state<number | null>(null);
  let custom = $state<number | null>(null);
  let busy = $state(false);
  let error = $state<string | null>(null);
  let granted = $state<{ amount: number; balance: number } | null>(null);

  const customMicros = $derived(custom === null || !Number.isInteger(custom) ? NaN : custom * TOKEN_MICROS);
  const customValid = $derived(Number.isFinite(customMicros) && customMicros > 0);
  const userHref = $derived(`${PAGE_PATHS.users}?user=${encodeURIComponent(accountId)}`);
  const tokens = (micros: number) => formatTokens(micros, 'en');

  $effect(() => {
    const id = accountId;
    balance = null;
    granted = null;
    void adminAuth.call(() => adminApi.aiAccount(id)).then(
      (account) => { if (id === accountId) balance = account.balance_micros; },
      (e) => { if (id === accountId) error = adminErrorText(e); },
    );
  });

  async function grant(micros: number) {
    if (busy || micros <= 0) return;
    busy = true;
    error = null;
    try {
      const { entry, closeError } = await grantRequestedTokens(request, micros);
      balance = entry.balance_after_micros;
      granted = { amount: micros, balance: entry.balance_after_micros };
      custom = null;
      if (closeError) error = adminErrorText(closeError);
    } catch (e) {
      error = adminErrorText(e);
    } finally {
      busy = false;
    }
  }

  function openUser(e: MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    adminRoute.open(userHref);
  }
</script>

<div class="fb-grant" data-testid="admin-feedback-ai-grant">
  <span class="fb-grant-balance" data-testid="admin-feedback-ai-balance">
    {balance === null ? t('admin.loading') : tp('admin.ai.request.balance', { amount: tokens(balance) })}
  </span>
  {#each TRIAL_PRESETS_TOKENS as n (n)}
    <button type="button" class="ins-btn" disabled={busy || balance === null} onclick={() => grant(n * TOKEN_MICROS)} data-testid={`admin-feedback-ai-add-${n}`}>
      {tp('admin.ai.request.add', { amount: tokens(n * TOKEN_MICROS) })}
    </button>
  {/each}
  <form class="fb-grant-custom" onsubmit={(e) => { e.preventDefault(); if (customValid) void grant(customMicros); }}>
    <input type="number" min="1" step="1" placeholder={t('admin.ai.request.custom')} aria-label={t('admin.ai.request.custom')} bind:value={custom} disabled={busy} data-testid="admin-feedback-ai-custom" />
    <button type="submit" class="ins-btn" disabled={busy || !customValid || balance === null} data-testid="admin-feedback-ai-custom-add">{t('admin.ai.grant')}</button>
  </form>
  <a href={userHref} onclick={openUser} data-testid="admin-feedback-ai-user">{t('admin.ai.request.user')}</a>
  {#if granted}
    <p class="fb-grant-done" role="status" data-testid="admin-feedback-ai-done">
      {tp('admin.ai.request.done', { amount: tokens(granted.amount), balance: tokens(granted.balance) })}
    </p>
  {/if}
  {#if error}<p class="fb-grant-error" role="alert">{error}</p>{/if}
</div>

<style>
  .fb-grant {
    margin-top: 8px;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 0.76rem;
  }
  .fb-grant-balance { font-family: var(--st-mono); color: var(--st-text); margin-right: 4px; }
  .fb-grant-custom { display: flex; gap: 4px; }
  .fb-grant-custom input {
    width: 10em;
    padding: 4px 6px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font: inherit;
  }
  .fb-grant-done { flex-basis: 100%; margin: 2px 0 0; color: var(--st-ok); }
  .fb-grant-error { flex-basis: 100%; margin: 2px 0 0; color: var(--st-danger); }
</style>
