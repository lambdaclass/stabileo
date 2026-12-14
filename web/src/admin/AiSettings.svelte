<script lang="ts">
  import { adminSettings } from './admin-settings.svelte';
  import { t, tp } from '../lib/i18n';
  import { TOKEN_MICROS, formatTokens } from '../lib/ai/balance-format';

  let valueDraft = $state<number | null>(null);
  let grantDraft = $state<number | null>(null);

  // What a token is worth at OpenRouter, in cents: the person pays one.
  const savedMicros = $derived(adminSettings.number('ai_token_value_micros') || TOKEN_MICROS);
  const valueCents = $derived(valueDraft ?? savedMicros / TOKEN_MICROS);
  const valueMicros = $derived(Math.round(valueCents * TOKEN_MICROS));
  const valueValid = $derived(Number.isFinite(valueCents) && valueMicros >= 1_000 && valueMicros <= 10_000);
  const savedCents = $derived(savedMicros / TOKEN_MICROS);
  const grantTokens = $derived(grantDraft ?? adminSettings.number('ai_signup_grant_micros') / TOKEN_MICROS);
  const grantMicros = $derived(Math.round(grantTokens * TOKEN_MICROS));
  const grantValid = $derived(Number.isFinite(grantTokens) && Number.isInteger(grantTokens) && grantMicros >= 0 && grantMicros <= 100_000_000);
  const on = $derived(adminSettings.flag('ai_service_enabled'));
  const purchasesOn = $derived(adminSettings.flag('ai_purchases_enabled'));

  async function saveValue() {
    if (!valueValid || valueDraft === null) return;
    if (await adminSettings.setNumber('ai_token_value_micros', valueMicros)) valueDraft = null;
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
    <span>{t('admin.settings.aiTokenValue')}</span>
    <input
      type="number" min="0.1" max="1" step="0.01" value={valueCents}
      oninput={(e) => (valueDraft = Number(e.currentTarget.value))}
      disabled={adminSettings.saving}
      aria-invalid={!valueValid}
      data-testid="admin-settings-ai-token-value"
    />
    <button type="button" class="adm-btn" onclick={saveValue} disabled={valueDraft === null || !valueValid || adminSettings.saving} data-testid="admin-settings-ai-token-value-save">
      {t('admin.settings.saveLimit')}
    </button>
  </label>
  <p class="adm-help">{tp('admin.settings.aiTokenValueHelp', { value: savedCents.toLocaleString('en', { maximumFractionDigits: 2 }), margin: Math.round((1 - savedCents) * 100) })}</p>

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
</style>
