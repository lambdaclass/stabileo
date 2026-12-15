<script lang="ts">
  import { adminSettings } from './admin-settings.svelte';
  import { t, tp } from '../lib/i18n';
  import { TOKEN_MICROS, formatTokens } from '../lib/ai/balance-format';

  let markupDraft = $state<number | null>(null);
  let grantDraft = $state<number | null>(null);

  const savedMarkup = $derived(adminSettings.number('ai_markup_percent'));
  const markup = $derived(markupDraft ?? savedMarkup);
  const markupValid = $derived(Number.isInteger(markup) && markup >= 0 && markup <= 500);
  const grantTokens = $derived(grantDraft ?? adminSettings.number('ai_signup_grant_micros') / TOKEN_MICROS);
  const grantMicros = $derived(Math.round(grantTokens * TOKEN_MICROS));
  const grantValid = $derived(Number.isFinite(grantTokens) && Number.isInteger(grantTokens) && grantMicros >= 0 && grantMicros <= 100_000_000);
  const on = $derived(adminSettings.flag('ai_service_enabled'));
  const purchasesOn = $derived(adminSettings.flag('ai_purchases_enabled'));

  async function saveMarkup() {
    if (!markupValid || markupDraft === null) return;
    if (await adminSettings.setNumber('ai_markup_percent', markupDraft)) markupDraft = null;
  }

  async function saveGrant() {
    if (!grantValid || grantDraft === null) return;
    if (await adminSettings.setNumber('ai_signup_grant_micros', grantMicros)) grantDraft = null;
  }
</script>

<h2 class="adm-h2">{t('admin.settings.secAi')}</h2>
<div class="adm-card" data-testid="admin-settings-ai">
  <label class="adm-toggle">
    <input
      type="checkbox"
      role="switch"
      checked={on}
      disabled={adminSettings.saving}
      onchange={(e) => adminSettings.setFlag('ai_service_enabled', e.currentTarget.checked)}
      data-testid="admin-settings-ai-service"
    />
    <span class="adm-toggle-label">{t('admin.settings.aiService')}</span>
    <span class="adm-badge" class:off={!on}>{on ? t('admin.settings.on') : t('admin.settings.off')}</span>
  </label>
  <p class="adm-help">{t('admin.settings.aiServiceHelp')}</p>

  <label class="adm-toggle">
    <input
      type="checkbox"
      role="switch"
      checked={purchasesOn}
      disabled={adminSettings.saving}
      onchange={(e) => adminSettings.setFlag('ai_purchases_enabled', e.currentTarget.checked)}
      data-testid="admin-settings-ai-purchases"
    />
    <span class="adm-toggle-label">{t('admin.settings.aiPurchases')}</span>
    <span class="adm-badge" class:off={!purchasesOn}>{purchasesOn ? t('admin.settings.on') : t('admin.settings.off')}</span>
  </label>
  <p class="adm-help">{t('admin.settings.aiPurchasesHelp')}</p>

  <label class="adm-limit">
    <span>{t('admin.settings.aiMarkup')}</span>
    <span class="adm-percent">
      <input
        type="number" min="0" max="500" step="1" value={markup}
        oninput={(e) => (markupDraft = Number(e.currentTarget.value))}
        disabled={adminSettings.saving}
        aria-invalid={!markupValid}
        data-testid="admin-settings-ai-markup"
      />%
    </span>
    <button type="button" class="adm-btn" onclick={saveMarkup} disabled={markupDraft === null || !markupValid || adminSettings.saving} data-testid="admin-settings-ai-markup-save">
      {t('admin.settings.saveLimit')}
    </button>
  </label>
  <p class="adm-help" data-testid="admin-settings-ai-markup-help">{tp('admin.settings.aiMarkupHelp', { n: savedMarkup, tokens: ((100 + savedMarkup) / 100).toLocaleString('en', { maximumFractionDigits: 2 }) })}</p>

  <label class="adm-limit">
    <span>{t('admin.settings.aiSignupGrant')}</span>
    <input
      type="number" min="0" max="10000" step="1" value={grantTokens}
      oninput={(e) => (grantDraft = Number(e.currentTarget.value))}
      disabled={adminSettings.saving}
      aria-invalid={!grantValid}
      data-testid="admin-settings-ai-grant"
    />
    <button type="button" class="adm-btn" onclick={saveGrant} disabled={grantDraft === null || !grantValid || adminSettings.saving} data-testid="admin-settings-ai-grant-save">
      {t('admin.settings.saveLimit')}
    </button>
  </label>
  <p class="adm-help">{tp('admin.settings.aiSignupGrantHelp', { amount: formatTokens(adminSettings.number('ai_signup_grant_micros'), 'en') })}</p>
</div>

<style>
  .adm-h2 { margin: 10px 0 0; font-size: 0.92rem; font-weight: 600; color: var(--st-text); }
  .adm-limit { display: flex; align-items: center; gap: 8px; font-size: 0.8rem; color: var(--st-text); }
  .adm-limit input { width: 6em; padding: 4px 6px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text); font: inherit; }
  .adm-limit input[aria-invalid='true'] { border-color: var(--st-danger); }
  .adm-percent { display: inline-flex; align-items: center; gap: 4px; }
</style>
