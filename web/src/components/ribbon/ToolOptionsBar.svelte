<script lang="ts">
  import { t } from '../../lib/i18n';
  import { uiStore } from '../../lib/store/ui.svelte';
  import { modelStore } from '../../lib/store/model.svelte';
  import { resultsStore } from '../../lib/store/results.svelte';
  import SelectionDeleteButton from './SelectionDeleteButton.svelte';
  import SelectionClipboardButtons from './SelectionClipboardButtons.svelte';
  import ToolOptions from './ToolOptions.svelte';
  import ResultsViewPicker from '../toolbar/ResultsViewPicker.svelte';
  import { activeQuantity, activeRepresentation } from '../../lib/store/result-view';

  /**
   * The armed tool's options, the selection's commands and the model's state, on a card that
   * floats over the top of the model and can be dragged anywhere on it.
   */
  import { onMount } from 'svelte';
  import { floatingBar, placeBar } from '../../lib/store/floating-bar.svelte';

  let bar = $state<HTMLDivElement>();
  let size = $state({ w: 0, h: 0, W: 0, H: 0 });
  const at = $derived(placeBar(floatingBar.pos, size.w, size.h, size.W, size.H));

  $effect(() => {
    floatingBar.rect = size.W > 0 ? { left: at.left, top: at.top, w: size.w, h: size.h } : null;
    return () => { floatingBar.rect = null; };
  });

  onMount(() => {
    const host = bar?.parentElement;
    if (!bar || !host) return;
    const measure = () => {
      if (!bar) return;
      size = { w: bar.offsetWidth, h: bar.offsetHeight, W: host.clientWidth, H: host.clientHeight };
    };
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    ro.observe(host);
    measure();
    return () => ro.disconnect();
  });

  let drag: { x: number; y: number; left: number; top: number } | null = null;

  function moveTo(left: number, top: number) {
    floatingBar.move({ cx: size.W > 0 ? (left + size.w / 2) / size.W : 0.5, top });
  }

  function grab(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, left: at.left, top: at.top };
  }

  function follow(e: PointerEvent) {
    if (!drag) return;
    moveTo(drag.left + e.clientX - drag.x, drag.top + e.clientY - drag.y);
  }

  function release() {
    if (!drag) return;
    drag = null;
    floatingBar.move(placedAsStored());
    floatingBar.remember();
  }

  function placedAsStored() {
    return { cx: size.W > 0 ? (at.left + size.w / 2) / size.W : 0.5, top: at.top };
  }

  function nudge(e: KeyboardEvent) {
    const step = e.shiftKey ? 40 : 10;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    moveTo(at.left + d[0], at.top + d[1]);
    floatingBar.move(placedAsStored());
    floatingBar.remember();
  }

  /**
   * The build progression, lifted out of the bottom status bar.
   *
   * This guidance already existed and was already translated — it sat at the
   * very bottom of the window, the furthest possible point from where the work
   * happens, so nobody read it. Same logic, same strings, next to the tools.
   *
   * There is deliberately no "results are stale" state: the store carries no
   * flag for it, and an indicator that cannot actually detect the condition is
   * worse than none, because it teaches the user to trust a light that lies.
   */
  const state = $derived.by(() => {
    if (resultsStore.results != null || resultsStore.results3D != null) {
      return { key: 'status.resolved', tone: 'ok' };
    }
    const n = modelStore.nodes.size;
    if (n === 0) return { key: 'status.hintCreateNodes', tone: 'idle' };
    if (modelStore.elements.size === 0) return { key: 'status.hintConnectBars', tone: 'idle' };
    if (modelStore.supports.size === 0) return { key: 'status.hintAddSupports', tone: 'idle' };
    if (modelStore.model.loads.length === 0) return { key: 'status.hintAddLoads', tone: 'idle' };
    return { key: 'status.hintReadyToSolve', tone: 'warn' };
  });

  /*
   * ── On a phone, only while something is selected ──────────────────
   * The armed tool's options live in the modelling sheet there, between its
   * tool buttons and its table (DataTable), next to what they configure; a
   * row of them under the ribbon cost the model a band of screen and read
   * as detached. What stays here is what a selection needs wherever you are:
   * its read-out and the delete button.
   */
  const phone = $derived(uiStore.isMobile);

  /*
   * Basic with load cases and combinations on: which result the drawing shows (a case, a
   * combination, the envelope) and what to compare it with, here beside the tools rather than
   * down the results panel, while a result is drawn.
   */
  const resultsView = $derived(
    uiStore.appMode === 'basico' && uiStore.loadCasesEnabled && resultsStore.hasDisplayChoices
    && uiStore.showPrimarySelector
    && (activeQuantity() !== null || resultsStore.diagramType === 'deformed'),
  );
  const compares = $derived(resultsView && uiStore.showSecondarySelector
    && resultsStore.diagramType !== 'deformed' && activeRepresentation() === 'diagram');
