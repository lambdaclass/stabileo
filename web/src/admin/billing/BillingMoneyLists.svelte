<script lang="ts">
  import { untrack } from 'svelte';
  import { t, tp } from '../../lib/i18n';
  import { adminBillingApi } from './api';
  import { PAGE_SIZE } from '../list-store.svelte';
  import { adminBilling, billingLists } from './admin-billing.svelte';
  import { credits, date, one } from './format';
  import InfoTip from '../../components/InfoTip.svelte';

  let { kind }: { kind: 'subscriptions' | 'transactions' | 'adjustments' | 'audit' } = $props();

  const list = $derived(billingLists[kind]);
  const statuses: Record<string, string[]> = {
    subscriptions: ['', 'active', 'past_due', 'paused', 'canceled'],
    transactions: ['', 'completed', 'failed', 'past_due', 'ready', 'canceled'],
    adjustments: ['', 'approved', 'pending_approval', 'rejected'],
    audit: [],
  };
  let status = $state('');
  let search = $state('');
  let reason = $state('');
  let partial = $state<Record<string, string>>({});

  $effect(() => {
    const filters = { offset: 0, status: status || undefined, search: search || undefined };
    untrack(() => void list.load(filters));
  });

  const offset = $derived(Number(list.params.offset ?? 0));
  const sim = $derived(adminBilling.overview?.simulator === true && adminBilling.mode === 'test');

  async function refund(id: string) {
    const cents = Number(partial[id]);
    const body = partial[id] ? { type: 'partial', amount: Math.round(cents) } : { type: 'full' };
    if (await adminBilling.change(reason, (r) => adminBillingApi.refund(id, { ...body, reason: r }))) await list.load();
  }

  async function cancel(id: string, immediately: boolean) {
    if (await adminBilling.change(reason, (r) => adminBillingApi.cancelSubscription(id, immediately, r))) await list.load();
  }

  async function simulate(action: string, id: string, body: Record<string, unknown> = {}) {
    if (await adminBilling.run(() => adminBillingApi.simulate(action, id, body))) await list.load();
  }
</script>

