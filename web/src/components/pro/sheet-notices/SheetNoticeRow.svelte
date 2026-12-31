<script lang="ts">
  import { t } from '../../../lib/i18n';
  import type { SheetNotice } from '../../../lib/store/sheet-notices.svelte';

  let { notice, headed, onclose }: { notice: SheetNotice; /** Off while it is the only one: the line over the list already says its sentence. */ headed: boolean; onclose?: () => void } = $props();
</script>

<li class="tone-{notice.tone}" data-testid="sheet-notice" data-notice={notice.id}>
  <span class="dot" aria-hidden="true"></span>
  <div class="body">
    {#if headed}<p class="t">{notice.text}</p>{/if}
    {#if notice.lines?.length}<ul>{#each notice.lines as l, i (i)}<li {...l.data} data-testid="sheet-notice-line">{l.text}</li>{/each}</ul>{/if}
    {#if notice.note}<p class="note">{notice.note}</p>{/if}
    {#if notice.action}<button type="button" class="act" onclick={notice.action.run} data-testid={notice.action.id}>{notice.action.label}</button>{/if}
  </div>
  {#if onclose}<button type="button" class="x" onclick={onclose} aria-label="{t('toast.dismiss')}: {notice.text}" data-testid="sheet-notice-close">×</button>{/if}
</li>

<style>
  li[data-notice] { display: flex; align-items: flex-start; gap: 8px; padding: 6px 2px 6px 8px; }
  li[data-notice] + :global(li[data-notice]) { border-top: 1px solid var(--st-hair); }
  .dot { flex: none; width: 7px; height: 7px; margin-top: 5px; border-radius: 50%; background: var(--st-info); }
  .tone-warning > .dot { background: var(--st-warn); }
  .tone-danger > .dot { background: var(--st-danger); }
  .body { flex: 1; min-width: 0; }
  .body > * { max-width: 110ch; }
  p { margin: 0; overflow-wrap: anywhere; }
  .t { font-weight: 600; }
  .note { margin-top: 3px; color: var(--st-text-2); }
  ul { margin: 3px 0 0; padding-left: 1.2em; list-style: disc; color: var(--st-text-2); }
  button { flex: none; font: inherit; color: var(--st-text-2); background: none; border: none; border-radius: 3px; cursor: pointer; }
  .act { margin-top: 6px; padding: 3px 8px; border: 1px solid var(--st-hair-strong); color: var(--st-text); text-align: left; }
  .x { width: 24px; height: 24px; margin-top: -4px; font-size: 1rem; line-height: 1; }
  button:hover { color: var(--st-text); background: var(--st-surface-3); }
  button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  @media (max-width: 767px) { .act { min-height: 40px; } .x { width: 40px; height: 40px; margin-top: -11px; } }
</style>
