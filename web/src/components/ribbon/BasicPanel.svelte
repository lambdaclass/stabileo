<script lang="ts">
  import { shellLayout } from '../../lib/store/shell-layout.svelte';
  import { onMount, untrack } from 'svelte';
  import { t } from '../../lib/i18n';
  import ToolbarResults from '../toolbar/ToolbarResults.svelte';
  import SelectionPanel from '../SelectionPanel.svelte';
  import MovePanel from '../MovePanel.svelte';
  import EducativePanel from '../edu/EducativePanel.svelte';
  import ToolbarAdvanced from '../toolbar/ToolbarAdvanced.svelte';
  import ToolbarConfig from '../toolbar/ToolbarConfig.svelte';
  import ToolbarProject from '../toolbar/ToolbarProject.svelte';
  import KinematicPanel from '../KinematicPanel.svelte';
  import WhatIfPanel from '../WhatIfPanel.svelte';
  import SectionStressPanel from '../SectionStressPanel.svelte';
  import DataTable from '../DataTable.svelte';
  import { loadCourse, type Course } from '../../lib/course/load-course';
  import { explainedSteps } from '../../lib/store/explained-steps.svelte';
  import { dsmStepsStore } from '../../lib/store/dsmSteps.svelte';
  import { fmStepsStore } from '../../lib/store/fmSteps.svelte';
  import { uiStore } from '../../lib/store/ui.svelte';
  import SheetGrab from '../SheetGrab.svelte';
  import { AI_SHEET_VH } from '../../lib/ai/phone-sheet';
  import AiDrawer from '../AiDrawer.svelte';
  import { aiTabs } from '../../lib/ai/chat-tabs.svelte';
  import { resultsStore } from '../../lib/store/results.svelte';
  import { panelTrail } from '../../lib/advanced/panel-trail.svelte';

  /**
   * The right-hand panel: one thing, named by the command that opened it.
   *
   * It holds only what genuinely needs area and outlives a single tool —
   * results, advanced analysis, project, settings. Tool options do
   * NOT come here: they were tried here and fought the panel, because they are
   * written as horizontal strips and because putting a tool's settings at the
   * far right disconnects them from the button at the top that summoned them.
   * They live in the contextual bar under the ribbon instead.
   */

  type Props = {
    panel: string;
    /**
     * The open Model-data tab, BOUND. The ribbon lights whichever command
     * matches it, so a change made inside the table has to travel back up.
     */
    dataTab?: string;
    onClose: () => void;
  };
  let { panel, dataTab = $bindable('nodes'), onClose }: Props = $props();

  const MIN = 240;
  const MAX = 620;
  const width = $derived(Math.min(MAX, Math.max(MIN, shellLayout.panelWidth)));
  let dragging = $state(false);
  let widthPublishFrame = 0;

  const onLeft = $derived(shellLayout.panelSide === 'left' && !uiStore.isMobile);

  function publishWidth() {
    document.documentElement.style.setProperty('--st-right-panel-w', `${onLeft ? 0 : width}px`);
    document.documentElement.style.setProperty('--st-left-panel-w', `${onLeft ? width : 0}px`);
  }

  $effect(() => {
    void onLeft;
    publishWidth();
  });

  function startResize(e: PointerEvent) {
    dragging = true;
    const startX = e.clientX;
    const startW = width;
    const move = (ev: PointerEvent) => {
      shellLayout.panelWidth = Math.min(MAX, Math.max(MIN, startW + (onLeft ? 1 : -1) * (ev.clientX - startX)));
      // Publishing the width writes a custom property on the ROOT element,
      // which re-resolves styles document-wide — that must happen at most
      // once per frame, not once per pointermove.
      if (!widthPublishFrame) {
        widthPublishFrame = requestAnimationFrame(() => {
          widthPublishFrame = 0;
          publishWidth();
        });
      }
    };
    const up = () => {
      dragging = false;
      shellLayout.rememberWidth();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    e.preventDefault();
  }

  /*
   * The sheet's height and its drag live in `SheetGrab.svelte`.
   *
   * They were here, and PRO's panel did not have them — which is the kind of
   * difference nobody decides, it just follows from which surface was built
   * first. Both are the same object, so both mount the same handle.
   */

  /** Heading, so the panel always says what it is showing. */
  /*
   * ── A missing key must not become the heading ───────────────────
   *
   * `t()` returns the KEY when it finds nothing, which is the right default
   * for a label buried in a form and the wrong one for the title of a panel:
   * opening Stabileo AI showed a heading reading "ribbon.ai", because no
   * such key existed. The lookup is the same; what changes is that a miss is
   * treated as a miss.
   *
   * `panel-titles.test.ts` asserts every panel this component can show has a
   * title, so a new panel cannot reintroduce it — this fallback is the
   * safety net, not the fix.
   */
  const title = $derived.by(() => {
    const key = `ribbon.${panel}`;
    const text = t(key);
    return text === key ? '' : text;
  });

  /* Where the reader is inside Advanced, published by the view on screen (`panel-trail`). */
  const trail = $derived(panel === 'advanced' ? panelTrail.current : null);
  const crumbs = $derived(trail?.crumbs ?? []);
  let helpOpen = $state(false);
  const shownKey = $derived(trail?.running ?? crumbs.map((c) => c.label).join('›'));
  $effect(() => { void shownKey; helpOpen = false; });

  /*
   * Publish the width so fixed-position overlays can stay clear of the panel.
   *
   * Toasts are anchored bottom-right of the viewport, which used to be the
   * corner of the canvas and is now the middle of this panel — success messages
   * landed on top of the report they were announcing. A custom property is the
   * least invasive way to tell them: nothing has to be threaded through the
   * component tree, and the value follows the drag handle for free.
   *
   * Mount-only: during a drag the value is published by the rAF-throttled
   * writer in `startResize`; a reactive effect here would re-resolve the whole
   * document's styles on every pointermove.
   */
  onMount(() => {
    publishWidth();
    return () => {
      if (widthPublishFrame) cancelAnimationFrame(widthPublishFrame);
      document.documentElement.style.removeProperty('--st-right-panel-w');
      document.documentElement.style.removeProperty('--st-left-panel-w');
    };
  });

  /*
   * Bring a freshly opened analysis into view.
   *
   * The docked outputs sit below a list of thirteen analyses, and the Kinematic
   * report alone is longer than the panel. Opening Explore while Kinematic was
   * up therefore appended its sliders somewhere off the bottom of the scroll,
   * and the button you had just pressed looked like it had done nothing. The
   * count of open outputs is the trigger — it rises only when one opens, so
   * this never fights a user who has scrolled up to read something.
   */
  /* A step-by-step solution is on screen in the Advanced panel. */
  const stepsOpen = $derived(panel === 'advanced' && (dsmStepsStore.isOpen || fmStepsStore.isOpen || explainedSteps.isOpen));
  let closeParent: (() => void) | undefined;
  $effect.pre(() => {
    closeParent = stepsOpen ? untrack(() => panelTrail.current?.running ? panelTrail.current.home : undefined) : undefined;
  });
  function goHome() {
    closeParent?.();
    trail?.home?.();
  }
  let course = $state<Course | null>(null);
  $effect(() => {
    if (stepsOpen && !course) loadCourse().then((c) => { course = c; }, () => {});
  });

  let dockedOutputs = $state<HTMLElement | null>(null);
  const openOutputs = $derived(
    (uiStore.showKinematicPanel ? 1 : 0) +
    (uiStore.showWhatIf ? 1 : 0) +
    (resultsStore.stressQuery ? 1 : 0),
  );
  let lastOpen = 0;
  $effect(() => {
    const n = openOutputs;
    if (n > lastOpen && dockedOutputs) {
      requestAnimationFrame(() => dockedOutputs?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    }
    lastOpen = n;
  });
</script>

<aside
  class="basic-panel"
  class:on-left={onLeft}
  class:st-panel-scrollbars={uiStore.panelScrollbars && !uiStore.isMobile}
  data-testid="basic-panel"
  data-panel={panel}
  style:width="{width}px"
>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="bp-resize"
    class:dragging
    onpointerdown={startResize}
    role="separator"
    aria-orientation="vertical"
    aria-label={t('ribbon.resize')}
  ></div>
  <!--
    The phone's resize control and the ✕, on one row. Above 768 px the handle
    hides itself and the header keeps its own close button.
  -->
  <div class="bp-sheet-top">
    <SheetGrab storageKey={panel === 'ai' ? 'stabileo-ai-sheet-vh' : 'stabileo-basic-sheet-vh'} initial={panel === 'ai' ? AI_SHEET_VH : undefined} onclose={onClose} />
    <button
      class="bp-grab-close"
      onclick={onClose}
      title={t('ribbon.close')}
      aria-label={t('ribbon.close')}
      data-testid="bp-sheet-close"
    >×</button>
  </div>
  <!--
    Model data names itself with its tabs, so on a phone it does without a title.
    ────────────────────────────────────────────────────────────────────────────
    A row reading "DATOS" above a strip of tabs reading Nodos / Barras / Apoyos
    is the word "data" spent on 40 px of a 667 px screen, directly above six
    controls that say the same thing more precisely. Every other panel keeps its
    heading: Results and Project have nothing else that names them.
  -->
  {#if !(uiStore.isMobile && panel === 'data')}
    <header class="bp-head" class:bp-trail={crumbs.length > 0}>
      <nav class="bp-crumbs" aria-label={title} data-testid="bp-title">
        {#if crumbs.length && trail?.home}
          <button type="button" class="bp-crumb bp-home" onclick={goHome} data-testid="bp-home">{title}</button>
        {:else}
          <span class="bp-crumb bp-home" class:bp-here={!crumbs.length}>{title}</span>
        {/if}
        {#each crumbs as c, i (i)}
          {@const last = i === crumbs.length - 1}
          <span class="bp-level"><span class="bp-sep" aria-hidden="true">›</span>{#if c.go && !last}<button type="button" class="bp-crumb" onclick={c.go}>{c.label}</button>{:else}<span class="bp-crumb" class:bp-here={last} aria-current={last ? 'page' : undefined}
              data-testid={last && trail?.running ? 'adv-running' : undefined} data-adv={last ? trail?.running : undefined}>{c.label}</span>{/if}</span>
        {/each}
      </nav>
      <span class="bp-actions">
        {#if trail?.back}
          <button type="button" class="bp-back" onclick={trail.back.run} title={trail.back.title} aria-label={trail.back.title} data-testid={trail.back.testid}>← {t('adv.back')}</button>
        {/if}
        {#if trail?.help}
          <button type="button" class="bp-help" class:on={helpOpen} onclick={() => (helpOpen = !helpOpen)} aria-expanded={helpOpen}
            title={t('steps.catalog.help')} aria-label={t('steps.catalog.help')} data-testid="adv-help">?</button>
        {/if}
        <button class="bp-close" onclick={onClose} title={t('ribbon.close')} aria-label={t('ribbon.close')}>×</button>
      </span>
    </header>
    {#if helpOpen && trail?.help}<p class="bp-helptext" data-testid="adv-help-text">{trail.help}</p>{/if}
  {/if}

  <div class="bp-body" class:bp-steps={stepsOpen}>
    {#if panel === 'edu'}
      <!--
        The same panel Educational mode shows, in Basic's own right-hand
        column. There is one of it: a second exercise surface is exactly what
        a teacher and a student must not be able to disagree about.
      -->
      <EducativePanel />
    {:else if panel === 'move'}
      <MovePanel />
    {:else if panel === 'selection'}
      <SelectionPanel />
    {:else if panel === 'results'}
      <ToolbarResults hideDiagrams flat />
    {:else if panel === 'advanced' && dsmStepsStore.isOpen}
      <!--
        The step-by-step solutions are advanced functions: they open in this
        panel, with the same "← Back" as the rest, and the panel's ✕ is their
        only close.
      -->
      {#if course}<course.StepWizard />{/if}
    {:else if panel === 'advanced' && fmStepsStore.isOpen}
      {#if course}<course.FmWizard />{/if}
    {:else if panel === 'advanced' && explainedSteps.view === 'catalog'}
      {#if course}<course.StepsCatalog />{/if}
    {:else if panel === 'advanced' && explainedSteps.view === 'doc'}
      {#if course}<course.StepDocView />{/if}
    {:else if panel === 'advanced'}
      <ToolbarAdvanced flat />
      <!--
        An analysis and its output in one column: pick Kinematic here and its
        report unfolds directly beneath the button that ran it. These used to
        float over the canvas, which put the answer on top of the question.
      -->
      <div bind:this={dockedOutputs}>
        <KinematicPanel docked />
        <WhatIfPanel docked />
        <SectionStressPanel docked />
      </div>
    {:else if panel === 'settings'}
      <ToolbarConfig />
    {:else if panel === 'project'}
      <ToolbarProject flat />
    {:else if panel === 'ai'}
      {#key aiTabs.panelKey}<AiDrawer docked />{/key}
    {:else if panel === 'data'}
      <DataTable bind:activeTab={dataTab} />
    {/if}
  </div>
</aside>

<style>
  .basic-panel {
    position: relative;
    flex: none;
    display: flex;
    flex-direction: column;
    background: var(--st-surface);
    border-left: 1px solid var(--st-hair);
    font-family: var(--st-sans);
  }

  .bp-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.55rem 0.75rem;
    border-bottom: 1px solid var(--st-hair);
    flex: none;
  }

  .bp-head { gap: 0.5rem; }

  /* The levels wrap onto a second line rather than ever scrolling sideways. */
  .bp-crumbs {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 0.3rem;
    row-gap: 0.1rem;
    font-family: var(--st-mono);
    font-size: 0.68rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    line-height: 1.35;
    color: var(--st-text-2);
  }

  .bp-crumb {
    min-width: 0;
    overflow-wrap: anywhere;
    background: none;
    border: none;
    padding: 0;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    color: inherit;
    text-align: left;
  }

  button.bp-crumb { cursor: pointer; text-decoration: underline transparent; }
  button.bp-crumb:hover { color: var(--st-text); text-decoration-color: currentColor; }
  .bp-crumb.bp-here:not(.bp-home) { color: var(--st-accent); }
  .bp-level { display: inline-flex; align-items: baseline; gap: 0.3rem; min-width: 0; }
  .bp-sep { flex: none; color: var(--st-text-3); }

  .bp-actions { flex: none; display: flex; align-items: center; gap: 0.35rem; }

  .bp-back {
    background: none;
    border: 1px solid var(--st-hair-strong);
    color: var(--st-text-2);
    font-family: inherit;
    font-size: 0.68rem;
    line-height: 1;
    padding: 0.3rem 0.5rem;
    cursor: pointer;
    border-radius: var(--st-radius);
    white-space: nowrap;
  }
  .bp-back:hover { border-color: var(--st-accent); color: var(--st-accent); }

  .bp-help {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    cursor: pointer;
    font-size: 0.72rem;
    font-weight: 700;
    border: 1px solid var(--st-hair-strong);
    background: var(--st-surface-2);
    color: var(--st-text-2);
  }
  .bp-help.on { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent, #fff); }

  .bp-helptext {
    flex: none;
    margin: 0;
    padding: 0.45rem 0.75rem;
    font-size: 0.76rem;
    line-height: 1.45;
    color: var(--st-text-2);
    border-bottom: 1px solid var(--st-hair);
    max-height: 30vh;
    overflow-y: auto;
  }

  @media (max-width: 767px), (pointer: coarse) {
    .bp-back { min-height: 44px; padding: 0 0.75rem; font-size: 0.76rem; }
    .bp-help { width: 44px; height: 44px; }
    button.bp-crumb { min-height: 32px; }
  }

  .bp-close {
    background: none;
    border: none;
    color: var(--st-text-2);
    font-size: 1.2rem;
    line-height: 1;
    padding: 0.1rem 0.4rem;
    cursor: pointer;
    border-radius: var(--st-radius);
  }

  .bp-close:hover { background: var(--st-surface-3); color: var(--st-text); }

  .bp-body {
    flex: 1;
    overflow-y: auto;
    padding: 0.65rem;
  }

  /* Scrollbars always drawn when the reader asks (`styles/panel-scrollbars.css`). */

  /* A step-by-step view lays out its own header, tabs and footer, and scrolls its own body. */
  .bp-body.bp-steps { padding: 0; overflow: hidden; display: flex; flex-direction: column; min-height: 0; }

  /* A 5 px target on the panel's leading edge; the visible rule stays 1 px. */
  .bp-resize {
    position: absolute;
    left: -2px;
    top: 0;
    bottom: 0;
    width: 5px;
    cursor: col-resize;
    z-index: 2;
  }

  .on-left { border-left: none; border-right: 1px solid var(--st-hair); }
  .on-left .bp-resize { left: auto; right: -2px; }

  .bp-resize:hover,
  .bp-resize.dragging { background: var(--st-accent); }

  /* The handle row does not exist on a desktop, where the panel is resized
     from its leading edge and the header keeps its own ✕. */
  .bp-sheet-top { display: none; }

  /* ── The phone: a bottom sheet, not a side panel ──────────────────────
     Same panel, same contents, laid out along the axis a phone has more of.

     As a side panel it would take its remembered desktop width — 320 px of a
     375 px screen — and opening the results would hide the structure they
     describe. That is the measurement the old right drawer was already moved
     for; this is the same decision applied to the panel that replaced it, so
     the two do not disagree about what a phone should do.

     The height is `--st-sheet-h`, a token because `.app-body` in `App.svelte`
     reserves exactly that much: the sheet shares the screen with the canvas
     rather than covering it, so the model above it is really there and gets
     framed into what is left. Fixed for now — §5.3 of the handoff is the grab
     handle and the drag between a peek height and full, and it is the next
     piece of work rather than part of this one.
     ────────────────────────────────────────────────────────────────── */
  @media (max-width: 767px) {
    .basic-panel {
      position: fixed;
      top: auto;
      --st-sheet-bottom: var(--st-phone-bar-h);
      bottom: max(var(--st-sheet-bottom), var(--st-keyboard-h, 0px));
      left: 0;
      right: 0;
      /* Beats the inline `style:width` the drag handle writes, which is a
         desktop measurement and meaningless here. */
      width: 100% !important;
      /* Written by `SheetGrab` as the reader drags; the token in
         `styles/tokens.css` is the value it starts from. `.app-body` reserves
         exactly this much, so the canvas is the size it appears to be. */
      height: min(var(--st-sheet-h), calc(100dvh - max(var(--st-phone-bar-h), var(--st-keyboard-h, 0px)) - var(--st-app-header-h, 54px) - var(--st-phone-bar-top-h)));
      max-height: var(--st-sheet-h);
      z-index: 60;
      border-left: none;
      border-top: 1px solid var(--st-hair-strong);
      border-radius: 12px 12px 0 0;
      animation: st-sheet-slide-up 0.25s ease;
    }

    /* A horizontal drag on the leading edge cannot widen a full-width sheet. */
    .bp-resize { display: none; }

    /*
       Model data goes edge to edge.
       ─────────────────────────────
       The body's 0.65rem gutters are right for prose and for the stacked
       controls in Results, and wrong for this panel: they cost the six-button
       grid and the table 21 px of a 375 px screen for whitespace nobody reads.
       The tab strip carries its own 4 px instead.
    */
    .basic-panel[data-panel='ai'] .bp-body { padding: 0; overflow: hidden; }
    .basic-panel[data-panel='data'] .bp-body {
      padding-left: 0;
      padding-right: 0;
      padding-top: 0;
    }

    /* ── The handle row ─────────────────────────────────────────────
       The handle itself is `SheetGrab.svelte`; this row exists to put the ✕
       beside it, so there is one place to close from whatever the panel shows.
       ──────────────────────────────────────────────────────────── */
    .bp-sheet-top {
      display: flex;
      align-items: center;
      flex: none;
      position: relative;
    }

    .bp-sheet-top :global(.grab) { flex: 1; }

    .bp-grab-close {
      position: absolute;
      right: 2px;
      top: 50%;
      transform: translateY(-50%);
      width: 44px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      border: none;
      color: var(--st-text-2);
      font-size: 1.5rem;
      line-height: 1;
      cursor: pointer;
      /* Its own gesture, not the handle's. */
      touch-action: manipulation;
    }

    .bp-grab-close:active { color: var(--st-text); }



    /*
       One ✕, on the handle row. The header's own would be a second one four
       millimetres below the first, both closing the same panel — which is what
       shipped for exactly one build of this branch.
    */
    .bp-close { display: none; }

    /* Reduced at the top: the grab handle above already carries that space,
       and stacking both left a tall empty band before the title. */
    .bp-head { padding: 0.1rem 0.4rem 0.4rem 0.75rem; }
  }
</style>
