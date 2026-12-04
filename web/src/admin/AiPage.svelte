<script lang="ts">
  import { onMount } from 'svelte';
  import { adminAiOverview, adminAiPayments, adminAiUsers } from './admin-ai.svelte';
  import { aiTotals, aiTotalsByModel, perMillionTokens } from './ai-totals';
  import { PAGE_SIZE } from './list-store.svelte';
  import { adminErrorText } from './error-text';
  import { formatDateTime } from './format';
  import { formatBalance } from '../lib/ai/balance-format';
  import { t, tp } from '../lib/i18n';

  const PROVIDER_NAMES: Record<string, string> = { anthropic: 'Anthropic', openai: 'OpenAI', gemini: 'Google Gemini' };
  const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'expired', 'refunded', 'disputed'];
  const USER_SORTS = ['last_request_at', 'balance_micros', 'charged_micros', 'paid_cents', 'requests'];

  let search = $state(String(adminAiUsers.params.search ?? ''));
  let onlyPaid = $state(adminAiUsers.params.paid === 'true');
  let sort = $state(String(adminAiUsers.params.sort_by ?? 'last_request_at'));
  let status = $state(String(adminAiPayments.params.status ?? ''));
  let timer: ReturnType<typeof setTimeout> | null = null;

  onMount(() => {
    void adminAiOverview.load();
    void adminAiUsers.load({ offset: 0 });
    void adminAiPayments.load({ offset: 0 });
  });

  function onSearch() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void adminAiUsers.load({ search, offset: 0 }), 250);
  }

  const totals = $derived(aiTotals(adminAiOverview.summary));
  const byModel = $derived(aiTotalsByModel(adminAiOverview.summary));
  const userOffset = $derived(Number(adminAiUsers.params.offset ?? 0));
  const paymentOffset = $derived(Number(adminAiPayments.params.offset ?? 0));
  const providerName = (id: string) => PROVIDER_NAMES[id] ?? id;
  const dollars = (micros: number) => formatBalance(micros, 'en');
  const cents = (n: number) => formatBalance(n * 10_000, 'en');
  const count = (n: number) => n.toLocaleString('en');
</script>

