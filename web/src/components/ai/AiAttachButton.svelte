<script lang="ts">
  import { t } from '../../lib/i18n';
  import { ACCEPTED_IMAGE_TYPES, type AttachmentTray } from '../../lib/ai/attachments.svelte';

  let { tray, takesImages, disabled = false }: { tray: AttachmentTray; takesImages: boolean; disabled?: boolean } = $props();
  let input = $state<HTMLInputElement>();

  function picked(e: Event & { currentTarget: HTMLInputElement }) {
    const files = [...(e.currentTarget.files ?? [])];
    e.currentTarget.value = '';
    void tray.add(files);
  }
</script>

<button
  type="button"
  class="ai-attach"
  disabled={disabled || !takesImages || tray.full}
  title={takesImages ? t(tray.dxfReader ? 'ai.attach.buttonDxf' : 'ai.attach.button') : t('ai.attach.backendNoImages')}
  aria-label={t('ai.attach.button')}
  onclick={() => input?.click()}
  data-testid="ai-attach"
>
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M21 11.5 12.6 19.9a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
</button>
<input bind:this={input} type="file" accept={[...ACCEPTED_IMAGE_TYPES, ...(tray.dxfReader ? ['.dxf', '.dwg'] : []), ...(tray.planRouter ? ['.pdf'] : [])].join(',')} multiple hidden onchange={picked} data-testid="ai-attach-input" />

<style>
  .ai-attach {
    width: 36px;
    height: 36px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--st-hair);
    border: 1px solid var(--st-surface-3);
    border-radius: 6px;
    color: var(--st-text-2);
    cursor: pointer;
  }
  .ai-attach:hover:not(:disabled) { border-color: var(--st-accent); color: var(--st-accent); }
  .ai-attach:disabled { opacity: 0.4; cursor: not-allowed; }
  @media (pointer: coarse) {
    .ai-attach { width: 44px; height: 44px; }
  }
</style>
