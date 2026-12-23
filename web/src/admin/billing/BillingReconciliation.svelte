<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../lib/i18n';
  import { adminBillingApi } from './api';
  import { adminBilling, billingLists } from './admin-billing.svelte';
  import { date } from './format';

  const issues = billingLists.issues;
  const events = billingLists.events;
  let notes = $state<Record<string, string>>({});
  let report = $state<Record<string, number> | null>(null);

  $effect(() => {
    untrack(() => {
      void issues.load({ offset: 0, status: 'open' });
      void events.load({ offset: 0, status: 'failed' });
    });
  });

  async function resolve(id: string, status: 'resolved' | 'ignored') {
    if (await adminBilling.run(() => adminBillingApi.resolveIssue(id, notes[id] ?? '', status))) await issues.load();
  }

  async function reconcile() {
    report = await adminBilling.run(() => adminBillingApi.reconcile());
    await Promise.all([issues.load(), events.load()]);
  }

  async function flush() {
    await adminBilling.run(() => adminBillingApi.flush());
    await events.load();
  }
</script>

<div class="ins-toolbar">
  {#if adminBilling.manager}<button class="ins-btn" disabled={adminBilling.busy} onclick={reconcile} data-testid="admin-billing-reconcile">{t('adminBilling.reconcile')}</button>{/if}
  {#if adminBilling.overview?.simulator && adminBilling.manager}<button class="ins-btn" onclick={flush}>{t('adminBilling.flush')}</button>{/if}
  {#if report}<span class="ins-mono ins-sub">{JSON.stringify(report)}</span>{/if}
</div>

<h2 class="ins-h">{t('adminBilling.issues')}</h2>
<div class="ins-table-wrap">
  <table class="ins-table" data-testid="admin-billing-issues">
    <tbody>
      {#each issues.rows as issue (issue.id)}
        <tr>
          <td>{date(issue.inserted_at)}</td>
          <td><span class="ins-tag">{issue.kind}</span></td>
          <td class="ins-mono">{issue.external_id}</td>
          <td>{issue.email ?? '—'}</td>
          <td class="ins-mono small">{JSON.stringify(issue.details)}</td>
          <td class="acts">
            {#if adminBilling.manager}
              <input class="ins-input" placeholder={t('adminBilling.note')} bind:value={notes[issue.id]} aria-label={t('adminBilling.note')} />
              <button class="ins-btn" disabled={!notes[issue.id] || adminBilling.busy} onclick={() => resolve(issue.id, 'resolved')}>{t('adminBilling.resolve')}</button>
              <button class="ins-btn" disabled={!notes[issue.id] || adminBilling.busy} onclick={() => resolve(issue.id, 'ignored')}>{t('adminBilling.ignore')}</button>
            {/if}
          </td>
        </tr>
      {:else}
        <tr><td class="ins-muted">{t('adminBilling.none')}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<h2 class="ins-h">{t('adminBilling.events')}</h2>
<div class="ins-table-wrap">
  <table class="ins-table">
    <tbody>
      {#each events.rows as event (event.id)}
        <tr>
          <td>{date(event.inserted_at)}</td>
          <td class="ins-mono">{event.event_type}</td>
          <td class="ins-mono">{event.external_id}</td>
          <td>{event.attempts}×</td>
          <td class="ins-mono small">{event.last_error}</td>
        </tr>
      {:else}
        <tr><td class="ins-muted">{t('adminBilling.none')}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .acts { display: flex; gap: 4px; flex-wrap: wrap; }
  .small { font-size: 0.7rem; max-width: 26rem; white-space: normal; word-break: break-word; }
</style>
