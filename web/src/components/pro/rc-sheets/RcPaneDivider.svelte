<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { rcPanes } from '../../../lib/store/rc-panes.svelte';

  let { desk }: { desk: HTMLElement | null } = $props();
  const EDGE = 110;
  let on = $state(false);
  function move(e: PointerEvent) {
    const r = desk?.getBoundingClientRect();
    if (!on || !r) return;
    const x = e.clientX - r.left;
    if (x < EDGE) rcPanes.setFold('main');
    else if (x > r.width - EDGE) rcPanes.setFold('side');
    else rcPanes.setSplit(x / r.width);
  }
  function key(e: KeyboardEvent) {
    const step = e.key === 'ArrowLeft' ? -0.03 : e.key === 'ArrowRight' ? 0.03 : 0;
    if (step) { e.preventDefault(); rcPanes.setSplit(rcPanes.split + step); }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="rpd" class:on role="separator" aria-orientation="vertical" aria-valuenow={Math.round(rcPanes.split * 100)} aria-label={t('rcSheets.pane.divider')} title={t('rcSheets.pane.divider')} tabindex="0" data-testid="rc-pane-divider"
  onpointerdown={(e) => { if (e.button !== 0) return; on = true; e.currentTarget.setPointerCapture(e.pointerId); }} onpointermove={move} onpointerup={() => (on = false)} onpointercancel={() => (on = false)}
  ondblclick={() => rcPanes.setFold('side')} onkeydown={key}></div>

<style>
  .rpd { flex: none; width: 7px; cursor: col-resize; touch-action: none; background: var(--st-surface-2); border: solid var(--st-hair); border-width: 0 1px; }
  .rpd:hover, .rpd.on, .rpd:focus-visible { background: var(--st-accent-fill); outline: none; }
</style>
