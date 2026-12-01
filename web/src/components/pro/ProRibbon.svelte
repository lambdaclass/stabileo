<script lang="ts">
  import AnalysisMeshControl from './plates/AnalysisMeshControl.svelte';
  import { deskUi } from '../../lib/store/design-desk-ui.svelte';
  import { openDeskAt } from '../../lib/pro/design-navigation';
  import { rememberStageTab, stageEntryTab } from '../../lib/pro/stage-memory.svelte';
  import ProCommandPalette from './ProCommandPalette.svelte';
  import { t } from '../../lib/i18n';
  /*
   * Through the barrel, like every other PRO component.
   *
   * Importing `../../lib/store/ui.svelte` directly gave this component its OWN
   * module instance of the store: clicks updated a `uiStore` nobody else read,
   * so the ribbon's own highlight followed the click and the panel never did.
   * One module specifier, one store.
   */
  import { uiStore, modelStore, resultsStore, historyStore, verificationStore } from '../../lib/store';
  import { saveProject } from '../../lib/store/file';
  import { canOpenRebar3D, openRebar3DView, rebar3DMissingSteps } from '../../lib/store/rebar-open';
  import Icon from '../ribbon/Icon.svelte';
  import { buildProStages, PRO_TAB_STAGE, type ProStage, type ProCmd } from '../../lib/pro/stages';
  import { TWO_D_INTERNAL_FORCE_LABELS as F2D } from '../../lib/geometry/coordinate-system';

  /**
   * PRO's command bar: a two-level ribbon.
   *
   * ── Why tabs here, when Basic refuses them ────────────────────────────
   *
   * Basic's ribbon is one permanent row on purpose: its work is a loop —
   * draw, solve, look — crossed many times a minute, and a tab is the wrong
   * control for something you traverse constantly.
   *
   * PRO is not a loop, it is a pipeline. Modelling the geometry and detailing
   * the reinforcement are activities separated by hours, not seconds. That is
   * the same shape Fusion uses tabs for — Solid and Sheet Metal are not two
   * steps of one gesture, they are two trades. So tabs are right here and
   * wrong there; the two modes are different applications.
   *
   * ── What it replaced ──────────────────────────────────────────────────
   *
   * A single row where four dropdown menus held thirteen destinations and the
   * real commands — Solve, Report, Examples, DXF — were pushed to the far
   * right. Navigation had taken the row that belongs to commands, and no view
   * ever showed the whole structure: you could not see the thirteen
   * destinations together, only whichever menu was open.
   *
   * Now the destinations are buttons under their stage, visible without
   * opening anything, and the commands are back in the row.
   *
   * ── The left column ───────────────────────────────────────────────────
   *
   * Everything left of the rule survives a tab change: the document commands
   * in their 2×2 block, and above them Select and Pan, which are the two
   * controls used at every stage. That is what the rule divides — not
   * decoration, but "this does not belong to any tab".
   */

  type Props = {
    onSolve: () => void;
    onReport: () => void;
    canSolve: boolean;
    canReport: boolean;
    isSolving: boolean;
    /** Model checks that must be cleared before solving. */
    errorCount: number | null;
    /** Which right-panel view is open, so Project can light up. */
    proPanel: string | null;
    onOpenProject: () => void;
  };
  let {
    onSolve, onReport,
    canSolve, canReport, isSolving, errorCount,
    proPanel, onOpenProject,
  }: Props = $props();

  /*
   * Remembered, like the right panel's width: whether you work with the
   * commands showing is a preference, not a per-session accident.
   */
  const RIBBON_KEY = 'stabileo-pro-ribbon-open';
  let ribbonOpen = $state(((): boolean => {
    try { return localStorage.getItem(RIBBON_KEY) !== '0'; } catch { return true; }
  })());
  $effect(() => {
    try { localStorage.setItem(RIBBON_KEY, ribbonOpen ? '1' : '0'); } catch { /* private mode */ }
  });

  const mod = typeof navigator !== 'undefined' && navigator.platform?.includes('Mac') ? '⌘' : 'Ctrl';

  let exampleBtn: HTMLButtonElement | undefined = $state();

  const solved = $derived(resultsStore.results3D != null || resultsStore.results != null);

  /*
   * Axial stays lit whichever way it is drawn: `axialColor` is the same
   * quantity presented differently, and that choice lives in the panel.
   */
  const shownDiagram = $derived(
    resultsStore.diagramType === 'axialColor' ? 'axial' : resultsStore.diagramType,
  );


  function openRebar3DFromRibbon(): void { openRebar3DView(); }

  /*
   * The command tree lives in `lib/pro/stages.ts`, not here.
   *
   * The phone draws the same commands as a grid inside its panel — it cannot
   * fit a four-stage ribbon in 375 px — so the definition is shared rather than
   * owned by whichever surface needed it first. Adding a command is one line
   * there and both surfaces get it, and a coherence test guards the rules a new
   * entry has to satisfy.
   */
  const STAGES: ProStage[] = $derived(buildProStages({
    solved,
    canSolve,
    canReport,
    onSolve,
    onReport,
    onRebar3D: openRebar3DFromRibbon,
    canRebar3D: () => canOpenRebar3D(),
    rebar3DMissingSteps,
  }));

  /** Which stage owns the panel view — shared with the phone grid. */
  const TAB_STAGE = PRO_TAB_STAGE;

  /*
   * The visible tab follows the panel, not a separate selection.
   *
   * Two sources of truth for "where am I" is how a ribbon comes to show one
   * stage while the panel shows another — and the panel can be moved from
   * elsewhere (a toast action, an error banner's "go fix it" arrow).
   *
   * Project maps to no stage ('' above), and falling back to STAGES[0] showed
   * MODEL's commands with no tab lit — the ribbon claimed you were somewhere
   * you had never been. So the last real stage is remembered, and with Project
   * open the row keeps showing the stage you actually came from.
   */
  let lastStage = $state('model');
  const mappedStage = $derived(TAB_STAGE[uiStore.proActiveTab] ?? 'model');
  $effect(() => { if (mappedStage) lastStage = mappedStage; });
  // A remembered stage that is no longer offered (Design turned off) is not one to show.
  const activeStage = $derived(mappedStage || (STAGES.some((s) => s.id === lastStage) ? lastStage : 'model'));
  const stage = $derived(STAGES.find(s => s.id === activeStage) ?? STAGES[0]);

  $effect(() => { rememberStageTab(uiStore.proActiveTab); });

  function openStage(s: ProStage) {
    moreOpen = null;
    // Design is one workspace: the desk, docked around the viewer, on the place it was left.
    if (s.id === 'design') { openDeskAt(); return; }
    // Landing on a stage lands on the command last used in it (its home the first time), so
    // the panel always agrees with the tab. Another stage leaves design (its state stays).
    if (TAB_STAGE[uiStore.proActiveTab] !== s.id) uiStore.proActiveTab = stageEntryTab(s.id, s.home);
    uiStore.proPanelVisible = true;
    deskUi.open = false;
  }

  function run(c: ProCmd) {
    if (c.enabled && !c.enabled()) return;
    if (c.diagram) resultsStore.diagramType = c.diagram as never;
    // A command that names a destination must SHOW it: the panel can be closed
    // (it hides, it never unmounts), and a click that changes a hidden panel
    // reads as a click that did nothing.
    if (c.tab) {
      uiStore.proActiveTab = c.tab;
      uiStore.proPanelVisible = true;
      // The panel it opens is beside the viewer, where design's piece sheet was.
      deskUi.open = false;
    }
    /*
     * A drawing command arms the pointer AND shows its table.
     *
     * Those are not two ways of working to choose between — they are the two
     * halves of one: type the nodes with their coordinates in the panel, then
     * click those nodes to lay members, supports and plates on them. The
     * pointer box over the model says which tool is live and takes you back
     * to Select, which is the one place a mode is worth announcing.
     */
    if (c.tool) uiStore.currentTool = c.tool as never;
    else if (c.tab) uiStore.currentTool = 'select';
    c.action?.();
  }

  /* ── Stage badges ─────────────────────────────────────────────────────
   *
   * PRO already knows all of this; it was just scattered across the tab that
   * produced it, so telling where you were in the pipeline meant visiting the
   * stages one at a time.
   *
   * Only states that can be read honestly are shown. DESIGN reads
   * `verificationStore.summary`, which the code check fills with pass / warn /
   * fail counts — the same numbers the design table prints, so the badge and
   * the table can never disagree.
   */
  type Badge = { tone: 'ok' | 'warn' | 'danger'; text: string } | null;

  /** The right-hand panel is showing what Select picks up. */
  const selectPanelShowing = $derived(
    uiStore.proPanelVisible && uiStore.proActiveTab === 'selection',
  );

  const badges = $derived.by((): Record<string, Badge> => ({
    model: modelStore.nodes.size === 0 || errorCount === null
      ? null
      : errorCount > 0
        ? { tone: 'danger', text: String(errorCount) }
        : { tone: 'ok', text: '' },
    conditions: modelStore.model.loads.length > 0 ? { tone: 'ok', text: '' } : null,
    analyse: solved ? { tone: 'ok', text: '' } : null,
    /*
     * Failing outranks warning outranks clean: the badge reports the worst
     * thing in the stage, because that is what decides whether you can stop.
     */
    design: (() => {
      const sum = verificationStore.summary;
      if (!sum || sum.totalMembers === 0) return null;
      if (sum.fail > 0) return { tone: 'danger' as const, text: String(sum.fail) };
      if (sum.warn > 0) return { tone: 'warn' as const, text: String(sum.warn) };
      return { tone: 'ok' as const, text: '' };
    })(),
  }));
  /** Which on-demand group is open, if any. Closed by a pick, a click elsewhere or Escape. */
  let moreOpen = $state<string | null>(null);
  /*
   * Fixed, at the button's foot: the group row scrolls sideways (`overflow-x: auto`), which would
   * clip a list positioned inside it.
   */
  let morePos = $state({ left: 0, top: 0 });
  function toggleMore(id: string, btn: HTMLElement) {
    if (moreOpen === id) { moreOpen = null; return; }
    const r = btn.getBoundingClientRect();
    morePos = { left: Math.round(r.left), top: Math.round(r.bottom + 2) };
    moreOpen = id;
  }
  $effect(() => {
    if (!moreOpen) return;
    const away = (e: Event) => { if (!(e.target as Element | null)?.closest?.('.pr-more')) moreOpen = null; };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') moreOpen = null; };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', esc); };
  });

  /** Whether a command reads as on: see `ProCmd.activeWhen`. */
  function isOn(c: ProCmd): boolean {
    return c.activeWhen ? c.activeWhen()
      : (!!c.tab && uiStore.proActiveTab === c.tab)
      || (!!c.diagram && shownDiagram === c.diagram)
      || (!!c.tool && uiStore.currentTool === c.tool);
  }
  let paletteOpen = $state(false);