<section class="ins" aria-labelledby="ins-ai-title" data-testid="admin-ai">
  <div class="ins-head">
    <h1 id="ins-ai-title" class="ins-h1">{t('admin.aiPage.title')}</h1>
  </div>
  <div class="ins-explain">
    <p>{t('admin.aiPage.what')}</p>
  </div>

  {#if adminAiOverview.error}<div class="ins-banner" role="alert">{adminErrorText(adminAiOverview.error)}</div>{/if}

  <h2 class="ai-h2">{t('admin.aiPage.totals')}</h2>
  <div class="ins-cards">
    <div class="ins-card"><span class="ins-card-value" data-testid="admin-ai-requests">{count(totals.requests)}</span><span class="ins-card-label">{t('admin.aiPage.requests')}</span></div>
    <div class="ins-card"><span class="ins-card-value" data-testid="admin-ai-failed">{count(totals.failed)}</span><span class="ins-card-label">{t('admin.aiPage.failed')}</span></div>
    <div class="ins-card"><span class="ins-card-value" data-testid="admin-ai-cost">{dollars(totals.costMicros)}</span><span class="ins-card-label">{t('admin.aiPage.cost')}</span></div>
    <div class="ins-card"><span class="ins-card-value" data-testid="admin-ai-charged">{dollars(totals.chargedMicros)}</span><span class="ins-card-label">{t('admin.aiPage.charged')}</span></div>
    <div class="ins-card"><span class="ins-card-value" data-testid="admin-ai-margin">{dollars(totals.chargedMicros - totals.costMicros)}</span><span class="ins-card-label">{t('admin.aiPage.margin')}</span></div>
  </div>

  <div class="ins-table-wrap">
    <table class="ins-table">
      <thead>
        <tr>
          <th>{t('admin.aiPage.model')}</th>
          <th class="num">{t('admin.aiPage.requests')}</th>
          <th class="num">{t('admin.aiPage.failed')}</th>
          <th class="num">{t('admin.aiPage.tokensIn')}</th>
          <th class="num">{t('admin.aiPage.tokensOut')}</th>
          <th class="num">{t('admin.aiPage.cost')}</th>
          <th class="num">{t('admin.aiPage.charged')}</th>
        </tr>
      </thead>
      <tbody>
        {#each byModel as row (`${row.provider} ${row.model}`)}
          <tr data-testid="admin-ai-model-row">
            <td>{providerName(row.provider)} · <span class="ins-mono">{row.model}</span></td>
            <td class="num">{count(row.requests)}</td>
            <td class="num">{count(row.failed)}</td>
            <td class="num">{count(row.inputTokens)}</td>
            <td class="num">{count(row.outputTokens)}</td>
            <td class="num">{dollars(row.costMicros)}</td>
            <td class="num">{dollars(row.chargedMicros)}</td>
          </tr>
        {:else}
          <tr><td colspan="7" class="ins-muted">{adminAiOverview.loading ? t('admin.loading') : t('admin.aiPage.noUse')}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>

  <h2 class="ai-h2">{t('admin.aiPage.models')}</h2>
  <p class="ai-help">{t('admin.aiPage.modelsHelp')}</p>
  <div class="ins-table-wrap">
    <table class="ins-table">
      <thead>
        <tr>
          <th>{t('admin.aiPage.provider')}</th>
          <th>{t('admin.aiPage.model')}</th>
          <th class="num">{t('admin.aiPage.priceIn')}</th>
          <th class="num">{t('admin.aiPage.priceOut')}</th>
        </tr>
      </thead>
      <tbody>
        {#each adminAiOverview.providers as provider (provider.id)}
          {@const active = provider.models.find((m) => m.id === provider.model)}
          <tr data-testid={`admin-ai-provider-${provider.id}`}>
            <td>{providerName(provider.id)}{#if !provider.available}<span class="ins-tag ai-after">{t('admin.aiPage.noKey')}</span>{/if}</td>
            <td>
              <select
                class="ins-select"
                value={provider.model}
                disabled={adminAiOverview.saving !== null || provider.models.length < 2}
                aria-label={tp('admin.aiPage.modelFor', { provider: providerName(provider.id) })}
                onchange={(e) => adminAiOverview.setModel(provider.id, e.currentTarget.value)}
                data-testid={`admin-ai-model-${provider.id}`}
              >
                {#each provider.models as model (model.id)}
                  <option value={model.id}>{model.id}</option>
                {/each}
              </select>
            </td>
            <td class="num">{active ? perMillionTokens(active.input) : '—'}</td>
            <td class="num">{active ? perMillionTokens(active.output) : '—'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <h2 class="ai-h2">{t('admin.aiPage.people')} <span class="ins-sub">{tp('admin.users.total', { count: adminAiUsers.total })}</span></h2>
  {#if adminAiUsers.error}<div class="ins-banner" role="alert">{adminErrorText(adminAiUsers.error)}</div>{/if}
  <div class="ins-toolbar">
    <input class="ins-input" type="search" bind:value={search} oninput={onSearch} placeholder={t('admin.users.search')} data-testid="admin-ai-search" />
    <select class="ins-select" bind:value={sort} onchange={() => adminAiUsers.load({ sort_by: sort, sort_dir: 'desc', offset: 0 })} aria-label={t('admin.aiPage.sort')} data-testid="admin-ai-sort">
      {#each USER_SORTS as key (key)}
        <option value={key}>{t(`admin.aiPage.sort.${key}`)}</option>
      {/each}
    </select>
    <label class="ai-check">
      <input type="checkbox" bind:checked={onlyPaid} onchange={() => adminAiUsers.load({ paid: onlyPaid ? 'true' : undefined, offset: 0 })} data-testid="admin-ai-only-paid" />
      {t('admin.aiPage.onlyPaid')}
    </label>
  </div>
  <div class="ins-table-wrap">
    <table class="ins-table">
      <thead>
        <tr>
          <th>{t('admin.aiPage.account')}</th>
          <th class="num">{t('admin.aiPage.balance')}</th>
          <th class="num">{t('admin.aiPage.requests')}</th>
          <th class="num">{t('admin.aiPage.spent')}</th>
          <th class="num">{t('admin.aiPage.paid')}</th>
          <th>{t('admin.aiPage.lastUse')}</th>
        </tr>
      </thead>
      <tbody>
        {#each adminAiUsers.rows as user (user.id)}
          <tr data-testid="admin-ai-user-row">
            <td>{user.email}{#if user.name}<span class="ins-muted ai-after">· {user.name}</span>{/if}</td>
            <td class="num">{dollars(user.balance_micros)}</td>
            <td class="num">{count(user.requests)}</td>
            <td class="num">{dollars(user.charged_micros)}</td>
            <td class="num">{user.paid_cents > 0 ? cents(user.paid_cents) : '—'}</td>
            <td>{user.last_request_at ? formatDateTime(user.last_request_at) : '—'}</td>
          </tr>
        {:else}
          <tr><td colspan="6" class="ins-muted">{adminAiUsers.loading ? t('admin.loading') : t('admin.aiPage.noPeople')}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <nav class="ins-pager" aria-label={t('admin.users.pagination')}>
    <span>{tp('admin.users.range', { from: adminAiUsers.total ? userOffset + 1 : 0, to: Math.min(userOffset + PAGE_SIZE, adminAiUsers.total), total: adminAiUsers.total })}</span>
    <span>
      <button class="ins-btn" disabled={userOffset === 0} onclick={() => adminAiUsers.load({ offset: Math.max(0, userOffset - PAGE_SIZE) })}>{t('admin.users.prev')}</button>
      <button class="ins-btn" disabled={userOffset + PAGE_SIZE >= adminAiUsers.total} onclick={() => adminAiUsers.load({ offset: userOffset + PAGE_SIZE })}>{t('admin.users.next')}</button>
    </span>
  </nav>

  <h2 class="ai-h2">{t('admin.aiPage.payments')} <span class="ins-sub">{tp('admin.users.total', { count: adminAiPayments.total })}</span></h2>
  {#if adminAiPayments.error}<div class="ins-banner" role="alert">{adminErrorText(adminAiPayments.error)}</div>{/if}
  <div class="ins-toolbar">
    <select class="ins-select" bind:value={status} onchange={() => adminAiPayments.load({ status, offset: 0 })} aria-label={t('admin.aiPage.status')} data-testid="admin-ai-payment-status">
      <option value="">{t('admin.status.all')}</option>
      {#each PAYMENT_STATUSES as key (key)}
        <option value={key}>{t(`admin.aiPage.st.${key}`)}</option>
      {/each}
    </select>
  </div>
  <div class="ins-table-wrap">
    <table class="ins-table">
      <thead>
        <tr>
          <th>{t('admin.aiPage.started')}</th>
          <th>{t('admin.aiPage.account')}</th>
          <th class="num">{t('admin.aiPage.amount')}</th>
          <th>{t('admin.aiPage.status')}</th>
          <th class="num">{t('admin.aiPage.refunded')}</th>
          <th>{t('admin.aiPage.paidAt')}</th>
        </tr>
      </thead>
      <tbody>
        {#each adminAiPayments.rows as payment (payment.id)}
          <tr data-testid="admin-ai-payment-row">
            <td>{formatDateTime(payment.inserted_at)}</td>
            <td>{payment.email}</td>
            <td class="num">{cents(payment.amount_cents)}</td>
            <td>{t(`admin.aiPage.st.${payment.status}`)}</td>
            <td class="num">{payment.refunded_cents > 0 ? cents(payment.refunded_cents) : '—'}</td>
            <td>{payment.paid_at ? formatDateTime(payment.paid_at) : '—'}</td>
          </tr>
        {:else}
          <tr><td colspan="6" class="ins-muted">{adminAiPayments.loading ? t('admin.loading') : t('admin.aiPage.noPayments')}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <nav class="ins-pager" aria-label={t('admin.users.pagination')}>
    <span>{tp('admin.users.range', { from: adminAiPayments.total ? paymentOffset + 1 : 0, to: Math.min(paymentOffset + PAGE_SIZE, adminAiPayments.total), total: adminAiPayments.total })}</span>
    <span>
      <button class="ins-btn" disabled={paymentOffset === 0} onclick={() => adminAiPayments.load({ offset: Math.max(0, paymentOffset - PAGE_SIZE) })}>{t('admin.users.prev')}</button>
      <button class="ins-btn" disabled={paymentOffset + PAGE_SIZE >= adminAiPayments.total} onclick={() => adminAiPayments.load({ offset: paymentOffset + PAGE_SIZE })}>{t('admin.users.next')}</button>
    </span>
  </nav>
</section>

<style>
  .ai-h2 { margin: 18px 0 6px; font-size: 0.92rem; font-weight: 600; color: var(--st-text); display: flex; align-items: baseline; gap: 8px; }
  .ai-help { margin: 0 0 6px; font-size: 0.76rem; color: var(--st-text-2); }
  .ai-check { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: var(--st-text-2); }
  .ai-after { margin-left: 6px; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
</style>