<div class="ins-toolbar">
  {#if statuses[kind].length}
    <select class="ins-select" bind:value={status} aria-label={t('adminBilling.status')}>
      {#each statuses[kind] as s (s)}<option value={s}>{s || '—'}</option>{/each}
    </select>
  {/if}
  {#if kind === 'subscriptions' || kind === 'transactions'}
    <input class="ins-input" type="search" placeholder="email" bind:value={search} aria-label="email" />
  {/if}
  {#if adminBilling.manager && kind !== 'audit'}
    <label class="lbl">{t('adminBilling.reason')} <input class="ins-input" bind:value={reason} data-testid="admin-billing-list-reason" /></label>
  {/if}
</div>

<div class="ins-table-wrap">
  <table class="ins-table" data-testid="admin-billing-list-{kind}">
    <thead>
      {#if kind === 'subscriptions'}
        <tr><th>{t('adminBilling.user')}</th><th>{t('adminBilling.product')}</th><th>{t('adminBilling.status')}</th><th>{t('adminBilling.periodEndUtc')}</th><th>{t('adminBilling.actions')}</th></tr>
      {:else if kind === 'transactions'}
        <tr><th>{t('adminBilling.date')} (UTC)</th><th>{t('adminBilling.user')}</th><th>{t('adminBilling.kind')}</th><th>{t('adminBilling.status')}</th><th class="num">{t('adminBilling.amount')}</th><th class="num">{t('adminBilling.credits')}</th><th>{t('adminBilling.actions')}</th></tr>
      {:else if kind === 'adjustments'}
        <tr><th>{t('adminBilling.date')}</th><th>{t('adminBilling.kind')}</th><th>{t('adminBilling.status')}</th><th class="num">{t('adminBilling.amount')}</th><th class="num">{t('adminBilling.credits')}</th><th>ID</th></tr>
      {:else}
        <tr><th>{t('adminBilling.date')}</th><th>{t('adminBilling.action')}</th><th>{t('adminBilling.by')}</th><th>Details</th></tr>
      {/if}
    </thead>
    <tbody>
      {#each list.rows as row (row.id)}
        {#if kind === 'subscriptions'}
          <tr>
            <td>{row.account_email ?? '—'}{#if row.account_name}<span class="ins-sub"> · {row.account_name}</span>{/if}<br /><span class="ins-mono ins-sub">{row.account_id}</span></td>
            <td>{row.plan ?? '—'}</td>
            <td><span class="ins-tag">{row.status}</span>{#if row.cancel_at_period_end}<span class="ins-sub"> · {t('adminBilling.endsNoRenewal')}</span>{/if}</td>
            <td>{date(row.current_period_end)}</td>
            <td class="acts">
              {#if adminBilling.writable && row.status !== 'canceled'}
                <button class="ins-btn" disabled={adminBilling.busy} onclick={() => cancel(row.id, false)} title={t('adminBilling.cancelSubTip')}>{t('adminBilling.cancelSub')}</button>
                <button class="ins-btn" disabled={adminBilling.busy} onclick={() => cancel(row.id, true)} title={t('adminBilling.cancelNowTip')}>{t('adminBilling.cancelNow')}</button>
                <InfoTip text={`${t('adminBilling.cancelSub')}: ${t('adminBilling.cancelSubTip')} ${t('adminBilling.cancelNow')}: ${t('adminBilling.cancelNowTip')}`} />
              {/if}
              {#if sim && row.status !== 'canceled'}
                <button class="ins-btn" onclick={() => simulate('renew', row.id)} data-testid="admin-billing-sim-renew">{t('adminBilling.renew')}</button>
                <button class="ins-btn" onclick={() => simulate('renew', row.id, { outcome: 'declined' })}>{t('adminBilling.renewDeclined')}</button>
                {#if row.status === 'past_due'}<button class="ins-btn" onclick={() => simulate('recover', row.id)}>{t('adminBilling.recover')}</button>{/if}
                {#if row.status === 'active'}<button class="ins-btn" onclick={() => simulate('pause', row.id)} data-testid="admin-billing-sim-pause">{t('adminBilling.pause')}</button>{/if}
                {#if row.status === 'paused'}<button class="ins-btn" onclick={() => simulate('resume', row.id)} data-testid="admin-billing-sim-resume">{t('adminBilling.resume')}</button>{/if}
              {/if}
            </td>
          </tr>
        {:else if kind === 'transactions'}
          <tr>
            <td>{date(row.billed_at ?? row.inserted_at)}</td>
            <td>{row.account_email ?? '—'}<br /><span class="ins-mono ins-sub">{row.account_id}</span></td>
            <td>{row.kind}{row.product ? ` · ${row.product}` : ''}</td>
            <td><span class="ins-tag">{row.status}</span></td>
            <td class="num">{one(row.total, row.currency)}{row.refunded_amount ? ` (−${one(row.refunded_amount, row.currency)})` : ''}</td>
            <td class="num">{credits(row.credits_granted_micros)}</td>
            <td class="acts">
              {#if adminBilling.writable && row.status === 'completed' && row.refunded_amount < row.total}
                <input class="ins-input cents" inputmode="numeric" placeholder={tp('adminBilling.refundUnits', { currency: row.currency ?? '' })} bind:value={partial[row.id]} aria-label={tp('adminBilling.refundUnits', { currency: row.currency ?? '' })} />
                <button class="ins-btn" disabled={adminBilling.busy} onclick={() => refund(row.id)} title={t('adminBilling.refundTip')} data-testid="admin-billing-refund">{t('adminBilling.refund')}</button>
                <InfoTip text={t('adminBilling.refundTip')} />
              {/if}
              {#if sim && row.status === 'completed'}<button class="ins-btn" onclick={() => simulate('chargeback', row.id)}>{t('adminBilling.chargeback')}</button>{/if}
            </td>
          </tr>
        {:else if kind === 'adjustments'}
          <tr>
            <td>{date(row.inserted_at)}</td>
            <td>{row.action} · {row.type}</td>
            <td><span class="ins-tag">{row.status}</span></td>
            <td class="num">{one(row.amount, row.currency)}</td>
            <td class="num">{credits(row.credits_reversed_micros)}</td>
            <td class="ins-mono">{row.external_id}</td>
          </tr>
        {:else}
          <tr>
            <td>{date(row.inserted_at)}</td>
            <td class="ins-mono">{row.action}</td>
            <td>{row.admin ?? '—'}</td>
            <td class="ins-mono details">{JSON.stringify(row.details)}</td>
          </tr>
        {/if}
      {:else}
        <tr><td colspan="6" class="ins-muted">{list.loading ? t('admin.loading') : t('adminBilling.none')}</td></tr>
      {/each}
    </tbody>
  </table>
</div>
<nav class="ins-pager" aria-label={t('admin.users.pagination')}>
  <span>{tp('admin.users.range', { from: list.total ? offset + 1 : 0, to: Math.min(offset + PAGE_SIZE, list.total), total: list.total })}</span>
  <span>
    <button class="ins-btn" disabled={offset === 0} onclick={() => list.load({ offset: Math.max(0, offset - PAGE_SIZE) })}>{t('admin.users.prev')}</button>
    <button class="ins-btn" disabled={offset + PAGE_SIZE >= list.total} onclick={() => list.load({ offset: offset + PAGE_SIZE })}>{t('admin.users.next')}</button>
  </span>
</nav>

<style>
  .lbl { display: inline-flex; gap: 6px; align-items: center; font-size: 0.76rem; color: var(--st-text-2); }
  .acts { display: flex; gap: 4px; flex-wrap: wrap; align-items: center; }
  .cents { flex: 0 0 13rem; width: 13rem; }
  .details { max-width: 32rem; white-space: normal; word-break: break-word; font-size: 0.7rem; }
</style>
