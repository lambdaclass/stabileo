<script lang="ts">
  import { onMount } from 'svelte';
  import { t, tp } from '../../lib/i18n';
  import { marketingAdminApi, type MarketingSettings, type SpendLine } from '../../lib/api/marketing-admin';
  import { adminAuth } from '../admin-auth.svelte';
  import { adminErrorText } from '../error-text';
  import { adminDay, formatDateTime } from '../format';
  import { channelLabel, decimalAmount, formatMoney, syncWaitMinutes } from './ads-format';

  let { settings, onchange }: { settings: MarketingSettings | null; onchange: () => void } = $props();

  const CHANNELS = ['meta', 'google', 'tiktok', 'x', 'social', 'search', 'referral', 'email', 'other'];
  const today = adminDay();

  let lines = $state<SpendLine[]>([]);
  let total = $state(0);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);
  let busy = $state(false);
  let importChannel = $state('meta');
  let form = $state({ channel: 'google', campaign: '', ad_set: '', ad: '', day_from: today, day_to: today, amount: '', currency: 'USD' });

  const configured = $derived(Boolean(settings?.meta_ads_account_id));
  const sync = $derived(settings?.meta_ad_spend_sync ?? null);
  const wait = $derived(syncWaitMinutes(sync));

  async function load() {
    try {
      const page = await adminAuth.call(() => marketingAdminApi.listSpend({ limit: 50 }));
      lines = page.data;
      total = page.meta.total;
    } catch (e) {
      error = adminErrorText(e);
    }
  }

  async function act(action: () => Promise<string | null>) {
    if (busy) return;
    busy = true;
    error = null;
    notice = null;
    try {
      notice = await action();
      await load();
      onchange();
    } catch (e) {
      error = adminErrorText(e);
    } finally {
      busy = false;
    }
  }

  function syncNow() {
    void act(async () => {
      const r = await adminAuth.call(() => marketingAdminApi.syncSpend(30));
      return tp('admin.ads.spend.syncQueued', { days: r.days });
    });
  }

  function importFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void act(async () => {
      const r = await adminAuth.call(async () => marketingAdminApi.importSpend(await file.text(), importChannel));
      return tp('admin.ads.spend.imported', { n: r.lines });
    });
  }

  function add(e: SubmitEvent) {
    e.preventDefault();
    void act(async () => {
      await adminAuth.call(() => marketingAdminApi.createSpend({ ...form, amount: decimalAmount(form.amount) }));
      form = { ...form, campaign: '', ad_set: '', ad: '', amount: '' };
      return t('admin.ads.spend.added');
    });
  }

  function remove(line: SpendLine) {
    void act(async () => {
      await adminAuth.call(() => marketingAdminApi.deleteSpend(line.id));
      return null;
    });
  }

  onMount(load);
</script>

