<script lang="ts">
  import { t, i18n } from '../lib/i18n';
  import { appNotices } from '../lib/notices/app-notices.svelte';
  import { RESULTS_CHANGED_IN, releaseNotesUrl } from '../lib/release/whats-new';
  import InfoTip from './InfoTip.svelte';
  import NoticeCard from './notices/NoticeCard.svelte';

  const dismiss = () => appNotices.closeWhatsNew();
</script>

<NoticeCard tone="warning" title={t('whatsNew.title').replace('{version}', RESULTS_CHANGED_IN)} testid="whats-new" onclose={dismiss} closeLabel={t('whatsNew.dismiss')} closeTestid="whats-new-close">
  <p>{t('whatsNew.short')}<InfoTip text={t('whatsNew.body')} testid="whats-new-info" /></p>
  {#snippet actions()}
    <a class="primary" href={releaseNotesUrl(i18n.locale)} target="_blank" rel="noopener noreferrer" onclick={dismiss}>{t('whatsNew.read')}</a>
  {/snippet}
</NoticeCard>
