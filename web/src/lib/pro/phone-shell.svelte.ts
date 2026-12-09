/**
 * The PRO phone shell's state, built once.
 *
 * ── Why this is a module and not two components ────────────────────
 *
 * The shell renders in two places that cannot be one element: the head row sits OUTSIDE
 * `.pro-content` so it stays pinned, and the command grid sits INSIDE it so it scrolls away
 * with the numbers. `ProPanel`'s own comments explain why both positions are load-bearing —
 * the grid used to sit up with the head and held 256 px of the panel permanently.
 *
 * Two positions, one state: the head toggles what the grid shows. So the state cannot live in
 * either component.
 *
 * ── And why the two components do NOT each build it ────────────────
 *
 * They could each call `buildProStages` from their own imports, and that is exactly the shape
 * that already shipped a crash. `ProPanel` copied the desktop ribbon's context without four of
 * its imports and threw `ReferenceError: canOpenRebar3D is not defined` on mount — the whole
 * PRO phone shell, not one button — because the grid evaluates every command's gate. Nothing
 * caught it: the ribbon builds its own context from its own imports and never touches this one.
 *
 * A second copy of that construction is a second chance at the same fault. It is built HERE,
 * once, from the panel's own callbacks, and both components read the result.
 *
 * ── What the panel still owns ──────────────────────────────────────
 *
 * `onSolve` and `onReport` are the panel's, not this module's. `handleSolve` runs the pre-solve
 * gate — it reads `checkModel` and refuses, routing the user to Diagnostics — and that refusal
 * is the panel's own, deliberately not moved. See the note in `ProPanel.svelte` about a gate
 * living away from the command it gates.
 */

import { resultsStore, uiStore, tabManager } from '../store';
import { canOpenRebar3D, openRebar3DView, rebar3DMissingSteps } from '../store/rebar-open';
import { buildProStages, PRO_TAB_STAGE, type ProCmd } from './stages';
import { proPhoneStage } from './phone-stage.svelte';

void tabManager;

/** What the shell needs from the panel that hosts it. */
export interface PhoneShellDeps {
  /** `modelStore.nodes.size > 0 && elements.size > 0` — the panel already derives it. */
  hasModel: () => boolean;
  /** True while the panel's own solve is in flight. */
  solving: () => boolean;
  /** The panel's Solve, WITH its pre-solve gate. Never `runGlobalSolve` directly. */
  onSolve: () => void;
  /** The panel's report dialog. */
  onReport: () => void;
  /** Clears the panel's tab error when a command changes destination. */
  clearTabError: () => void;
}

export type PhoneShell = ReturnType<typeof createPhoneShell>;

export function createPhoneShell(deps: PhoneShellDeps) {
  /*
   * Read from `lib/pro/stages.ts`, the same definition the desktop ribbon uses. The grid grows
   * downward, which a panel can afford and a row cannot: adding a sixteenth command to ANALYSE
   * makes this one cell longer and changes nothing else.
   */
  const stages = $derived(buildProStages({
    solved: resultsStore.results3D != null || resultsStore.results != null,
    canSolve: deps.hasModel() && !deps.solving(),
    canReport: true,
    onSolve: deps.onSolve,
    onReport: deps.onReport,
    /*
     * The 3-D reinforcement workspace is opened from the panel that owns it, so the phone
     * grid's Rebar-3D command lands on the same operation the ribbon's does — three ways in,
     * one thing that happens.
     */
    onRebar3D: () => { openRebar3DView(); },
    canRebar3D: () => canOpenRebar3D(),
    rebar3DMissingSteps,
  }));

  /*
   * Which stage the grid is showing: the one picked from the bar, else the open tab's. Project
   * belongs to no stage, so the grid keeps showing the one you came from.
   */
  let lastStage = $state('model');
  const mappedStage = $derived(PRO_TAB_STAGE[uiStore.proActiveTab] ?? 'model');
  $effect(() => { if (mappedStage) lastStage = mappedStage; });
  const stage = $derived(stages.find((s) => s.id === (proPhoneStage.picked ?? (mappedStage || lastStage))) ?? stages[0]);

  /*
   * BY GROUP, not flattened. Flat, ANALYSE was fifteen buttons in five rows with nothing
   * saying where one kind of thing ended and the next began. The stages already carry the
   * grouping the desktop ribbon draws as ruled sections; the phone draws it as headings.
   */
  const groups = $derived(stage ? stage.groups : []);
  const cmds = $derived(groups.flatMap((g) => g.cmds));

  /*
   * A stage-less tab (Project, the assistant, settings) opened from anywhere folds the grid, or
   * its content would render under every command of the stage. Only on a CHANGE of tab: the
   * panel mounts when a stage button opens the sheet, and that press asked for the grid.
   */
  let seenTab = uiStore.proActiveTab;
  $effect(() => {
    const tab = uiStore.proActiveTab;
    if (tab === seenTab) return;
    seenTab = tab;
    if (PRO_TAB_STAGE[tab] === '') proPhoneStage.settle();
  });

  const onProject = $derived(uiStore.proActiveTab === 'project');

  /** Lit when this command is what the panel or the model is showing. */
  function isActive(c: ProCmd): boolean {
    if (c.tab) return uiStore.proActiveTab === c.tab;
    if (c.diagram) {
      const shown = resultsStore.diagramType === 'axialColor' ? 'axial' : resultsStore.diagramType;
      return shown === c.diagram;
    }
    return false;
  }

  /**
   * The command the panel is currently showing, if any.
   *
   * `isActive` already answers this per command — it is what lights a cell — so the head asks
   * it rather than deciding again from `proActiveTab`. Two answers to "where am I" is how a
   * header comes to name one place while the content shows another.
   */
  const here = $derived(cmds.find((c) => isActive(c)));

  function run(c: ProCmd) {
    if (c.enabled && !c.enabled()) return;
    if (c.diagram) resultsStore.diagramType = c.diagram as never;
    if (c.diagram && !c.tab && uiStore.proActiveTab === 'advanced') uiStore.proActiveTab = 'results' as never;
    if (c.tab) { deps.clearTabError(); uiStore.proActiveTab = c.tab as never; }
    if (c.action) c.action();
    if (c.tab || c.action) proPhoneStage.settle();
    else proPhoneStage.foldKeepingStage();
  }

  return {
    get stages() { return stages; },
    get stage() { return stage; },
    get groups() { return groups; },
    get cmds() { return cmds; },
    get here() { return here; },
    get onProject() { return onProject; },
    get gridOpen() { return proPhoneStage.gridOpen; },
    set gridOpen(v: boolean) { proPhoneStage.gridOpen = v; },
    isActive,
    run,
  };
}
