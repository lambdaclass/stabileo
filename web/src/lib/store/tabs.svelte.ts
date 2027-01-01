// Tab management store — swap-and-save pattern for singleton stores

import { projectSetup, statedSetup } from './project-setup.svelte';
import type { ProjectSetup } from '../model/project-setup';
import { markCasesOfEarlierProject } from '../axes/case-names';
import { ask } from './ask.svelte';
import { skipNextAnalysis } from '../tracking/activity.svelte';
import { adoptLoadCases } from './load-cases-mode';
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { resultsStore } from './results.svelte';
import { historyStore } from './history.svelte';
import { viewVisibility } from './view-state.svelte';
import type { ModelSnapshot, SnapshotKind } from './history.svelte';
import { dsmStepsStore } from './dsmSteps.svelte';
import { fmStepsStore } from './fmSteps.svelte';
import { onProjectOpened, noteBasicSelfWeightRuleIfNeeded, storedProjectSnapshot } from './file';
import type { DiagramType } from './results.svelte';
import type { Tool, SelectMode, ElementColorMode } from './ui.svelte';
import type { ViewportPresentation3D } from '../geometry/coordinate-system';
import { t, isDefaultName } from '../i18n';
import { hydrateProjectProvenance, resetProjectProvenance } from './project-provenance';
import { correctMisreportedCountry, seedProStarterLibrary } from '../pro/pro-starter-library';
import { countryCheckDue } from './working-country';
import { whatIf } from './whatif.svelte';
import { resetSwitchBackup } from './switch-2d';
import { viewBase, type ViewBase } from './view-base.svelte';
import { projectKey } from './project-key';
import { modeLock } from './mode-lock.svelte';
import { deskUi, type DeskViewState } from './design-desk-ui.svelte';
import { designDrafts, type DraftsState } from './design-drafts.svelte';
import { viewBeforeDraft } from '../ai/draft-view';
import { bridgeUi, type BridgeTabState } from './bridge.svelte';
import { planReading } from '../plan-reading/store.svelte';
import type { PlanReading } from '../plan-reading/types';
import { tp } from '../i18n';

/**
 * Design's view of the project in a tab: the desk's level, filter, editor and member, the drafts
 * left in its editors, and the members selected. Optional, so a tab kept by an older session
 * restores with design's defaults.
 */
export interface DesignTabState {
  desk: DeskViewState;
  drafts: DraftsState;
  selectedElements: number[];
}

export interface TabState {
  id: string;
  name: string;
  modelSnapshot: ModelSnapshot;
  analysisMode: '2d' | '3d' | 'pro' | 'edu';
  viewportPresentation3D: ViewportPresentation3D;
  // Results visualization state (results themselves are NOT serialized — too large)
  diagramType: DiagramType;
  deformedScale: number;
  diagramScale: number;
  showDiagramValues: boolean;
  hadResults: boolean; // whether results existed (user should re-solve after switch)
  // Results overlay state
  showReactions?: boolean;
  showConstraintForces?: boolean;
  // DSM wizard state
  dsmIsOpen: boolean;
  dsmCurrentStep: number;
  dsmQuizMode: boolean;
  // UI transient state
  currentTool: Tool;
  selectMode: SelectMode;
  // History stacks
  undoStack: ModelSnapshot[];
  redoStack: ModelSnapshot[];
  // Parallel to undoStack/redoStack: what kind of transaction produced each entry
  // ('structural' vs 'reinforcement' — see history.svelte.ts). Optional so any
  // pre-existing TabState-shaped object without them still restores safely
  // (historyStore.setStacks defaults missing entries to 'structural').
  undoKinds?: SnapshotKind[];
  redoKinds?: SnapshotKind[];
  detailingRef?: string;
  // === Independent per-tab visualization config ===
  // 2D config
  showGrid: boolean;
  gridSize: number;
  snapToGrid: boolean;
  showNodeLabels: boolean;
  showElementLabels: boolean;
  showLengths: boolean;
  elementColorMode: ElementColorMode;
  showLoads: boolean;
  hideLoadsWithDiagram: boolean;
  showPrimarySelector: boolean;
  showSecondarySelector: boolean;
  showAxes: boolean;
  // 3D config
  renderMode3D: 'wireframe' | 'solid' | 'sections' | 'physical';
  momentStyle3D: 'double-arrow' | 'curved';
  cameraMode3D: 'perspective' | 'orthographic';
  showGrid3D: boolean;
  gridSize3D: number;
  gridExtent3D: number;
  snapToGrid3D: boolean;
  showNodeLabels3D: boolean;
  showElementLabels3D: boolean;
  showLengths3D: boolean;
  showLoads3D: boolean;
  showAxes3D: boolean;
  localAxesMode3D?: 'always' | 'selected' | 'never';
  axisConvention3D: 'rightHand' | 'leftHand';
  // Other per-tab settings
  includeSelfWeight: boolean;
  selfWeightCaseId?: number | null;
  selfWeightMark?: number;
  liveCalc: boolean;
  // Viewport state (2D)
  zoom: number;
  panX: number;
  panY: number;
  // Camera state (3D)
  cameraPosition3D: { x: number; y: number; z: number };
  cameraTarget3D: { x: number; y: number; z: number };
  design?: DesignTabState;
  /** Bridge mode's spec being edited in this tab; absent, the tab starts a fresh one. */
  bridge?: BridgeTabState;
  planReading?: PlanReading | null;
  /** The cut or projection this plane model was taken as, for the banner that says so. */
  simplified2D?: typeof uiStore.simplified2DStats;
  /** The tab's own model while it shows a reduced view of it (PRO in Basic, 3D in 2D). */
  viewBase?: ViewBase;
  /** Which project the tab holds (`project-key.ts`); absent in a tab kept before keys were. */
  projectKey?: string;
  /** Held in its mode: switching asks first. */
  modeLocked?: boolean;
  /** The project's units, decimals and global axes; absent in a tab kept before they were the project's. */
  setup?: ProjectSetup;
}

