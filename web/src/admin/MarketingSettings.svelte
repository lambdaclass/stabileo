<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../lib/i18n';
  import { marketingSettings } from './admin-marketing.svelte';
  import { adminErrorText } from './error-text';

  const META_PARAMS = 'utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}';
  const GOOGLE_PARAMS = '{lpurl}?utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_term={adgroupid}&utm_content={creative}&network={network}';
  const TIKTOK_PARAMS = 'utm_source=tiktok&utm_medium=paid&utm_campaign=__CAMPAIGN_NAME__&utm_term=__AID_NAME__&utm_content=__CID_NAME__';
  const X_PARAMS = 'utm_source=x&utm_medium=paid&utm_campaign=CAMPAIGN&utm_term=AD_GROUP&utm_content=AD';
  const PARAMS = [
    { name: 'Meta', text: META_PARAMS },
    { name: 'Google Ads', text: GOOGLE_PARAMS },
    { name: 'TikTok', text: TIKTOK_PARAMS },
    { name: 'X', text: X_PARAMS },
  ];

  type Row = { key: string; value: string | null | undefined; label?: string; help?: string };

  onMount(() => {
    void marketingSettings.load();
  });

  const s = $derived(marketingSettings.settings);

  const rows: Row[] = $derived(
    s
      ? [
          { key: 'meta_pixel_id', value: s.meta_pixel_id },
          { key: 'meta_capi_access_token', value: s.meta_capi_access_token ? t('admin.mkt.set') : null },
          { key: 'meta_capi_test_event_code', value: s.meta_capi_test_event_code },
          { key: 'gtm_container_id', value: s.gtm_container_id },
          { key: 'meta_ads_account_id', value: s.meta_ads_account_id ?? null },
          { key: 'meta_ads_access_token', value: s.meta_ads_access_token ? t('admin.mkt.set') : s.meta_ads_account_id && s.meta_capi_access_token ? t('admin.mkt.usesCapiToken') : null },
          { key: 'tiktok_pixel_id', value: s.tiktok_pixel_id, label: `TikTok · ${t('admin.mkt.f.meta_pixel_id')}`, help: 'TIKTOK_PIXEL_ID' },
          { key: 'tiktok_events_access_token', value: s.tiktok_events_access_token ? t('admin.mkt.set') : null, label: `TikTok · ${t('admin.mkt.f.events_api_token')}`, help: 'TIKTOK_EVENTS_ACCESS_TOKEN' },
          { key: 'tiktok_test_event_code', value: s.tiktok_test_event_code, label: `TikTok · ${t('admin.mkt.f.meta_capi_test_event_code')}`, help: 'TIKTOK_TEST_EVENT_CODE' },
          { key: 'x_pixel_id', value: s.x_pixel_id, label: `X · ${t('admin.mkt.f.meta_pixel_id')}`, help: 'X_PIXEL_ID' },
          { key: 'x_conversions_access_token', value: s.x_conversions_access_token ? t('admin.mkt.set') : null, label: `X · ${t('admin.mkt.f.meta_capi_access_token')}`, help: 'X_CONVERSIONS_ACCESS_TOKEN' },
          { key: 'x_sign_up_event_id', value: s.x_sign_up_event_id, label: `X · ${t('admin.mkt.f.x_sign_up_event_id')}`, help: 'X_SIGN_UP_EVENT_ID' },
          { key: 'x_first_save_event_id', value: s.x_first_save_event_id, label: `X · ${t('admin.mkt.f.x_first_save_event_id')}`, help: 'X_FIRST_SAVE_EVENT_ID' },
          { key: 'x_activation_event_id', value: s.x_activation_event_id ?? null, label: `X · ${t('admin.mkt.f.x_activation_event_id')}`, help: 'X_ACTIVATION_EVENT_ID' },
        ]
      : [],
  );

  function copy(text: string) {
    void navigator.clipboard?.writeText(text);
  }
</script>

<h2 class="adm-h2" id="marketing">{t('admin.mkt.title')}</h2>
<div class="adm-card mkt" data-testid="admin-marketing">
  <p class="adm-help">{t('admin.mkt.lede')}</p>

  {#if marketingSettings.error}
    <div class="adm-banner" role="alert">{adminErrorText(marketingSettings.error)}</div>
  {/if}

  {#if s}
    {#each rows as row (row.key)}
      <div class="mkt-field">
        <span class="mkt-label">{row.label ?? t(`admin.mkt.f.${row.key}`)}</span>
        <span class="mkt-state" data-testid={`mkt-state-${row.key}`}>{row.value ?? t('admin.mkt.notSet')}</span>
        {#if row.help}<span class="adm-help mkt-secret">{row.help}</span>{:else}<span class="adm-help">{t(`admin.mkt.h.${row.key}`)}</span>{/if}
      </div>
    {/each}

    <h3 class="mkt-h3">{t('admin.mkt.params')}</h3>
    <p class="adm-help">{t('admin.mkt.paramsHelp')}</p>
    {#each PARAMS as p (p.name)}
      <div class="mkt-param">
        <span class="mkt-label">{p.name}</span>
        <code>{p.text}</code>
        <button type="button" class="ins-btn" onclick={() => copy(p.text)}>{t('admin.mkt.copy')}</button>
      </div>
    {/each}
    <p class="adm-help">{t('admin.mkt.customConversions')}</p>
  {:else if marketingSettings.loading}
    <p class="adm-muted">{t('admin.loading')}</p>
  {/if}
</div>

<style>
  .mkt { display: flex; flex-direction: column; gap: 10px; }
  .mkt :global(.adm-help) { font-size: 0.72rem; line-height: 1.45; color: var(--st-text-2); margin: 0; }
  .mkt-h3 { margin: 12px 0 0; font-size: 0.85rem; }
  .mkt-field { display: grid; grid-template-columns: minmax(160px, 220px) 1fr; gap: 4px 12px; align-items: start; }
  .mkt-field > .adm-help, .mkt-field > .mkt-state { grid-column: 2; }
  .mkt-label { font-size: 0.78rem; font-weight: 600; }
  .mkt-state { font-family: var(--st-mono); font-size: 0.72rem; color: var(--st-text); overflow-wrap: anywhere; }
  .mkt-secret { font-family: var(--st-mono); }
  .mkt-param { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .mkt-param code { flex: 1 1 360px; font-size: 0.68rem; background: var(--st-surface-2); padding: 6px 8px; border-radius: 3px; overflow-wrap: anywhere; }
  @media (max-width: 640px) {
    .mkt-field { grid-template-columns: 1fr; }
    .mkt-field > * { grid-column: 1 !important; }
  }
</style>
