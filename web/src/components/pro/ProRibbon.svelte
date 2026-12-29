<script lang="ts">
  import { forceSymbol } from '../../lib/i18n/force-symbols';
  import AnalysisMeshControl from './plates/AnalysisMeshControl.svelte';
  import { plateMeshSummary } from '../../lib/store/physical-plates';
  import { deskUi } from '../../lib/store/design-desk-ui.svelte';
  import { openDeskAt } from '../../lib/pro/design-navigation';
  import { runProCommand } from '../../lib/pro/run-command';
  import { rememberStageTab, stageEntryTab } from '../../lib/pro/stage-memory.svelte';
  import ProCommandPalette from './ProCommandPalette.svelte';
  import { i18n, t } from '../../lib/i18n';
  import { tick } from 'svelte';
  import ResultTiles from './ResultTiles.svelte';
  /*
   * Through the barrel, like every other PRO component.
   *
   * Importing `../../lib/store/ui.svelte` directly gave this component its OWN
   * module instance of the store: clicks updated a `uiStore` nobody else read,
   * so the ribbon's own highlight followed the click and the panel never did.
   * One module specifier, one store.
   */
  import { uiStore, modelStore, resultsStore, verificationStore } from '../../lib/store';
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
    // A list wider than the room to the button's right opens leftward, its right edge on the button's.
    void tick().then(() => {
      const list = document.querySelector<HTMLElement>(`[data-testid="pr-more-list-${id}"]`);
      if (!list || moreOpen !== id) return;
      const w = list.offsetWidth;
      if (r.left + w > window.innerWidth - 8) morePos = { ...morePos, left: Math.max(8, Math.round(Math.min(r.right, window.innerWidth - 8) - w)) };
    });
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

  const STAGE_ICON: Record<string, string> = { model: 'element', analyse: 'moment', design: 'section' };
  /** View is shown at every stage, beside the pointer, so it leaves the stage it is defined in. */
  const viewCmd = $derived(STAGES.flatMap((st) => st.groups).flatMap((g) => g.cmds).find((c) => c.id === 'view'));
  /*
   * The ribbon never scrolls sideways, and its left part does not move between stages. A hidden
   * copy of every stage's commands is measured: the stages turn to glyphs only when some stage
   * cannot fit beside them, so at a given width Move, Selection, View and the stages stay put,
   * and only the commands to their right give up room — tighter cells, then names on two smaller
   * lines, then icons without names, then no group captions, then a group's menus as one. Only a change of width or language measures again.
   */
  let navEl: HTMLElement | undefined = $state();
  let leftLevel = $state(0);
  let measured = $state<Record<string, number>>({});
  let relief = $state<Record<string, string>>({});
  const GROUP_STEPS = 6;
  /** The last step that still writes the commands' names. */
  const NAMED_STEPS = 2;
  /** A name of three lines is taller than the row: it gets a wider cell, or the caption's height, or both, or the next step's smaller name; failing all, its icon alone. */
  function relieve(copy: HTMLElement, from: number, room: number): { level: number; relief: string } {
    const fits = (level: number, relief: string) => {
      copy.dataset.fit = String(level); copy.dataset.relief = relief;
      return copy.scrollHeight <= copy.clientHeight + 1 && copy.offsetWidth <= room;
    };
    for (let level = from; level <= Math.max(from, NAMED_STEPS); level++) {
      for (const relief of ['', 'wide', 'bare', 'wide bare']) if (fits(level, relief)) return { level, relief };
    }
    return { level: Math.max(from, NAMED_STEPS + 1), relief: 'bare' };
  }
  function fit(): void {
    const nav = navEl;
    if (!nav || !ribbonOpen) { leftLevel = 0; measured = {}; relief = {}; return; }
    const fixed = ['.pr-persist', '.pr-stages', '.pr-side'].map((q) => nav.querySelector<HTMLElement>(q));
    const copies = [...nav.querySelectorAll<HTMLElement>('.pr-measure > .pr-copy')];
    let left = 0, levels: Record<string, number> = {};
    for (; left <= 1; left++) {
      nav.dataset.left = String(left);
      const taken = fixed.reduce((sum, el) => sum + (el ? el.offsetWidth + parseFloat(getComputedStyle(el).marginLeft) : 0), 0);
      const room = nav.clientWidth - taken;
      levels = {};
      // Level by level, every copy still too wide at once: writes then reads, one layout per level.
      let pending = copies;
      for (let level = 0; level <= GROUP_STEPS && pending.length; level++) {
        for (const copy of pending) copy.dataset.fit = String(level);
        for (const copy of pending) delete copy.dataset.relief;
        const widths = pending.map((copy) => copy.offsetWidth);
        pending = pending.filter((copy, i) => { if (widths[i]! <= room) { levels[copy.dataset.stage!] = level; return false; } return true; });
      }
      for (const copy of pending) levels[copy.dataset.stage!] = GROUP_STEPS;
      if (!pending.length || left === 1) break;
    }
    leftLevel = Math.min(left, 1);
    nav.dataset.left = String(leftLevel);
    const taken = fixed.reduce((sum, el) => sum + (el ? el.offsetWidth + parseFloat(getComputedStyle(el).marginLeft) : 0), 0);
    const settled = copies.map((copy) => [copy.dataset.stage!, relieve(copy, levels[copy.dataset.stage!]!, nav.clientWidth - taken)] as const);
    measured = Object.fromEntries(settled.map(([stage, s]) => [stage, s.level]));
    relief = Object.fromEntries(settled.map(([stage, s]) => [stage, s.relief]));
  }
  const groupLevel = $derived(measured[activeStage] ?? 0);
  const groupRelief = $derived(relief[activeStage] || undefined);
  const hasPlates = $derived(moreOpen === 'solve-settings' && plateMeshSummary().total > 0);
  $effect(() => {
    const nav = navEl;
    if (!nav) return;
    void ribbonOpen; void i18n.locale; void STAGES.length; void canSolve;
    let width = -1;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]!.contentRect.width);
      if (w !== width) { width = w; fit(); }
    });
    ro.observe(nav);
    void tick().then(fit);
    return () => ro.disconnect();
  });

  /* More tools is offered at the end of the stage's last group (Automate on Model), not as a group of its own. */
  const groupsOf = (st: ProStage) => st.groups
    .filter((g) => !g.menu)
    .map((g) => ({ ...g, cmds: g.cmds.filter((c) => c.id !== 'view') }))
    .filter((g) => g.cmds.length > 0);
