<script lang="ts">
  import { t, i18n } from '../../lib/i18n';
  import { legalHref, TERMS_PATH } from '../../lib/legal/legal';
  import { appNotices } from '../../lib/notices/app-notices.svelte';
  import NoticeCard from '../notices/NoticeCard.svelte';
</script>

<NoticeCard title={t('disclaimer.title')} testid="results-disclaimer">
  <p>{t('disclaimer.body')}</p>
  {#snippet actions()}
    <a href={legalHref(TERMS_PATH, i18n.locale)} target="_blank" rel="noopener noreferrer">{t('legal.termsLink')}</a>
    <button type="button" class="primary" onclick={() => appNotices.closeDisclaimer()} data-testid="results-disclaimer-ok">{t('disclaimer.ok')}</button>
  {/snippet}
</NoticeCard>
