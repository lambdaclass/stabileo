<script lang="ts">
  import { untrack } from 'svelte';
  import { t, tp } from '../../lib/i18n';
  import InfoTip from '../../components/InfoTip.svelte';
  import { adminBillingApi } from './api';
  import { adminBilling, billingLists } from './admin-billing.svelte';
  import { date, one } from './format';
  import { failingChecks, issueKey, reportLines, safeDetails, type Evidence, type ReconcileReport } from './describe';

  const issues = billingLists.issues;
  const events = billingLists.events;
  const refunds = billingLists.refundRequests;
  let notes = $state<Record<string, string>>({});
  let report = $state<ReconcileReport | null>(null);
  let evidence = $state<Record<string, Evidence>>({});
  let settleReason = $state('');

  $effect(() => {
    untrack(() => {
      void issues.load({ offset: 0, status: 'open' });
      void events.load({ offset: 0, status: 'failed' });
      void refunds.load({ offset: 0, status: 'uncertain' });
    });
  });

  async function resolve(id: string, status: 'resolved' | 'ignored') {
    if (await adminBilling.run(() => adminBillingApi.resolveIssue(id, notes[id] ?? '', status))) await issues.load();
  }

  async function showEvidence(id: string) {
    const found = await adminBilling.run(() => adminBillingApi.issueEvidence(id));
    if (found) evidence = { ...evidence, [id]: found };
  }

  async function closeVerified(id: string) {
    if (await adminBilling.change('close on evidence', () => adminBillingApi.closeVerified(id))) await issues.load();
  }

  async function retry(id: string) {
    if (await adminBilling.change('retry event', () => adminBillingApi.retryEvent(id))) await Promise.all([events.load(), issues.load()]);
  }

  async function settle(id: string) {
    if (await adminBilling.change(settleReason, (r) => adminBillingApi.settleRefundRequest(id, r))) await refunds.load();
  }

  async function reconcile() {
    report = await adminBilling.run(() => adminBillingApi.reconcile());
    await Promise.all([issues.load(), events.load(), refunds.load()]);
  }

  async function flush() {
    await adminBilling.run(() => adminBillingApi.flush());
    await events.load();
  }
</script>

<div class="ins-toolbar">
  {#if adminBilling.manager}<button class="ins-btn" disabled={adminBilling.busy} onclick={reconcile} data-testid="admin-billing-reconcile">{t('adminBilling.reconcile')}</button>{/if}
  {#if adminBilling.overview?.simulator && adminBilling.manager}<button class="ins-btn" onclick={flush}>{t('adminBilling.flush')}</button>{/if}
  <InfoTip text={t('adminBilling.utcTip')} />
</div>
{#if report}
  <ul class="report" data-testid="admin-billing-report">
    {#each reportLines(report) as line (line.key)}<li class="tone-{line.tone}">{tp(line.key, line.params)}</li>{/each}
  </ul>
{/if}

<h2 class="ins-h">{t('adminBilling.issues')}</h2>
<div class="ins-table-wrap">
  <table class="ins-table" data-testid="admin-billing-issues">
    <tbody>
      {#each issues.rows as issue (issue.id)}
        <tr>
          <td>{date(issue.inserted_at)}</td>
          <td>
            <span class="ins-tag">{issue.kind}</span>
            <p class="what">{t(issueKey(issue.kind))}</p>
            {#if issue.details?.recovery}<p class="what">{issue.details.recovery}</p>{/if}
            <details><summary>{t('adminBilling.details')}</summary><pre class="ins-mono small">{safeDetails(issue.details)}</pre></details>
            {#if evidence[issue.id]}
              {@const ev = evidence[issue.id]}
              <p class="what tone-{ev.closable ? 'ok' : 'warn'}" data-testid="admin-billing-evidence">
                {ev.closable ? t('adminBilling.closable') : tp('adminBilling.notClosable', { checks: failingChecks(ev).join(', ') })}
              </p>
            {/if}
          </td>
          <td class="ins-mono">{issue.external_id}</td>
          <td>{issue.email ?? '—'}</td>
          <td class="acts">
            {#if issue.kind === 'unexpected_transaction'}
              <button class="ins-btn" disabled={adminBilling.busy} onclick={() => showEvidence(issue.id)} data-testid="admin-billing-show-evidence">{t('adminBilling.evidence')}</button>
              {#if adminBilling.writable && evidence[issue.id]?.closable}
                <button class="ins-btn" disabled={adminBilling.busy} onclick={() => closeVerified(issue.id)} data-testid="admin-billing-close-verified">{t('adminBilling.closeVerified')}</button>
              {/if}
            {/if}
            {#if adminBilling.manager}
              <input class="ins-input note" placeholder={t('adminBilling.note')} bind:value={notes[issue.id]} aria-label={t('adminBilling.note')} />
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
          <td>
            {#if adminBilling.writable}
              <button class="ins-btn" disabled={adminBilling.busy} onclick={() => retry(event.id)} title={t('adminBilling.retryTip')} data-testid="admin-billing-retry">{t('adminBilling.retry')}</button>
            {/if}
          </td>
        </tr>
      {:else}
        <tr><td class="ins-muted">{t('adminBilling.none')}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<h2 class="ins-h">{t('adminBilling.refundRequests')} <InfoTip text={t('adminBilling.refundRequestsTip')} /></h2>
{#if adminBilling.writable && refunds.rows.length}
  <div class="ins-toolbar"><label class="lbl">{t('adminBilling.reason')} <input class="ins-input" bind:value={settleReason} /></label></div>
{/if}
<div class="ins-table-wrap">
  <table class="ins-table" data-testid="admin-billing-refund-requests">
    <tbody>
      {#each refunds.rows as req (req.id)}
        <tr>
          <td>{date(req.inserted_at)}</td>
          <td><span class="ins-tag">{req.status}</span></td>
          <td class="ins-mono">{req.transaction_external_id}</td>
          <td class="num">{req.type === 'full' ? req.type : one(req.amount, req.currency)}</td>
          <td>{req.requested_by ?? '—'}</td>
          <td class="ins-mono small">{req.error ?? ''}</td>
          <td>
            {#if adminBilling.writable}
              <button class="ins-btn" disabled={adminBilling.busy} onclick={() => settle(req.id)}>{t('adminBilling.settleNotSent')}</button>
            {/if}
          </td>
        </tr>
      {:else}
        <tr><td class="ins-muted">{t('adminBilling.none')}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .acts { display: flex; gap: 4px; flex-wrap: wrap; align-items: center; }
  .acts .note { flex: 0 1 12rem; }
  .small { font-size: 0.7rem; max-width: 26rem; white-space: pre-wrap; word-break: break-word; margin: 4px 0 0; }
  .what { margin: 4px 0 0; font-size: 0.74rem; color: var(--st-text-2); max-width: 34rem; }
  .report { margin: 0 0 12px; padding-left: 18px; font-size: 0.76rem; display: flex; flex-direction: column; gap: 2px; }
  .tone-warn { color: var(--st-warn); }
  .tone-ok { color: var(--st-ok); }
  .lbl { display: inline-flex; gap: 6px; align-items: center; font-size: 0.76rem; color: var(--st-text-2); }
  details summary { cursor: pointer; font-size: 0.72rem; color: var(--st-text-3); margin-top: 4px; }
</style>
