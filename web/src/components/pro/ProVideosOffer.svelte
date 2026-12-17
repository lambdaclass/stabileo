<script lang="ts">
  import { i18n, t, tp } from '../../lib/i18n';
  import { appNotices } from '../../lib/notices/app-notices.svelte';
  import { publishedVideos, videoUrl } from '../../lib/pro/videos';
  import InfoTip from '../InfoTip.svelte';
  import NoticeCard from '../notices/NoticeCard.svelte';

  const first = $derived(publishedVideos(i18n.locale)[0]);
  const url = $derived(first ? videoUrl(first, i18n.locale) : null);
  const close = () => appNotices.closeVideos();
</script>

{#if first && url}
  <NoticeCard title={t('videos.offerTitle')} role="dialog" testid="pro-videos-offer">
    {#snippet info()}<InfoTip text={t('appShell.videosNote')} />{/snippet}
    <p>{tp('videos.offerText', { title: t(first.titleKey), n: first.minutes })}</p>
    {#snippet actions()}
      <button type="button" onclick={close} data-testid="pro-videos-offer-later">{t('videos.later')}</button>
      <a class="primary" href={url} target="_blank" rel="noopener noreferrer" onclick={close} data-testid="pro-videos-offer-watch">{t('videos.watch')}</a>
    {/snippet}
  </NoticeCard>
{/if}
