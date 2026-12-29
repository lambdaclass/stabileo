<script lang="ts">
  import { t, i18n } from '../../lib/i18n';
  import { usageConsent } from '../../lib/telemetry/consent.svelte';
  import { legalHref, USAGE_DATA_PATH } from '../../lib/legal/legal';
  import { authStore } from '../../lib/store/auth.svelte';
  import NoticeCard from '../notices/NoticeCard.svelte';

  function answer(granted: boolean) {
    usageConsent.set(granted ? 'granted' : 'denied');
    if (authStore.isAuthenticated) void authStore.recordConsent('usage_analytics', granted).catch(() => {});
  }
</script>

<NoticeCard label={t('usage.settingsHeading')} testid="usage-notice">
  <p>{t('usage.notice')}</p>
  {#snippet actions()}
    <a class="quiet" href={legalHref(USAGE_DATA_PATH, i18n.locale)} target="_blank" rel="noopener noreferrer">{t('usage.whatIsSent')}</a>
    <button type="button" onclick={() => answer(false)} data-testid="usage-notice-decline">{t('usage.noticeDecline')}</button>
    <button type="button" onclick={() => answer(true)} data-testid="usage-notice-share">{t('usage.noticeShare')}</button>
  {/snippet}
</NoticeCard>
