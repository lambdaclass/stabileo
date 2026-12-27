<script lang="ts">
  import { t, i18n } from '../../lib/i18n';
  import { historyStore, uiStore } from '../../lib/store';
  import type { AppNotice } from '../../lib/notices/notice-order';
  import CommunityNotice from './CommunityNotice.svelte';
  import ResultsDisclaimer from '../legal/ResultsDisclaimer.svelte';
  import UsageNotice from '../legal/UsageNotice.svelte';
  import JointPromptCard from '../pro/joints/JointPromptCard.svelte';
  import ProVideosOffer from '../pro/ProVideosOffer.svelte';
  import WhatsNewNotice from '../WhatsNewNotice.svelte';
  import WorkspaceSaveNotice from '../WorkspaceSaveNotice.svelte';
  import NoticeCard from './NoticeCard.svelte';
  import TokensReceivedNotice from './TokensReceivedNotice.svelte';

  let { current, saved, onrestore, ondiscard, ontryai }: {
    current: AppNotice | null;
    saved: { name: string; timestamp: string | null; older: boolean };
    onrestore: () => void; ondiscard: () => void; ontryai: () => void;
  } = $props();

  function stopLiveCalc() {
    uiStore.liveCalc = false;
    uiStore.liveCalcError = null;
    uiStore.toast(t('app.liveCalcDisabledMsg'), 'info');
  }
</script>

{#if current}
  <div class="app-notice" class:urgent={current === 'saveFailed'} data-testid="app-notice" data-notice={current}>
    {#if current === 'saveFailed'}<WorkspaceSaveNotice />
    {:else if current === 'liveCalcFailed'}
      <NoticeCard tone="danger" role="alert" testid="live-calc-error">
        <p>{uiStore.liveCalcError}</p>
        {#snippet actions()}
          <button type="button" onclick={stopLiveCalc}>{t('app.disableLiveCalc')}</button>
          <button type="button" class="primary" onclick={() => historyStore.undo()}>{t('app.undoLastAction')}</button>
        {/snippet}
      </NoticeCard>
    {:else if current === 'disclaimer'}<ResultsDisclaimer />
    {:else if current === 'joints'}<JointPromptCard />
    {:else if current === 'restore'}
      <NoticeCard tone={saved.older ? 'warning' : 'info'} label={t('app.autosaveFound')} testid="autosave-prompt">
        <p>{t('app.autosaveFound')} <strong class="name">{saved.name}</strong></p>
        {#if saved.timestamp}<p class="stamp">{new Date(saved.timestamp).toLocaleString(i18n.locale, { dateStyle: 'medium', timeStyle: 'short' })}</p>{/if}
        {#if saved.older}<p>{t('file.autosaveOlderRestored')}</p>{/if}
        {#snippet actions()}
          <button type="button" class="discard" onclick={ondiscard}>{t('app.discard')}</button>
          <button type="button" class="restore primary" onclick={onrestore}>{t('app.restore')}</button>
        {/snippet}
      </NoticeCard>
    {:else if current === 'whatsNew'}<WhatsNewNotice />
    {:else if current === 'tokensReceived'}<TokensReceivedNotice ontry={ontryai} />
    {:else if current === 'usage'}<UsageNotice />
    {:else if current === 'community'}<CommunityNotice />
    {:else if current === 'videos'}<ProVideosOffer />{/if}
  </div>
{/if}

<style>
  .app-notice { display: contents; }
  .name { color: var(--st-text); }
  .stamp { color: var(--st-text-3); font-size: 0.72rem; }
  :global(body:has([aria-modal="true"])) .app-notice:not(.urgent) { display: none; }
</style>
