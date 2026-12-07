<script lang="ts">
  /**
   * Two panes side by side, or one over the other, with a bar between them that is dragged to
   * give one more room. The size is kept for the next visit; a double click gives the first size
   * back. `only` shows one pane over the whole area.
   */
  import { untrack, type Snippet } from 'svelte';
  import { t } from '../../../lib/i18n';

  let { first, second, direction = 'row', sized = 'first', size = 320, min = 180, minOther = 240, storageKey, only = null, label }: {
    first: Snippet;
    second: Snippet;
    direction?: 'row' | 'column';
    /** The pane whose size is kept in pixels; the other takes what is left. */
    sized?: 'first' | 'second';
    size?: number;
    min?: number;
    minOther?: number;
    storageKey?: string;
    only?: 'first' | 'second' | null;
    label?: string;
  } = $props();

  const stored = () => {
    try { const v = storageKey ? Number(localStorage.getItem(`stabileo-split-${storageKey}`)) : NaN; return Number.isFinite(v) && v > 0 ? v : null; }
    catch { return null; }
  };
  let px = $state(untrack(() => stored() ?? size));
  let host = $state<HTMLDivElement | null>(null);
  let dragging = $state(false);

  const room = () => (host ? (direction === 'row' ? host.clientWidth : host.clientHeight) : Infinity);
  const clamp = (v: number) => Math.max(min, Math.min(v, Math.max(min, room() - minOther - 6)));
  function keep(v: number) {
    px = clamp(v);
    try { if (storageKey) localStorage.setItem(`stabileo-split-${storageKey}`, String(Math.round(px))); } catch { /* private mode */ }
  }
  function down(e: PointerEvent) {
    if (!host) return;
    e.preventDefault();
    dragging = true;
    const box = host.getBoundingClientRect();
    const at = (ev: PointerEvent) => {
      const along = direction === 'row' ? ev.clientX - box.left : ev.clientY - box.top;
      keep(sized === 'first' ? along : room() - along);
    };
    const up = () => { dragging = false; window.removeEventListener('pointermove', at); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', at);
    window.addEventListener('pointerup', up);
  }
  function key(e: KeyboardEvent) {
    const grow = direction === 'row' ? 'ArrowRight' : 'ArrowDown', shrink = direction === 'row' ? 'ArrowLeft' : 'ArrowUp';
    if (e.key !== grow && e.key !== shrink) return;
    e.preventDefault();
    const step = (e.key === grow ? 1 : -1) * (sized === 'first' ? 1 : -1) * (e.shiftKey ? 64 : 16);
    keep(px + step);
  }
  const basis = $derived(`${px}px`);
</script>

<div class="sp" class:col={direction === 'column'} class:dragging bind:this={host}>
  {#if only !== 'second'}
    <div class="sp-pane" style:flex={only === 'first' || sized !== 'first' ? '1 1 0' : `0 0 ${basis}`}>{@render first()}</div>
  {/if}
  {#if !only}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="sp-bar" role="separator" tabindex="0" aria-orientation={direction === 'row' ? 'vertical' : 'horizontal'} aria-label={label ?? t('feStudy.resize')} aria-valuenow={Math.round(px)} title={t('feStudy.resize.hint')}
      onpointerdown={down} onkeydown={key} ondblclick={() => keep(size)}></div>
  {/if}
  {#if only !== 'first'}
    <div class="sp-pane" style:flex={only === 'second' || sized !== 'second' ? '1 1 0' : `0 0 ${basis}`}>{@render second()}</div>
  {/if}
</div>

<style>
  .sp { flex: 1; min-width: 0; min-height: 0; display: flex; }
  .sp.col { flex-direction: column; }
  .sp-pane { min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
  .sp-bar { flex: 0 0 6px; background: var(--st-hair); cursor: col-resize; position: relative; touch-action: none; }
  .sp.col > .sp-bar { cursor: row-resize; }
  .sp-bar::after { content: ''; position: absolute; inset: 0; margin: auto; width: 2px; height: 28px; border-radius: 1px; background: var(--st-text-3); opacity: 0.6; }
  .sp.col > .sp-bar::after { width: 28px; height: 2px; }
  .sp-bar:hover, .sp.dragging > .sp-bar, .sp-bar:focus-visible { background: var(--st-accent); outline: none; }
  .sp.dragging { user-select: none; }
</style>