</script>

{#snippet cmd(c: ProCmd, inMenu: boolean, live = true)}
  {#if !live}
    <button type="button" class="pr-cmd" tabindex="-1">
      <span class="pr-icon"><Icon name={c.icon ?? 'data'} rotate={c.rotate ?? 0} size={20} /></span>
      <span class="pr-cmd-label" class:symbol={!!c.label} data-text={c.label ? forceSymbol(c.label) : t(c.labelKey)}></span>
      {#if c.testing}<span class="pr-cmd-testing" data-text={t('rcSheets.testingBadge')}></span>{/if}
    </button>
  {:else}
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
    onclick={() => { if (inMenu) moreOpen = null; runProCommand(c); }}
    title={hint ? `${t(c.labelKey)} — ${hint}` : t(c.labelKey)}
    aria-describedby={hint ? `pr-cmd-desc-${c.id}` : undefined}
    data-testid="pr-cmd-{c.id}"
  >
    <span class="pr-icon"><Icon name={c.icon ?? 'data'} rotate={c.rotate ?? 0} size={20} /></span>
    {#if inMenu && c.label}
      <span class="pr-menu-sym">{forceSymbol(c.label)}</span><span class="pr-cmd-label">{t(c.labelKey)}</span>
    {:else if inMenu && c.menuDescKey}
      <span class="pr-menu-text"><span class="pr-cmd-label">{t(c.labelKey)}</span><span class="pr-menu-desc">{t(c.menuDescKey)}</span></span>
    {:else}
    <span class="pr-cmd-label" class:symbol={!!c.label}>
      {c.label ? forceSymbol(c.label) : c.id === 'solve' && isSolving ? t('pro.solving') : t(c.labelKey)}
    </span>
    {/if}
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
  {/if}
{/snippet}

{#snippet moreMenu(g: { id: string; labelKey: string; icon?: string; cmds: ProCmd[] }, live = true)}
  {#if !live}
    <button type="button" class="pr-cmd" tabindex="-1"><span class="pr-icon"><Icon name={g.icon ?? 'data'} size={20} /></span><span class="pr-cmd-label" data-text="{t(g.labelKey)} ▾"></span></button>
  {:else}
  <!-- Tools on demand: one button, its commands in a list under it (see `ProGroup.menu`). -->
  <div class="pr-more">
    <button
      class="pr-cmd"
      class:active={g.cmds.some(isOn)}
      aria-haspopup="menu"
      aria-expanded={moreOpen === g.id}
      onclick={(e) => toggleMore(g.id, e.currentTarget)}
      title={t(g.labelKey)}
      data-testid="pr-more-{g.id}"
    >
      <span class="pr-icon"><Icon name={g.icon ?? 'data'} size={20} /></span>
      <span class="pr-cmd-label">{t(g.labelKey)} ▾</span>
    </button>
    {#if moreOpen === g.id}
      <div class="pr-more-list" role="menu" aria-label={t(g.labelKey)} style:left="{morePos.left}px" style:top="{morePos.top}px" data-testid="pr-more-list-{g.id}">
        {#each g.cmds as c (c.id)}{@render cmd(c, true)}{/each}
      </div>
    {/if}
  </div>
  {/if}
{/snippet}

{#snippet solveSettings(live: boolean)}
  <button type="button" class="pr-sub" class:active={live && moreOpen === 'solve-settings'} tabindex={live ? 0 : -1}
    aria-haspopup={live ? 'dialog' : undefined} aria-expanded={live ? moreOpen === 'solve-settings' : undefined}
    onclick={live ? (e) => toggleMore('solve-settings', e.currentTarget) : undefined}
    title={t('solveSettings.title')} data-testid={live ? 'pr-solve-settings' : undefined}>
    <Icon name="settings" size={11} />{#if live}<span class="pr-sub-label">{t('solveSettings.button')}</span>{:else}<span class="pr-sub-label" data-text={t('solveSettings.button')}></span>{/if}<span aria-hidden="true">▾</span>
  </button>
  {#if live && moreOpen === 'solve-settings'}
    <div class="pr-more-list pr-settings" role="dialog" aria-label={t('solveSettings.title')} style:left="{morePos.left}px" style:top="{morePos.top}px" data-testid="pr-solve-settings-panel">
      <p class="pr-settings-title">{t('solveSettings.title')}</p>
      {#if hasPlates}<div class="pr-settings-mesh"><AnalysisMeshControl /></div>{:else}<p class="pr-settings-empty" data-testid="pr-solve-settings-empty">{t('solveSettings.noPlates')}</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet solveCell(c: ProCmd, live: boolean)}
  <!-- Solve, and under it what the analysis does first: meshing the plates now, more checks later. -->
  <div class="pr-split" class:pr-more={live}>
    {@render cmd(c, false, live)}
    {@render solveSettings(live)}
  </div>
{/snippet}

{#snippet resultsPicker(g: ProStage['groups'][number], live: boolean)}
  {@const current = g.cmds.find((c) => isOn(c)) ?? g.cmds[0]!}
  {@const faceText = current.label ? forceSymbol(current.label) : t(current.labelKey)}
  {#if !live}
    <button type="button" class="pr-cmd pr-pick" tabindex="-1"><span class="pr-icon"><Icon name="deformed" size={20} /></span><span class="pr-cmd-label" data-text="{t('ribbon.deformed')} ▾"></span></button>
  {:else}
    <div class="pr-more">
      <button
        class="pr-cmd pr-pick"
        class:active={current.id !== 'none' && isOn(current)}
        aria-haspopup="menu"
        aria-expanded={moreOpen === g.id}
        disabled={!g.cmds.some((c) => !c.enabled || c.enabled())}
        onclick={(e) => toggleMore(g.id, e.currentTarget)}
        title="{t('proRibbon.resultsPick')}: {t(current.labelKey)}"
        data-testid="pr-more-{g.id}"
        data-current={current.id}
      >
        <span class="pr-icon"><Icon name={current.icon ?? 'data'} rotate={current.rotate ?? 0} size={20} /></span>
        <span class="pr-cmd-label" class:symbol={!!current.label}>{faceText} ▾</span>
      </button>
      {#if moreOpen === g.id}
        <div class="pr-more-list pr-pick-list" style:left="{morePos.left}px" style:top="{morePos.top}px" data-testid="pr-more-list-{g.id}">
          <ResultTiles label={t(g.labelKey)} testid={(id) => `pr-cmd-${id}`}
            tiles={g.cmds.map((c) => ({ id: c.id, icon: c.icon ?? 'data', rotate: c.rotate, symbol: c.label && forceSymbol(c.label), name: t(c.labelKey), enabled: !c.enabled || c.enabled(), active: isOn(c) }))}
            onpick={(id) => { const c = g.cmds.find((x) => x.id === id); if (c) { moreOpen = null; runProCommand(c); } }} />
        </div>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet stageRow(st: ProStage, live: boolean)}
  {@const gs = groupsOf(st)}
  {@const menu = st.groups.find((g) => g.menu)}
  {#each gs as g (g.id)}
    <section class="pr-group" data-group={live ? g.id : undefined}>
      <div class="pr-cmds">
        {#if g.picker}
          {@render resultsPicker(g, live)}
        {:else if g.menus}
          <div class="pr-menus-each">{#each g.menus as mm (mm.id)}{@render moreMenu(mm, live)}{/each}</div>
          <div class="pr-menus-one">{@render moreMenu({ id: g.id, labelKey: g.labelKey, icon: g.icon, cmds: g.cmds }, live)}</div>
        {:else}
          {#each g.cmds as c (c.id)}
            {#if c.id === 'solve'}{@render solveCell(c, live)}{:else}{@render cmd(c, false, live)}{/if}
          {/each}
        {/if}
        {#if menu && g === gs[gs.length - 1]}{@render moreMenu(menu, live)}{/if}
      </div>
      {@render caption(t(g.labelKey), live)}
    </section>
  {/each}
  {#if menu && gs.length === 0}
    <section class="pr-group" data-group={live ? menu.id : undefined}><div class="pr-cmds">{@render moreMenu(menu, live)}</div>{@render caption(t(menu.labelKey), live)}</section>
  {/if}
  {#if st.id === 'model' && !live}{@render solveGo(false)}{/if}
{/snippet}

{#snippet caption(text: string, live: boolean)}
  {#if live}<p class="pr-group-label">{text}</p>{:else}<p class="pr-group-label" data-text={text}></p>{/if}
{/snippet}

{#snippet solveGo(live: boolean)}
    <!-- Where modelling ends: solving lands on Analyse, so the way there is at the end of Model's row. -->
    <section class="pr-group pr-go" data-group={live ? 'go' : undefined}>
      <div class="pr-cmds">
        <div class="pr-split" class:pr-more={live}>
          <button type="button" class="pr-cmd pr-go-btn" disabled={live && !canSolve} tabindex={live ? 0 : -1}
            onclick={live ? onSolve : undefined} title={t('proRibbon.solveGoDesc')} data-testid={live ? 'pr-solve-go' : undefined}>
            <span class="pr-icon"><Icon name="solve" size={20} /></span>
            {#if live}<span class="pr-cmd-label">{isSolving ? t('pro.solving') : t('pro.solve')}</span>{:else}<span class="pr-cmd-label" data-text={t('pro.solve')}></span>{/if}
          </button>
          {@render solveSettings(live)}
        </div>
      </div>
      {#if live}
        <button type="button" class="pr-group-label pr-go-link" onclick={() => { const a = STAGES.find((x) => x.id === 'analyse'); if (a) openStage(a); }}
          title={t('ribbon.tabAnalyse')} data-testid="pr-go-analyse">→ {t('ribbon.tabAnalyse')}</button>
      {:else}{@render caption(`→ ${t('ribbon.tabAnalyse')}`, false)}{/if}
    </section>
{/snippet}

<nav class="pro-ribbon" class:folded={!ribbonOpen} data-left={leftLevel} bind:this={navEl} data-testid="pro-ribbon">
  <!--
    What every stage needs, so it belongs to none: how the pointer behaves and how the model is
    shown. Move and Selection sit where Basic has them, so switching modes leaves them in place. Move lights its icon while the pointer pans; Select boxes while its panel shows and lights
    its icon while the pointer selects (see `selectPanelShowing`).
  -->
  <section class="pr-group pr-persist" data-group="persistent">
    <div class="pr-cmds">
      <button
        class="pr-cmd"
        class:tool-on={uiStore.currentTool === 'pan'}
        aria-pressed={uiStore.currentTool === 'pan' ? 'true' : 'false'}
        onclick={() => { uiStore.currentTool = 'pan'; }}
        title={t('float.pan')}
        data-testid="pr-pan"
      >
        <span class="pr-icon"><Icon name="move" size={20} /></span>
        <span class="pr-cmd-label">{t('move.title')}</span>
      </button>
      <button
        class="pr-cmd"
        class:active={selectPanelShowing}
        class:tool-on={uiStore.currentTool === 'select'}
        aria-pressed={selectPanelShowing ? 'true' : 'false'}
        onclick={() => {
          uiStore.currentTool = 'select';
          uiStore.proActiveTab = 'selection';
          uiStore.proPanelVisible = true;
        }}
        title={t('float.select')}
        data-testid="pr-select"
      >
        <span class="pr-icon"><Icon name="select" size={20} /></span>
        <span class="pr-cmd-label">{t('ribbon.selection')}</span>
      </button>
      {#if viewCmd}{@render cmd(viewCmd, false)}{/if}
    </div>
    <p class="pr-group-label">{t('ribbon.groupView')}</p>
  </section>

  <!--
    The stages, stacked like the mode switch: the one control that changes everything to its right. Each carries the glyph the phone bar gives it.
  -->
  <div class="pr-stages" data-tour="pro-stages" role="tablist" aria-orientation="vertical" aria-label={t('palette.title')}>
    {#each STAGES as s (s.id)}
      {@const badge = badges[s.id]}
      <button
        class="pr-stage"
        class:active={s.id === activeStage}
        role="tab"
        aria-selected={s.id === activeStage}
        onclick={() => openStage(s)}
        title={t(s.labelKey)}
        data-testid="pr-stage-{s.id}"
      >
        <span class="pr-stage-icon"><Icon name={STAGE_ICON[s.id] ?? 'data'} size={15} /></span>
        <span class="pr-stage-label">{t(s.labelKey)}</span>
        {#if badge}<span class="pr-badge" data-tone={badge.tone}>{badge.text || '✓'}</span>{/if}
      </button>
    {/each}
  </div>

  <!--
    Design draws no groups while the desk is on screen: the desk's own bar, right under this
    row, carries the four steps of design with their state and the actions of the step in hand
    (`DeskProcessBar.svelte`), and the rail holds every place.
  -->
  {#if ribbonOpen && !(stage.id === 'design' && deskUi.open)}
  <div class="pr-groups" data-fit={groupLevel} data-relief={groupRelief}>{@render stageRow(stage, true)}</div>
  {#if stage.id === 'model'}<div class="pr-tail" data-fit={groupLevel} data-relief={groupRelief}>{@render solveGo(true)}</div>{/if}
  {:else}
  <span class="pr-fill"></span>
  {/if}

  <div class="pr-side">
    <button class="pr-search" onclick={() => (paletteOpen = true)} title="{t('palette.title')} ({mod}+K)" aria-label={t('palette.title')} data-testid="pr-search">
      <Icon name="search" size={15} />
      <span class="pr-search-label">{t('palette.find')}</span>
    </button>
    <button
      class="pr-fold"
      onclick={() => (ribbonOpen = !ribbonOpen)}
      title={ribbonOpen ? t('proRibbon.collapse') : t('proRibbon.expand')}
      aria-label={ribbonOpen ? t('proRibbon.collapse') : t('proRibbon.expand')}
      aria-expanded={ribbonOpen}
      data-testid="pr-toggle-ribbon"
    >{ribbonOpen ? '⌃' : '⌄'}</button>
  </div>
  {#if ribbonOpen}
    <!-- What `fit()` measures: every stage's row, drawn the same way, out of sight. -->
    <div class="pr-measure" aria-hidden="true" inert>
      {#each STAGES as st (st.id)}<div class="pr-copy" data-stage={st.id}>{@render stageRow(st, false)}</div>{/each}
    </div>
  {/if}
</nav>

<ProCommandPalette stages={STAGES} run={runProCommand} bind:open={paletteOpen} />

<style>
  .pro-ribbon {
    /* Eight pixels over Basic's: a command's name takes two lines, so every cell is near one width. */
    --pr-body-h: calc(var(--st-ribbon-body-h) + 8px);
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


  .pr-search {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    height: 26px; min-width: 26px; padding: 0 6px;
    border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius);
    background: var(--st-surface); color: var(--st-text-3); font-size: 0.7rem; cursor: pointer; white-space: nowrap;
  }
  .pr-search:hover { color: var(--st-text-2); border-color: var(--st-accent); }
  .pr-search-label { display: none; }
  .folded .pr-search-label { display: inline; }
  .pr-badge {
    font-family: var(--st-mono);
    font-size: 0.62rem;
    line-height: 1;
    padding: 0.12rem 0.25rem;
    border-radius: 2px;
    letter-spacing: 0;
  }

  .pr-badge[data-tone='ok'] { color: var(--st-ok); }
  .pr-badge[data-tone='warn'] { color: var(--st-warn); }
  .pr-badge[data-tone='danger'] { color: var(--st-danger); background: var(--st-selected-bg); }


  /* ── Ribbon row ────────────────────────────────────────────────────── */

  /* ── Stages: the switch for everything to their right ─────────────── */
  .pr-stages {
    flex: none;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    align-self: center;
    width: max-content;
    min-width: 120px;
    height: calc(var(--pr-body-h) - 12px);
    margin: 0 0 0 6px;
  }
  /* No box of its own: the active stage fades into the commands it leads to, so the two read as one. */
  .pr-stage {
    flex: 1 1 0;
    min-height: 0;
    max-height: 26px;
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 0 4px 0 7px;
    background: transparent;
    border: none;
    border-radius: var(--st-radius) 0 0 var(--st-radius);
    color: var(--st-text-3);
    font-family: var(--st-mono);
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    cursor: pointer;
    white-space: nowrap;
    transition: color 0.12s, background 0.12s;
  }
  .pr-stage:hover { color: var(--st-text); background: linear-gradient(to right, color-mix(in srgb, var(--st-text) 6%, transparent), transparent); }
  .pr-stage.active {
    color: var(--st-accent);
    background: linear-gradient(to right, color-mix(in srgb, var(--st-accent) 14%, transparent), transparent 92%);
    box-shadow: inset 2px 0 0 var(--st-accent);
  }
  .pr-stage-icon { display: flex; flex: none; }
  .pr-stage-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; text-align: left; }
  .pr-stage:focus-visible { outline: 2px solid var(--st-accent); outline-offset: -2px; }

  /* ── Always here: the pointer and the view ─────────────────────────── */
  /* Basic's View group, cell for cell, so Move and Selection do not shift when the mode changes. */
  .pr-group.pr-persist {
    padding: 3px 0.6rem 0.15rem 1.1rem;
    border-right: 1px solid var(--st-hair);
  }
  .pr-persist .pr-cmd { min-width: 52px; padding: 0.3rem; }
  .pr-persist .pr-cmd-label { font-size: 0.63rem; line-height: 1.15; }
  @media (max-width: 1500px) {
    .pr-group.pr-persist { padding-left: 0.95rem; padding-right: 0.45rem; }
    .pr-persist .pr-cmd { min-width: 46px; }
  }
  .pr-cmd.tool-on .pr-icon { color: var(--st-accent); }

  .pr-groups, .pr-copy {
    display: flex;
    align-items: stretch;
    flex: 1;
    min-width: 0;
    height: var(--pr-body-h);
    padding: 0.2rem 0.4rem 0;
    overflow: hidden;
  }

  /* The steps `fit()` takes for the commands, each keeping the ones before it. */
  :is(.pr-groups, .pr-tail, .pr-copy):is([data-fit='1'], [data-fit='2'], [data-fit='3']) .pr-group { padding-left: 0.25rem; padding-right: 0.25rem; }
  :is(.pr-groups, .pr-tail, .pr-copy):is([data-fit='3'], [data-fit='4']) .pr-cmd-label { display: none; }
  :is(.pr-groups, .pr-tail, .pr-copy):is([data-fit='4'], [data-fit='5'], [data-fit='6']) .pr-group-label { display: none; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='4'] .pr-group { padding-left: 0.2rem; padding-right: 0.2rem; }
  :is(.pr-groups, .pr-tail, .pr-copy):is([data-fit='5'], [data-fit='6']) .pr-group { padding-left: 0.1rem; padding-right: 0.1rem; }
  :is(.pr-groups, .pr-tail, .pr-copy):is([data-fit='5'], [data-fit='6']) .pr-cmds { gap: 0; }
  :is(.pr-groups, .pr-tail, .pr-copy):is([data-fit='2'], [data-fit='3'], [data-fit='4'], [data-fit='5'], [data-fit='6']) .pr-sub-label { display: none; }
  /*
   * Every command of the stage is one cell wide, at each step: a name of two words or more takes
   * two lines, broken between words, and only a single word longer than the cell widens it.
   */
  :is(.pr-groups, .pr-tail, .pr-copy) { --pr-cell: 66px; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='1'] { --pr-cell: 58px; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='2'] { --pr-cell: 50px; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='3'] { --pr-cell: 34px; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='4'] { --pr-cell: 30px; }
  :is(.pr-groups, .pr-tail, .pr-copy):is([data-fit='5'], [data-fit='6']) { --pr-cell: 26px; }
  :is(.pr-groups, .pr-tail, .pr-copy) .pr-cmd:not(.pr-menu-item) { min-width: var(--pr-cell); padding-left: 0.1rem; padding-right: 0.1rem; }
  :is(.pr-groups, .pr-tail, .pr-copy):is([data-fit='0'], [data-fit='1'], [data-fit='2']) .pr-cmd:not(.pr-menu-item) .pr-cmd-label {
    min-width: min-content;
    max-width: calc(var(--pr-cell) - 0.2rem);
    white-space: normal;
    line-height: 1.08;
    text-align: center;
  }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='2'] .pr-cmd:not(.pr-menu-item) .pr-cmd-label { font-size: 0.62rem; }
  :is(.pr-groups, .pr-tail, .pr-copy):is([data-fit='5'], [data-fit='6']) .pr-cmd-label { display: none; }
  .pr-menus-each { display: contents; }
  .pr-menus-one { display: none; }
  :is(.pr-groups, .pr-copy)[data-fit='6'] { padding-left: 0; padding-right: 0; }
  :is(.pr-groups, .pr-copy)[data-fit='6'] .pr-menus-each { display: none; }
  :is(.pr-groups, .pr-copy)[data-fit='6'] .pr-menus-one { display: contents; }
  /* And for the stages, only when some stage cannot fit beside them at this width. */
  .pro-ribbon[data-left='1'] .pr-stages { width: 38px; min-width: 0; }
  .pro-ribbon[data-left='1'] .pr-stage { justify-content: center; padding: 0; }
  .pro-ribbon[data-left='1'] .pr-stage-label, .pro-ribbon[data-left='1'] .pr-badge { display: none; }

  .pr-measure { position: absolute; left: 0; top: 0; visibility: hidden; pointer-events: none; overflow: hidden; width: 0; height: 0; }
  .pr-measure > .pr-copy { position: absolute; left: 0; top: 0; width: max-content; flex: none; overflow: visible; }
  /* Its words are drawn, not written, so the page holds each command's name once. */
  .pr-measure [data-text]::before { content: attr(data-text); }

  /* Solve and, under it, what is done before solving. */
  .pr-split { display: flex; flex-direction: column; justify-content: center; align-items: stretch; gap: 2px; }
  .pr-split > .pr-cmd { flex-direction: row; justify-content: center; gap: 5px; padding-top: 0.2rem; padding-bottom: 0.2rem; }
  .pr-sub {
    display: inline-flex; align-items: center; justify-content: center; gap: 3px;
    padding: 0 6px; line-height: 1.35; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius);
    background: none; color: var(--st-text-3); font-family: var(--st-sans); font-size: 0.62rem; white-space: nowrap; cursor: pointer;
  }
  .pr-sub:hover, .pr-sub.active { color: var(--st-text); border-color: var(--st-accent); }
  .pr-settings { min-width: 15rem; padding: 8px 10px; gap: 6px; }
  .pr-settings-title { margin: 0; font-family: var(--st-mono); font-size: 0.62rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--st-text-3); }
  .pr-settings-mesh :global(.amc) { max-width: none; padding: 0; gap: 6px; font-size: 0.74rem; }
  .pr-settings-mesh :global(.amc-btn) { padding: 2px 8px; }
  .pr-settings-empty { margin: 0; font-size: 0.72rem; color: var(--st-text-3); }

  /* Solve, at the end of Model's row whatever the width. */
  .pr-tail { flex: none; display: flex; align-items: stretch; height: var(--pr-body-h); padding: 0.2rem 0 0; }
  .pr-group.pr-go { border-left: 1px solid var(--st-hair); border-right: none; }
  .pr-go-btn { color: var(--st-text); }
  .pr-go-btn .pr-icon { color: var(--st-accent); }
  .pr-go .pr-group-label { color: var(--st-accent); }
  .pr-go-link { padding: 0; border: none; background: none; cursor: pointer; border-radius: 2px; }
  .pr-go-link:hover { text-decoration: underline; }
  .pr-go-link:focus-visible { outline: 2px solid var(--st-accent); outline-offset: 1px; }
  /* Analyse's Solve wears the accent like Model's, as Basic's does. */
  .pr-split > .pr-cmd .pr-icon { color: var(--st-accent); }

  .pr-fill { flex: 1; }

  .pr-side {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: space-between;
    padding: 6px 8px 6px 6px;
    border-left: 1px solid var(--st-hair);
  }
  .pr-fold {
    width: 26px;
    height: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: 1px solid transparent;
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    cursor: pointer;
  }
  .pr-fold:hover { background: var(--st-surface-3); color: var(--st-text); }

  /* ── Folded: one slim row, the stages side by side ─────────────────── */
  .pro-ribbon.folded { min-height: 0; }
  .folded .pr-stages { flex-direction: row; width: auto; min-width: 0; height: 26px; margin: 4px 8px 4px 6px; }
  .folded .pr-stage { padding: 0 10px; border-radius: var(--st-radius); }
  .folded .pr-stage.active { background: color-mix(in srgb, var(--st-accent) 12%, transparent); box-shadow: inset 0 -2px 0 var(--st-accent); }
  .folded .pr-persist { flex-direction: row; align-items: center; padding: 0 0.4rem; }
  .folded .pr-persist .pr-group-label, .folded .pr-persist .pr-cmd-label { display: none; }
  .folded .pr-persist .pr-cmd { min-width: 30px; padding: 0.15rem 0.3rem; }
  .folded .pr-side { flex-direction: row; align-items: center; gap: 6px; padding: 0 8px; }

  .pr-group {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 0 0.4rem 0.15rem;
    border-right: 1px solid var(--st-hair);
    flex: none;
  }

  .pr-group:last-child { border-right: none; }
  .pr-group-label { white-space: nowrap; }

  .pr-cmds { display: flex; align-items: stretch; gap: 0.1rem; }

  .pr-cmd {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.15rem;
    min-width: 58px;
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
  .pr-pick-list { padding: 0; }
  .pr-more-list .pr-cmd.pr-menu-item { flex-direction: row; justify-content: flex-start; gap: 0.5rem; min-width: 0; padding: 0.3rem 0.5rem; }
  .pr-more-list .pr-cmd.pr-menu-item .pr-cmd-label { display: inline; }
  .pr-menu-sym { min-width: 1.8rem; font-family: var(--st-mono); font-size: 0.74rem; color: var(--st-text); }
  .pr-cmd.active .pr-menu-sym { color: inherit; }
  .pr-menu-text { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; text-align: left; }
  .pr-menu-text .pr-cmd-label { font-weight: 600; color: var(--st-text); }
  .pr-menu-desc { max-width: 19rem; font-size: 0.66rem; line-height: 1.3; color: var(--st-text-3); white-space: normal; }
  .pr-cmd-label { white-space: nowrap; }
  .pr-cmd-testing { padding: 0 4px; border: 1px solid var(--st-warn); border-radius: 3px; background: color-mix(in srgb, var(--st-warn) 14%, transparent); color: var(--st-text); font-size: 0.62rem; font-weight: 600; line-height: 1.4; white-space: nowrap; }

  :is(.pr-groups, .pr-tail, .pr-copy)[data-relief~='wide'] .pr-cmd:not(.pr-menu-item) .pr-cmd-label { max-width: 4.5rem; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-relief~='bare'] .pr-group-label { display: none; }
  /* The badge beside the icon, as much room on the other side, so the icon stays centred and the next command is clear of it. */
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='0'] .pr-cmd:not(.pr-menu-item):has(.pr-cmd-testing) { display: grid; grid-template-columns: 1fr auto 1fr; justify-items: center; align-content: start; column-gap: 4px; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='0'] .pr-cmd:not(.pr-menu-item):has(.pr-cmd-testing) .pr-icon { grid-area: 1 / 2; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='0'] .pr-cmd:not(.pr-menu-item):has(.pr-cmd-testing) .pr-cmd-testing { grid-area: 1 / 3; align-self: center; justify-self: start; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='0'] .pr-cmd:not(.pr-menu-item):has(.pr-cmd-testing) .pr-cmd-label { grid-area: 2 / 1 / 3 / 4; }
  :is(.pr-groups, .pr-tail, .pr-copy) .pr-cmd:not(.pr-menu-item) { position: relative; }
  :is(.pr-groups, .pr-tail, .pr-copy)[data-fit='0'] .pr-cmd:has(.pr-cmd-testing) .pr-cmd-label { max-width: none; white-space: nowrap; }
  :is(.pr-groups, .pr-tail, .pr-copy):not([data-fit='0']) .pr-cmd:not(.pr-menu-item) .pr-cmd-testing {
    position: absolute; top: 3px; left: calc(50% + 9px); width: 7px; height: 7px; padding: 0; overflow: hidden; border-radius: 50%; background: var(--st-warn); color: var(--st-bg); font-size: 0; line-height: 0;
  }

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
    font-size: 0.62rem;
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

  /* Narrow: the pointer and the view keep their icons alone, as Basic's do; the commands are left to `fit()`. */
  @media (max-width: 860px) {
    .pr-group.pr-persist { padding-left: 0.5rem; padding-right: 0.3rem; }
    .pr-persist .pr-cmd { min-width: 30px; }
  }
  @media (max-width: 1240px) {
    .pr-persist .pr-cmd-label { display: none; }
    .pr-persist .pr-cmd { min-width: 34px; }
    .pr-stages { min-width: 104px; }
    .pr-stages:has(> :nth-child(3)) .pr-stage { font-size: 0.62rem; gap: 5px; }
  }

</style>