/** What a store that keeps something per tab is told, so tabs need not know it. */
export interface TabListener {
  /** The tab on screen is about to be kept and left; its model is still the one on hand. */
  leave(): void;
  /** The tab left is kept: what a new tab inherits can be set. */
  inherit(): void;
  /** A tab kept is on screen again, with its model restored. */
  arrive(): void;
  close(id: string): void;
  /** Every tab gives way to those of a saved session. */
  replace(): void;
}

let tabIdCounter = 0;
function generateTabId(): string {
  return `tab-${Date.now()}-${++tabIdCounter}`;
}

/** A tab kept before units were the project's takes the person's own now, so changing those later leaves it as it was. */
const withSetup = (tab: TabState): TabState => ({ ...tab, setup: statedSetup(tab.setup) });

function createTabManager() {
  let tabs = $state.raw<TabState[]>([]);
  let activeTabId = $state<string | null>(null);
  // A run that rewrites the active model across awaits (sizing, comparing options) holds the tab.
  let holds = $state(0);

  /** Tabs of a session saved before the country was read right, until each is opened. */
  let unreadCountry = new Set<string>();

  const listeners: TabListener[] = [];
  const tell = (event: 'leave' | 'inherit' | 'arrive' | 'replace') => { for (const l of listeners) l[event](); };

  // AbortController to cancel pending deferred operations (solve, DSM) on rapid tab switches
  let pendingAbort: AbortController | null = null;

  // Flag to suppress liveCalc $effect in App.svelte during tab restore
  let _tabSwitching = $state(false);

  /** Capture the current state of all stores into a TabState snapshot */
  function captureCurrentState(): TabState {
    const stacks = historyStore.getStacks();
    return {
      id: activeTabId ?? generateTabId(),
      name: modelStore.model.name,
      // While Explore is open the model is the sliders' version of it; leaving
      // the tab closes Explore without restoring, so the tab keeps the model
      // Explore started from — the one the user built.
      modelSnapshot: whatIf.baseline ?? modelStore.snapshot(),
      analysisMode: uiStore.analysisMode,
      simplified2D: uiStore.is3DWorkspace ? null : uiStore.simplified2DStats,
      viewBase: viewBase.current ?? undefined,
      projectKey: projectKey.current,
      modeLocked: modeLock.locked || undefined,
      setup: projectSetup.capture(),
      viewportPresentation3D: whatIf.baseline?.presentation3D ?? uiStore.viewportPresentation3D,
      // Results visualization
      diagramType: resultsStore.diagramType,
      deformedScale: resultsStore.deformedScale,
      diagramScale: resultsStore.diagramScale,
      showDiagramValues: resultsStore.showDiagramValues,
      hadResults: resultsStore.results !== null || resultsStore.results3D !== null,
      // DSM
      dsmIsOpen: dsmStepsStore.isOpen,
      dsmCurrentStep: dsmStepsStore.currentStep,
      dsmQuizMode: dsmStepsStore.quizMode,
      // UI
      currentTool: uiStore.currentTool,
      selectMode: uiStore.selectMode,
      // History
      undoStack: stacks.undo,
      redoStack: stacks.redo,
      undoKinds: stacks.undoKinds,
      redoKinds: stacks.redoKinds,
      // Per-tab visualization config — 2D
      showGrid: uiStore.showGrid,
      gridSize: uiStore.gridSize,
      snapToGrid: uiStore.snapToGrid,
      showNodeLabels: uiStore.showNodeLabels,
      showElementLabels: uiStore.showElementLabels,
      showLengths: uiStore.showLengths,
      elementColorMode: uiStore.elementColorMode,
      showLoads: uiStore.showLoads,
      hideLoadsWithDiagram: uiStore.hideLoadsWithDiagram,
      showPrimarySelector: uiStore.showPrimarySelector,
      showSecondarySelector: uiStore.showSecondarySelector,
      showAxes: uiStore.showAxes,
      // Per-tab visualization config — 3D
      renderMode3D: uiStore.renderMode3D,
      momentStyle3D: uiStore.momentStyle3D,
      cameraMode3D: uiStore.cameraMode3D,
      showGrid3D: uiStore.showGrid3D,
      gridSize3D: uiStore.gridSize3D,
      gridExtent3D: uiStore.gridExtent3D,
      snapToGrid3D: uiStore.snapToGrid3D,
      showNodeLabels3D: uiStore.showNodeLabels3D,
      showElementLabels3D: uiStore.showElementLabels3D,
      showLengths3D: uiStore.showLengths3D,
      showLoads3D: uiStore.showLoads3D,
      showAxes3D: uiStore.showAxes3D, localAxesMode3D: uiStore.localAxesMode3D,
      axisConvention3D: uiStore.axisConvention3D,
      // Results overlay state
      showReactions: resultsStore.showReactions,
      showConstraintForces: resultsStore.showConstraintForces,
      // Other per-tab settings
      includeSelfWeight: uiStore.includeSelfWeight,
      selfWeightCaseId: uiStore.selfWeightCaseId,
      selfWeightMark: uiStore.selfWeightMark,
      liveCalc: uiStore.liveCalc,
      // Viewport state
      zoom: uiStore.zoom,
      panX: uiStore.panX,
      panY: uiStore.panY,
      cameraPosition3D: { ...uiStore.cameraPosition3D },
      cameraTarget3D: { ...uiStore.cameraTarget3D },
      design: {
        desk: deskUi.capture(),
        drafts: designDrafts.capture(),
        selectedElements: [...uiStore.selectedElements].sort((a, b) => a - b),
      },
      bridge: bridgeUi.capture(),
      ...(__PUBLIC_FEATURES__.planReading ? { planReading: planReading.capture() } : {}),
      ...viewBeforeDraft(),
    };
  }

  /**
   * The drafts the tab being left still holds, said once the next tab is on screen (a session
   * reset clears the toasts, so saying it before would say it to nobody).
   */
  function draftsLeftBehind(): (() => void) {
    const n = designDrafts.count;
    const name = modelStore.model.name;
    return () => { if (n > 0) uiStore.toast(tp('desk.draftsKeptInTab', { n, name }), 'info'); };
  }

  /**
   * Restore a TabState back into all stores. `reopenDesign` false keeps design closed: a session
   * restored at boot lands on the model, whatever was open when it was saved.
   */
  function restoreState(state: TabState, reopenDesign = true): void {
    // Cancel any pending deferred operations from a previous restore
    if (pendingAbort) pendingAbort.abort();
    pendingAbort = new AbortController();
    const signal = pendingAbort.signal;

    try {
      // Clear everything first
      resultsStore.clear();
      resultsStore.forgetView();
      dsmStepsStore.clear();
      /* The flexibility wizard describes one tab's model; it does not follow a switch. */
      fmStepsStore.clear();
      uiStore.resetSession();
      // The 3D original a cut was taken from belongs to the tab it was cut in, never to the next one.
      resetSwitchBackup();
      uiStore.simplified2DMode = !!state.simplified2D && !!state.viewBase;
      uiStore.simplified2DStats = state.simplified2D ?? null;
      viewBase.adopt(state.viewBase);
      projectKey.adopt(state.projectKey, state.id);
      modeLock.locked = !!state.modeLocked;
      projectSetup.adopt(state.setup);

      // Restore model
      modelStore.restore(storedProjectSnapshot(state.modelSnapshot, state.analysisMode));
      markCasesOfEarlierProject(state.setup);
      modelStore.announceNewProject();
      if (unreadCountry.delete(state.id)) correctMisreportedCountry();
      // Each tab is its own project, so its emission list and hand-edit set travel with it.
      // Not done by `restore()`, which is also the undo path — see project-provenance.ts.
      hydrateProjectProvenance(state.modelSnapshot);
      adoptLoadCases();
      modelStore.model.name = state.name;
      // Restore analysis mode
      uiStore.analysisMode = state.analysisMode;
      uiStore.viewportPresentation3D = state.viewportPresentation3D ?? 'native3d';

      // Restore history stacks
      historyStore.setStacks(state.undoStack, state.redoStack, state.undoKinds, state.redoKinds);

      // Restore UI state
      uiStore.currentTool = state.currentTool;
      uiStore.selectMode = state.selectMode;

      // Restore results visualization settings (results themselves will need re-solve)
      resultsStore.deformedScale = state.deformedScale;
      resultsStore.diagramScale = state.diagramScale;
      resultsStore.showDiagramValues = state.showDiagramValues;
      resultsStore.showReactions = state.showReactions ?? false;
      resultsStore.showConstraintForces = state.showConstraintForces ?? false;

      // Restore per-tab visualization config — 2D
      uiStore.showGrid = state.showGrid;
      uiStore.gridSize = state.gridSize;
      uiStore.snapToGrid = state.snapToGrid;
      uiStore.showNodeLabels = state.showNodeLabels;
      uiStore.showElementLabels = state.showElementLabels;
      uiStore.showLengths = state.showLengths;
      uiStore.elementColorMode = state.elementColorMode;
      uiStore.showLoads = state.showLoads;
      uiStore.hideLoadsWithDiagram = state.hideLoadsWithDiagram;
      uiStore.showPrimarySelector = state.showPrimarySelector ?? true;
      uiStore.showSecondarySelector = state.showSecondarySelector ?? true;
      uiStore.showAxes = state.showAxes;

      // Restore per-tab visualization config — 3D
      uiStore.renderMode3D = state.renderMode3D === 'physical' ? 'sections' : state.renderMode3D;
      uiStore.momentStyle3D = state.momentStyle3D;
      uiStore.cameraMode3D = state.cameraMode3D;
      uiStore.showGrid3D = state.showGrid3D;
      uiStore.gridSize3D = state.gridSize3D;
      uiStore.gridExtent3D = state.gridExtent3D ?? uiStore.gridExtent3D;
      uiStore.snapToGrid3D = state.snapToGrid3D;
      uiStore.showNodeLabels3D = state.showNodeLabels3D;
      uiStore.showElementLabels3D = state.showElementLabels3D;
      uiStore.showLengths3D = state.showLengths3D;
      uiStore.showLoads3D = state.showLoads3D;
      uiStore.showAxes3D = state.showAxes3D;
      uiStore.localAxesMode3D = state.localAxesMode3D ?? 'selected';
      uiStore.axisConvention3D = state.axisConvention3D;

      // Restore other per-tab settings
      uiStore.includeSelfWeight = state.includeSelfWeight;
      uiStore.selfWeightCaseId = state.selfWeightCaseId ?? null;
      // A tab kept by an older session has no case at all: its self-weight was in every D case.
      noteBasicSelfWeightRuleIfNeeded(state.selfWeightCaseId !== undefined, state.analysisMode);
      if (state.selfWeightMark !== undefined) uiStore.selfWeightMark = state.selfWeightMark;
      onProjectOpened(state.modelSnapshot, state.analysisMode);
      viewVisibility.showAll();
      uiStore.liveCalc = state.liveCalc;

      // Restore viewport state
      uiStore.zoom = state.zoom;
      uiStore.panX = state.panX;
      uiStore.panY = state.panY;
      uiStore.cameraPosition3D = { ...state.cameraPosition3D };
      uiStore.cameraTarget3D = { ...state.cameraTarget3D };
      // Design's own view of this project, and the members selected in it.
      deskUi.restore(state.design?.desk, reopenDesign);
      designDrafts.restore(state.design?.drafts);
      bridgeUi.restore(state.bridge);
      if (__PUBLIC_FEATURES__.planReading) planReading.restore(state.planReading);
      const picked = (state.design?.selectedElements ?? []).filter((id) => modelStore.elements.has(id));
      if (picked.length > 0) uiStore.setSelection(new Set(), new Set(picked), true);

      // Notify 3D viewport to update its Three.js camera
      queueMicrotask(() => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('stabileo-restore-camera-3d'));
        }
      });
    } catch (err) {
      console.error('Tab restore failed:', err);
      uiStore.toast(t('tabs.restoreError'), 'error');
      return; // Don't set up deferred timers
    }

    // If there were results before, auto-solve to restore them
    if (state.hadResults) {
      // Defer solve to let the model restore propagate
      setTimeout(() => {
        if (signal.aborted || typeof window === 'undefined') return;
        skipNextAnalysis();
        window.dispatchEvent(new Event('stabileo-solve'));
        // After solve, restore diagram type
        setTimeout(() => {
          if (signal.aborted) return;
          if (resultsStore.results !== null || resultsStore.results3D !== null) {
            resultsStore.diagramType = state.diagramType;
          }
        }, 200);
      }, 50);
    }

    // Restore DSM state if it was open
    if (state.dsmIsOpen && state.hadResults) {
      // DSM requires results, so defer until after auto-solve
      setTimeout(() => {
        if (signal.aborted) return;
        if (dsmStepsStore.stepData) {
          dsmStepsStore.open();
          dsmStepsStore.goToStep(state.dsmCurrentStep);
          dsmStepsStore.quizMode = state.dsmQuizMode;
        }
      }, 500);
    }
  }

  return {
    get tabs() { return tabs; },
    get activeTabId() { return activeTabId; },
    get activeTab() { return tabs.find(t => t.id === activeTabId) ?? null; },
    get tabCount() { return tabs.length; },
    get isTabSwitching() { return _tabSwitching; },
    get activeTabHeld() { return holds > 0; },

    listen(listener: TabListener): void { listeners.push(listener); },

    /** The solve that would bring back the results a tab had when it was left: not wanted once its model is about to change. */
    dropRestoredSolve(): void { pendingAbort?.abort(); },

    /** Keeps the screen on this tab until the returned release runs. */
    holdActiveTab(): () => void {
      holds++;
      let released = false;
      return () => { if (!released) { released = true; holds--; } };
    },

    /** Initialize with one default tab (call on app mount) */
    init(): void {
      if (tabs.length === 0) {
        const id = generateTabId();
        const state: TabState = {
          id,
          name: modelStore.model.name || t('tabBar.newStructure'),
          modelSnapshot: modelStore.snapshot(),
          setup: projectSetup.capture(),
          analysisMode: uiStore.analysisMode,
          viewportPresentation3D: uiStore.viewportPresentation3D,
          diagramType: 'none',
          deformedScale: 100,
          diagramScale: 1,
          showDiagramValues: true,
          hadResults: false,
          dsmIsOpen: false,
          dsmCurrentStep: 1,
          dsmQuizMode: false,
          currentTool: uiStore.currentTool,
          selectMode: uiStore.selectMode,
          undoStack: [],
          redoStack: [],
          // Capture current visualization config
          showGrid: uiStore.showGrid,
          gridSize: uiStore.gridSize,
          snapToGrid: uiStore.snapToGrid,
          showNodeLabels: uiStore.showNodeLabels,
          showElementLabels: uiStore.showElementLabels,
          showLengths: uiStore.showLengths,
          elementColorMode: uiStore.elementColorMode,
          showLoads: uiStore.showLoads,
          hideLoadsWithDiagram: uiStore.hideLoadsWithDiagram,
          showPrimarySelector: uiStore.showPrimarySelector,
          showSecondarySelector: uiStore.showSecondarySelector,
          showAxes: uiStore.showAxes,
          renderMode3D: uiStore.renderMode3D,
          momentStyle3D: uiStore.momentStyle3D,
          cameraMode3D: uiStore.cameraMode3D,
          showGrid3D: uiStore.showGrid3D,
          gridSize3D: uiStore.gridSize3D,
          /* The first tab never captured this, so `restore` fell back to its
             `?? 50` — a fresh tab silently reset a 1000 m PRO grid to fifty
             metres. Required by `TabState`, and now actually supplied. */
          gridExtent3D: uiStore.gridExtent3D,
          snapToGrid3D: uiStore.snapToGrid3D,
          showNodeLabels3D: uiStore.showNodeLabels3D,
          showElementLabels3D: uiStore.showElementLabels3D,
          showLengths3D: uiStore.showLengths3D,
          showLoads3D: uiStore.showLoads3D,
          showAxes3D: uiStore.showAxes3D, localAxesMode3D: uiStore.localAxesMode3D,
          axisConvention3D: uiStore.axisConvention3D,
          includeSelfWeight: uiStore.includeSelfWeight,
          selfWeightCaseId: uiStore.selfWeightCaseId,
          liveCalc: uiStore.liveCalc,
          zoom: uiStore.zoom,
          panX: uiStore.panX,
          panY: uiStore.panY,
          cameraPosition3D: { ...uiStore.cameraPosition3D },
          cameraTarget3D: { ...uiStore.cameraTarget3D },
        };
        tabs = [state];
        activeTabId = id;
      }
    },

    /** Create a new empty tab, inheriting visualization settings from current tab */
    createTab(): void {
      if (holds > 0) return;
      tell('leave');
      const announce = draftsLeftBehind();
      // Save current tab state first
      if (activeTabId) {
        const idx = tabs.findIndex(t => t.id === activeTabId);
        if (idx !== -1) {
          const updated = [...tabs];
          updated[idx] = captureCurrentState();
          tabs = updated;
        }
      }

      tell('inherit');

      // Create new tab with empty model but inherited viz settings
      const id = generateTabId();
      const newState: TabState = {
        id,
        name: t('tabBar.newStructure'),
        modelSnapshot: { nodes: [], elements: [], materials: [], sections: [], supports: [], loads: [], nextId: { node: 1, material: 1, section: 1, element: 1, support: 1, load: 1, loadCase: 1, combination: 1 } },
        analysisMode: uiStore.analysisMode,
        viewportPresentation3D: uiStore.viewportPresentation3D,
        diagramType: 'none',
        deformedScale: resultsStore.deformedScale,
        diagramScale: resultsStore.diagramScale,
        showDiagramValues: resultsStore.showDiagramValues,
        hadResults: false,
        dsmIsOpen: false,
        dsmCurrentStep: 1,
        dsmQuizMode: false,
        currentTool: 'pan',
        selectMode: 'elements',
        undoStack: [],
        redoStack: [],
        // Inherit visualization config from current tab
        showGrid: uiStore.showGrid,
        gridSize: uiStore.gridSize,
        snapToGrid: uiStore.snapToGrid,
        showNodeLabels: uiStore.showNodeLabels,
        showElementLabels: uiStore.showElementLabels,
        showLengths: uiStore.showLengths,
        elementColorMode: uiStore.elementColorMode,
        showLoads: uiStore.showLoads,
        hideLoadsWithDiagram: uiStore.hideLoadsWithDiagram,
        showPrimarySelector: uiStore.showPrimarySelector,
        showSecondarySelector: uiStore.showSecondarySelector,
        showAxes: uiStore.showAxes,
        renderMode3D: uiStore.renderMode3D,
        momentStyle3D: uiStore.momentStyle3D,
        cameraMode3D: uiStore.cameraMode3D,
        showGrid3D: uiStore.showGrid3D,
        gridSize3D: uiStore.gridSize3D,
        gridExtent3D: uiStore.gridExtent3D,
        snapToGrid3D: uiStore.snapToGrid3D,
        showNodeLabels3D: uiStore.showNodeLabels3D,
        showElementLabels3D: uiStore.showElementLabels3D,
        showLengths3D: uiStore.showLengths3D,
        showLoads3D: uiStore.showLoads3D,
        showAxes3D: uiStore.showAxes3D, localAxesMode3D: uiStore.localAxesMode3D,
        axisConvention3D: uiStore.axisConvention3D,
        includeSelfWeight: uiStore.includeSelfWeight,
        selfWeightCaseId: null,
        liveCalc: uiStore.liveCalc,
        // New tabs inherit current viewport (user can zoom-to-fit after)
        zoom: uiStore.zoom,
        panX: uiStore.panX,
        panY: uiStore.panY,
        cameraPosition3D: { ...uiStore.cameraPosition3D },
        cameraTarget3D: { ...uiStore.cameraTarget3D },
      };

      tabs = [...tabs, newState];
      activeTabId = id;

      // Clear stores for clean slate
      modelStore.clear({ newProject: true });
      resetProjectProvenance();
      projectSetup.startNew();
      // A new PRO model starts with its concrete pair beside the steel default.
      if (uiStore.analysisMode === 'pro') seedProStarterLibrary();
      resultsStore.clear();
      resultsStore.forgetView();
      historyStore.clear();
      dsmStepsStore.clear();
      /* The flexibility wizard describes one tab's model; it does not follow a switch. */
      fmStepsStore.clear();
      uiStore.resetSession();
      resetSwitchBackup();
      modeLock.locked = false;
      bridgeUi.restore(undefined);
      if (__PUBLIC_FEATURES__.planReading) planReading.clear();
      announce();
    },

    /** Switch to a different tab */
    switchTab(id: string): void {
      if (id === activeTabId || holds > 0) return;
      const target = tabs.find(t => t.id === id);
      if (!target) return;
      tell('leave');

      // Set switching flag to suppress liveCalc $effect during restore
      _tabSwitching = true;
      const announce = draftsLeftBehind();

      // Save current tab (reassign array for Svelte 5 reactivity)
      if (activeTabId) {
        const idx = tabs.findIndex(t => t.id === activeTabId);
        if (idx !== -1) {
          const updated = [...tabs];
          updated[idx] = captureCurrentState();
          tabs = updated;
        }
      }

      activeTabId = id;
      // Re-find target from the updated array (in case it was the same reference)
      const freshTarget = tabs.find(t => t.id === id)!;
      restoreState(freshTarget);
      tell('arrive');
      announce();

      // Clear switching flag after microtask so $effects see the final state
      queueMicrotask(() => { _tabSwitching = false; });
    },

    /** Close a tab */
    async closeTab(id: string): Promise<void> {
      if (tabs.length <= 1) return; // can't close last tab
      if (!(await ask(t('tabs.closeConfirm'), { danger: true }))) return;
      this.discardTab(id);
    },

    /** Drop a tab nothing was done in yet, without asking. */
    discardTab(id: string): void {
      if (tabs.length <= 1 || (holds > 0 && id === activeTabId)) return;

      const idx = tabs.findIndex(t => t.id === id);
      if (idx === -1) return;

      const wasActive = id === activeTabId;
      if (wasActive) tell('leave');
      for (const l of listeners) l.close(id);
      tabs = tabs.filter(t => t.id !== id);

      if (wasActive) {
        _tabSwitching = true;
        // Switch to adjacent tab
        const newIdx = Math.min(idx, tabs.length - 1);
        activeTabId = tabs[newIdx].id;
        restoreState(tabs[newIdx]);
        tell('arrive');
        queueMicrotask(() => { _tabSwitching = false; });
      }
    },

    /** The mode a tab not on screen comes back in. */
    setStoredMode(id: string, analysisMode: TabState['analysisMode']): void {
      if (id === activeTabId) return;
      tabs = tabs.map((t) => (t.id === id ? { ...t, analysisMode } : t));
    },

    /** Rename a tab */
    renameTab(id: string, name: string): void {
      const idx = tabs.findIndex(t => t.id === id);
      if (idx === -1) return;
      // Reassign array for Svelte 5 reactivity (don't mutate in-place)
      const updated = [...tabs];
      updated[idx] = { ...updated[idx], name };
      tabs = updated;
      if (id === activeTabId) {
        modelStore.model.name = name;
      }
    },

    /** Update default tab names when the locale changes.
     *  Only renames tabs whose name matches a known default (any locale). */
    updateDefaultNames(): void {
      const newDefault = t('tabBar.newStructure');
      let changed = false;
      const updated = tabs.map(tab => {
        if (isDefaultName(tab.name)) {
          changed = true;
          return { ...tab, name: newDefault };
        }
        return tab;
      });
      if (changed) tabs = updated;
      if (isDefaultName(modelStore.model.name)) {
        modelStore.model.name = newDefault;
      }
    },

    /** Update the active tab's stored state (e.g., after model name changes) */
    syncActiveTabName(): void {
      if (!activeTabId) return;
      const idx = tabs.findIndex(t => t.id === activeTabId);
      if (idx === -1) return;
      // Reassign array for Svelte 5 reactivity (don't mutate in-place)
      const updated = [...tabs];
      updated[idx] = { ...updated[idx], name: modelStore.model.name };
      tabs = updated;
    },

    /** Sync active tab's full state into the tabs array (used before session save) */
    syncCurrentTab(): void {
      if (!activeTabId) return;
      const idx = tabs.findIndex(t => t.id === activeTabId);
      if (idx === -1) return;
      const updated = [...tabs];
      updated[idx] = captureCurrentState();
      tabs = updated;
    },

    /** Open a model in a new tab of its own, in the mode given, keeping this tab as it is. */
    openCopy(name: string, snapshot: ModelSnapshot, analysisMode: TabState['analysisMode']): void {
      if (holds > 0) return;
      _tabSwitching = true;
      tell('leave');
      const base = captureCurrentState();
      const updated = [...tabs];
      const idx = updated.findIndex((tab) => tab.id === activeTabId);
      if (idx !== -1) updated[idx] = base;
      const copy: TabState = {
        ...base,
        id: generateTabId(),
        name,
        modelSnapshot: snapshot,
        analysisMode,
        diagramType: 'none',
        hadResults: false,
        undoStack: [],
        redoStack: [],
        undoKinds: [],
        redoKinds: [],
        detailingRef: undefined,
        design: undefined,
        viewBase: undefined,
        modeLocked: undefined,
        simplified2D: null,
      };
      tabs = [...updated, copy];
      activeTabId = copy.id;
      restoreState(copy);
      queueMicrotask(() => { _tabSwitching = false; });
    },

    /** A copy of the tab on screen with another model, added after the others; the tab on screen stays. */
    keepCopy(name: string, snapshot: ModelSnapshot, analysisMode: TabState['analysisMode'], simplified2D: TabState['simplified2D'] = null): void {
      const shown = captureCurrentState();
      tabs = [...tabs, {
        ...shown,
        id: generateTabId(),
        name,
        modelSnapshot: snapshot,
        analysisMode,
        diagramType: 'none',
        hadResults: false,
        undoStack: [],
        redoStack: [],
        undoKinds: [],
        redoKinds: [],
        detailingRef: undefined,
        design: undefined,
        viewBase: undefined,
        modeLocked: undefined,
        simplified2D,
      }];
    },

    /** Open stored tabs after the current ones, leaving the active tab as it is. */
    /** Gives a saved tab whose id is already open a new one, in place. */
    addTabs(savedTabs: TabState[]): void {
      if (savedTabs.length === 0) return;
      const ids = new Set(tabs.map((tab) => tab.id));
      const updated = [...tabs];
      const idx = updated.findIndex((tab) => tab.id === activeTabId);
      if (idx !== -1) updated[idx] = captureCurrentState();
      for (const tab of savedTabs) {
        if (ids.has(tab.id)) tab.id = generateTabId();
        ids.add(tab.id);
      }
      tabs = [...updated, ...savedTabs.map(withSetup)];
    },

    /** Restore a full session (all tabs) from a saved file */
    restoreSession(savedTabs: TabState[], savedActiveId: string): void {
      if (savedTabs.length === 0) return;
      tell('leave');
      tell('replace');
      unreadCountry = new Set(countryCheckDue() ? savedTabs.map((tab) => tab.id) : []);
      tabs = savedTabs.map(withSetup);
      // Activate the tab that was active when session was saved
      const targetId = savedTabs.find(t => t.id === savedActiveId) ? savedActiveId : savedTabs[0].id;
      activeTabId = targetId;
      const target = tabs.find(t => t.id === targetId)!;
      restoreState(target, false);
    },
  };
}

export const tabManager = createTabManager();