</script>

{#snippet cmd(c: ProCmd, inMenu: boolean)}
  {@const on = !c.enabled || c.enabled()}
  {@const steps = on ? [] : (c.blockedKeys?.() ?? []).map((k) => t(k))}
  {@const why = steps.length
    ? `${t('proRibbon.blockedIntro')}: ${steps.join(' · ')}`
    : (on ? '' : t('ribbon.needsSolve'))}
  {@const hint = [c.testing ? t('rcSheets.testingNotice') : '', c.descKey ? t(c.descKey) : '', why].filter(Boolean).join(' — ')}
  <button
    class="pr-cmd"
    class:pr-menu-item={inMenu}
    role={inMenu ? 'menuitem' : undefined}
    class:active={isOn(c)}
    disabled={!on}
    onclick={() => { if (inMenu) moreOpen = null; run(c); }}
    title={hint ? `${t(c.labelKey)} — ${hint}` : t(c.labelKey)}
    aria-describedby={hint ? `pr-cmd-desc-${c.id}` : undefined}
    data-testid="pr-cmd-{c.id}"
  >
    <span class="pr-icon"><Icon name={c.icon ?? 'data'} rotate={c.rotate ?? 0} size={20} /></span>
    <span class="pr-cmd-label" class:symbol={!!c.label}>
      {c.label ?? (c.id === 'solve' && isSolving ? t('pro.solving') : t(c.labelKey))}
    </span>
    {#if c.testing}<span class="pr-cmd-testing" data-testid="pr-cmd-testing-{c.id}">{t('rcSheets.testingBadge')}</span>{/if}
  </button>
  <!--
    The same sentence the tooltip carries, as text.

    A `title` is invisible to a keyboard, invisible to a screen reader that is not
    hovering, and gone the moment the pointer leaves. A disabled command that can
    only explain itself on hover cannot explain itself at all to the people most
    likely to be stuck. Outside the button because a disabled button is not
    focusable, and `aria-describedby` still resolves.
  -->
  {#if hint}
    <span class="sr-only" id="pr-cmd-desc-{c.id}" data-testid="pr-cmd-why-{c.id}">{hint}</span>
  {/if}
{/snippet}

<nav class="pro-ribbon" data-testid="pro-ribbon">
  <!--
    Document commands, in the same 2×2 block Basic uses, spanning both rows.
    Two rows of two rather than a row of four: at ribbon height a single row of
    small square glyphs reads as a strip of unrelated marks.
  -->
  <div class="pr-main">
    <div class="pr-tabrow">
      <!--
        Select and Pan sit at the tab row, outside the tabs: they are the two
        controls used at every stage, so they belong to none of them.
      -->
      <!--
        Document commands and the two persistent tools share the tab row, at the
        tabs' own hierarchy. They were a 2×2 block spanning both rows, which
        gave four commands the visual weight of an entire stage and pushed the
        tabs inward; one row of icons beside the tabs says what they are — the
        things that outrank the tab you happen to be on.
      -->
      <div class="pr-tools">
        <button
          class="pr-tool"
          class:active={proPanel === 'project'}
          onclick={() => onOpenProject()}
          title={t('ribbon.project')}
          data-testid="pr-project"
        ><Icon name="project" size={16} /></button>
        <button
          class="pr-tool"
          onclick={() => saveProject()}
          title="{t('project.saveTab')} ({mod}+S)"
          data-testid="pr-save"
        ><Icon name="save" size={16} /></button>
        <button
          class="pr-tool"
          onclick={() => historyStore.undo()}
          disabled={!historyStore.canUndo}
          title="{t('toolbar.undo')} ({mod}+Z)"
        ><Icon name="undo" size={16} /></button>
        <button
          class="pr-tool"
          onclick={() => historyStore.redo()}
          disabled={!historyStore.canRedo}
          title="{t('toolbar.redo')} ({mod}+Y)"
        ><Icon name="redo" size={16} /></button>
        <span class="pr-tool-sep" aria-hidden="true"></span>
        <!--
          ── Move and Select, back beside undo and redo ──────────────────
          Two different things wear these two buttons, and the difference is
          the whole reason the highlights differ.

          MOVE is a pointer mode. It lights while the pointer is in it, which
          is what "mode" means, and the default is Select so it is not lit
          for free.

          SELECT opens a PANEL — which kinds a click picks up, a setting that
          persists across dozens of gestures and was a dropdown that closed on
          every choice. So it lights while that panel is showing, not while
          the select tool is armed: pressing Nodes changes the panel and takes
          the paint off this button, and the pointer is STILL selecting,
          because nothing has yet asked it to draw. The tool only changes when
          a "Draw …" button in a panel says so.
        -->
        <!--
          ── Two different things a button can be saying ──────────────
          The BOX means "this is what the right-hand panel is showing". The
          coloured ICON means "this is what the pointer is doing". For every
          other command in the bar those coincide, so one highlight served for
          both; for these two they come apart, and one highlight then claims
          something untrue.

          Move has no right-hand panel at all, so it never takes a box — it
          would be pointing at a panel that does not exist. It paints its icon
          whenever the pointer is panning, however that was reached.

          Select has one, and keeps the pointer SELECTING after you open some
          other panel: pressing Nodes takes the box off it and leaves the icon
          lit, because nothing has yet asked the pointer to draw.
        -->
        <button
          class="pr-tool"
          class:tool-on={uiStore.currentTool === 'pan'}
          aria-pressed={uiStore.currentTool === 'pan' ? 'true' : 'false'}
          onclick={() => { uiStore.currentTool = 'pan'; }}
          title={t('float.pan')}
          data-testid="pr-pan"
        ><Icon name="pan" size={16} /></button>
        <button
          class="pr-tool"
          class:active={selectPanelShowing}
          class:tool-on={uiStore.currentTool === 'select'}
          aria-pressed={selectPanelShowing ? 'true' : 'false'}
          onclick={() => {
            /* Back to selecting AND show what it picks up: the button that
               opens the panel is also the way back from a drawing mode. */
            uiStore.currentTool = 'select';
            uiStore.proActiveTab = 'selection';
            uiStore.proPanelVisible = true;
          }}
          title={t('float.select')}
          data-testid="pr-select"
        ><Icon name="select" size={16} /></button>
      </div>

      <div class="pr-tabs" role="tablist">
        {#each STAGES as s (s.id)}
          {@const badge = badges[s.id]}
          <button
            class="pr-tab"
            class:active={s.id === activeStage}
            role="tab"
            aria-selected={s.id === activeStage}
            onclick={() => openStage(s)}
            data-testid="pr-stage-{s.id}"
          >
            {t(s.labelKey)}
            {#if badge}
              <span class="pr-badge" data-tone={badge.tone}>{badge.text || '✓'}</span>
            {/if}
          </button>
        {/each}
      </div>

      <span class="pr-spacer"></span>

      <button class="pr-search" onclick={() => (paletteOpen = true)} title={t('palette.title')} aria-label={t('palette.title')} data-testid="pr-search">
        <Icon name="search" size={14} />
        <span class="pr-search-label">{t('palette.find')}</span>
        <kbd>{mod}+K</kbd>
      </button>

      <!--
        Collapse the ribbon, not the bar. On a laptop the model is the scarce
        resource, and an engineer who has settled into one stage does not need
        its commands on screen — but does need the tabs, to leave it. So the
        chevron folds the command row and keeps the tabs.
      -->
      <button
        class="pr-tool"
        onclick={() => (ribbonOpen = !ribbonOpen)}
        title={ribbonOpen ? t('proRibbon.collapse') : t('proRibbon.expand')}
        aria-expanded={ribbonOpen}
        data-testid="pr-toggle-ribbon"
      >{ribbonOpen ? '⌃' : '⌄'}</button>
    </div>

    <!--
      Design draws no groups while the desk is on screen: the desk's own bar, right under this
      row, carries the four steps of design with their state and the actions of the step in hand
      (`DeskProcessBar.svelte`), and the rail holds every place. The commands of the stage open
      those same places; they are listed here only when the desk is not showing.
    -->
    {#if ribbonOpen && !(stage.id === 'design' && deskUi.open)}
    <div class="pr-groups">
      {#each stage.groups as g (g.id)}
        <section class="pr-group" class:pr-group-menu={g.menu} data-group={g.id}>
          {#if g.menu}
            <!-- Tools on demand: one button, its commands in a list under it (see `ProGroup.menu`). -->
            <div class="pr-cmds pr-more">
              <button
                class="pr-cmd"
                class:active={g.cmds.some(isOn)}
                aria-haspopup="menu"
                aria-expanded={moreOpen === g.id}
                onclick={(e) => toggleMore(g.id, e.currentTarget)}
                title={t(g.labelKey)}
                data-testid="pr-more-{g.id}"
              >
                <span class="pr-icon"><Icon name="data" size={20} /></span>
                <span class="pr-cmd-label">{t(g.labelKey)} ▾</span>
              </button>
              {#if moreOpen === g.id}
                <div class="pr-more-list" role="menu" aria-label={t(g.labelKey)} style:left="{morePos.left}px" style:top="{morePos.top}px" data-testid="pr-more-list-{g.id}">
                  {#each g.cmds as c (c.id)}{@render cmd(c, true)}{/each}
                </div>
              {/if}
            </div>
          {:else}
            <div class="pr-cmds">
              {#each g.cmds as c (c.id)}{@render cmd(c, false)}{/each}
              {#if g.id === 'run'}<AnalysisMeshControl />{/if}
            </div>
          {/if}
          <p class="pr-group-label">{t(g.labelKey)}</p>
        </section>
      {/each}
    </div>
    {/if}
  </div>
</nav>

<ProCommandPalette stages={STAGES} {run} bind:open={paletteOpen} />

<style>
  .pro-ribbon {
    display: flex;
    align-items: stretch;
    background: var(--st-surface);
    border-bottom: 1px solid var(--st-hair);
    font-family: var(--st-sans);
    user-select: none;
    flex: none;
  }

  /* ── The column that survives a tab change ─────────────────────────── */

  /* Same rule as `OutcomeBadge`: the description is for assistive tech, not for the eye. */
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
  }

  .pr-tool-sep {
    width: 1px;
    height: 16px;
    margin: 0 0.25rem;
    background: var(--st-hair);
    flex: none;
  }

  .pr-quick {
    display: grid;
    grid-template-columns: 1fr 1fr;
    /*
       `auto` rows, not `1fr`: the bar is two rows tall, and equal fractions
       stretched the four cells over the whole height so the pairs drifted
       apart. The block should hug its buttons and centre as a unit.
    */
    grid-template-rows: auto auto;
    align-content: center;
    padding: 0;
    border-right: 1px solid var(--st-hair);
    flex: none;
  }

  .pr-quick-row { display: contents; }

  .pr-quick-row:first-child .pr-quick-btn { border-bottom: 1px solid var(--st-hair-strong); }
  .pr-quick-row:first-child .pr-quick-btn:first-child { border-right: 1px solid var(--st-hair-strong); }

  .pr-quick-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    color: var(--st-text-2);
    padding: 0.3rem 0.55rem;
    cursor: pointer;
    transition: background 0.12s, color 0.12s;
  }

  .pr-quick-btn:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .pr-quick-btn:disabled { opacity: 0.35; cursor: not-allowed; }

  .pr-main { display: flex; flex-direction: column; flex: 1; min-width: 0; }

  /* ── Tab row ───────────────────────────────────────────────────────── */

  .pr-search {
    display: inline-flex; align-items: center; gap: 6px; align-self: center;
    height: 24px; padding: 0 8px; margin-right: 6px;
    border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius);
    background: var(--st-surface); color: var(--st-text-3); font-size: 0.7rem; cursor: pointer; white-space: nowrap;
  }
  .pr-search:hover { color: var(--st-text-2); border-color: var(--st-accent); }
  .pr-search kbd { font: inherit; font-size: 0.62rem; color: var(--st-text-3); border: 1px solid var(--st-hair-strong); border-radius: 3px; padding: 0 3px; }
  @media (max-width: 900px) { .pr-search-label, .pr-search kbd { display: none; } }
  .pr-tabrow {
    display: flex;
    align-items: stretch;
    gap: 0.15rem;
    padding: 0 0.4rem;
    border-bottom: 1px solid var(--st-hair);
    min-height: 26px;
  }

  .pr-tools {
    display: flex;
    align-items: center;
    gap: 0.1rem;
    padding-right: 0.4rem;
    margin-right: 0.3rem;
    border-right: 1px solid var(--st-hair);
    flex: none;
  }

  .pr-tool {
    display: flex;
    align-items: center;
    gap: 0.1rem;
    background: none;
    border: 1px solid transparent;
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-size: 0.78rem;
    padding: 0.2rem 0.4rem;
    cursor: pointer;
    transition: background 0.12s, color 0.12s;
  }

  .pr-tool:hover { background: var(--st-surface-3); color: var(--st-text); }
  /* The panel this button opens is the one showing: box and icon. */
  .pr-tool.active { color: var(--st-accent); border-color: var(--st-accent); }
  /* The pointer is in this mode, but some other panel is showing: icon only. */
  .pr-tool.tool-on { color: var(--st-accent); }

  .pr-tabs { display: flex; align-items: stretch; gap: 0.1rem; min-width: 0; overflow-x: auto; scrollbar-width: none; }

  /*
     A tab, in the shell's language: no fill, and the active one marked by an
     accent rule on its own edge rather than by a coloured block. A filled tab
     would compete with the accent the ribbon uses below it for the command you
     are actually on.
  */
  .pr-tab {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    background: none;
    border: none;
    border-bottom: 2px solid transparent;
    color: var(--st-text-3);
    font-family: var(--st-mono);
    font-size: 0.66rem;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    padding: 0.25rem 0.7rem 0.2rem;
    cursor: pointer;
    white-space: nowrap;
    transition: color 0.12s, border-color 0.12s;
  }

  .pr-tab:hover { color: var(--st-text-2); }
  .pr-tab.active { color: var(--st-accent); border-bottom-color: var(--st-accent); }

  .pr-badge {
    font-family: var(--st-mono);
    font-size: 0.58rem;
    line-height: 1;
    padding: 0.12rem 0.25rem;
    border-radius: 2px;
    letter-spacing: 0;
  }

  .pr-badge[data-tone='ok'] { color: var(--st-ok); }
  .pr-badge[data-tone='warn'] { color: var(--st-warn); }
  .pr-badge[data-tone='danger'] { color: var(--st-danger); background: var(--st-selected-bg); }

  .pr-spacer { flex: 1; min-width: 0.5rem; }

  /* ── Ribbon row ────────────────────────────────────────────────────── */

  .pr-groups {
    display: flex;
    align-items: stretch;
    padding: 0.2rem 0.4rem 0;
    overflow-x: auto;
    scrollbar-width: thin;
  }

  .pr-group {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 0 0.5rem 0.15rem;
    border-right: 1px solid var(--st-hair);
    flex: none;
  }

  .pr-group:last-child { border-right: none; }

  .pr-cmds { display: flex; align-items: stretch; gap: 0.1rem; }

  .pr-cmd {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.15rem;
    min-width: 52px;
    background: none;
    border: 1px solid transparent;
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-family: var(--st-sans);
    font-size: 0.68rem;
    padding: 0.18rem 0.35rem;
    cursor: pointer;
    transition: background 0.12s, color 0.12s, border-color 0.12s;
  }

  .pr-cmd:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .pr-cmd:disabled { opacity: 0.35; cursor: not-allowed; }
  .pr-cmd.active { color: var(--st-accent); border-color: var(--st-accent); }

  .pr-icon { display: flex; }

  /* ── Tools on demand ───────────────────────────────────────────────── */
  .pr-more { position: relative; }
  .pr-more-list {
    position: fixed;
    z-index: 60;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 4px;
    min-width: 13rem;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
  }
  .pr-more-list .pr-cmd.pr-menu-item { flex-direction: row; justify-content: flex-start; gap: 0.5rem; min-width: 0; padding: 0.3rem 0.5rem; }
  .pr-more-list .pr-cmd.pr-menu-item .pr-cmd-label { display: inline; }
  .pr-cmd-label { white-space: nowrap; }
  .pr-cmd-testing { padding: 0 4px; border: 1px solid var(--st-warn); border-radius: 3px; background: color-mix(in srgb, var(--st-warn) 14%, transparent); color: var(--st-text); font-size: 0.56rem; font-weight: 600; line-height: 1.4; white-space: nowrap; }

  /* A symbol is a symbol: mono, so N and My read as notation, not as words. */
  .pr-cmd-label.symbol {
    font-family: var(--st-mono);
    font-size: 0.72rem;
    letter-spacing: 0.02em;
  }

  /* The group names the commands above it, as in Basic's ribbon. */
  .pr-group-label {
    margin: 0.15rem 0 0;
    text-align: center;
    font-family: var(--st-mono);
    font-size: 0.58rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--st-text-3);
  }

  /*
   * ── There are no menus in this bar any more ───────────────────────
   *
   * `.pr-dd`, `.pr-menu`, `.pr-menu-item`, `.pr-menu-check`, `.pr-menu-sep`
   * and `.pr-caret` lived here after the Select dropdown that used them was
   * replaced by the Selection panel. Two of them had never been used at all.
   * Removed with `openMenu` and the `overflow` flag it gated — see the note
   * on `ProCmd`.
   */

  /* Narrow: the command labels go before anything is dropped. */
  @media (max-width: 1240px) {
    .pr-cmd-label { display: none; }
    .pr-cmd { min-width: 34px; }
  }
</style>
