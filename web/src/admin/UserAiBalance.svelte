<script lang="ts">
  import { adminApi, type AdminAiAccount } from '../lib/api/admin';
  import { adminAuth } from './admin-auth.svelte';
  import { adminErrorText } from './error-text';
  import { formatDateTime } from './format';
  import { TOKEN_MICROS, formatBalance, formatTokens } from '../lib/ai/balance-format';
  import { t } from '../lib/i18n';

  let { accountId }: { accountId: string } = $props();

  let account = $state<AdminAiAccount | null>(null);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let tokens = $state<number | null>(null);
  let note = $state('');

  const micros = $derived(tokens === null || !Number.isInteger(tokens) ? NaN : tokens * TOKEN_MICROS);
  const valid = $derived(Number.isFinite(micros) && micros !== 0 && note.trim() !== '');

  async function load(id: string) {
    try {
      account = await adminAuth.call(() => adminApi.aiAccount(id));
      error = null;
    } catch (e) {
      error = adminErrorText(e);
    }
  }

  $effect(() => {
    account = null;
    void load(accountId);
  });

  async function grant(e: SubmitEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    busy = true;
    try {
      await adminAuth.call(() => adminApi.aiGrant(accountId, micros, note.trim()));
      tokens = null;
      note = '';
      await load(accountId);
    } catch (err) {
      error = adminErrorText(err);
    } finally {
      busy = false;
    }
  }
</script>

<h3 class="adm-sub">{t('admin.ai.title')}</h3>
{#if error}<p class="adm-error" role="alert" data-testid="admin-ai-error">{error}</p>{/if}
{#if account}
  <dl class="adm-fields">
    <dt>{t('admin.ai.balance')}</dt>
    <dd class="mono" data-testid="admin-ai-balance">{formatTokens(account.balance_micros, 'en')} <span class="adm-muted">({formatBalance(account.balance_micros, 'en')})</span></dd>
  </dl>

  <form class="adm-ai-grant" onsubmit={grant}>
    <label>
      <span>{t('admin.ai.amount')}</span>
      <input type="number" step="1" bind:value={tokens} disabled={busy} data-testid="admin-ai-amount" />
    </label>
    <label class="adm-ai-note">
      <span>{t('admin.ai.note')}</span>
      <input type="text" maxlength="500" bind:value={note} disabled={busy} data-testid="admin-ai-note" />
    </label>
    <button type="submit" class="adm-btn" disabled={!valid || busy} data-testid="admin-ai-grant">{t('admin.ai.grant')}</button>
  </form>
  <p class="adm-help">{t('admin.ai.grantHelp')}</p>

  {#if account.entries.length > 0}
    <ul class="adm-ai-entries" data-testid="admin-ai-entries">
      {#each account.entries as entry (entry.id)}
        <li>
          <span class="mono">{formatTokens(entry.amount_micros, 'en', entry.amount_micros < 0 ? 'charge' : 'balance')}</span>
          <span>{t(`admin.ai.kind.${entry.kind}`)}{#if entry.note} · {entry.note}{/if}</span>
          <span class="adm-muted">{formatDateTime(entry.inserted_at)}</span>
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  .adm-ai-grant { display: flex; gap: 6px; flex-wrap: wrap; align-items: flex-end; }
  .adm-ai-grant label { display: flex; flex-direction: column; gap: 2px; font-size: 0.72rem; color: var(--st-text-3); }
  .adm-ai-grant input { padding: 4px 6px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text); font: inherit; font-size: 0.8rem; }
  .adm-ai-grant input[type='number'] { width: 9em; }
  .adm-ai-note { flex: 1; min-width: 8em; }
  .adm-ai-entries { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; font-size: 0.76rem; color: var(--st-text); }
  .adm-ai-entries li { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; }
</style>