<div class="ins-panel" data-testid="ads-spend">
  <h2>{t('admin.ads.spend.title')}</h2>
  <p class="sp-help">{t('admin.ads.spend.help')}</p>

  <div class="sp-sources">
    <section class="sp-box">
      <h3>{t('admin.ads.spend.meta')}</h3>
      {#if configured}
        <p class="sp-line">{tp('admin.ads.spend.metaAccount', { id: settings?.meta_ads_account_id ?? '' })}</p>
        {#if sync}
          <p class="sp-line" class:bad={!sync.ok} data-testid="ads-spend-sync">
            {#if sync.ok}
              {tp('admin.ads.spend.syncOk', { at: formatDateTime(sync.at), n: sync.lines ?? 0 })}
            {:else if wait !== null}
              {tp('admin.ads.spend.syncWait', { at: formatDateTime(sync.at), n: wait })}
            {:else}
              {tp('admin.ads.spend.syncFailed', { at: formatDateTime(sync.at), error: sync.error ?? '' })}
            {/if}
          </p>
        {:else}
          <p class="sp-line">{t('admin.ads.spend.neverSynced')}</p>
        {/if}
        <button type="button" class="ins-btn" disabled={busy || wait !== null} onclick={syncNow} data-testid="ads-spend-sync-now">{t('admin.ads.spend.syncNow')}</button>
      {:else}
        <p class="sp-line">{t('admin.ads.spend.metaOff')}</p>
      {/if}
    </section>

    <section class="sp-box">
      <h3>{t('admin.ads.spend.import')}</h3>
      <p class="sp-line">{t('admin.ads.spend.importHelp')}</p>
      <div class="sp-row">
        <select class="ins-select" bind:value={importChannel} aria-label={t('admin.ads.spend.channel')}>
          {#each CHANNELS as c (c)}<option value={c}>{channelLabel(c)}</option>{/each}
        </select>
        <label class="ins-btn sp-file">
          {t('admin.ads.spend.chooseFile')}
          <input type="file" accept=".csv,text/csv" onchange={importFile} disabled={busy} data-testid="ads-spend-file" />
        </label>
      </div>
    </section>
  </div>

  <form class="sp-form" onsubmit={add} data-testid="ads-spend-form">
    <h3>{t('admin.ads.spend.manual')}</h3>
    <div class="sp-grid">
      <label><span>{t('admin.ads.spend.channel')}</span>
        <select class="ins-select" bind:value={form.channel}>{#each CHANNELS as c (c)}<option value={c}>{channelLabel(c)}</option>{/each}</select>
      </label>
      <label class="wide"><span>{t('admin.ads.spend.campaign')}</span><input class="ins-input" required maxlength="255" bind:value={form.campaign} placeholder={t('admin.ads.spend.campaignHint')} data-testid="ads-spend-campaign" /></label>
      <label><span>{t('admin.ads.spend.adSet')}</span><input class="ins-input" maxlength="255" bind:value={form.ad_set} /></label>
      <label><span>{t('admin.ads.spend.ad')}</span><input class="ins-input" maxlength="255" bind:value={form.ad} /></label>
      <label><span>{t('admin.period.from')}</span><input class="ins-input" type="date" required bind:value={form.day_from} /></label>
      <label><span>{t('admin.period.to')}</span><input class="ins-input" type="date" required bind:value={form.day_to} /></label>
      <label><span>{t('admin.ads.spend.amount')}</span><input class="ins-input" required inputmode="decimal" pattern="[0-9]+([.,][0-9]{'{1,2}'})?" bind:value={form.amount} data-testid="ads-spend-amount" /></label>
      <label><span>{t('admin.ads.spend.currency')}</span><input class="ins-input sp-cur" required maxlength="3" bind:value={form.currency} /></label>
    </div>
    <div class="sp-actions"><button type="submit" class="ins-btn on" disabled={busy} data-testid="ads-spend-add">{t('admin.ads.spend.add')}</button></div>
  </form>

  {#if notice}<p class="sp-notice" role="status" data-testid="ads-spend-notice">{notice}</p>{/if}
  {#if error}<div class="ins-banner" role="alert" data-testid="ads-spend-error">{error}</div>{/if}

  <h3>{tp('admin.ads.spend.recorded', { n: total })}</h3>
  {#if lines.length === 0}
    <p class="ins-muted">{t('admin.ads.spend.empty')}</p>
  {:else}
    <div class="ins-table-wrap">
      <table class="ins-table" data-testid="ads-spend-lines">
        <thead>
          <tr>
            <th>{t('admin.ads.spend.campaign')}</th>
            <th>{t('admin.ads.spend.span')}</th>
            <th class="num">{t('admin.ads.spend.amount')}</th>
            <th>{t('admin.ads.spend.source')}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {#each lines as l (l.id)}
            <tr>
              <td>
                <strong>{l.campaign}</strong> <span class="ins-muted">· {channelLabel(l.channel)}</span>
                {#if l.ad_set || l.ad}<div class="ins-muted">{[l.ad_set, l.ad].filter(Boolean).join(' › ')}</div>{/if}
              </td>
              <td class="ins-mono">{l.day_from === l.day_to ? l.day_from : `${l.day_from} → ${l.day_to}`}</td>
              <td class="num ins-mono">{formatMoney(Number(l.amount), l.currency)}</td>
              <td>{t(`admin.ads.spend.src.${l.source}`)}</td>
              <td class="num"><button type="button" class="ins-btn sp-del" disabled={busy} onclick={() => remove(l)} aria-label={t('admin.ads.spend.remove')}>✕</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .sp-help { margin: -6px 0 10px; font-size: 0.7rem; color: var(--st-text-2); max-width: 90ch; }
  .sp-sources { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px; margin-bottom: 12px; }
  .sp-box, .sp-form { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; background: var(--st-surface-2); border: 1px solid var(--st-hair); border-radius: var(--st-radius); }
  .sp-form { margin-bottom: 12px; }
  h3 { margin: 0; font-size: 0.8rem; font-weight: 600; color: var(--st-text); }
  .sp-line { margin: 0; font-size: 0.74rem; color: var(--st-text-2); }
  .sp-line.bad { color: var(--st-danger); }
  .sp-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .sp-file { position: relative; overflow: hidden; cursor: pointer; }
  .sp-file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .sp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px 10px; }
  .sp-grid label { display: flex; flex-direction: column; gap: 3px; font-size: 0.7rem; color: var(--st-text-2); }
  .sp-grid label.wide { grid-column: span 2; }
  .sp-grid .ins-input, .sp-grid .ins-select { flex: none; width: 100%; }
  .sp-grid .sp-cur { text-transform: uppercase; }
  .sp-actions { display: flex; justify-content: flex-end; }
  .sp-notice { margin: 0 0 8px; padding: 6px 9px; border-left: 2px solid var(--st-ok); background: var(--st-surface-2); font-size: 0.76rem; color: var(--st-text); }
  .sp-del { padding: 2px 8px; font-size: 0.7rem; }
  .num { text-align: right; }
</style>
