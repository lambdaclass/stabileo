<script lang="ts">
  import { adminSettings } from './admin-settings.svelte';
  import { t, tp } from '../lib/i18n';
  import { formatBalance } from '../lib/ai/balance-format';

  let marginDraft = $state<number | null>(null);
  let grantDraft = $state<number | null>(null);

  const margin = $derived(marginDraft ?? adminSettings.number('ai_margin_percent'));
  const marginValid = $derived(Number.isInteger(margin) && margin >= 0 && margin <= 500);
  const grantDollars = $derived(grantDraft ?? adminSettings.number('ai_signup_grant_micros') / 1_000_000);
  const grantMicros = $derived(Math.round(grantDollars * 1_000_000));
  const grantValid = $derived(Number.isFinite(grantDollars) && grantMicros >= 0 && grantMicros <= 100_000_000);
  const on = $derived(adminSettings.flag('ai_service_enabled'));
  const purchasesOn = $derived(adminSettings.flag('ai_purchases_enabled'));

  async function saveMargin() {
    if (!marginValid || marginDraft === null) return;
    if (await adminSettings.setNumber('ai_margin_percent', marginDraft)) marginDraft = null;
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
    <span>{t('admin.settings.aiMargin')}</span>
    <input
      type="number" min="0" max="500" step="1" value={margin}
      oninput={(e) => (marginDraft = Number(e.currentTarget.value))}
      disabled={adminSettings.saving}
      aria-invalid={!marginValid}
      data-testid="admin-settings-ai-margin"
    />
    <button type="button" class="adm-btn" onclick={saveMargin} disabled={marginDraft === null || !marginValid || adminSettings.saving} data-testid="admin-settings-ai-margin-save">
      {t('admin.settings.saveLimit')}
    </button>
  </label>
  <p class="adm-help">{tp('admin.settings.aiMarginHelp', { n: adminSettings.number('ai_margin_percent') })}</p>

  <label class="adm-limit">
    <span>{t('admin.settings.aiSignupGrant')}</span>
    <input
      type="number" min="0" max="100" step="0.01" value={grantDollars}
      oninput={(e) => (grantDraft = Number(e.currentTarget.value))}
      disabled={adminSettings.saving}
      aria-invalid={!grantValid}
      data-testid="admin-settings-ai-grant"
    />
    <button type="button" class="adm-btn" onclick={saveGrant} disabled={grantDraft === null || !grantValid || adminSettings.saving} data-testid="admin-settings-ai-grant-save">
      {t('admin.settings.saveLimit')}
    </button>
  </label>
  <p class="adm-help">{tp('admin.settings.aiSignupGrantHelp', { amount: formatBalance(adminSettings.number('ai_signup_grant_micros'), 'en') })}</p>
</div>

<style>
  .adm-h2 { margin: 10px 0 0; font-size: 0.92rem; font-weight: 600; color: var(--st-text); }
  .adm-limit { display: flex; align-items: center; gap: 8px; font-size: 0.8rem; color: var(--st-text); }
  .adm-limit input { width: 6em; padding: 4px 6px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text); font: inherit; }
  .adm-limit input[aria-invalid='true'] { border-color: var(--st-danger); }
</style>
