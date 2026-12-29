<script lang="ts">
  import { workspaceSaveStatus } from '../lib/store/workspace-save-status.svelte';
  import { saveSession } from '../lib/store/file';
  import { t } from '../lib/i18n';
  import NoticeCard from './notices/NoticeCard.svelte';

  const closable = __PUBLIC_FEATURES__.proPlatesUnified;
</script>

{#if closable ? workspaceSaveStatus.shown : workspaceSaveStatus.failed}
  <NoticeCard tone="danger" role="alert" testid="workspace-save-notice" onclose={closable ? () => workspaceSaveStatus.dismiss?.() : undefined} closeLabel={t('file.workspaceNoticeClose')} closeTestid="workspace-save-dismiss">
    <p>{t('file.workspaceNotSaved')}</p>
    {#snippet actions()}<button type="button" class="primary" data-testid="workspace-save-session" onclick={() => saveSession()}>{t('file.workspaceSaveToFile')}</button>{/snippet}
  </NoticeCard>
{/if}
