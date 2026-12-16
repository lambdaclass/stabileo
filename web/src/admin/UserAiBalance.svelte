<script lang="ts">
  import { adminApi, type AdminAiAccount } from '../lib/api/admin';
  import { adminAuth } from './admin-auth.svelte';
  import { adminErrorText } from './error-text';
  import { formatDateTime } from './format';
  import { formatBalance, formatTokens } from '../lib/ai/balance-format';
  import { changeBalance, type BalanceMode } from './ai-balance-action';
  import { t } from '../lib/i18n';

  let { accountId }: { accountId: string } = $props();

  let account = $state<AdminAiAccount | null>(null);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let tokens = $state<number | null>(null);
  let note = $state('');
  let mode = $state<BalanceMode>('add');

  const valid = $derived(tokens !== null && Number.isInteger(tokens) && (mode === 'add' ? tokens !== 0 : tokens >= 0) && note.trim() !== '');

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
      await changeBalance({ id: accountId, request_id: account?.request?.id, balance_micros: account?.balance_micros }, mode, tokens!, note.trim());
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

<section class="adm-ai" data-testid="admin-ai-section">
<h3 class="adm-sub">{t('admin.ai.title')}</h3>
{#if error}<p class="adm-error" role="alert" data-testid="admin-ai-error">{error}</p>{/if}
{#if account}
  <dl class="adm-fields">
    <dt>{t('admin.ai.balance')}</dt>
    <dd class="mono" data-testid="admin-ai-balance">{formatTokens(account.balance_micros, 'en')} <span class="adm-muted">({formatBalance(account.balance_micros, 'en')})</span></dd>
    <dt>{t('admin.aiPage.requested')}</dt>
    <dd data-testid="admin-ai-open-request">
      {#if account.request}
        {formatDateTime(account.request.inserted_at)}{#if account.request.message}<span class="adm-muted adm-ai-msg">{account.request.message}</span>{/if}
      {:else}—{/if}
    </dd>
  </dl>

  <form class="adm-ai-grant" onsubmit={grant}>
    <label>
      <span>{t('admin.aiPage.mode')}</span>
      <select bind:value={mode} disabled={busy} data-testid="admin-ai-grant-mode">
        <option value="add">{t('admin.aiPage.mode.add')}</option>
        <option value="set">{t('admin.aiPage.mode.set')}</option>
      </select>
    </label>
    <label>
      <span>{mode === 'add' ? t('admin.ai.amount') : t('admin.aiPage.tokens')}</span>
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
          <span>{t(`admin.ai.kind.${entry.kind}`)}{#if entry.note}{' · '}{entry.note}{/if}</span>
          <span class="adm-muted">{formatDateTime(entry.inserted_at)}</span>
        </li>
      {/each}
    </ul>
  {/if}
{/if}
</section>

<style>
  .adm-ai { display: flex; flex-direction: column; gap: 10px; }
  .adm-sub { margin: 6px 0 -4px; padding-top: 10px; border-top: 1px solid var(--st-hair); color: var(--st-text); font-size: 0.8rem; font-weight: 600; }
  .adm-fields { display: grid; grid-template-columns: 11.5rem 1fr; gap: 7px 14px; margin: 0; font-size: 0.8rem; }
  .adm-fields dt { color: var(--st-text-2); font-size: 0.66rem; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; padding-top: 2px; }
  .adm-fields dd { margin: 0; color: var(--st-text); word-break: break-word; }
  .mono { font-family: var(--st-mono); font-size: 0.74rem; }
  .adm-muted { margin: 0; font-size: 0.74rem; color: var(--st-text-2); }
  .adm-ai-msg { display: block; }
  .adm-error { margin: 0; font-size: 0.78rem; color: var(--st-danger); }
  .adm-help { margin: 0; font-size: 0.74rem; line-height: 1.5; color: var(--st-text-2); }
  .adm-btn { padding: 6px 12px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text-2); font-size: 0.76rem; font-weight: 600; cursor: pointer; }
  .adm-btn:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .adm-btn:disabled { opacity: 0.45; cursor: default; }
  .adm-ai-grant { display: flex; gap: 6px; flex-wrap: wrap; align-items: flex-end; }
  .adm-ai-grant label { display: flex; flex-direction: column; gap: 2px; font-size: 0.72rem; color: var(--st-text-3); }
  .adm-ai-grant input { padding: 4px 6px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text); font: inherit; font-size: 0.8rem; }
  .adm-ai-grant input[type='number'] { width: 9em; }
  .adm-ai-grant select { padding: 4px 6px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text); font: inherit; font-size: 0.8rem; }
  .adm-ai-note { flex: 1; min-width: 8em; }
  .adm-ai-entries { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; font-size: 0.76rem; color: var(--st-text); }
  .adm-ai-entries li { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; }
</style>
