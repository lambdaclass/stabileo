<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../../lib/i18n';
  import { communityInvite } from '../../lib/community/invite.svelte';
  import { SOCIAL_LINKS } from '../../lib/contact/channels';
  import NoticeCard from './NoticeCard.svelte';

  const href = (id: 'github' | 'discord') => SOCIAL_LINKS.find((l) => l.id === id)!.href;
  const close = () => communityInvite.close();

  onMount(() => communityInvite.shown());
</script>

<NoticeCard testid="community-invite" label="Stabileo" onclose={close} closeTestid="community-invite-close">
  <p>{t('community.afterSolve')}</p>
  {#snippet actions()}
    <a class="primary" data-testid="toast-github-star" href={href('github')} target="_blank" rel="noopener noreferrer" onclick={close}>★ {t('community.starOnGithub')}</a>
    <a data-testid="toast-discord" href={href('discord')} target="_blank" rel="noopener noreferrer" onclick={close}>Discord</a>
  {/snippet}
</NoticeCard>
