<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { dataUrl, MAX_IMAGES_PER_MESSAGE, MAX_IMAGE_SIDE, type AttachmentTray } from '../../lib/ai/attachments.svelte';

  let { tray }: { tray: AttachmentTray } = $props();
</script>

{#if tray.items.length > 0 || tray.pending > 0 || tray.refusal}
  <div class="ai-strip" data-testid="ai-attachments">
    {#each tray.items as img, i (img.data.slice(-24) + i)}
      <figure class="ai-thumb" data-testid="ai-attachment">
        <img src={dataUrl(img)} alt={img.name} />
        <button type="button" class="ai-thumb-x" aria-label={tp('ai.attach.remove', { name: img.name })} title={tp('ai.attach.remove', { name: img.name })} onclick={() => tray.remove(i)} data-testid="ai-attachment-remove">×</button>
      </figure>
    {/each}
    {#each { length: tray.pending } as _, i (i)}
      <span class="ai-thumb ai-thumb-busy" aria-busy="true"><span class="spinner-sm"></span></span>
    {/each}
    {#if tray.refusal === 'unavailable'}
      <p class="ai-strip-note" role="status" data-testid="ai-attach-refusal">{t('ai.attach.backendNoImages')}</p>
    {:else if tray.refusal}
      <p class="ai-strip-note" role="status" data-testid="ai-attach-refusal">{tp(`ai.attach.refused.${tray.refusal}`, { max: MAX_IMAGES_PER_MESSAGE, side: MAX_IMAGE_SIDE })}</p>
    {/if}
  </div>
{/if}

<style>
  .ai-strip {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 6px 12px 0;
    flex-shrink: 0;
  }
  .ai-thumb {
    position: relative;
    width: 52px;
    height: 52px;
    margin: 0;
    border: 1px solid var(--st-surface-3);
    border-radius: 5px;
    overflow: hidden;
    background: var(--st-surface-2);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .ai-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ai-thumb-x {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 18px;
    height: 18px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: var(--st-surface-3);
    color: var(--st-text);
    font-size: 0.8rem;
    line-height: 1;
    cursor: pointer;
  }
  @media (pointer: coarse) {
    .ai-thumb-x { width: 24px; height: 24px; }
  }
  .ai-strip-note { margin: 0; flex-basis: 100%; font-size: 0.65rem; color: var(--st-text-3); }
  .spinner-sm {
    width: 12px;
    height: 12px;
    border: 2px solid var(--st-surface-3);
    border-top-color: var(--st-accent);
    border-radius: 50%;
    animation: ai-spin 0.8s linear infinite;
  }
  @keyframes ai-spin { to { transform: rotate(360deg); } }
  @media (max-width: 767px) {
    .ai-strip { padding: 0; }
    .ai-strip-note { font-size: 0.76rem; }
  }
</style>