</script>

<!-- A phone shows nothing here: its options sit in the modelling sheet and its
     delete button floats over the model (Viewport, Viewport3D), so a selection
     no longer pushes the drawing down with a row of its own. -->
{#if !phone}
<div class="tool-bar" class:dragging={drag !== null} bind:this={bar} style:left="{at.left}px" style:top="{at.top}px" style:visibility={size.W > 0 ? null : 'hidden'} role="toolbar" aria-label={t('toolBar.label')} data-testid="tool-options-bar" data-covers-model>
  <button
    type="button"
    class="tb-grip"
    title={t('toolBar.move')}
    aria-label={t('toolBar.move')}
    data-testid="tool-options-grip"
    onpointerdown={grab}
    onpointermove={follow}
    onpointerup={release}
    onpointercancel={release}
    ondblclick={() => floatingBar.reset()}
    onkeydown={nudge}
  ><span aria-hidden="true"></span></button>
  {#if !phone}
    <div class="tb-opts" data-testid="tool-options">
      <ToolOptions />
    </div>
  {/if}

  <!--
    A selected support or load is edited at the left, in the options row's edit
    mode (ToolOptions), which carries its own delete; it is no longer repeated here.
  -->
  {#if resultsView}
    <ResultsViewPicker showsPrimary showsSecondary={compares} inBar />
  {/if}

  <!-- Copy, paste and delete what is selected: a phone has no Ctrl+C or Delete key. -->
  <SelectionClipboardButtons />
  <SelectionDeleteButton />

  {#if !phone}
    <div class="tb-state" title={t(state.key)} data-testid="model-state" data-tone={state.tone}>
      <span class="tb-dot" data-tone={state.tone} aria-hidden="true"></span>
      <span class="tb-state-text">{t(state.key)}</span>
    </div>
  {/if}
</div>
{/if}

<style>
  .tool-bar {
    position: absolute;
    z-index: 25;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 0.6rem;
    row-gap: 4px;
    width: max-content;
    max-width: min(960px, calc(100% - 16px));
    padding: 5px 10px 5px 24px;
    background: color-mix(in srgb, var(--st-surface) 94%, transparent);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius-lg);
    box-shadow: 0 10px 28px -12px rgba(0, 0, 0, 0.7);
    backdrop-filter: blur(4px);
    font-family: var(--st-sans);
    font-size: 0.82rem;
    color: var(--st-text-2);
  }
  .tool-bar.dragging { box-shadow: 0 14px 34px -10px rgba(0, 0, 0, 0.8); }

  .tb-grip {
    position: absolute;
    left: 3px;
    top: 3px;
    bottom: 3px;
    width: 14px;
    padding: 0;
    border: none;
    border-radius: calc(var(--st-radius-lg) - 3px);
    background: transparent;
    color: var(--st-text-3);
    cursor: grab;
    touch-action: none;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .tb-grip span {
    width: 4px;
    height: 14px;
    background-image: radial-gradient(currentColor 1px, transparent 1.2px);
    background-size: 4px 4px;
  }
  .tb-grip:hover, .tb-grip:focus-visible { background: var(--st-surface-3); color: var(--st-text); }
  .tool-bar.dragging .tb-grip { cursor: grabbing; }

  .tb-opts { display: contents; }

  .tb-opts :global(.tb-sep:last-child) { display: none; }

  .tb-opts :global(.ft-hint), .tb-opts :global(.tb-hint) {
    order: 98;
    flex: 1 1 96px;
    min-width: 0;
    max-width: 340px;
    margin: 0;
    font-size: 0.7rem;
    color: var(--st-text-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tb-opts :global(.ft-opt-btn), .tb-opts :global(input), .tb-opts :global(select) {
    padding-top: 0;
    padding-bottom: 0;
    min-height: 0;
    height: 20px;
    line-height: 18px;
  }

  /* ── Model state ──────────────────────────────────────────────────── */

  .tb-state {
    order: 99;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.4rem;
    flex: 1 1 24px;
    min-width: 14px;
    overflow: hidden;
    font-family: var(--st-mono);
    font-size: 0.64rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .tb-state-text { overflow: hidden; text-overflow: ellipsis; }

  .tb-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex: none;
  }

  .tb-dot[data-tone='ok'] { background: var(--st-ok); }
  .tb-dot[data-tone='warn'] { background: var(--st-warn); }
  .tb-dot[data-tone='idle'] { background: var(--st-text-3); }

  .tb-state[data-tone='ok'] .tb-state-text { color: var(--st-ok); }
  .tb-state[data-tone='warn'] .tb-state-text { color: var(--st-warn); }
  .tb-state[data-tone='idle'] .tb-state-text { color: var(--st-text-3); }

  @media (max-width: 900px) {
    .tb-state-text { display: none; }
  }
</style>
