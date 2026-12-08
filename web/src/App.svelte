<script lang="ts">
  import OutdatedNotice from './components/pro/design/OutdatedNotice.svelte';
  import { modelAuditFeatures } from './lib/provenance/under-audit';
  import { verificationStore } from './lib/store/verification.svelte';
  import { accountGate } from './lib/store/account-gate.svelte';
  import { editorNeedsAccount, framedByAnotherPage } from './lib/store/editor-gate';
  import { userComponent, axisName, twoD } from './lib/axes/display';
  import { provideEditorActivity } from './lib/utils/editor-activity';
  // First: every dictionary entry, before anything here renders (the store starts with the public
  // pages' entries only; Root.svelte loads this component on the first app route).
  import './lib/i18n/full-dictionaries';
  import { seedProStarterLibrary } from './lib/pro/pro-starter-library';
  import ProQuickEdit from './components/pro/ProQuickEdit.svelte';
  import ProgressToasts from './components/ProgressToasts.svelte';
  import type { Snippet } from 'svelte';
  import { is3DWorkspace } from './lib/utils/workspace';
  import { captureFigure } from './lib/export/figure';
  import { viewportCanvas } from './lib/utils/viewport-canvas';
  import { onMount, untrack, tick } from 'svelte';
  import LocaleSelect from './components/LocaleSelect.svelte';
  import VariantSelect from './components/VariantSelect.svelte';
  import AccountButton from './components/account/AccountButton.svelte';
  import { authStore } from './lib/store/auth.svelte';
  import { accounts } from './lib/features';
  import { hasLoadCarrying3D } from './lib/engine/solver-service';
  import AdoptedReinforcementNotice from './components/AdoptedReinforcementNotice.svelte';
  import ModelNoticeBoard from './components/notices/ModelNoticeBoard.svelte';
  import ContainmentBanner from './components/ContainmentBanner.svelte';
  import Viewport from './components/Viewport.svelte';
  import Viewport3D from './components/Viewport3D.svelte';
  import PlacementHud from './components/pro/PlacementHud.svelte';
  import { copySelection, cutSelection, paste, hasClipboard } from './lib/store/model-clipboard';
  import { fragmentFromCode } from './lib/model/edit/fragment-code';
  import { placementStore } from './lib/store/placement.svelte';
  import StatusBar from './components/StatusBar.svelte';
  import WhatsNewNotice from './components/WhatsNewNotice.svelte';
  import ResultsDisclaimer from './components/legal/ResultsDisclaimer.svelte';
  import UsageNotice from './components/legal/UsageNotice.svelte';
  import TermsUpdateDialog from './components/legal/TermsUpdateDialog.svelte';
  import AccountGateDialog from './components/account/AccountGateDialog.svelte';
  import FeedbackDialog from './components/account/FeedbackDialog.svelte';
  import { installUsageTracking } from './lib/telemetry/instrument.svelte';
  import NodeEditor from './components/NodeEditor.svelte';
  import ElementEditor from './components/ElementEditor.svelte';
  import DespieceInspector from './components/DespieceInspector.svelte';
  import MaterialEditor from './components/MaterialEditor.svelte';
  import SectionEditor from './components/SectionEditor.svelte';
  import { modelStore, uiStore, resultsStore, dsmStepsStore, fmStepsStore, tabManager, historyStore } from './lib/store';
  import { fitRequest, frameWhenDue } from './lib/store/fit-request.svelte';
  import { explainedSteps } from './lib/store/explained-steps.svelte';
  import { markEngineReady, markEngineFailed } from './lib/store/engine-status.svelte';
  import { EDIT_TOOLS } from './lib/store/ui.svelte';
  import { syncModelTabWithResults } from './lib/store/view-mode';
  import { t, tp, i18n, setLocale } from './lib/i18n';
  import { planeName } from './lib/axes/user-names';
  import { DRAW_PLANES } from './lib/geometry/plane-projection';
  import { LOCALE_NAMES } from './lib/i18n/offered';
  import { OFFERED_LOCALES } from './lib/i18n/store.svelte';
  import { deleteSelection } from './lib/actions/delete-selection';
  import { keyKeptByPanel } from './lib/utils/keeps-keys';
  import { overlayWasOpenAtKeydown } from './lib/utils/modal-overlay';
  import { cameraActions } from './lib/pro/camera-actions';
  import SheetGrab from './components/SheetGrab.svelte';
  import ProVideosOffer from './components/pro/ProVideosOffer.svelte';
  import ProViewer from './components/pro/ProViewer.svelte';
  import StoreyScopeBar from './components/pro/StoreyScopeBar.svelte';
  import ProLinkedLayer from './components/pro/ProLinkedLayer.svelte';
  import ProSaveStatus from './components/pro/ProSaveStatus.svelte';
  import ContactMenu from './components/ContactMenu.svelte';
  import {
    loadAutosave, clearAutosave,
    loadWorkspaceFromLocalStorage, saveWorkspaceToLocalStorage, requestWorkspaceSave, workspaceNeedsDetailing, restoreWorkspaceDetailing, snapshotHoldsWork,
    downloadCanvasPNG, downloadDataUrlPNG, onProjectOpened, noteBasicSelfWeightRuleIfNeeded, adoptStoredProject,
    type DedalFile,
  } from './lib/store/file';
  import { requestAutosave } from './lib/store/autosave-service';
  import { loadFromURLHash } from './lib/utils/url-sharing';
  import DxfImportDialog from './components/DxfImportDialog.svelte';
  import CadImportWizard from './components/CadImportWizard.svelte';
  import IfcImportDialog from './components/IfcImportDialog.svelte';
  import FloatingTools from './components/FloatingTools.svelte';
  import Ribbon from './components/ribbon/Ribbon.svelte';
  import BasicPanel from './components/ribbon/BasicPanel.svelte';
  import ToolOptionsBar from './components/ribbon/ToolOptionsBar.svelte';
  import TitleBarCommands from './components/shell/TitleBarCommands.svelte';
  import TitleBarAside from './components/shell/TitleBarAside.svelte';
  import WorkspaceSwitch from './components/shell/WorkspaceSwitch.svelte';
  import StartCard from './components/library/StartCard.svelte';
  import ExamplesDialog from './components/library/ExamplesDialog.svelte';
  import TutorialsDialog from './components/library/TutorialsDialog.svelte';
  import { examplesUi } from './lib/store/examples-ui.svelte';
  import ProToBasicDialog from './components/shell/ProToBasicDialog.svelte';
  import ProjectSettingsDialog from './components/shell/ProjectSettingsDialog.svelte';
  import { projectSettings } from './lib/store/project-settings.svelte';
  import {
    currentWorkspace, enterPlane, enterPro, enterSpace, leaveProInPlace, needsBasicCopy, openBasicCopy,
    viewProInBasic, moveViewToNewTab, viewName, viewNoticeClosable, type Workspace,
  } from './lib/store/workspace-switch';
  import { viewBase, viewEdited } from './lib/store/view-base.svelte';
  import { modeLock } from './lib/store/mode-lock.svelte';
  import { basicPanelFor, proTabFor } from './lib/store/panel-carry';
  import ModeLockDialog from './components/shell/ModeLockDialog.svelte';
  import { shellLayout } from './lib/store/shell-layout.svelte';

  /**
   * Which right-hand panel the ribbon has opened, if any.
   *
   * Basic used to keep a 250 px left panel open permanently for controls that
   * are used once and then ignored. The ribbon opens them on demand, on the
   * right, so the canvas keeps the window and the drawing does not shift
   * sideways when a panel appears.
   */
  let basicPanel = $state<string | null>(
    typeof window !== 'undefined' && window.innerWidth >= 768 && shellLayout.panelOpenAtStart ? 'data' : null,
  );
  /** Which Model-data tab the last Properties command asked for. */
  let basicDataTab = $state<string>('nodes');

  /*
   * Editing and reading a result stay mutually exclusive.
   *
   * An effect rather than a line inside `openBasicPanel`, because the tab also
   * changes from inside the panel — the Model table's own tab strip is bound to
   * this same state — and that path never calls this function. Watching the
   * state covers every path there is.
   */
  $effect(() => { syncModelTabWithResults(uiStore.appMode, basicPanel, basicDataTab); });

  $effect(() => {
    const open = basicPanel !== null;
    if (uiStore.appMode === 'basico' && !uiStore.isMobile) untrack(() => shellLayout.rememberPanelOpen(open));
  });

  /*
   * Switching Educational OFF has to leave the reader where it found them.
   *
   * The setting hides the ribbon group and this panel. Without the rest, that
   * left two things behind: a panel still showing Exercises with nothing in
   * the ribbon lit — the very mismatch between the bar and the panel this
   * release set out to remove — and, worse, the reader's own model still held
   * in the snapshot an exercise borrowed, with the only surface that could
   * hand it back now gone.
   *
   * An effect rather than a line in the checkbox handler: the setting is
   * restored from storage on boot too, and a reader who switched it off in
   * another tab arrives here already off.
   */
  $effect(() => {
    /*
     * BASIC only, and this guard is the whole of a bug worth remembering.
     *
     * `eduInBasic` is a Basic setting: in Education proper it is false by
     * definition, because there is nothing to switch on there — the panel is
     * the application. Without this line the effect fired the moment a
     * handed-out link opened an exercise and cleared it again, so every
     * Education spec that opens one failed with `.exercise-view` not found.
     */
    if (uiStore.appMode !== 'basico') return;
    if (uiStore.eduInBasic) return;
    if (basicPanel === 'edu') basicPanel = null;
    if (eduStore.hasExercise || eduStore.borrowedModel !== null) leaveExercise();
  });

  /*
   * The keyboard layer is mounted far from here and does not own the panel,
   * so it asks by event. See `lib/tool-keys.ts` for why, and for the one
   * table that says which tool edits which tab.
   */
  $effect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<import('./lib/tool-keys').OpenPanelRequest>).detail;
      if (!d) return;
      openBasicPanel(d.panel, { toggle: d.toggle, dataTab: d.dataTab });
    };
    window.addEventListener(OPEN_PANEL_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_PANEL_EVENT, onOpen);
  });

  function openBasicPanel(panel: string | null, opts: { toggle?: boolean; dataTab?: string } = {}) {
    const toggle = opts.toggle !== false;
    // Remembered rather than overwritten with undefined: the ribbon lights the
    // command whose tab is showing, and a command that carries no tab of its
    // own must not blank the one already chosen.
    if (opts.dataTab) basicDataTab = opts.dataTab;
    if (panel === null) { basicPanel = null; return; }
    // Toggling is right for a command that owns its panel (Settings, Examples).
    // It is wrong for a selection like a diagram, which only ever means "show".
    basicPanel = toggle && basicPanel === panel ? null : panel;
  }

  /*
   * On a phone an editing tool shows its options in the modelling sheet, and
   * only there. With any other sheet open — or none — an armed Node or Load
   * tool would keep placing things with its options out of sight, so the
   * pointer goes back to selecting.
   */
  $effect(() => {
    const phone = uiStore.isMobile && uiStore.appMode === 'basico';
    const panel = basicPanel;
    untrack(() => {
      if (phone && panel !== 'data' && (EDIT_TOOLS as readonly string[]).includes(uiStore.currentTool)) {
        uiStore.currentTool = 'select';
      }
    });
  });

  /*
   * On a phone a support or a load is edited in the modelling sheet, in the
   * row where it is created (DataTable › ToolOptions). Selecting one, on the
   * model or in its table, opens that sheet on its tab, so the edit and its
   * delete are where the reader looks; there is no other place for them there.
   */
  $effect(() => {
    const phone = uiStore.isMobile && uiStore.appMode === 'basico';
    const loads = uiStore.selectedLoads.size, supports = uiStore.selectedSupports.size;
    const others = uiStore.selectedNodes.size + uiStore.selectedElements.size + uiStore.selectedShells.size;
    if (!phone || others > 0 || (loads === 0 && supports === 0)) return;
    const tab = loads > 0 ? 'loads' : 'supports';
    untrack(() => {
      if (basicPanel !== 'data' || basicDataTab !== tab) openBasicPanel('data', { toggle: false, dataTab: tab });
    });
  });

  /**
   * Close the right panel without stranding the pointer.
   *
   * Section analysis puts the viewport into `selectMode = 'stress'`, where a
   * click means "inspect this station" and the answer appears in THIS panel.
   * Closing the panel used to hide the answer while leaving the question mode
   * armed: the canvas stopped responding to selection and panning, with no
   * visible control to turn the mode off again, because the only one lived in
   * the panel that had just been dismissed.
   *
   * Closing a panel is an unambiguous "I am done with this", so it also ends
   * the interaction the panel existed to serve.
   */
  function closeBasicPanel() {
    basicPanel = null;
    if (uiStore.selectMode === 'stress') {
      uiStore.selectMode = 'elements';
      resultsStore.stressQuery = null;
    }
  }

  /*
   * The step-by-step wizard is started from Advanced but renders in the Model
   * data panel, which is the only place with room for a 10×10 matrix. Pressing
   * the button therefore lit it up and showed nothing: the wizard was mounted
   * behind the panel the user was already looking at. Following the wizard here
   * is what the ribbon does for every other command that owns a panel.
   */
  /*
   * And back again when it closes. The wizard is an Advanced function that
   * borrows the data panel; leaving it left the reader in Model data, looking
   * at a table they never asked for, instead of the list they started from.
   * `untrack` so switching panels by hand while a wizard is open does not
   * re-run this and yank the panel back.
   */
  /* A wizard opened from the explained step-by-step catalog goes back to the catalog when it closes. */
  let wizardOnlyWasOpen = false;
  $effect(() => {
    const w = dsmStepsStore.isOpen || fmStepsStore.isOpen;
    if (!w && wizardOnlyWasOpen && untrack(() => explainedSteps.returnToCatalog)) explainedSteps.reopenCatalog();
    wizardOnlyWasOpen = w;
  });

  $effect(() => {
    const open = dsmStepsStore.isOpen || fmStepsStore.isOpen || explainedSteps.isOpen;
    // A step-by-step solution is an advanced function: it opens in the Advanced
    // panel, and closing it leaves the list of functions there.
    if (open && uiStore.appMode === 'basico') basicPanel = 'advanced';
  });

  /**
   * Re-frame when the phone's sheet takes the canvas's height, or gives it back.
   *
   * The sheet is 58 % of the screen, so opening one takes the canvas from about
   * 550 px tall to about 200 and closing it does the reverse. A framing computed
   * for either of those is wrong for the other by more than the model is tall —
   * open Results on a framed beam and the beam is simply below the viewport.
   *
   * Only the OPEN/SHUT transition, not a change of which panel is showing:
   * moving from Results to Model data does not resize anything, and refitting
   * there would throw away a pan the reader had just made for no reason.
   *
   * Phone only. On a desktop the panel takes width from a canvas that has
   * plenty, and the existing framing stays legible.
   */
  /* ── Stabileo AI, as a panel destination ───────────────────────────────
   *
   * Not a container of its own any more. In Basic it is a value of `basicPanel`
   * like `results` or `project`; in PRO it is a `proActiveTab` like any other.
   * Both already know how to be a side panel on a desktop and the bottom sheet
   * on a phone, how to be dragged, and how to answer the density setting — so
   * the assistant gets all of that by being one of them rather than by having
   * any of it written again.
   *
   * It also removes the PRO bug at the root: `AiDrawer` was a flex child of
   * `.app-body`, which is a ROW in Basic and a COLUMN in PRO. Written for the
   * row (`width: 380px; height: 100%`), as a column item it took the full
   * height and left the model's container with none — the canvas fell to 80×80
   * and PRO looked broken. A panel cannot do that, because it is not a new
   * participant in that layout.
   */
  const aiPanelOpen = $derived(
    uiStore.appMode === 'pro'
      ? uiStore.rightDrawerOpen && uiStore.proActiveTab === 'ai'
      : basicPanel === 'ai',
  );

  function openAiPanel() {
    if (uiStore.appMode === 'pro') {
      if (aiPanelOpen) { uiStore.rightDrawerOpen = false; return; }
      uiStore.proActiveTab = 'ai';
      uiStore.rightDrawerOpen = true;
      uiStore.proPanelVisible = true;
    } else {
      openBasicPanel('ai');
    }
  }

  /* ── PRO's phone camera button ─────────────────────────────────────────
   *
   * The stage selector that used to live here moved into the sheet, beside the
   * one that picks a command — two halves of "where am I" belong together, and
   * a phone bar has better uses for two slots. See `ProPanel.svelte`.
   */
  let camMenu = $state(false);
  let camPickId = $state('fit');
  const camActions = $derived(cameraActions());
  /*
   * Falls back to the first action rather than to whatever `camPickId` held.
   * The list is built from store state, so an id can stop existing if the set
   * ever changes; a face that renders `undefined` is worse than one that has
   * quietly gone back to Zoom-to-fit.
   */
  const camPicked = $derived(camActions.find((c) => c.id === camPickId) ?? camActions[0]);

  $effect(() => {
    const r = fitRequest.pending;
    if (r) return frameWhenDue(r, () => window.dispatchEvent(new Event('stabileo-zoom-to-fit')));
  });

  let sheetWasOpen = false;
  $effect(() => {
    /*
     * Both sheets, because both take the same height from the same canvas.
     *
     * This read `appMode === 'basico'`, which was true when Basic was the
     * only mode with a sheet. PRO has one now — same `--st-sheet-h`, same
     * reservation on `.app-body` — and without this it opened over a model
     * still framed for the full viewport: 45 vh of canvas gone and the
     * structure sitting wherever it had been, usually half behind the sheet.
     */
    const open =
      uiStore.isMobile &&
      ((uiStore.appMode === 'basico' && !!basicPanel) ||
        (uiStore.appMode === 'pro' && uiStore.rightDrawerOpen));
    if (open === sheetWasOpen) return;
    sheetWasOpen = open;
    if (modelStore.nodes.size === 0) return;
    /*
     * Two frames, not one. The class that reserves the height lands with this
     * same update; the canvas is resized by a ResizeObserver reacting to it,
     * and `zoom-to-fit` measures the backing store — so a fit dispatched in the
     * same tick measures the size the canvas is about to stop being. This is
     * the hazard commit 72f5c9e0 hardened the fit against; the delay keeps the
     * two from racing in the first place.
     */
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.dispatchEvent(new Event('stabileo-zoom-to-fit'));
    }));
  });
  import WhatIfPanel from './components/WhatIfPanel.svelte';
  import SectionStressPanel from './components/SectionStressPanel.svelte';
  import KinematicPanel from './components/KinematicPanel.svelte';
  import StressPickHint from './components/stress/StressPickHint.svelte';
  import ColourScaleLegend from './components/ColourScaleLegend.svelte';
  import SwitchTo2DDialog from './components/SwitchTo2DDialog.svelte';
  import AxesPicker from './components/axes/AxesPicker.svelte';
  import RecheckNotice from './components/RecheckNotice.svelte';
  import JointPrompt from './components/pro/joints/JointPrompt.svelte';
  import JointPromptCard from './components/pro/joints/JointPromptCard.svelte';
  import { jointReview } from './lib/store/joint-review.svelte';
  const jointPromptOpen = $derived(jointReview.prompt !== 'closed' && uiStore.analysisMode === 'pro');
  import WorkspaceSaveNotice from './components/WorkspaceSaveNotice.svelte';
  import { prepareExportProvenance, pngWithProvenance } from './lib/export/provenance-attach';
  import ReproduceDialog from './components/ReproduceDialog.svelte';
  import { mohrPanel, openMohr } from './lib/mohr/panel.svelte';
  import { readAppLink, APP_LINK_KEYS } from './lib/mohr/state';
  import TabBar from './components/TabBar.svelte';
  import MobileResultsPanel from './components/MobileResultsPanel.svelte';
  import KeyboardShortcuts from './components/KeyboardShortcuts.svelte';
  import { OPEN_PANEL_EVENT } from './lib/tool-keys';
  import Icon from './components/ribbon/Icon.svelte';
  import ProPanel from './components/pro/ProPanel.svelte';
  import RebarWorkspace from './components/pro/design/RebarWorkspace.svelte';
  import DesignDesk from './components/pro/desk/DesignDesk.svelte';
  import BridgeWorkbench from './components/pro/bridge/BridgeWorkbench.svelte';
  import { bridgeUi } from './lib/store/bridge.svelte';
  import { bridgeData } from './lib/bridge/apply';
  import { deskUi, deskLayout } from './lib/store/design-desk-ui.svelte';
  import { syncDeskWithTab, syncTabWithDesk } from './lib/pro/design-navigation';
  import { enableDesignForLink, announceDesignOn } from './lib/store/design-presence';
  import { openProTabFromQuery } from './lib/pro/pro-tab-link';
  import { rebarWorkspace } from './lib/store/rebar-workspace.svelte';
  /** Design docks beside the viewer on a desktop PRO screen; elsewhere it is a full-screen sheet. */
  const deskDocked = $derived(uiStore.appMode === 'pro' && !uiStore.isMobile);
  /*
   * The Design stage IS the desk: a design view opens it, any other view closes it, and opening or
   * closing it directly moves the view (`design-navigation.ts`). Outside PRO there is no desk.
   */
  $effect(() => {
    const tab = uiStore.proActiveTab, pro = uiStore.appMode === 'pro';
    untrack(() => { if (pro) syncDeskWithTab(tab); else if (deskUi.open) deskUi.open = false; });
  });
  $effect(() => {
    const open = deskUi.open;
    untrack(() => { if (uiStore.appMode === 'pro') syncTabWithDesk(open); });
  });
  /*
   * Design switched off in PRO's settings (or restored off from storage): its desk, its 3-D
   * reinforcement workspace and its verification colouring go, and a design view goes back to the
   * model. What the project holds of design stays as it was.
   */
  $effect(() => {
    if (uiStore.designInPro) return;
    untrack(() => {
      if (deskUi.open) deskUi.open = false;
      if (rebarWorkspace.open) rebarWorkspace.close();
      if (uiStore.appMode === 'pro') syncDeskWithTab(uiStore.proActiveTab);
    });
  });
  /*
   * The verification colouring is design's, and a restored tab or session can ask for it after
   * the switch was read: watched on its own, so it never paints verdicts while design is off.
   */
  $effect(() => {
    if (uiStore.designInPro || uiStore.appMode !== 'pro') return;
    if (resultsStore.diagramType === 'verification') untrack(() => { resultsStore.diagramType = 'none'; });
  });
  import ProProjectFileActions from './components/pro/ProProjectFileActions.svelte';
  import ProRibbon from './components/pro/ProRibbon.svelte';
  import ProDrawBar from './components/pro/ProDrawBar.svelte';
  import { drawState } from './lib/store/draw-state.svelte';
  import EducativePanel from './components/edu/EducativePanel.svelte';
  import ExamPanel from './components/edu/ExamPanel.svelte';
  import ExamCountdown from './components/edu/ExamCountdown.svelte';
  import { examLock } from './lib/store/exam-lock.svelte';
  import { previewText } from './components/edu/exercise-variant';
  import { openHandedOffSteps, takeStepsHandoff } from './components/edu/exam-steps-handoff';
  import { eduStore } from './components/edu/edu-store.svelte';
  import { leaveExercise } from './components/edu/exercise-session';
  import TourOverlay from './components/TourOverlay.svelte';
  import HelpOverlay from './components/HelpOverlay.svelte';
  import ContextMenu from './components/ContextMenu.svelte';
  import { tourStore } from './lib/store/tour.svelte';
  import { startDemo, DEFAULT_DEMO } from './lib/tour/demos';
  import { whatIf } from './lib/store/whatif.svelte';
  import { solveSharedView } from './lib/utils/solve-shared-view';
  import { runLiveCalc, runGlobalSolve, registerLiveCalcCanceller } from './lib/engine/live-calc';
  import { liveCalcFollowsEdits } from './lib/engine/live-calc-state';
  import SiteHeader from './components/site/SiteHeader.svelte';
  import PublicPending from './components/site/PublicPending.svelte';
  import { loadPublicPage, idlePrefetchPublicPages, resetPublicScroll, manualPublicScrollRestoration } from './lib/public-navigation';
  import LandingPage from './components/LandingPage.svelte';
  import { parsePublicPath, publicHref } from './lib/i18n/public-routes';
  import { skipNextAnalysis } from './lib/tracking/activity.svelte';
  import { routeKind, isAppPath, isDemoPath, isRegisterPath, restorePricingAnchor } from './lib/public-route';
  import { restoreMovedRoute } from './lib/legacy-routes';
  import { examCodeFromPath, examPath, modeToPath, pathToMode, slugifyTabName, type AppMode } from './lib/app-mode';
  import { publicI18n, ensurePublicLocale } from './lib/i18n/store.svelte';
  import AiDrawer from './components/AiDrawer.svelte';
  import { theme, applyTheme } from './lib/store/theme.svelte';
  import { refreshCanvasTheme } from './lib/canvas/theme';
  import { setSceneTheme } from './lib/three/selection-helpers';
  import { setInkTheme } from './lib/theme/ink';
  import { splitAllAtNodes } from './lib/model/edit/cut-members';

  /** The solve's "disconnected structure" toast offers this: cut every member at the nodes on it. */
  function splitAtNodesFromToast() {
    const { message } = splitAllAtNodes();
    uiStore.toast(message, 'success');
  }

  // The 404.html redirect is restored by main.ts (`restoreRedirectedRoute`) before this mounts,
  // and the route rules are `lib/public-route.ts`'s, the same ones Root.svelte reads.
  const isAppRoute = isAppPath;
  const isDemoRoute = isDemoPath;
  let examCode = $state(typeof window !== 'undefined' ? examCodeFromPath(location.pathname) : null);
  if (examCode) examLock.enterRoom();

  /**
   * The URL says which language the page is in, so on arrival the URL wins.
   *
   * Without this, opening a shared `/pt/blog/x` in a browser whose stored
   * choice is Spanish would render the Spanish post at a Portuguese address —
   * and the address is what was shared, indexed and quoted.
   */
  function adoptLocaleFromPath() {
    if (typeof window === 'undefined') return;
    const { locale } = parsePublicPath(location.pathname);
    if (locale && locale !== publicI18n.locale) setLocale(locale);
  }
  adoptLocaleFromPath();

  function replaceAppUrl(mode: AppMode, tabName?: string) {
    if (examCodeFromPath(location.pathname)) return;
    const url = new URL(location.href);
    url.pathname = modeToPath(mode);
    if (tabName) {
      url.searchParams.set('tab', slugifyTabName(tabName));
    } else {
      url.searchParams.delete('tab');
    }
    /*
     * The fragment survives.
     *
     * This function's job is the path and the query, but it rewrote the URL
     * from `pathname + search` and so silently dropped whatever was after the
     * `#`. It runs while the mode is being resolved — before the Education
     * panel mounts — which is how a teacher's exercise link stopped working:
     * `#edu-ex=…` was gone by the time anything looked for it, and the student
     * landed on the exercise list wondering what they had been sent. Shared
     * MODEL links (`#…` from url-sharing) load from an earlier startup step, so
     * they were not caught by the same race, which is why this went unseen.
     */
    history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }

  /**
   * `?inspect=<elementId>` opens the section analysis on that member.
   *
   * Written for the blog: a post about torsion can embed the editor already
   * showing the section it is discussing, so the reader arrives at the figure
   * instead of hunting for it through three menus. It composes with the
   * existing `?embed` and `?example=` rather than adding a mode of its own.
   *
   * `t` is the station along the member, 0 to 1, and defaults to midspan.
   *
   * It waits for results, because the panel renders a stress state and there
   * is none until the model has been solved. The solve is dispatched by the
   * example loader just above, and finishes whenever the engine finishes;
   * polling briefly is simpler than threading a promise through it, and it
   * gives up rather than spinning if the solve never lands.
   */
  function openInspectFromUrl(params: URLSearchParams) {
    const raw = params.get('inspect');
    if (!raw) return;
    const elementId = Number(raw);
    // Integer, not merely finite: `?inspect=3.7` parsed fine and then polled
    // sixty times for an element id that cannot exist.
    if (!Number.isInteger(elementId)) return;
    /*
     * `?t=0` is the start of the member, and it used to become midspan.
     * `Number('0') || 0.5` is 0.5, because 0 is falsy — so the one station a
     * reader is most likely to ask for by hand was the one station this could
     * not open. Only a value that is not a number falls back now.
     */
    const requested = Number(params.get('t') ?? '0.5');
    const t = Number.isFinite(requested) ? Math.min(1, Math.max(0, requested)) : 0.5;

    let tries = 0;
    const open = () => {
      const element = modelStore.elements.get(elementId);
      const solved = resultsStore.results !== null || resultsStore.results3D !== null;
      if (element && solved) {
        const a = modelStore.nodes.get(element.nodeI);
        const b = modelStore.nodes.get(element.nodeJ);
        if (!a || !b) return;
        resultsStore.stressQuery = {
          elementId,
          t,
          worldX: a.x + (b.x - a.x) * t,
          worldY: a.y + (b.y - a.y) * t,
          worldZ: (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * t,
        };
        /*
         * On desktop Basic the section panel is docked inside the Advanced
         * tab of the right panel, so the query alone sets up an answer with
         * nowhere to appear. On mobile the panel floats and the query is
         * enough — which is why this looked like it worked on a phone and did
         * nothing on a laptop.
         */
        if (uiStore.appMode === 'basico' && !uiStore.isMobile) openBasicPanel('advanced');
        return;
      }
      if (tries++ < 60) setTimeout(open, 120);
    };
    open();
  }

  /**
   * `?kin=1` opens the kinematic analysis panel.
   *
   * The third of the deep links a post can use, beside `?inspect` and
   * `?proTab`. Unlike those two it waits for nothing: the report is derived
   * from geometry and supports alone, so it is ready before the solver is —
   * and on the model this exists for, the solver never succeeds at all.
   */
  function openKinematicFromUrl(params: URLSearchParams) {
    if (params.get('kin') !== '1') return;
    uiStore.showKinematicPanel = true;
    /*
     * On desktop Basic the report is docked inside the Advanced tab of the
     * right panel (see BasicPanel.svelte), so raising the flag on its own
     * opens a panel that is never mounted. On mobile it floats and the flag
     * is enough — the same asymmetry that made `?inspect` look like it
     * worked on a phone and did nothing on a laptop.
     *
     * No retry loop, unlike `openInspectFromUrl`: that one waits for the
     * solver, and this report needs only geometry and supports. By the time
     * the example loader resolves, both are in place.
     */
    if (uiStore.appMode === 'basico' && !uiStore.isMobile) openBasicPanel('advanced', { toggle: false });
  }

  /** `?mohr=plane|space&…` opens the Mohr circle function with the state the public tool encoded. */
  function openMohrFromUrl(params: URLSearchParams) {
    const link = readAppLink(params);
    if (!link) return;
    openMohr(link.kind === 'plane' ? { kind: 'plane', plane: link.state } : { kind: 'space', space: link.state });
    const url = new URL(location.href);
    for (const key of APP_LINK_KEYS) url.searchParams.delete(key);
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }

  function findTabBySlug(tabSlug: string | null) {
    if (!tabSlug) return null;
    return tabManager.tabs.find(tab => slugifyTabName(tab.name) === tabSlug) ?? null;
  }

  /** A shared model at the root (`/#data=…`) keeps the landing up while it is restored behind it. */
  function publicShell() {
    return routeKind({ pathname: location.pathname, search: location.search, hash: '' });
  }

  restorePricingAnchor();
  const initialPublicRoute = routeKind();
  const initialShell = publicShell();
  let showLanding = $state(initialShell.kind === 'landing');
  let showExperiment = $state(['research', 'tools', 'examples', 'game', 'register', 'map', 'prices'].includes(initialPublicRoute.kind));
  let showPaper = $state(initialPublicRoute.kind === 'paper');
  let publicPage = $state<import('svelte').Component<{ path: string }> | null>(null);
  let publicRevision = 0;
  $effect(() => {
    if (showBlog || showExperiment || showPaper) return idlePrefetchPublicPages();
  });
  $effect(() => { if (publicShell().kind !== 'app') void syncRouteState(); });
  let showBlog = $state(initialShell.kind === 'blog');
  /** The address the blog reads its slug from; kept in state so it is reactive. */
  let blogPath = $state(initialShell.path);

  /**
   * Move between the public pages without reloading the document.
   *
   * The site is a static bundle, so a real navigation to /blog would be a 404
   * that bounces through `/?route=/blog`. Everything public — the landing's
   * blog entry, the blog's own links, the way back home — comes through here.
   */
  function navigatePublic(path: string) {
    // Public links are written unprefixed ('/blog') and land prefixed
    // ('/pt/blog'), so a language never falls off mid-visit.
    history.pushState(null, '', publicHref(path, publicI18n.locale));
    syncRouteState();
  }

  function enterApp() {
    publicRevision++;
    if (!isAppRoute(location.pathname)) {
      history.pushState(null, '', modeToPath(currentAppMode));
    }
    showLanding = false;
    showBlog = false;
    showExperiment = false;
    showPaper = false;
  }

  async function syncRouteState() {
    const token = ++publicRevision;
    const nextExam = examLock.routeExam(examCode, examCodeFromPath(location.pathname));
    if (nextExam && examCodeFromPath(location.pathname) !== nextExam) history.pushState(null, '', examPath(nextExam));
    const leftExam = !!examCode && !nextExam;
    if (examCode !== nextExam) {
      if (examCode) {
        const { leaveExamExercise } = await import('./components/edu/exercise-session');
        if (token !== publicRevision) return;
        leaveExamExercise();
        examLock.leaveRoom();
      }
      examCode = nextExam;
      if (nextExam) examLock.enterRoom();
    }
    if (__PUBLIC_FEATURES__.tools || __PUBLIC_FEATURES__.diagramGame) restoreMovedRoute();
    if (location.pathname.startsWith('/hu/')) {
      const { restoreUnpublishedResearchRoute } = await import('./lib/research-fallback');
      if (token !== publicRevision) return;
      restoreUnpublishedResearchRoute();
    }
    restorePricingAnchor();
    const next = routeKind();
    const shell = publicShell();
    const hash = next.kind === 'app' ? '' : location.hash;
    try {
      const [page] = await Promise.all([loadPublicPage(location.pathname + location.search), ensurePublicLocale(parsePublicPath(location.pathname).locale ?? publicI18n.locale)]);
      if (token !== publicRevision) return;
      publicPage = page;
    } catch (error) {
      console.error('Public navigation failed', error);
      if (token === publicRevision) location.reload();
      return;
    }
    showExperiment = ['research', 'tools', 'examples', 'game', 'register', 'map', 'prices'].includes(next.kind);
    showPaper = next.kind === 'paper';
    adoptLocaleFromPath();
    showBlog = shell.kind === 'blog';
    blogPath = shell.path;
    showLanding = shell.kind === 'landing';
    if (!publicActive) {
      const nextMode = pathToMode(location.pathname);
      currentAppMode = nextMode;
      if (nextMode === 'educativo') {
        uiStore.analysisMode = 'edu';
      } else if (nextMode === 'pro') {
        uiStore.analysisMode = 'pro';
      } else {
        uiStore.analysisMode = '2d';
      }
    }
    if (!nextExam && shell.kind === 'app') {
      if (workspaceDeferred) await restoreEditorWorkspace();
      else if (leftExam) openStepsHandoff();
    }
    await tick();
    if (token === publicRevision && shell.kind !== 'app') resetPublicScroll(hash);
  }

  // Listen for enter-app event from LandingPage "Try Demo" buttons
  if (typeof window !== 'undefined') {
    window.addEventListener('stabileo-enter-app', enterApp);
    window.addEventListener('stabileo-navigate', (e) => {
      const path = (e as CustomEvent<string>).detail;
      if (typeof path === 'string') navigatePublic(path);
    });
  }

  // ─── Per-mode model persistence ───
  // When switching between básico/edu/pro, save the current model and restore
  // the target mode's model (or start empty if first visit to that mode).
  import type { ModelSnapshot } from './lib/store/history.svelte';
  const modeSnapshots = new Map<AppMode, ModelSnapshot>();
  let currentAppMode = $state<AppMode>(typeof window !== 'undefined' ? pathToMode(location.pathname) : 'basico');

  function startTutorial(id: string) {
    if (uiStore.appMode === 'basico') { startDemo(id); return; }
    tabManager.createTab();
    uiStore.analysisMode = '2d';
    syncModeRoute();
    setTimeout(() => startDemo(id), 400);
  }

  /** The address follows the mode of the tab on screen. */
  function syncModeRoute() {
    currentAppMode = uiStore.appMode;
    replaceAppUrl(currentAppMode, modelStore.model.name);
  }

  async function openValidationLink(id: string): Promise<boolean> {
    const validation = await import('./lib/templates/validation');
    if (!validation.isValidationModelId(id)) return false;
    if (!uiStore.embedMode && (uiStore.appMode !== 'pro' || snapshotHoldsWork(modelStore.snapshot()))) {
      tabManager.createTab();
      uiStore.analysisMode = 'pro';
      syncModeRoute();
    }
    await validation.loadValidationModel(id);
    return true;
  }

  /* The function open in the side panel follows the model between Basic and PRO, as it does between 2D and 3D. */
  let panelMode: string | null = null;
  $effect(() => {
    const mode = uiStore.appMode;
    untrack(() => {
      const prev = panelMode;
      panelMode = mode;
      if (prev === null || prev === mode || uiStore.isMobile) return;
      if (prev === 'basico' && mode === 'pro') {
        const tab = proTabFor(basicPanel, basicDataTab);
        if (tab) uiStore.proActiveTab = tab;
      } else if (prev === 'pro' && mode === 'basico') {
        if (!uiStore.proPanelVisible) { basicPanel = null; return; }
        const next = basicPanelFor(uiStore.proActiveTab);
        basicDataTab = next.dataTab;
        basicPanel = next.panel;
      }
    });
  });

  /** Which mode the tab is shown in, and what it takes to change it. */
  const workspace = $derived(currentWorkspace());
  let downgradeTo = $state<'space' | 'plane' | null>(null);

  function switchWorkspace(target: Workspace) {
    const from = currentWorkspace();
    if (from === target) return;
    if (modeLock.locked) { modeLock.ask(target); return; }
    if (target === 'pro') {
      enterPro();
      uiStore.proPanelVisible = true;
      uiStore.rightDrawerOpen = false;
    } else if (from === 'pro') {
      if (needsBasicCopy()) { downgradeTo = target; return; }
      leaveProInPlace();
      if (target === 'plane' && enterPlane() === 'ask') uiStore.switchTo2DPrompt = true;
    } else if (target === 'space') {
      enterSpace();
    } else if (enterPlane() === 'ask') {
      uiStore.switchTo2DPrompt = true;
    }
    syncModeRoute();
  }

  function copyToBasic() {
    const target = downgradeTo;
    downgradeTo = null;
    openBasicCopy(t('downgrade.copySuffix'));
    if (target === 'plane' && enterPlane() === 'ask') uiStore.switchTo2DPrompt = true;
    syncModeRoute();
  }

  function viewInBasic() {
    const target = downgradeTo;
    downgradeTo = null;
    viewProInBasic();
    if (target === 'plane' && enterPlane() === 'ask') uiStore.switchTo2DPrompt = true;
    syncModeRoute();
  }

  let viewBannerHidden = $state<string | null>(null);
  const cutStats = $derived(uiStore.is3DWorkspace ? null : uiStore.simplified2DStats);
  $effect(() => { if (!viewBase.current && !uiStore.simplified2DMode && !cutStats) viewBannerHidden = null; });
  const viewBannerKey = $derived(`${tabManager.activeTabId}|${viewBase.current?.mode ?? ''}|${uiStore.analysisMode}|${uiStore.simplified2DStats?.plane ?? ''}|${uiStore.simplified2DStats?.offset ?? ''}`);
  const viewBaseName = $derived(viewBase.current?.mode === 'pro' ? t('appShell.modeProfessional') : t('appShell.modeSpace'));

  $effect(() => {
    void modelStore.modelVersion;
    untrack(() => {
      if (!viewBase.current || viewBase.warned || !viewEdited()) return;
      viewBase.warned = true;
      uiStore.toast(tp('view.editedNote', { base: viewBaseName }), 'info', 'view-to-tab', true);
    });
  });

  function switchAppMode(target: AppMode) {
    const prev = currentAppMode;
    if (target === prev) return;
    if (target !== 'educativo' && prev !== 'educativo') {
      switchWorkspace(target === 'pro' ? 'pro' : uiStore.is3DWorkspace ? 'space' : 'plane');
      return;
    }
    // Save current model into the mode we're leaving
    modeSnapshots.set(prev, modelStore.snapshot());
    // Clear results + UI state
    resultsStore.clear();
    resultsStore.diagramType = 'none';
    historyStore.clear();
    uiStore.proPanelVisible = true;
    uiStore.rightDrawerOpen = false;
    // Restore target mode's model or start empty
    const saved = modeSnapshots.get(target);
    if (saved) {
      modelStore.restore(saved);
    } else {
      modelStore.clear();
    }
    // Set the actual analysis mode + per-mode defaults
    if (target === 'basico') {
      uiStore.analysisMode = '2d';
      resultsStore.showReactions = true;
    } else if (target === 'educativo') {
      uiStore.analysisMode = 'edu';
      resultsStore.showReactions = false;
    } else {
      uiStore.analysisMode = 'pro';
      if (!saved) { seedProStarterLibrary(); historyStore.clear(); }
      // Note: self-weight defaults ON in PRO via the per-mode selfWeightPro
      // state — do not force it here, or a user's explicit opt-out would be
      // silently reverted on every mode round-trip (double-counting gravity).
      resultsStore.showReactions = false;
      resultsStore.showConstraintForces = false;
    }
    currentAppMode = target;
    replaceAppUrl(target, modelStore.model.name);
  }

  let showDxfImport = $state(false);
  let dxfImportFile = $state<File | null>(null);
  // CAD → RC draft wizard (PRO/3D modes route DXF files here instead of the
  // 2D bar-model import dialog).
  let showCadWizard = $state(false);
  let cadWizardFile = $state<File | null>(null);
  const dxfGoesToCadWizard = () =>
    uiStore.is3DWorkspace;
  let showIfcImport = $state(false);
  let ifcImportFile = $state<File | null>(null);
  let ifcFileInput: HTMLInputElement;
  let dxfFileInput: HTMLInputElement;

  let showImportDialog = $state(false);
  const accountsEnabled = __PUBLIC_FEATURES__.accounts && accounts();
  let importText = $state('');
  let autosaveData = $state<DedalFile | null>(null);
  /** When the offered save was written, and whether it is the newest one that exists. */
  let autosaveStamp = $state<{ timestamp: string | null; older: boolean }>({ timestamp: null, older: false });
  /** True once the user has explicitly Restored or Discarded the pending save. */
  let autosaveDismissed = $state(false);
  let autosaveInterval: ReturnType<typeof setInterval> | null = null;

  /** Banner visibility: autosave exists, mode matches, user hasn't dismissed,
   *  and the user hasn't started editing a different project. */
  const showAutosaveBanner = $derived.by(() => {
    if (!autosaveData || autosaveDismissed) return false;
    // Legacy autosaves predate the appMode field — infer it from analysisMode
    // (the same derivation uiStore.appMode uses) so pre-existing PRO/edu saves
    // remain reachable instead of silently defaulting to basico.
    const savedMode = autosaveData.appMode
      ?? (autosaveData.analysisMode === 'pro' ? 'pro'
        : autosaveData.analysisMode === 'edu' ? 'educativo'
        : 'basico');
    if (savedMode !== currentAppMode) return false;
    if (modelStore.nodes.size > 0 && modelStore.model.name !== autosaveData.name) return false;
    return true;
  });

  function restoreAutosave() {
    if (autosaveData) {
      // As a .ded open adopts it (`adoptStoredProject`): its hand edits and exports with it.
      adoptStoredProject(autosaveData.snapshot, autosaveData.name, autosaveData.analysisMode);
      if (autosaveData.axisConvention3D) uiStore.axisConvention3D = autosaveData.axisConvention3D;
      if (autosaveData.viewportPresentation3D) uiStore.viewportPresentation3D = autosaveData.viewportPresentation3D;
      // As a .ded open does: the project's own toggle, so an older PRO autosave is migrated with
      // the self-weight it was computed with rather than the session's.
      if ((autosaveData as { includeSelfWeight?: boolean }).includeSelfWeight !== undefined) uiStore.includeSelfWeight = (autosaveData as { includeSelfWeight?: boolean }).includeSelfWeight!;
      uiStore.selfWeightCaseId = autosaveData.selfWeightCaseId ?? null;
      noteBasicSelfWeightRuleIfNeeded(autosaveData.selfWeightCaseId !== undefined, uiStore.analysisMode);
      onProjectOpened(autosaveData.snapshot, uiStore.analysisMode);
      // Restoring analysisMode may change the derived appMode (e.g. a legacy
      // PRO autosave restored from a basico banner) — keep the route state in sync.
      currentAppMode = uiStore.appMode;
      replaceAppUrl(currentAppMode, modelStore.model.name);
      resultsStore.clear();
    }
    autosaveDismissed = true;
  }

  function discardAutosave() {
    void clearAutosave();
    autosaveDismissed = true;
  }


  const pasteAxes = $derived(uiStore.is3DWorkspace ? [axisName(0), axisName(1)] : [twoD.horizontal, twoD.vertical]);
  function pastedPoint(a: number, b: number): [number, number] {
    return uiStore.is3DWorkspace ? [userComponent(0, a, 'vector') + 0, userComponent(1, b, 'vector') + 0] : [twoD.fromX(a) + 0, twoD.fromZ(b) + 0];
  }

  function handleImportCoordinates() {
    const lines = importText.trim().split('\n').filter(l => l.trim());
    const points: Array<[number, number]> = [];
    for (const line of lines) {
      const parts = line.trim().split(/[,;\t\s]+/).map(Number);
      if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) points.push(pastedPoint(parts[0], parts[1]));
    }
    // One undo step for the whole import — none when every point is a node already there — and
    // each point welds to a node already at its coordinates: a wireframe listing repeats shared
    // vertices line to line, and a blind addNode per line stacked twins on the same point.
    const { created } = modelStore.addNodesWelded(points);
    if (points.length > 0) {
      // The nodes it added, not every line: a point already there is not an imported node.
      uiStore.toast(t('app.nodesImported').replace('{n}', String(created.length)), 'success');
      if (created.length > 0) resultsStore.clear();
    } else {
      uiStore.toast(t('app.noValidCoords'), 'error');
    }
    showImportDialog = false;
    importText = '';
  }

  // In the viewer nothing is edited from the keyboard, and the command search is the editor's.
  const publicActive = $derived(showLanding || showBlog || showExperiment || showPaper);

  /* Switching to a tab in another mode moves the address with it; the mode a page opens in is the route's. */
  let shownTab: string | null = null;
  $effect(() => {
    const id = tabManager.activeTabId;
    untrack(() => {
      const switched = shownTab !== null && id !== shownTab;
      shownTab = id;
      const mode = uiStore.appMode;
      if (!switched || publicActive || mode === currentAppMode || mode === 'educativo' || currentAppMode === 'educativo') return;
      syncModeRoute();
    });
  });
  const editorActive = $derived(!showLanding && !showBlog && !showExperiment && !showPaper && !uiStore.viewerMode && !examLock.locked);
  provideEditorActivity(() => editorActive);
  $effect(() => { if (publicActive) return manualPublicScrollRestoration(); document.documentElement.lang = t('file.htmlLang'); });

  let pendingPaste = $state<{ inPlace: boolean; started: boolean } | null>(null);
  function handleProPaste(e: ClipboardEvent) {
    if (!editorActive) return;
    if (uiStore.appMode !== 'pro' || !pendingPaste) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const text = e.clipboardData?.getData('text/plain') ?? '';
    const { inPlace, started } = pendingPaste;
    pendingPaste = null;
    e.preventDefault();
    const external = fragmentFromCode(text) ? text : undefined;
    if (started && !external) return;
    if (started) placementStore.cancel();
    paste(inPlace, external);
  }
  // A paste key with no paste event (no clipboard access) still pastes in place from memory.
  $effect(() => {
    if (!editorActive) { pendingPaste = null; return; }
    if (!pendingPaste) return;
    const p = pendingPaste;
    const id = setTimeout(() => { if (pendingPaste === p) { pendingPaste = null; if (p.inPlace) paste(true); } }, 150);
    return () => clearTimeout(id);
  });

  function handleProKeydown(e: KeyboardEvent) {
    if (!editorActive) return;
    if (uiStore.appMode !== 'pro') return;
    // Skip if focus is in an input/textarea/select
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const key = e.key.toUpperCase();

    // With the design desk, the 3-D workspace or a modal dialog over the model, the keys that edit
    // the model or its selection are the overlay's, not the model's (`lib/utils/modal-overlay.ts`).
    if (overlayWasOpenAtKeydown() && (e.key === 'Escape' || e.key === 'Delete' || e.key === 'Backspace'
      || ((e.ctrlKey || e.metaKey) && (key === 'X' || key === 'V')))) return;

    // Escape leaves whatever is being drawn: the pending member end, the plate corners, the tool.
    // With nothing being drawn it clears the selection.
    if (e.key === 'Escape') {
      if (drawState.active) drawState.stop();
      else uiStore.clearSelection();
      return;
    }

    // F3 turns the snaps on or off, as in CAD programs: grid axes and the background drawings.
    if (e.key === 'F3') {
      e.preventDefault();
      uiStore.snapToAxes = !uiStore.snapToAxes;
      uiStore.toast(t(uiStore.snapToAxes ? 'osnap.on' : 'osnap.off'), 'info');
      return;
    }

    // Ctrl/Cmd+Z: Undo
    if ((e.ctrlKey || e.metaKey) && key === 'Z' && !e.shiftKey) {
      e.preventDefault();
      historyStore.undo();
      return;
    }
    // Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z: Redo
    if ((e.ctrlKey || e.metaKey) && (key === 'Y' || (key === 'Z' && e.shiftKey))) {
      e.preventDefault();
      historyStore.redo();
      return;
    }

    // Ctrl/Cmd+C, X, V, Shift+V: the model's clipboard. Text selected in a panel is left to the
    // browser, so copying a number out of a table still copies the number.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'C' || key === 'X' || key === 'V')) {
      if ((window.getSelection()?.toString() ?? '') !== '') return;
      if (key === 'C') { if (copySelection()) e.preventDefault(); return; }
      if (key === 'X') { if (cutSelection()) { e.preventDefault(); resultsStore.clear(); } return; }
      // Paste: start with what is in memory; the paste event that follows may bring newer model
      // code from the system clipboard, and then that is placed instead.
      pendingPaste = { inPlace: e.shiftKey, started: hasClipboard() && !e.shiftKey ? paste(false) : false };
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      // The same deletion as Basic's keyboard layer and the on-screen button.
      if (keyKeptByPanel(e)) return;
      deleteSelection();
      return;
    }
  }

  function handleOpenPanelEvent(e: Event) {
    const panel = (e as CustomEvent<string>).detail;
    /*
     * `toggle: false` — "open" means open.
     *
     * The default is a toggle, which is right for a button that owns its panel
     * and wrong for a walkthrough: two consecutive steps both asking for the
     * results panel closed it on the second, and the card that followed
     * pointed at a panel it had just dismissed.
     *
     * A `null` detail CLOSES it. On a phone the panel is a sheet over the
     * model, so a command that has finished its job — picking an example — has
     * to be able to get out of the way of the thing it just produced.
     */
    if (panel === null) { closeBasicPanel(); return; }
    if (typeof panel === 'string') openBasicPanel(panel, { toggle: false });
  }

  async function handleExportPNG() {
    // Captioned, with the colour scale drawn into the image (`lib/export/figure.ts`).
    const fig = captureFigure();
    const canvas = fig ? null : viewportCanvas();
    // The picture carries its provenance (a PNG tEXt chunk), prepared like every export's.
    const record = await prepareExportProvenance();
    if (!record) return;
    const embed = (png: Uint8Array) => pngWithProvenance(png, record);
    if (fig) { downloadDataUrlPNG(fig.dataUrl, embed); return; }
    if (canvas) downloadCanvasPNG(canvas, embed);
  }

  let examDrawerShown = false;
  $effect(() => {
    if (!examLock.room) { examDrawerShown = false; return; }
    if (uiStore.isMobile && !examDrawerShown) { uiStore.rightDrawerOpen = true; examDrawerShown = true; }
  });

  let workspaceDeferred = !!examCode;

  async function restoreEditorWorkspace() {
    const navigation = publicRevision;
    const isCurrent = () => navigation === publicRevision && !examCode;
    workspaceDeferred = true;
    const savedWorkspace = loadWorkspaceFromLocalStorage();
    if (savedWorkspace && savedWorkspace.tabs.length > 0) {
      const restoreWorkspace = () => {
        if (!isCurrent()) return;
        tabManager.restoreSession(savedWorkspace.tabs, savedWorkspace.activeTabId);
        const requestedTab = findTabBySlug(new URLSearchParams(location.search).get('tab'));
        if (requestedTab && requestedTab.id !== tabManager.activeTabId) {
          tabManager.switchTab(requestedTab.id);
        }
        currentAppMode = uiStore.appMode;
        replaceAppUrl(currentAppMode, modelStore.model.name);
        autosaveData = null;
      };
      if (workspaceNeedsDetailing(savedWorkspace)) {
        await restoreWorkspaceDetailing(savedWorkspace, restoreWorkspace, isCurrent);
      } else {
        restoreWorkspace();
      }
    }

    // Load autosave data if no workspace was restored.
    // Banner visibility is derived — it checks mode match, dismiss state,
    // and whether the user has started editing a different project.
    //
    // IndexedDB is asynchronous, so this cannot block the mount the way the
    // localStorage read did. It resolves into `$state` instead, and the banner —
    // already derived — appears when it arrives. `loadAutosave` has already told the
    // user about anything it had to refuse; `autosaveStamp` carries the same fact into
    // the banner, so "this is not your newest save" is on screen and not only in a toast.
    if (!isCurrent()) return;
    if (!savedWorkspace?.tabs.length) {
      void loadAutosave().then((result) => {
        if (isCurrent() && result.value && snapshotHoldsWork(result.value.snapshot)) {
          autosaveData = result.value;
          autosaveStamp = { timestamp: result.timestamp, older: result.rejected.length > 0 };
        }
      });
    }
    openStepsHandoff();
    workspaceDeferred = false;
  }

  /** A structure handed over from an exam's results opens in a tab of its own, after the reader's tabs are back. */
  function openStepsHandoff() {
    const handoff = takeStepsHandoff();
    if (!handoff) return;
    openHandedOffSteps(handoff);
    currentAppMode = 'basico';
    replaceAppUrl('basico', modelStore.model.name);
  }

  /* Opening the editor asks for the account first when the admin site says so; turning it down goes back home. */
  $effect(() => {
    const needed = accountsEnabled && editorNeedsAccount({
      configKnown: authStore.configKnown,
      restoring: authStore.status === 'loading',
      required: authStore.editorRequiresAccount,
      signedIn: authStore.isAuthenticated,
      embedded: uiStore.embedMode || uiStore.viewerMode || framedByAnotherPage(),
      editorShown: !publicActive,
    });
    if (needed) untrack(() => accountGate.requireForEditor(() => navigatePublic('/')));
  });

  function paintTheme(t: 'dark' | 'light'): void {
    setInkTheme(t === 'light');
    refreshCanvasTheme();
    setSceneTheme(t === 'light');
  }
  paintTheme(theme.current);
  let paintedTheme = $state(theme.current);
  $effect(() => {
    const t = theme.current;
    if (t === untrack(() => paintedTheme)) return;
    paintTheme(t);
    paintedTheme = t;
    if (uiStore.is3DWorkspace) void tick().then(() => requestAnimationFrame(() => window.dispatchEvent(new Event('stabileo-restore-camera-3d'))));
  });
  onMount(() => () => applyTheme(theme.current, 'public'));
  $effect(() => applyTheme(theme.current, publicActive ? 'public' : 'editor'));

  onMount(() => {
    if (accountsEnabled) void authStore.init();
    const stopUsageTracking = __PUBLIC_FEATURES__.accounts ? installUsageTracking() : () => {};
    currentAppMode = pathToMode(location.pathname);
    if (currentAppMode === 'educativo') {
      uiStore.analysisMode = 'edu';
    } else if (currentAppMode === 'pro') {
      uiStore.analysisMode = 'pro';
      // A first visit opens on an untouched model: give it the starter sections and materials.
      if (seedProStarterLibrary()) historyStore.clear();
    } else {
      uiStore.analysisMode = '2d';
    }

    // Initialize the engine (non-blocking). There is no JS fallback: if it fails, every result
    // that needs it says "engine not available", and the reader is told once here.
    import('./lib/engine/wasm-solver').then(m => m.initSolver()).then(() => {
      markEngineReady();
      // Canonical section geometry needs the engine. Sections created or
      // loaded before it was ready could only resolve as properties-only, and
      // nothing else revisits that, so resolve them now that it is up.
      modelStore.refreshCanonicalSections();
    }).catch((err) => {
      const message = String((err as Error)?.message ?? err);
      console.error('The calculation engine failed to load:', message);
      markEngineFailed(message);
      uiStore.toast(t('engine.unavailable'), 'error');
    });

    // Initialize tab manager with current state
    tabManager.init();

    // Check for /demo path → launch guided tour
    const onPopState = () => syncRouteState();
    window.addEventListener('popstate', onPopState);

    if (isDemoRoute(location.pathname)) {
      history.replaceState(null, '', modeToPath(currentAppMode));
      syncRouteState();
      /*
       * `/demo` opens the shortest walkthrough rather than the old fourteen-step
       * tour of everything. The rest are in Project → Tutorials, where someone
       * who wants one can pick the question they actually have.
       */
      setTimeout(() => startDemo(DEFAULT_DEMO), 600);
    }

    // Check for URL hash (shared model link or embed). The link is untrusted
    // input and restore() is not atomic: whatever a link still manages to break
    // must not take the app down before it starts, nor leave a half-loaded model.
    // The public viewer reads the link's model in a tab of its own, saved only once duplicated.
    const viewing = new URLSearchParams(location.search).has('view') && pathToMode(location.pathname) === 'pro';
    if (viewing) { uiStore.viewerMode = true; tabManager.createTab(); }
    let hashMode: ReturnType<typeof loadFromURLHash> = null;
    try {
      hashMode = loadFromURLHash();
    } catch (err) {
      console.error('shared link failed to load', err);
      modelStore.clear();
      history.replaceState(null, '', location.pathname + location.search);
      uiStore.toast(t('app.sharedLinkBroken'), 'error');
    }
    const queryParams = new URLSearchParams(location.search);
    if (hashMode === 'embed' || queryParams.has('embed')) {
      uiStore.embedMode = true;
    }
    if (__PUBLIC_FEATURES__.tools) openMohrFromUrl(queryParams);

    // Landing demo iframe uses ?example=<id> to pre-load a sample structure; in PRO it can also name a validation model.
    // That one waits for the restored workspace and the path it was opened on: the restore rewrites the address to the restored tab's mode.
    const exampleId = queryParams.get('example');
    const validationLink = !!exampleId && exampleId.startsWith('validation-') && pathToMode(location.pathname) === 'pro';
    let workspaceRestored: Promise<void> = Promise.resolve();
    if (exampleId) {
      setTimeout(() => {
        const loading = validationLink
          ? workspaceRestored.then(() => openValidationLink(exampleId))
          : modelStore.loadExample(exampleId);
        loading.then((loaded) => {
          if (!loaded) return;
          resultsStore.clear();
          resultsStore.clear3D();
          skipNextAnalysis();
          window.dispatchEvent(new Event('stabileo-solve'));
          // Fire zoom-to-fit repeatedly until the canvas has non-zero size:
          // inside an iframe the canvas is 0×0 during first paint, so a single
          // event lands before the viewport is ready.
          const tryFit = (attempt: number) => {
            const canvas = viewportCanvas();
            if (canvas && canvas.width > 0 && canvas.height > 0) {
              window.dispatchEvent(new Event('stabileo-zoom-to-fit'));
              return;
            }
            if (attempt < 40) setTimeout(() => tryFit(attempt + 1), 60);
          };
          tryFit(0);
          openInspectFromUrl(queryParams);
          openProTabFromQuery(queryParams);
          openKinematicFromUrl(queryParams);
        }).catch((err) => {
          /*
           * Reported, not swallowed.
           *
           * This used to be an empty catch commented "silently ignore unknown
           * example ids", and it did far more than that: a fixture missing
           * `plates` threw `json.plates is not iterable` from inside the
           * loader, the whole `then` above was skipped, and the page rendered
           * a half-loaded model with no deep link applied and no sign that
           * anything had failed. An unknown id is worth ignoring quietly; a
           * broken one is not.
           */
          console.error(`[stabileo] example "${exampleId}" failed to load:`, err);
        });
      }, 80);
    }
    // Auto zoom-to-fit when loading from shared link
    if (hashMode) {
      setTimeout(() => {
        const canvas = viewportCanvas();
        if (canvas && modelStore.nodes.size > 0) {
          uiStore.zoomToFit(modelStore.nodes.values(), canvas.width, canvas.height);
        }
      }, 100);
      // Auto-solve if the shared link included _shareMeta.autoSolve
      if (uiStore.pendingSolveFromURL) {
        const pendingDiagram = uiStore.pendingSolveFromURL;
        uiStore.pendingSolveFromURL = null;
        void tick().then(() => solveSharedView(pendingDiagram, runGlobalSolve, (diagram) => {
          resultsStore.diagramType = diagram as typeof resultsStore.diagramType;
        })).catch((error) => console.error('Shared-link solve failed:', error));
      }
    }

    if (!hashMode && !examCode) workspaceRestored = restoreEditorWorkspace().catch((err) => console.error('[stabileo] workspace restore failed:', err));

    // Setup autosave every 30s. Never overwrite the (single, mode-shared)
    // autosave with an empty model: the loader ignores empty snapshots anyway, and an
    // empty write would destroy a pending save from another mode whose restore banner
    // is currently hidden by the mode-match gate. `requestAutosave` enforces that.
    //
    // The timer is the FLOOR, not the mechanism. Every operation that produces minutes of
    // computed state — solve, design, floor design, detailing — asks for a save when it
    // finishes, because losing one of those to a 30 s window is losing the run.
    autosaveInterval = setInterval(() => {
      void requestAutosave('timer');
      if (!uiStore.embedMode && !uiStore.viewerMode) requestWorkspaceSave();
    }, 30_000);

    // Mobile responsive: track window width
    const pointer = window.matchMedia?.('(pointer: coarse)');
    const onPointer = () => { uiStore.coarsePointer = pointer?.matches ?? false; };
    onPointer();
    pointer?.addEventListener('change', onPointer);
    const onResize = () => {
      uiStore.windowWidth = window.innerWidth;
      uiStore.windowHeight = window.innerHeight;
    };
    onResize();
    window.addEventListener('resize', onResize);

    // Listen for PNG export event from Toolbar
    window.addEventListener('stabileo-export-png', handleExportPNG);
    const handleImportEvent = () => { showImportDialog = true; };
    window.addEventListener('stabileo-import-coords', handleImportEvent);
    const handleDxfImportEvent = () => {
      // PRO/3D: open the CAD → RC draft wizard EMPTY (step 1 offers template
      // download + "Open DXF file"). 2D keeps the legacy file-picker-first flow.
      if (dxfGoesToCadWizard()) {
        cadWizardFile = null;
        showCadWizard = true;
      } else {
        dxfFileInput?.click();
      }
    };
    window.addEventListener('stabileo-import-dxf', handleDxfImportEvent);
    const handleDxfDropEvent = (e: Event) => {
      const ce = e as CustomEvent<File>;
      accountGate.guard('import', () => {
        if (dxfGoesToCadWizard()) {
          cadWizardFile = ce.detail;
          showCadWizard = true;
        } else {
          dxfImportFile = ce.detail;
          showDxfImport = true;
        }
      });
    };
    window.addEventListener('stabileo-dxf-drop', handleDxfDropEvent);
    const handleIfcImportEvent = () => { ifcFileInput?.click(); };
    window.addEventListener('stabileo-import-ifc', handleIfcImportEvent);
    /*
     * Project → Export offers the report beside Excel and CSV: three ways of
     * getting the same numbers out of the application belong in one place.
     * The listener is here with the other `stabileo-*` events rather than in
     * the panel, which is a layout shell with a size ceiling that says so.
     */
    const handleOpenReportEvent = () => {
      uiStore.proPanelVisible = true;
      proPanelRef?.report();
    };
    window.addEventListener('stabileo-open-report', handleOpenReportEvent);

    // Global solve event — always mounted (mobile bottom bar dispatches this)
    // Cancel any pending debounced live calc so the manual solve supersedes it.
    const handleGlobalSolve = () => { cancelPendingLiveCalc(); runGlobalSolve(); };
    window.addEventListener('stabileo-solve', handleGlobalSolve);
    /*
     * Open a right-hand panel from outside the ribbon.
     *
     * The guided walkthroughs need this: a step that points at a button
     * inside the Advanced panel has nothing to point at while the panel is
     * shut, and reaching into `openBasicPanel` from a step definition would
     * put a piece of the shell's layout inside a data structure that
     * describes tour cards.
     */
    window.addEventListener('stabileo-open-panel', handleOpenPanelEvent);

    return () => {
      stopUsageTracking();
      if (!uiStore.embedMode && !uiStore.viewerMode) saveWorkspaceToLocalStorage();
      if (autosaveInterval) clearInterval(autosaveInterval);
      window.removeEventListener('resize', onResize);
      pointer?.removeEventListener('change', onPointer);
      window.removeEventListener('stabileo-export-png', handleExportPNG);
      window.removeEventListener('stabileo-import-coords', handleImportEvent);
      window.removeEventListener('stabileo-import-dxf', handleDxfImportEvent);
      window.removeEventListener('stabileo-dxf-drop', handleDxfDropEvent);
      window.removeEventListener('stabileo-import-ifc', handleIfcImportEvent);
      window.removeEventListener('stabileo-open-report', handleOpenReportEvent);
      window.removeEventListener('stabileo-solve', handleGlobalSolve);
      window.removeEventListener('stabileo-open-panel', handleOpenPanelEvent);
      window.removeEventListener('popstate', onPopState);
    };
  });

  /**
   * The address bar follows the editor's mode — but only while the editor is
   * what the reader is looking at. The blog is a public page mounted over the
   * same application instance, so without the `showBlog` guard this rewrote
   * /blog/<slug> to /app/basic the moment a post opened: the page was right
   * and the URL was wrong, which is the worst of both, since the link a reader
   * copies or reloads is the wrong one.
   */
  $effect(() => {
    if (showLanding || showBlog || showExperiment || showPaper || typeof window === 'undefined') return;
    replaceAppUrl(uiStore.appMode, modelStore.model.name);
  });

  // Reactive auto-clear results + debounced live calculation on model changes
  let prevModelVersion = -1;
  let prevAnalysisMode = '';
  let prevSelfWeight = '';
  let liveCalcTimer: ReturnType<typeof setTimeout> | null = null;

  /** Cancel any pending debounced live calc (e.g. when manual solve supersedes it). */
  function cancelPendingLiveCalc(): void {
    if (liveCalcTimer) {
      clearTimeout(liveCalcTimer);
      liveCalcTimer = null;
    }
  }
  // Every manual solve cancels it, from any entry point (`runGlobalSolve`).
  $effect(() => {
    registerLiveCalcCanceller(cancelPendingLiveCalc);
    return () => registerLiveCalcCanceller(null);
  });

  $effect(() => {
    const _v = modelStore.modelVersion;
    const _lc = uiStore.liveCalc;
    const _mode = uiStore.analysisMode;
    // Self-weight on or off, and its case, change the answer as a model edit does.
    const _sw = `${uiStore.includeSelfWeight}:${uiStore.selfWeightCaseId}`;

    untrack(() => {
      if (tabManager.isTabSwitching) return;

      const modelChanged = _v !== prevModelVersion || _mode !== prevAnalysisMode || _sw !== prevSelfWeight;
      prevModelVersion = _v;
      prevAnalysisMode = _mode;
      prevSelfWeight = _sw;

      const prevDiagram = resultsStore.diagramType;
      uiStore.liveCalcError = null;
      const solveFollows = liveCalcFollowsEdits(_lc, _mode);

      if (modelChanged) {
        if (resultsStore.results || resultsStore.results3D) {
          resultsStore.clear({ keepScreen: solveFollows });
        }
      }

      // Manual solve (runGlobalSolve) remains immediate and cancels any pending debounce.
      cancelPendingLiveCalc();
      const currentExploreResult = whatIf.active && !modelChanged && (is3DWorkspace(_mode) ? resultsStore.results3D : resultsStore.results);
      if (solveFollows && !currentExploreResult) {
        // Explore paces its own edits to the solves (whatif.svelte.ts), so its re-solve starts at once.
        const delay = whatIf.active ? 0 : !is3DWorkspace(_mode) ? 120 : 200;
        liveCalcTimer = setTimeout(() => {
          liveCalcTimer = null;
          runLiveCalc(_mode, uiStore.axisConvention3D, prevDiagram);
        }, delay);
      } else if (!solveFollows) {
        resultsStore.releaseScreen();
      }
    });

    // Cleanup: cancel pending timer when effect re-runs or component unmounts
    return () => { cancelPendingLiveCalc(); };
  });

  /*
   * Explore was closed by something other than its own ✕ — a tab switch
   * resets the session. The model it would restore is gone, so only live calc
   * goes back to how it was.
   */
  $effect(() => {
    const version = modelStore.modelVersion;
    const shown = uiStore.showWhatIf;
    untrack(() => {
      if (!whatIf.active) return;
      if (!shown) { whatIf.abandon(); return; }
      /*
       * And an edit from anywhere else — the canvas, undo, a file, an example —
       * leaves the session's baseline describing a model that is no longer
       * there: restoring it on close would throw the edit away. The session
       * ends here, keeping the model as it now is.
       */
      if (whatIf.changedFromOutside(version)) {
        whatIf.abandon();
        uiStore.showWhatIf = false;
        uiStore.toast(t('whatif.closedByEdit'), 'info');
      }
    });
  });

  // ─── PRO panel drag-resize ────────────────────────────────────────
  let proPanelRef: any = $state(null);
  /**
   * What `ProPanel.canSolve()` answers, for when there is no panel to ask.
   *
   * It is `hasModel && !solving` there, and `hasModel` is exactly this — see
   * `ProPanel.svelte`. `solving` is that component's own state and cannot be
   * read from here, but it does not have to be: this value is only consulted
   * when no panel is mounted, and a solve cannot be running inside a component
   * that does not exist.
   *
   * Kept next to `proPanelRef` on purpose. If `canSolve()` there ever grows a
   * condition, this is the other half that has to learn about it.
   */
  const proMobileCanSolve = $derived(
    modelStore.nodes.size > 0 && hasLoadCarrying3D(modelStore.model),
  );
  let proExBtnEl = $state<HTMLButtonElement | undefined>(undefined);
  /*
   * The settings dropdown is gone: PRO's settings open in the right-hand
   * panel now, like Basic's, so there is no second surface to hold focus or
   * to dismiss on an outside click.
   */

  // PRO toolbar dropdown state
  type ProDropdown = null | 'select' | 'geometry' | 'properties' | 'conditions' | 'analysis';
  let openDropdown = $state<ProDropdown>(null);

  function toggleDropdown(dd: ProDropdown) {
    openDropdown = openDropdown === dd ? null : dd;
  }

  /** Close dropdown when clicking outside the toolbar. */
  function handleProBarClickOutside(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    if (openDropdown && !target?.closest('.pro-bar')) {
      openDropdown = null;
    }
  }

  /*
   * Publish PRO's panel width, so a toast does not land on the panel.
   *
   * Basic solved this once: toasts are anchored bottom-right of the VIEWPORT,
   * which stopped being the corner of the canvas the moment a docked panel
   * appeared, so a success message landed on top of the table it was
   * announcing — semi-transparent, with the numbers showing through. Basic's
   * panel publishes `--st-right-panel-w` and the toast stack reads it;
   * PRO's never did, so the same defect was sitting in the other mode.
   *
   * Zero when the panel is hidden: closed means the canvas has the corner
   * back, and a toast that dodges a panel that is not there is just as wrong.
   */
  $effect(() => {
    const root = document.documentElement;
    if (uiStore.appMode !== 'pro') {
      /* REMOVED, not zeroed: Basic's panel publishes the same property, and
         writing 0 here would overwrite the width it had just announced. */
      root.style.removeProperty('--st-right-panel-w');
      root.style.removeProperty('--st-left-panel-w');
      return;
    }
    const w = uiStore.proPanelVisible ? uiStore.proPanelWidth : 0;
    const left = shellLayout.panelSide === 'left' && !uiStore.isMobile;
    root.style.setProperty('--st-right-panel-w', `${left ? 0 : w}px`);
    root.style.setProperty('--st-left-panel-w', `${left ? w : 0}px`);
  });

  /*
   * In PRO the toasts stand at the viewer's foot, measured, above its legends. Design docked: at
   * the viewer's bottom-right corner rather than the window's. Anchored to the window they landed
   * on design's canvas, over the plan and the editors, and took the clicks meant for them.
   */
  let mainAreaEl = $state<HTMLDivElement | null>(null);
  /** The viewers' legends, which the toasts keep clear of. */
  const LEGEND_SELECTOR = '.diagram-legend, .shell-legend, .cs-legend, [data-testid="under-audit-notice"]';
  $effect(() => {
    const root = document.documentElement;
    const el = mainAreaEl;
    const docked = deskDocked && deskUi.open;
    // The 3-D reinforcement view covers the viewer: the toasts go back to the window's corner.
    if (uiStore.appMode !== 'pro' || !el || rebarWorkspace.open) {
      root.style.removeProperty('--st-toast-right');
      root.style.removeProperty('--st-toast-bottom');
      return;
    }
    /*
     * Above the viewer's legends, not over them: the status legend runs along the viewer's foot
     * and the contour and colour-scale legends stand at its right, and a toast anchored to the
     * corner covered whichever was there (the solve's toast over the verification legend).
     */
    const place = () => {
      const r = el.getBoundingClientRect();
      let lift = 12;
      for (const lg of el.querySelectorAll<HTMLElement>(`${LEGEND_SELECTOR}, .view-dock`)) {
        const b = lg.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) continue;
        // Only a legend under the toast column (the viewer's right 26 rem, all of it on a phone) is in its way.
        if (!uiStore.isMobile && b.right < r.right - 26 * 16) continue;
        lift = Math.max(lift, Math.round(r.bottom - b.top + 8));
      }
      if (docked) root.style.setProperty('--st-toast-right', `${Math.round(window.innerWidth - r.right + 16)}px`);
      else root.style.removeProperty('--st-toast-right');
      root.style.setProperty('--st-toast-bottom', `${Math.round(window.innerHeight - r.bottom + lift)}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    // A legend appears or goes with the diagram drawn: placed again when the viewer's content changes.
    const mo = new MutationObserver(() => requestAnimationFrame(place));
    mo.observe(el, { childList: true, subtree: true });
    window.addEventListener('resize', place);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', place);
      root.style.removeProperty('--st-toast-right');
      root.style.removeProperty('--st-toast-bottom');
    };
  });

  function startProResize(e: MouseEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = uiStore.proPanelWidth;
    const maxW = window.innerWidth - 200;
    let rafId = 0;
    let lastX = startX;

    function onMove(ev: MouseEvent) {
      lastX = ev.clientX;
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          const delta = shellLayout.panelSide === 'left' ? lastX - startX : startX - lastX;
          uiStore.proPanelWidth = Math.max(360, Math.min(maxW, startWidth + delta));
        });
      }
    }
    function onUp() {
      if (rafId) cancelAnimationFrame(rafId);
      shellLayout.rememberWidth();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.dispatchEvent(new Event('resize'));
    }
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

</script>

<svelte:window onkeydown={handleProKeydown} onclick={handleProBarClickOutside} onpaste={handleProPaste} />

{#if publicActive}
  {#if !__PUBLIC_FEATURES__.accounts || !isRegisterPath(blogPath)}<SiteHeader path={blogPath} />{/if}
  {#if showLanding}
    <LandingPage />
  {:else if publicPage}
    {@const Page = publicPage}
    <Page path={blogPath} />
  {:else}<PublicPending kind={routeKind().kind} />{/if}
{/if}

{#snippet autosavePrompt()}
      <div class="autosave-inline" class:autosave-older={autosaveStamp.older} data-testid="autosave-prompt">
        <span class="autosave-text">
          {t('app.autosaveFound')} <strong>{autosaveData?.name}</strong>
          {#if autosaveStamp.timestamp}
            <span class="autosave-stamp">({new Date(autosaveStamp.timestamp).toLocaleString(i18n.locale)})</span>
          {/if}
        </span>
        {#if autosaveStamp.older}
          <!-- Said here, not only in a toast: a user who dismissed the toast must still be
               able to see that what they are about to restore is not their newest save. -->
          <span class="autosave-warning">{t('file.autosaveOlderRestored')}</span>
        {/if}
        <button class="banner-btn restore" onclick={restoreAutosave}>{t('app.restore')}</button>
        <button class="banner-btn discard" onclick={discardAutosave}>{t('app.discard')}</button>
      </div>
{/snippet}

<!--
  Public pages own document metadata and restore it on teardown. Scope the
  editor's language to its UI, including dialogs outside .app-container, so a
  lazy editor mount cannot overwrite the restored <html lang>.
-->
<div class="app-language" lang={t('file.htmlLang')} style="display: contents">
{#if uiStore.viewerMode}<ProViewer />{/if}
<div class="app-container" class:embed-mode={uiStore.embedMode || uiStore.viewerMode} class:viewer-mode={uiStore.viewerMode} class:hidden-behind-landing={publicActive}>
  <header class="app-header" class:has-autosave={showAutosaveBanner}>
    <div class="logo">
      <button class="logo-home" disabled={examLock.locked} onclick={() => { history.pushState(null, '', '/'); syncRouteState(); }} title={t('app.backHome')} aria-label={t('app.backHome')} data-testid="tb-home">
        <span class="logo-mark" aria-hidden="true"><span class="logo-icon">△</span><span class="logo-house"><Icon name="home" size={17} /></span></span>
        <span class="logo-text">Stabileo</span>
      </button>
      <!--
        A handed-out exercise is not a session with three modes in it.
        ─────────────────────────────────────────────────────────────
        A student who follows a teacher's link was given ONE thing to do.
        Offering them Basic and PRO, a tab strip and a "+" for a new project
        is offering exits from the only room they were sent to — and the tab
        said "New Structure" while the panel said "Simply supported beam",
        so the window disagreed with itself about what was open.
      -->
      {#if examLock.room}
        <span class="handout-title" data-testid="exam-room-title">{examLock.title}</span>
        {#if examLock.locked}<ExamCountdown />{/if}
      {:else if eduStore.isHandout}
        <span class="handout-title" data-testid="edu-handout-title">{eduStore.exercise?.title ?? (eduStore.pending && previewText(eduStore.pending.title, eduStore.pending.params))}</span>
      {:else if uiStore.isMobile}
        <select
          class="mode-select-mobile"
          value={uiStore.appMode === 'educativo' ? 'educativo' : workspace}
          onchange={(e) => {
            const v = e.currentTarget.value;
            if (v === 'educativo') switchAppMode('educativo');
            else if (uiStore.appMode === 'educativo') {
              switchAppMode(v === 'pro' ? 'pro' : 'basico');
              if (v === 'space') switchWorkspace('space');
            } else switchWorkspace(v as Workspace);
            e.currentTarget.value = uiStore.appMode === 'educativo' ? 'educativo' : currentWorkspace();
          }}
        >
          <option value="plane">{t('appShell.modePlane')}</option>
          <option value="space">{t('appShell.modeSpace')}</option>
          <option value="pro">{t('appShell.modeProfessional')}</option>
          <!--
            Educational is not offered here any more; see the toggle below.
            The option is still RENDERED when that is where you already are,
            or the select would show a blank for the mode you are in — which
            is what a `value` with no matching option does.
          -->
          {#if uiStore.appMode === 'educativo'}
            <option value="educativo">{t('app.modeEdu')} ({t('app.betaBadge')})</option>
          {/if}
        </select>
      {:else if uiStore.appMode === 'educativo'}
        <div class="mode-toggle" data-tour="mode-toggle">
          <button onclick={() => switchAppMode('basico')}>{t('app.modeBasic')}</button>
          <button class="pro-mode-btn" onclick={() => switchAppMode('pro')}>{t('app.modePro')}</button>
        </div>
      {:else}
        <TitleBarCommands
          mode={uiStore.appMode === 'pro' ? 'pro' : 'basico'}
          projectActive={uiStore.appMode === 'pro'
            ? uiStore.proPanelVisible && uiStore.proActiveTab === 'project'
            : basicPanel === 'project'}
          onProject={() => {
            if (uiStore.appMode === 'pro') { uiStore.proActiveTab = 'project'; uiStore.proPanelVisible = true; }
            else openBasicPanel('project');
          }}
        />
      {/if}
    </div>
    {#if !eduStore.isHandout && !examLock.room}
      <span class="separator">|</span>
      <TabBar />
    {/if}

    <!--
      "A saved project was found — Restore / Discard", beside the tabs.
      ────────────────────────────────────────────────────────────────
      Inline here on a DESKTOP, where the row has the width for it — the tabs
      are what it is about, since restoring opens one.

      Not on a phone. This header holds a logo, a mode selector, a project name
      and a settings button in 375 px; the prompt was rendered into whatever was
      left, which measured **19 px wide by 54 tall** — present in the DOM, past
      every test that asks whether it exists, and unreadable. It is drawn over
      the top of the model instead; see the viewport below.
    -->
    {#if showAutosaveBanner && !uiStore.isMobile}
      {@render autosavePrompt()}
    {/if}

    <div class="header-actions">
      {#if !examLock.locked}
      {#if !uiStore.isMobile && !eduStore.isHandout && (uiStore.appMode === 'basico' || uiStore.appMode === 'pro')}
        <TitleBarAside />
      {/if}
      <button class="btn btn-help" onclick={() => uiStore.showHelp = true} title={t('app.keyboardShortcuts')}>
        ?
      </button>
      {/if}
      <!--
        Three languages, fully maintained. The other eleven dictionaries still exist and still
        work — `tAt` falls back to English per key — but they are largely English underneath, so
        offering them promised a translation the app could not keep. See `OFFERED_LOCALES`.
      -->
      <!--
        The same drawn list as the landing, the blog and the settings panel —
        this was the LAST native `<select>` of the four, and the one a reader
        actually meets, since it is the only language control visible without
        opening anything. A native popup is drawn by the platform, which on
        macOS puts it beside the control rather than under it; the whole point
        of `LocaleSelect` is that the list unfolds from the button.
      -->
      <div class="hdr-lang">
        <LocaleSelect
          value={i18n.locale}
          options={OFFERED_LOCALES}
          label={(c) => LOCALE_NAMES[c as keyof typeof LOCALE_NAMES]}
          onChange={(c) => { setLocale(c); tabManager.updateDefaultNames(); }}
          ariaLabel={t('app.language')}
          testid="lang-select"
        />
        <VariantSelect testid="variant-select" />
      </div>

      {#if __PUBLIC_FEATURES__.accounts && authStore.showAccountEntry && !examLock.locked}<AccountButton />{/if}

      <!--
        Settings sits with the other application-level controls — help and
        language — rather than in the ribbon. It configures the application,
        not the document, which is what everything else in this corner does.
      -->
      <!--
        Stabileo AI, beside Settings, in both modes and at every width.
        ─────────────────────────────────────────────────────────────
        It belongs to no stage and to no ribbon group, and that is a statement
        about what it is rather than a placement of convenience. The assistant
        spans modelling, results and design — so it is not a step of the work,
        which is exactly what `PRO_TAB_STAGE` already says about Project by
        mapping it to `''`. Things that act on the APPLICATION rather than on a
        step live in this corner; the assistant is one of them.

        A fifth stage would have claimed it IS a step. Filing it under Analysis
        would have claimed it only reads results.

        It says △ AI, and that is the whole naming argument: the triangle is
        the mark beside the word Stabileo in this same header, so a button that
        repeats it and adds AI reads as Stabileo AI without spending the width
        to spell it. A generic robot or sparkle glyph would have named a
        category instead of this product.

        NOT `class="btn"`. That class sets padding and a radius and no colour
        at all — `.btn-primary` and `.btn-secondary` are what carry the ground
        — so wearing it alone left the browser's own #efefef button in a dark
        header. This one is styled outright.
      -->
      {#if uiStore.appMode === 'basico' || uiStore.appMode === 'pro'}
        <button
          class="btn-ai"
          class:on={aiPanelOpen}
          onclick={openAiPanel}
          title={t('ai.title')}
          aria-label={t('ai.title')}
          data-testid="ai-open"
        >
          <span class="ai-glyph" aria-hidden="true">△</span>
          <span class="ai-word">AI</span>
        </button>
      {/if}

      <!--
        Contact, between the assistant and Settings.
        ───────────────────────────────────────────
        The landing has carried a contact button in its corner and the editor
        carried none, so the way to ask a question vanished at exactly the
        moment someone started using the thing — and the people with questions
        are the people modelling, not the people reading.

        Here rather than in a ribbon group for the same reason the assistant is
        here: it acts on the application, not on the document. Beside the
        assistant specifically because the two answer the same impulse, "I am
        stuck", one automatically and one with a person on the other end.
      -->
      {#if uiStore.appMode === 'pro'}{#if !uiStore.compactTabs}<ProSaveStatus />{/if}<ProVideosOffer />{/if}
      {#if !examLock.locked}<ContactMenu />{/if}

      <!--
        At every width, now.
        ────────────────────
        This was `!uiStore.isMobile`, which took the button off a phone — while
        the language selector had been moved INTO the panel it opens, precisely
        because the header slot was too expensive at that width. The setting was
        hidden from where it was and hosted where nothing could open it, and the
        control-size preference later joined it there.

        A phone keeps it in the same corner as a desktop for the same reason it
        is here at all: it configures the application rather than the document,
        and the corner is where the application-level controls live. Same place
        on both, so there is one thing to learn.
      -->
      {#if uiStore.appMode === 'basico'}
        <button
          class="btn btn-settings"
          class:on={basicPanel === 'settings'}
          onclick={() => openBasicPanel('settings')}
          title={t('ribbon.settings')}
          aria-label={t('ribbon.settings')}
          data-testid="rb-settings"
        ><Icon name="settings" size={16} /></button>
      {/if}
      <!--
        PRO puts settings in the same corner, for the same reason — and the panel it opens is
        anchored HERE, to the button, not left behind in the app body.

        It was left behind, and that is the whole bug report "the settings button does nothing".
        The panel is `position: absolute; top: 100%`, so it needs a positioned ancestor to
        measure from. On PR19 it sat inside `<nav class="pro-bar">`, which was `position:
        relative`, and `top: 100%` meant "just under the bar". The ribbon replaced that nav, the
        panel became a child of `.app-body` — also positioned — and `top: 100%` started meaning
        "one full app-body below the top of the app body", i.e. off the bottom of the window.
        Every click worked. The state flipped, the panel mounted, and it rendered where nobody
        could see it.
      -->
      <!--
        At every width, as in Basic. It was `!isMobile`, so a phone had no way
        into PRO's settings at all — the same omission Basic had, found the same
        way, and fixed the same way: the corner is where the application-level
        controls live and a phone has that corner too.
      -->
      {#if uiStore.appMode === 'pro'}
        <!--
          ── Settings open in the panel, like Basic ──────────────────
          `aria-pressed`, not `aria-expanded`: this is a toggle over a docked
          panel, not a control that owns a popup.
          This was a dropdown hanging off the button: a second surface with
          its own scroll and its own close, showing content the right-hand
          panel already exists for. Two ways of showing one thing is how the
          two modes drift apart, and Basic's is the one that was right.
        -->
        <button
          class="btn btn-settings"
          class:on={uiStore.proPanelVisible && uiStore.proActiveTab === 'settings'}
          onclick={() => {
            /* A second press closes it, the way the other header controls do. */
            if (uiStore.proPanelVisible && uiStore.proActiveTab === 'settings') {
              uiStore.proPanelVisible = false;
            } else {
              uiStore.proActiveTab = 'settings';
              uiStore.proPanelVisible = true;
            }
          }}
          title={t('config.title')}
          aria-label={t('config.title')}
          aria-pressed={uiStore.proPanelVisible && uiStore.proActiveTab === 'settings'}
          data-testid="pro-settings"
        ><Icon name="settings" size={16} /></button>
      {/if}
    </div>
  </header>

  <!--
    One shell, both widths.
    ───────────────────────
    Mobile used to mount a different application here: the old left Toolbar in a
    drawer plus a floating tool strip, while everything built since the ribbon
    landed — the pointer mode on the model, the Selection panel, the results
    selectors, the colour-scale switch, the walkthroughs — was reachable only
    through the ribbon. Any new work on Basic had to be done twice or it
    silently shipped to desktop alone, and that is how a phone came to have no
    way at all to reach half the application.

    The ribbon DEGRADES rather than forking. Below 768 px it drops to icons on
    one horizontally scrollable row, the group captions give way to the rules
    that already separate the groups, and the document commands move to the end
    so the per-gesture ones keep the reachable side. Four size variants, no
    variant dropping a command — see `Ribbon.svelte`.
  -->
  {#if uiStore.appMode === 'basico'}
    {#if uiStore.isMobile}
      <Ribbon onOpenPanel={openBasicPanel} activePanel={basicPanel} activeDataTab={basicDataTab} />
    {:else}
      <div class="ribbon-shell">
        <WorkspaceSwitch current={workspace} onSwitch={switchWorkspace} />
        <Ribbon onOpenPanel={openBasicPanel} activePanel={basicPanel} activeDataTab={basicDataTab} />
      </div>
    {/if}
  {/if}

  <AdoptedReinforcementNotice />

  {#if !uiStore.is3DWorkspace && uiStore.analysisPlane2D === undefined}
    <div class="saved-plane-choice" role="group" aria-label={t('svc.savedPlaneRequired')}>
      <span>{t('svc.savedPlaneRequired')}</span>
      {#each DRAW_PLANES as plane (plane)}
        <button type="button" onclick={() => { uiStore.drawPlane2D = plane; void requestAutosave('timer'); }}>
          {planeName(plane)}
        </button>
      {/each}
    </div>
  {/if}

  <!--
    The bottom-bar reservation follows the bottom bar.
    ─────────────────────────────────────────────────
    `.app-body` gave up 60 px at the foot of every phone screen for the mobile
    bar. Basic has no bar any more, and an unconditional reservation would leave
    a 60 px band of nothing under the canvas — on the axis this whole revamp is
    trying to buy back.
  -->
  <div
    class="app-body"
    class:app-body-pro={uiStore.appMode === 'pro'}
    class:panels-left={shellLayout.panelSide === 'left' && !uiStore.isMobile}
    class:app-body-bottom-bar={uiStore.isMobile && uiStore.appMode !== 'basico'}
    class:app-body-sheet={uiStore.isMobile
      && ((uiStore.appMode === 'basico' && !!basicPanel)
        || (uiStore.appMode === 'pro' && uiStore.rightDrawerOpen))}
  >

    {#if uiStore.appMode === 'pro' && !uiStore.isMobile && !uiStore.viewerMode}
      <div class="ribbon-shell">
        <WorkspaceSwitch current={workspace} onSwitch={switchWorkspace} />
        <ProRibbon
          onSolve={() => { uiStore.proPanelVisible = true; proPanelRef?.solve(); }}
          onReport={() => { uiStore.proPanelVisible = true; proPanelRef?.report(); }}
          canSolve={proPanelRef?.canSolve() ?? false}
          canReport={proPanelRef?.canReport() ?? false}
          isSolving={proPanelRef?.isSolving() ?? false}
          errorCount={proPanelRef?.errorCount() ?? null}
          proPanel={uiStore.proActiveTab}
          onOpenProject={() => { uiStore.proActiveTab = 'project'; uiStore.proPanelVisible = true; }}
        />
      </div>
    {/if}

    <!--
      PRO's phone bar.
      ────────────────
      The desktop shows four STAGES and, under the one you are in, its groups.
      That cannot be shrunk: ANALYSE alone carries fifteen commands and a touch
      row holds about nine. So the row keeps only what is per-gesture — the
      pointer, undo, redo, solve — plus the stage you are in, and the stage's
      commands are drawn as a grid inside the panel, where they can wrap.

      The consequence that matters for a mode still being built: adding a
      command changes the grid's length and nothing else. This row is a fixed
      set of verbs and it stays that size however large PRO gets.

      Same slot rules as Basic's: `flex: 1 1 0`, so the row is exactly as wide
      as the screen at every width and never scrolls.
    -->
    {#if uiStore.appMode === 'pro' && uiStore.isMobile && !uiStore.viewerMode}
      <!--
        A positioned wrapper, so the camera menu resolves against THIS bar.
        ──────────────────────────────────────────────────────────────────
        `.pmt-menu` is absolute with `left: 4px; right: 4px` and no `top`, so
        it drops from its static position under the row and takes its width
        from whichever ancestor is positioned. Without this one that is a
        distant ancestor, and the menu spans the page instead of the bar —
        the same way Basic's cluster menu did before `.ribbon` was given a
        `position`, and just as invisible until someone opens it on a phone.

        This used to say "the stage menu", which the bar carried when the
        stage selector lived up here. That moved into the sheet's left pill;
        the camera menu is what needs the wrapper now.
      -->
      <div class="pmt-wrap">
      <div class="pro-mobile-toolbar">
        <button class="pmt-btn" onclick={() => historyStore.undo()} disabled={!historyStore.canUndo} title={t('toolbar.undo')}
        ><Icon name="undo" size={18} /></button>
        <button class="pmt-btn" onclick={() => historyStore.redo()} disabled={!historyStore.canRedo} title={t('toolbar.redo')}
        ><Icon name="redo" size={18} /></button>

        <span class="pmt-rule" aria-hidden="true"></span>

        <!--
          Selection arms the pointer AND shows its options in the sheet below,
          which is where a phone has room for five translated words. On a
          desktop those chips ride in the bar; here the bar has six slots.
        -->
        <button
          class="pmt-btn pmt-pointer"
          class:armed={uiStore.currentTool === 'select'}
          onclick={() => {
            const on = uiStore.currentTool === 'select';
            uiStore.currentTool = on ? 'pan' : 'select';
            if (!on) uiStore.rightDrawerOpen = true;
          }}
          title={uiStore.currentTool === 'select' ? t('float.select') : t('float.pan')}
          data-testid="pmt-pointer"
        ><Icon name={uiStore.currentTool === 'select' ? 'select' : 'pan'} size={19} /></button>

        <!--
          Calcular cannot ask the panel whether it can solve, because on a
          phone the panel is not there to ask.
          ─────────────────────────────────────────────────────────────────
          `proPanelRef` is bound by the PRO panel, and on a phone that panel
          mounts only inside `{#if uiStore.isMobile && uiStore.rightDrawerOpen}`.
          With the sheet closed there is no instance, so the ref is null —
          `!(null?.canSolve() ?? false)` is `true` and the button renders
          disabled. Disabled, its own onclick cannot fire, so it cannot open
          the sheet that would create the panel that would enable it. On first
          load the sheet IS closed, so Calcular was dead until the reader
          happened to press Selection (the only other control that opens it),
          and went dead again on every close.

          So: ask the panel while it exists, and the model otherwise. Nothing
          can be mid-solve when no panel is mounted, which is the only part of
          `canSolve()` the model cannot answer.
        -->
        <button
          class="pmt-btn pmt-solve"
          onclick={async () => {
            uiStore.rightDrawerOpen = true;
            // The panel does not exist yet on the first press — it mounts as a
            // result of the line above. `tick()` waits for that, and then the
            // solve goes through ProPanel so it keeps the pre-solve quality
            // gate; dispatching `stabileo-solve` instead would skip it.
            await tick();
            proPanelRef?.solve();
          }}
          disabled={!(proPanelRef ? proPanelRef.canSolve() : proMobileCanSolve)}
          title={t('pro.solve')}
          data-testid="pmt-solve"
        ><Icon name="solve" size={19} /></button>

        <!--
          The floating results panel, which had lost its only door.
          ────────────────────────────────────────────────────────
          `MobileResultsPanel` says of itself that "PRO mobile has no ribbon,
          and its own toolbar carries the button that opens this". This bar
          replaced that toolbar and did not bring the button, so the panel was
          reachable exactly one way: it opened ITSELF after every solve, on top
          of the results sheet — the two-panels-arguing arrangement this branch
          removed from Basic — and once dismissed with its ✕ nothing could
          bring it back short of solving again.

          Both halves are fixed. The auto-open is gone from all five solve
          paths, because the sheet already answers a solve by showing Results
          (`ProPanel.solve()` sets `proActiveTab = 'results'`), so a second
          surface over it only ever covered the first. And the panel gets its
          door back rather than being deleted: the deformed animation and its
          speed live nowhere else in PRO, not even on the desktop, so dropping
          it would have removed a control instead of fixing a bug.
        -->
        <button
          class="pmt-btn"
          class:active={uiStore.mobileResultsPanelOpen}
          onclick={() => (uiStore.mobileResultsPanelOpen = !uiStore.mobileResultsPanelOpen)}
          disabled={!resultsStore.results && !resultsStore.results3D}
          title={t('mobile.results')}
          aria-pressed={uiStore.mobileResultsPanelOpen}
          data-testid="pmt-results"
        ><!-- `data`, which is what PRO's own Results command carries in
             `lib/pro/stages.ts` — one concept, one glyph. There is no
             `results` icon, and inventing one here would have given the same
             idea two faces on one screen. -->
          <Icon name="data" size={19} /></button>

        <!--
          The camera stack, as one split button.
          ──────────────────────────────────────
          The face is whichever view control you used last — Zoom-to-fit until
          you choose otherwise — and the caret opens the rest, each with its
          name, because ⊤ and ⊡ and ⊟ are not self-explanatory at 11 px. The
          nine buttons that used to run down the right edge of the model are
          gone from it; see `lib/pro/camera-actions.ts`.
        -->
        <div class="pmt-split">
          <button
            class="pmt-btn pmt-cam"
            onclick={() => camPicked.run()}
            class:armed={camPicked.active?.() ?? false}
            title={t(camPicked.labelKey)}
            data-testid="pmt-camera"
          >
            {#if camPicked.icon}
              <Icon name={camPicked.icon} size={19} />
            {:else}
              <span class="pmt-cam-glyph">{camPicked.glyph}</span>
            {/if}
          </button>
          <button
            class="pmt-cam-more"
            class:open={camMenu}
            onclick={() => camMenu = !camMenu}
            aria-expanded={camMenu}
            aria-label={t('viewport3d.zoomToFit')}
            data-testid="pmt-camera-more"
          ><span class="pmt-caret" aria-hidden="true"></span></button>
        </div>
      </div>

      {#if camMenu}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div class="pmt-backdrop" onclick={() => camMenu = false}></div>
        <div class="pmt-menu" data-testid="pmt-camera-menu">
          {#each camActions as ca (ca.id)}
            <button
              class="pmt-menu-item pmt-cam-item"
              class:active={ca.active?.() ?? false}
              data-testid="pmt-cam-{ca.id}"
              onclick={() => { camPickId = ca.id; ca.run(); camMenu = false; }}
            >
              <span class="pmt-cam-item-icon">
                {#if ca.icon}<Icon name={ca.icon} size={17} />{:else}{ca.glyph}{/if}
              </span>
              <span>{t(ca.labelKey)}</span>
            </button>
          {/each}
        </div>
      {/if}
      </div>
    {/if}

    <div class="app-body-inner" class:pro-body-row={uiStore.appMode === 'pro'} class:desk-docked={deskDocked && deskUi.open}
      style:--dd-canvas-h={deskDocked && deskUi.open ? `${deskLayout.canvasH}px` : undefined}>

    <!--
      Design, docked around the viewer.
      ─────────────────────────────────
      On a desktop the design desk is the body of the Design stage rather than a sheet over the
      window: its rail, canvas and piece sheet take the cells of this row's grid around
      `.main-area`, which stays where it is, so the viewer is never remounted and keeps the
      model's camera (`DesignDesk.svelte`). The PRO panel is hidden while it is open, not
      unmounted (the ribbon is bound to it). On a phone the desk is still the full-screen sheet
      mounted at the root below.
    -->
    {#if deskDocked}<DesignDesk docked />{/if}

    <div class="main-area" bind:this={mainAreaEl}>
      <main class="viewport-container">
        {#snippet viewport()}
          {#key paintedTheme}
          {#if !uiStore.is3DWorkspace}
            <Viewport />
          {:else}
            <Viewport3D />
          {/if}
          {/key}
        {/snippet}
        {#if __PUBLIC_FEATURES__.proPlatesUnified}
          <ModelNoticeBoard children={viewport} />
        {:else}
          <ContainmentBanner preserveModel disposition={uiStore.is3DWorkspace ? resultsStore.knownIssues3D : resultsStore.knownIssues} children={viewport} />
        {/if}
        {#if uiStore.appMode === 'pro' || uiStore.appMode === 'basico'}<PlacementHud />{/if}
        {#if uiStore.appMode === 'pro' && !uiStore.viewerMode}<ProDrawBar />{/if}
        {#if uiStore.appMode === 'basico' && !uiStore.isMobile && !uiStore.viewerMode}<ToolOptionsBar />{/if}
        {#if (uiStore.appMode === 'pro' || uiStore.appMode === 'basico') && !uiStore.viewerMode && !uiStore.embedMode && !eduStore.isHandout && !(deskDocked && deskUi.open)}
          <StartCard mode={uiStore.appMode === 'pro' ? 'pro' : 'basico'} />
        {/if}
        {#if uiStore.appMode === 'pro'}{#if !uiStore.viewerMode}<StoreyScopeBar />{/if}<ProLinkedLayer />{/if}
        <!-- Instruction for the armed-but-unanswered stress mode. Inside the
             viewport container because it points at the canvas it belongs to. -->
        <!--
          The restore offer, over the top of the model.
          ────────────────────────────────────────────
          Phone only, and inside the viewport so it lands under whatever shell
          that mode happens to have — Basic's ribbon and options bar are 87 px
          taller than PRO's single row, and an offset measured against the
          window would be wrong for one of them. Clear of the canvas's own
          controls on the right, the same 56 px the toasts leave.
        -->
        {#if showAutosaveBanner && uiStore.isMobile}
          <div class="autosave-over-model" data-testid="autosave-over-model">
            {@render autosavePrompt()}
          </div>
        {/if}
        <StressPickHint />
        <!-- The colour map's scale. One component for both viewports: the ramp
             is defined once, so the legend that explains it should be too. -->
        <ColourScaleLegend />
        {#if (uiStore.simplified2DMode || viewBase.current || cutStats) && !(viewNoticeClosable() && viewBannerHidden === viewBannerKey)}
          {@const st = cutStats}
          {@const dropped = st ? (st.droppedCrossing ?? 0) + (st.droppedElsewhere ?? 0) : 0}
          <div class="simplified-banner" class:view-only={!uiStore.simplified2DMode} role="status" data-testid="view-banner">
            {#if viewBase.current}<span class="view-badge" data-testid="view-badge">{viewName()}</span>{/if}
            <span class="vb-title">
              {#if st?.offset !== undefined && st.plane}
                {t('view.cut')} · {st.plane === 'xy' ? 'Z' : st.plane === 'xz' ? 'Y' : 'X'} = {st.offset} m
              {:else if st}
                {t('app.simplified2d.banner')}
              {:else}
                {tp('view.banner', { base: viewBaseName })}
              {/if}
            </span>
            {#if st}
              <!-- The load left behind stays in view while results are read: a frame short of load reads as safe. -->
              <span class="simplified-stats" title={[
                  st.mergedNodes > 0 ? `${st.mergedNodes} ${t('app.simplified2d.merged')}` : '',
                  st.removedElements > 0 ? `${st.removedElements} ${t('app.simplified2d.removed')}` : '',
                  st.duplicateElements > 0 ? `${st.duplicateElements} ${t('app.simplified2d.duplicates')}` : '',
                  dropped > 0 ? `${dropped} ${t('switch2d.leftBehind')}` : '',
                  (st.droppedLoads ?? 0) > 0 ? `${st.droppedLoads} ${t('switch2d.loadsLeftBehind')}` : '',
                ].filter(Boolean).join(' · ')}>
                {[
                  st.mergedNodes > 0 ? `${st.mergedNodes} ${t('app.simplified2d.merged')}` : '',
                  st.removedElements > 0 ? `${st.removedElements} ${t('app.simplified2d.removed')}` : '',
                  st.duplicateElements > 0 ? `${st.duplicateElements} ${t('app.simplified2d.duplicates')}` : '',
                  dropped > 0 ? `${dropped} ${t('switch2d.leftBehind')}` : '',
                ].filter(Boolean).join(' · ')}
              </span>
              {#if (st.droppedLoads ?? 0) > 0}
                <span class="dropped-loads" data-testid="s2d-dropped-loads" data-count={st.droppedLoads}>{st.droppedLoads} {t('switch2d.loadsLeftBehind')}</span>
              {/if}
            {/if}
            {#if viewBase.current}
              <span class="view-actions">
                <button class="view-btn" data-testid="view-back" onclick={() => switchWorkspace(viewBase.current?.mode === 'pro' ? 'pro' : 'space')}>
                  {tp('view.backTo', { base: viewBaseName })}
                </button>
                <button class="view-btn" data-testid="view-edit-in-tab" onclick={() => { moveViewToNewTab(); syncModeRoute(); }}>
                  {t('view.editInTab')}
                </button>
              </span>
            {/if}
            {#if viewNoticeClosable()}
              <button class="vb-close" title={t('view.hideNotice')} aria-label={t('view.hideNotice')} onclick={() => (viewBannerHidden = viewBannerKey)} data-testid="view-banner-close">×</button>
            {/if}
          </div>
        {/if}
        <!--
          Education gets the drawing tools while a teacher is authoring.
          ─────────────────────────────────────────────────────────────
          The authoring form's first and default option reads "draw the
          structure with the usual tools, then take it" — and Education
          mounts no ribbon, no toolbar and no floating tools, so there were
          no tools to draw with. The form even said so two lines below, and
          sent the teacher to Basic to build the model, save a file and come
          back to open it.

          Node, element, support, load and their options, and nothing about
          solving or results, which an exercise author has no use for.

          Education ONLY, now. This strip used to be Basic's phone toolbar as
          well, which made it half of the parallel mobile interface: the tools
          were here while every other command was on a ribbon the phone never
          mounted. Basic now mounts the ribbon at every width, and the armed
          tool's options belong to `ToolOptionsBar` under it — so keeping the
          strip on a phone would be two controls for one job, one of them
          floating over the model.
        -->
        {#if uiStore.appMode === 'educativo' && eduStore.authoring}
          <FloatingTools />
        {/if}
        <!--
          Advanced analyses float over the canvas only where there is nothing to
          dock them into. In Basic the right panel is that place — at BOTH
          widths, since the phone has it too now — and BasicPanel renders them
          there instead; otherwise Kinematic and Explore end up as two boxes
          covering the structure they describe, which on a 375 px screen means
          covering all of it.
        -->
        {#if uiStore.appMode !== 'basico'}
          <WhatIfPanel />
          <SectionStressPanel />
          <KinematicPanel />
        {/if}
        <MobileResultsPanel />
        <!--
          Basic only, but in BOTH its layouts. The shortcuts used to ride along
          inside the left Toolbar, which desktop no longer renders — so they
          worked on the phone and nowhere else.

          Not in PRO: `handleProKeydown` above already owns Ctrl+Z/Y there, and
          mounting both made one keystroke undo twice.
        -->
        {#if uiStore.appMode === 'basico'}
          <KeyboardShortcuts enabled={editorActive} />
        {/if}
      </main>
      {#if uiStore.appMode === 'pro' && bridgeUi.dock && (bridgeUi.beam !== null || (bridgeUi.results && bridgeData())) && !uiStore.viewerMode && !(deskDocked && deskUi.open)}<BridgeWorkbench />{/if}
      {#if !__PUBLIC_FEATURES__.proPlatesUnified}
        {#if !deskUi.open && !rebarWorkspace.open}
          <OutdatedNotice audit={[...modelAuditFeatures(modelStore.model), ...(verificationStore.concrete.length ? ['rc-design' as const] : [])]} />
        {/if}
      {/if}
    </div>

    <!--
      The one panel a ribbon command opens, at both widths.
      ────────────────────────────────────────────────────
      On a phone it lays itself out as a bottom sheet rather than a side panel —
      see the size variant in `BasicPanel.svelte`. That is the same decision the
      old right drawer already made and for the same measured reason: as a side
      drawer it took 319 px of 375, so opening the results hid the structure
      they describe. The two have to share the axis there is more of.
    -->
    {#if uiStore.appMode === 'basico' && basicPanel}
      <BasicPanel panel={basicPanel} bind:dataTab={basicDataTab} onClose={closeBasicPanel} />
    {/if}

    {#if !uiStore.isMobile}
      {#if uiStore.appMode === 'pro'}
        <!--
          Closed means hidden, not unmounted.
          ─────────────────────────────────────
          The ribbon is bound to this panel's instance (`bind:this`): Solve, Report,
          the example menu and the MODEL badge's error count all live on it. The ✕
          used to unmount the panel, which nulled that binding — the ribbon's
          commands silently no-opped and the badge read "✓ clean" on a model with
          errors. Hiding keeps the instance alive, so closing the panel changes
          what you see and nothing else. Both viewports resize themselves with a
          ResizeObserver, so the canvas follows without help.
        -->
        <aside
          class="sidebar right pro-sidebar"
          class:pro-sidebar-closed={!uiStore.proPanelVisible}
          style:width="{uiStore.proPanelWidth}px"
          style:overflow="visible"
        >
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="pro-resize-handle" onmousedown={(e) => startProResize(e)}></div>
          <!--
            The panel closes from its own top-right corner.
            ─────────────────────────────────────────────
            Closing it used to be a `▧` button in the command bar, three metres
            of screen away from the thing it closed and next to controls that do
            something else entirely. A ✕ in the panel's own corner is where every
            panel in the application is dismissed, including Basic's.

            Width still comes from dragging the left edge, which is the gesture
            already there and the one that lets you see the result as you drag.
          -->
          <button
            class="pro-panel-close"
            onclick={() => { uiStore.proPanelVisible = false; setTimeout(() => window.dispatchEvent(new Event('resize')), 50); }}
            title={t('ribbon.close')}
            aria-label={t('ribbon.close')}
            data-testid="pro-panel-close"
          >×</button>
          <ProPanel bind:this={proPanelRef} />
        </aside>
        {#if !uiStore.proPanelVisible && !uiStore.viewerMode}
          <!-- A closed panel has to be reopenable from where it closed. -->
          <!--
            A bare chevron on the canvas edge is not a clue. It says what it
            reopens, running up the tab, so a panel you closed is findable
            without hunting for a 16 px strip.
          -->
          <button
            class="pro-panel-reopen"
            onclick={() => { uiStore.proPanelVisible = true; setTimeout(() => window.dispatchEvent(new Event('resize')), 50); }}
            title={t('proRibbon.reopenPanel')}
            aria-label={t('proRibbon.reopenPanel')}
            data-testid="pro-panel-reopen"
          ><span class="ppr-text">{shellLayout.panelSide === 'left' ? '›' : '‹'} {t('proRibbon.reopenPanel')}</span></button>
        {/if}
      {:else if uiStore.appMode === 'educativo'}
        <aside class="sidebar right edu-sidebar">
          {#if examCode}{#key examCode}<ExamPanel code={examCode} />{/key}{:else}<EducativePanel />{/if}
        </aside>
      {/if}
      <!--
        A `basico && isMobile` branch used to sit here, holding a legacy right
        sidebar with its own edge toggle for model data and the DSM wizard. It
        was unreachable: this whole block is `!isMobile`, so the branch asked
        for a width its parent had already excluded. Removed rather than moved —
        BasicPanel serves both of those on the phone now, in the sheet.
      -->
    {/if}

    </div><!-- /pro-body-row (class only applied in PRO) -->

    <!--
      `AiDrawer` is not mounted here any more. Its content is rendered inside
      the panels — see `BasicPanel` and `ProPanel` — so it stops being a second
      layout participant. That is what fixed PRO.
    -->
  </div>

  {#if !uiStore.isMobile}
    <footer class="app-footer">
      <StatusBar />
    </footer>
  {/if}

  {#if !uiStore.embedMode && !publicActive}
    {#if !examLock.room}<WhatsNewNotice />{/if}
    {#if __PUBLIC_FEATURES__.accounts}
      {#if !examLock.room}<ResultsDisclaimer />{/if}
      <UsageNotice />
      <TermsUpdateDialog />
    {/if}
  {/if}
  {#if __PUBLIC_FEATURES__.accounts && accountsEnabled}<AccountGateDialog /><FeedbackDialog />{/if}
  {#if downgradeTo}
    <ProToBasicDialog target={downgradeTo} onView={viewInBasic} onCopy={copyToBasic} onStay={() => (downgradeTo = null)} />
  {/if}
  {#if modeLock.asking}
    <ModeLockDialog current={workspace} target={modeLock.asking}
      onUnlock={() => { const to = modeLock.asking!; modeLock.locked = false; switchWorkspace(to); }}
      onCancel={() => modeLock.cancel()} />
  {/if}
  {#if uiStore.appMode === 'basico' || uiStore.appMode === 'pro'}
    {#if examplesUi.view === 'examples'}<ExamplesDialog mode={uiStore.appMode === 'pro' ? 'pro' : 'basico'} onModeChange={syncModeRoute} />{/if}
    {#if examplesUi.view === 'tutorials'}<TutorialsDialog onStart={startTutorial} />{/if}
  {/if}
  {#if uiStore.appMode === 'pro' && projectSettings.page}<ProjectSettingsDialog />{/if}

  <!--
    Mobile drawers (overlay on top of canvas) — PRO and Education only.
    ──────────────────────────────────────────────────────────────────
    Basic had both of these, and together they WERE the parallel interface: the
    left one held the old Toolbar, the right one held PropertyPanel and a second
    copy of the model-data table. Both are gone from Basic. The ribbon is
    mounted at every width now and its commands open BasicPanel, which lays
    itself out as the bottom sheet on a phone — so the drawers would be a second
    route to the same content, disagreeing with the ribbon about what is open.

    The left Toolbar is not mounted anywhere in Basic any more, at either width.
    It was ALSO being mounted a second time in `.app-body` behind
    `leftSidebarOpen`, where `.sidebar { display: none }` hid it below 768 px —
    so a phone carried two live copies of a 2,400-line component it never
    showed, and every id inside it, `ex-group-2d` among them, existed twice.
  -->
  <!-- An exam keeps its panel mounted while the drawer is shut: unmounting it would end the session and lift the lock. -->
  {#if uiStore.isMobile && uiStore.appMode !== 'basico' && (uiStore.rightDrawerOpen || (uiStore.appMode === 'educativo' && examCode))}
    <!--
      No backdrop in PRO, and the sheet SHARES the screen there.
      ─────────────────────────────────────────────────────────
      The dimmed backdrop is right for a drawer you step into and out of. It is
      wrong for PRO's panel, which is where the work happens: with it, opening
      the panel to pick a command made the bar above it untappable, so changing
      stage meant closing the panel, changing, and opening it again. The bar and
      the panel are two halves of one control surface and both have to be live.

      Education keeps the backdrop — its panel IS a modal errand.
    -->
    {#if uiStore.appMode !== 'pro' && uiStore.rightDrawerOpen}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <div class="drawer-backdrop" onclick={() => uiStore.rightDrawerOpen = false}></div>
    {/if}
    <aside class="drawer drawer-right" class:drawer-shared={uiStore.appMode === 'pro'} class:drawer-shut={!uiStore.rightDrawerOpen}>
      {#if uiStore.appMode === 'pro'}
        <!--
          The same handle Basic's sheet has. PRO's did not, which was never a
          decision — the drag was written inside `BasicPanel` and PRO's panel is
          a different component. Both are a sheet sharing the screen with the
          model along the axis where the reader's needs pull opposite ways.
        -->
        <div class="drawer-sheet-top">
          <SheetGrab storageKey="stabileo-pro-sheet-vh" />
          <button
            class="drawer-sheet-close"
            onclick={() => uiStore.rightDrawerOpen = false}
            title={t('ribbon.close')}
            aria-label={t('ribbon.close')}
            data-testid="pro-sheet-close"
          >×</button>
        </div>
        <!--
          BOUND, like the desktop one.
          ───────────────────────────
          `proPanelRef` was only ever bound to the desktop instance, so on a
          phone it was null: the bar's Calcular read `canSolve()` off nothing,
          rendered permanently disabled, and would have done nothing if pressed.
          One binding, one instance at a time — the two are mutually exclusive —
          so the bar's Calcular and the ANALYSE grid's now call the same method
          on the same component.
        -->
        <ProPanel bind:this={proPanelRef} />
      {:else if uiStore.appMode === 'educativo'}
        {#if examCode}{#key examCode}<ExamPanel code={examCode} />{/key}{:else}<EducativePanel />{/if}
      {/if}
    </aside>
  {/if}

  <!--
    Mobile bottom bar — PRO and Education only, for the same reason.
    Basic's two buttons opened the two drawers above. With the ribbon carrying
    every command, a bar whose whole job was to reveal a different set of them
    is 60 px of screen bought back for the model.
  -->
  {#if uiStore.isMobile && uiStore.appMode !== 'basico'}
    <nav class="mobile-bottom-bar">
      <!--
        A drawn icon, like everything else in this shell.
        ────────────────────────────────────────────────
        It was ⚡ — a Unicode glyph that renders as a colour emoji on most
        phones, at whatever weight and optical size the platform font decides.
        Beside the ribbon's line icons it read as a sticker. `Icon` draws on the
        same 24-unit grid at the same stroke weight and takes `currentColor`, so
        it tints with the button instead of ignoring it. Same reasoning as the
        ribbon's own icons — see `ribbon/Icon.svelte`.
      -->
      <button
        class="mobile-bar-btn"
        class:active={uiStore.rightDrawerOpen}
        onclick={() => uiStore.rightDrawerOpen = !uiStore.rightDrawerOpen}
        title={uiStore.appMode === 'pro' ? 'PRO' : t('app.properties')}
        aria-label={uiStore.appMode === 'pro' ? 'PRO' : t('app.properties')}
        data-testid="mobile-panel-toggle"
      ><Icon name={uiStore.appMode === 'pro' ? 'data' : 'settings'} size={20} /></button>
    </nav>
  {/if}
</div>

<!-- Inline editors (positioned fixed, rendered outside layout) -->
<NodeEditor />
<ElementEditor />
{#if uiStore.analysisMode === 'pro'}<ProQuickEdit />{/if}
<DespieceInspector />
<MaterialEditor />
<SectionEditor />

<!--
  The 3-D reinforcement workspace.

  Mounted HERE, at the root, and not inside the PRO sidebar where its launcher lives. The
  sidebar is `aside.pro-sidebar` with a fixed pixel width, so anything nested in it is capped
  by that width no matter what it asks for — which is the entire reason the viewer was a few
  hundred pixels wide. An overlay at this level is bounded by the window instead.

  It renders nothing at all until opened, and its state lives in `rebarWorkspace`, so opening
  and closing costs the model nothing.
-->
<RebarWorkspace />
{#if !deskDocked}<DesignDesk />{/if}

{#snippet toastContainer(progress?: Snippet)}
  <div class="toast-container" class:toast-over-sheet={uiStore.isMobile && uiStore.appMode === 'basico' && basicPanel !== null}>
    {@render progress?.()}
    {#each uiStore.toasts as toast (toast.id)}
      <div class="toast toast-{toast.type}">
        <span>{toast.message}</span>
        {#if toast.actionId === 'split-at-nodes'}
          <!-- The one command that connects members to the nodes they pass (Edit › Cut). -->
          <button class="toast-action" data-testid="toast-split-at-nodes" onclick={() => { splitAtNodesFromToast(); uiStore.dismissToast(toast.id); }}>
            {t('app.splitAtNodesAction')}
          </button>
        {/if}
        {#if toast.actionId === 'enable-design'}
          <button class="toast-action" data-testid="toast-enable-design" onclick={() => { uiStore.designInPro = true; uiStore.dismissToast(toast.id); announceDesignOn(); }}>
            {t('design.enable')}
          </button>
        {/if}
        {#if toast.actionId === 'enable-design-link'}
          <button class="toast-action" data-testid="toast-enable-design-link" onclick={() => { enableDesignForLink(); uiStore.dismissToast(toast.id); }}>
            {t('design.enableForVisit')}
          </button>
        {/if}
        {#if toast.actionId === 'kinematic'}
          <button class="toast-action" onclick={() => { uiStore.showKinematicPanel = true; uiStore.dismissToast(toast.id); }}>
            {t('app.viewKinematic')}
          </button>
        {/if}
        {#if toast.actionId === 'view-to-tab'}
          <button class="toast-action" data-testid="toast-view-to-tab" onclick={() => { uiStore.dismissToast(toast.id); moveViewToNewTab(); syncModeRoute(); }}>
            {t('view.editInTab')}
          </button>
        {/if}
        <button class="toast-dismiss" onclick={() => uiStore.dismissToast(toast.id)} title={t('toast.dismiss')}>&times;</button>
      </div>
    {/each}
    <JointPromptCard />
  </div>
{/snippet}
{#if __PUBLIC_FEATURES__.proPlatesUnified || __PUBLIC_FEATURES__.proRcSheets}
  <ProgressToasts hasToasts={uiStore.toasts.length > 0 || jointPromptOpen} container={toastContainer} />
{:else}
  {#if uiStore.toasts.length > 0 || jointPromptOpen}{@render toastContainer()}{/if}
{/if}

{#if uiStore.liveCalcError}
  <div class="live-calc-error">
    <span class="live-calc-error-msg">{uiStore.liveCalcError}</span>
    <span class="live-calc-error-actions">
      <button onclick={() => { uiStore.liveCalc = false; uiStore.liveCalcError = null; uiStore.toast(t('app.liveCalcDisabledMsg'), 'info'); }}>{t('app.disableLiveCalc')}</button>
      <span class="live-calc-error-sep">·</span>
      <button onclick={() => { historyStore.undo(); }}>{t('app.undoLastAction')}</button>
    </span>
  </div>
{/if}

<ContextMenu />

<HelpOverlay />

<!--
  Modal over the whole app, so it sits with the other dialogs rather than
  inside the viewport: what it decides replaces the model, which is not a
  viewport-scoped act.
-->
<SwitchTo2DDialog bind:open={uiStore.switchTo2DPrompt} />
{#if __PUBLIC_FEATURES__.globalAxes}<AxesPicker />{/if}

<!--
  The re-check notice for a project last solved with an older version, and the banner that keeps
  its results marked stale until they are re-run (`lib/store/recheck.svelte.ts`).
-->
{#if __PUBLIC_FEATURES__.proPlatesUnified}
  <RecheckNotice hostedOnBoard />
{:else}
  <RecheckNotice />
{/if}
<JointPrompt />
<WorkspaceSaveNotice />
<ReproduceDialog />
{#if __PUBLIC_FEATURES__.tools && mohrPanel.open}
  {#await import('./components/mohr/MohrDialog.svelte') then { default: MohrDialog }}<MohrDialog />{/await}
{/if}

<DxfImportDialog
  open={showDxfImport}
  file={dxfImportFile}
  onclose={() => { showDxfImport = false; dxfImportFile = null; }}
/>
<input
  bind:this={dxfFileInput}
  type="file"
  accept=".dxf"
  style="display:none"
  onchange={(e) => {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) {
      if (dxfGoesToCadWizard()) { cadWizardFile = f; showCadWizard = true; }
      else { dxfImportFile = f; showDxfImport = true; }
    }
    (e.currentTarget as HTMLInputElement).value = '';
  }}
/>
<CadImportWizard
  open={showCadWizard}
  file={cadWizardFile}
  onclose={() => { showCadWizard = false; cadWizardFile = null; }}
/>
<IfcImportDialog
  open={showIfcImport}
  file={ifcImportFile}
  onclose={() => { showIfcImport = false; ifcImportFile = null; }}
/>
<input
  bind:this={ifcFileInput}
  type="file"
  accept=".ifc"
  style="display:none"
  onchange={(e) => {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) { ifcImportFile = f; showIfcImport = true; }
    (e.currentTarget as HTMLInputElement).value = '';
  }}
/>

{#if showImportDialog}
  <div class="help-overlay" role="dialog" aria-label={t('app.importCoordinates')}>
    <div class="help-backdrop" onclick={() => showImportDialog = false}></div>
    <div class="help-content" style="max-width: 500px">
      <div class="help-header">
        <h2>{t('app.importCoordinates')}</h2>
        <button class="help-close" onclick={() => showImportDialog = false}>✕</button>
      </div>
      <p style="font-size: 0.85rem; color: #aaa; margin: 0.5rem 0">
        {t('app.importCoordDesc').replace('X,Y', pasteAxes.join(','))}
      </p>
      <textarea
        class="import-textarea"
        placeholder="0, 0&#10;5, 0&#10;10, 0&#10;5, 3"
        bind:value={importText}
        rows="10"
      ></textarea>
      <div style="display: flex; gap: 0.5rem; margin-top: 0.5rem">
        <button class="btn btn-primary" onclick={() => accountGate.guard('import', handleImportCoordinates)}>{t('app.import')}</button>
        <button class="btn btn-secondary" onclick={() => showImportDialog = false}>{t('app.cancel')}</button>
      </div>
    </div>
  </div>
{/if}

{#if !uiStore.embedMode}
{/if}

<!--
  The floating △ is gone. Stabileo AI opens from the header corner instead — see
  `ai-open` beside the settings button — for the reason the corner exists: it is
  where the controls that act on the APPLICATION live, as opposed to the ones
  that act on a step of the work.

  The button also had to be hidden whenever the assistant was open, because it
  was a "open" with no "close"; a control in the corner is a toggle and does not
  need that.
-->

<TourOverlay />
</div>

<style>
  .saved-plane-choice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 1rem;
  }

  .import-textarea {
    width: 100%;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text);
    font-family: var(--st-mono);
    font-size: 0.85rem;
    padding: 0.5rem;
    resize: vertical;
  }

  .app-container {
    display: flex;
    flex-direction: column;
    height: 100vh;
    height: 100dvh;
    background: var(--st-bg);
    color: var(--st-text);
    /*
      The application declared no font and inherited the system stack from
      index.html, so it rendered in San Francisco on a Mac and Segoe on
      Windows while the landing rendered in IBM Plex on both. One declaration
      here reaches every descendant that does not override it.
    */
    font-family: var(--st-sans);
  }

  .hidden-behind-landing {
    pointer-events: none;
    filter: blur(4px);
    opacity: 0.3;
  }

  .app-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.5rem 1rem;
    background: var(--st-surface);
    border-bottom: 1px solid var(--st-hair);
    position: relative;
    z-index: 400;
  }

  .logo {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-shrink: 0;
  }

  .logo-home {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    color: inherit;
  }
  .logo-home:hover .logo-text { color: var(--st-text); }
  .logo-home:hover .logo-icon { color: var(--st-accent-hover); }
  .logo-home { border-radius: var(--st-radius-lg); padding: 2px 8px 2px 4px; margin-left: -4px; transition: background 0.15s; }
  .logo-home:hover, .logo-home:focus-visible { background: color-mix(in srgb, var(--st-text) 7%, transparent); }
  .logo-mark { position: relative; display: inline-grid; place-items: center; width: 1.6rem; height: 1.6rem; }
  .logo-mark > * { grid-area: 1 / 1; transition: opacity 0.18s ease, transform 0.18s ease; }
  .logo-house { display: grid; place-items: center; color: var(--st-accent); opacity: 0; transform: translateY(3px) scale(0.85); }
  .logo-home:hover .logo-icon, .logo-home:focus-visible .logo-icon { opacity: 0; transform: translateY(-3px) scale(0.85); }
  .logo-home:hover .logo-house, .logo-home:focus-visible .logo-house { opacity: 1; transform: none; }
  @media (prefers-reduced-motion: reduce) { .logo-mark > * { transition: none; } }

  .logo-icon {
    font-size: 1.5rem;
    color: var(--st-accent);
  }

  .logo-text {
    font-size: 1.25rem;
    font-weight: 600;
    letter-spacing: 0.05em;
  }

  .separator {
    color: var(--st-text-3);
    font-size: 1.25rem;
    margin: 0 0.25rem;
  }

  /* The exercise, where the mode switcher would be: in a handout the title
     is the one piece of identity the window has. */
  .handout-title {
    font-family: var(--st-display);
    font-size: 0.9rem;
    color: var(--st-text);
    padding: 0 0.5rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 46vw;
  }

  .mode-toggle {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 0;
    border-radius: 4px;
    overflow: hidden;
    border: 1px solid var(--st-hair);
    margin-left: 0.25rem;
    min-width: 180px;
    position: relative;
    z-index: 401;
  }

  .mode-toggle button {
    background: transparent;
    border: none;
    color: var(--st-text-3);
    font-size: 0.68rem;
    font-weight: 600;
    padding: 0.2rem 0.35rem;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
    letter-spacing: 0.03em;
    text-align: center;
    white-space: nowrap;
  }

  .mode-toggle button:hover {
    background: var(--st-surface-2);
    color: var(--st-text);
  }

  .mode-toggle button.pro-mode-btn {
    background: var(--st-surface-2);
    color: var(--st-warn);
    border-left: 1px solid var(--st-hair);
  }

  .pro-panel-close {
    position: absolute;
    top: 4px;
    right: 6px;
    z-index: 3;
    background: none;
    border: none;
    color: var(--st-text-2);
    font-size: 1.2rem;
    line-height: 1;
    padding: 0.1rem 0.35rem;
    cursor: pointer;
    border-radius: var(--st-radius);
  }

  .pro-panel-close:hover { background: var(--st-surface-3); color: var(--st-text); }

  .pro-panel-reopen {
    align-self: stretch;
    width: 26px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--st-surface-2);
    border: none;
    border-left: 1px solid var(--st-hair);
    color: var(--st-text-3);
    cursor: pointer;
    font-size: 0.85rem;
  }

  .ppr-text {
    writing-mode: vertical-rl;
    font-family: var(--st-mono);
    font-size: 0.62rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .pro-panel-reopen:hover { background: var(--st-surface-3); color: var(--st-text); }

  .pro-sidebar {
    overflow: visible;
    position: relative;
    z-index: 40;
    flex-shrink: 0;
  }

  /*
     Hidden, not unmounted — see the aside's comment in the markup above.

     Three classes, and that is the whole fix: `.sidebar.right` sets
     `display: flex` at specificity (0,2,0), so a lone `.pro-sidebar-closed`
     at (0,1,0) LOST the cascade and the panel never hid. Pressing ✕ set the
     state, the reopen tab appeared beside a panel that was still there, and
     the report was "close does nothing" — which it did not: it did half of
     one thing and the other half was outranked.
  */
  .sidebar.right.pro-sidebar-closed {
    display: none;
  }

  /* ─── PRO command bar with dropdowns ─── */
  .pro-bar {
    position: relative;
    display: flex;
    align-items: center;
    gap: 3px;
    background: var(--st-surface-2);
    border-bottom: 1px solid var(--st-hair-strong);
    padding: 5px 10px;
    flex-shrink: 0;
    width: 100%;
  }
  .pb-tool {
    display: flex; align-items: center; justify-content: center; gap: 2px;
    height: 30px; min-width: 30px; padding: 0 6px;
    font-size: 0.88rem;
    color: var(--st-text-2);
    background: transparent;
    border: 1px solid transparent;
    border-radius: 5px;
    cursor: pointer;
    transition: all 0.12s;
  }
  .pb-tool:hover { color: var(--st-text); background: color-mix(in srgb, var(--st-blue) 40%, transparent); }
  .pb-tool.active { color: var(--st-text-on-accent); background: var(--st-accent-fill); border-color: var(--st-danger); }
  .pb-group {
    display: flex; align-items: center; gap: 3px;
    height: 30px; padding: 0 10px;
    font-size: 0.7rem; font-weight: 600;
    color: var(--st-text-2);
    background: transparent;
    border: 1px solid var(--st-hair);
    border-radius: 5px;
    cursor: pointer;
    transition: all 0.12s;
    white-space: nowrap;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  .pb-group:hover { color: var(--st-text); background: var(--st-surface-3); border-color: var(--st-hair-strong); }
  .pb-group.group-active { color: var(--st-accent); border-color: var(--st-accent); background: var(--st-selected-bg); }
  .pb-caret { font-size: 0.55rem; opacity: 0.6; }
  .pb-undo {
    display: flex; align-items: center; justify-content: center;
    width: 28px; height: 30px;
    font-size: 0.9rem;
    color: var(--st-text-2);
    background: transparent;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.12s;
  }
  .pb-undo:hover:not(:disabled) { color: var(--st-text); background: color-mix(in srgb, var(--st-blue) 40%, transparent); }
  .pb-undo:disabled { opacity: 0.25; cursor: not-allowed; }
  .pb-divider { width: 1px; height: 20px; background: var(--st-surface-3); margin: 0 4px; flex-shrink: 0; }
  .pb-spacer { flex: 1; }
  /* Dropdown */
  .pb-dd-wrap { position: relative; }
  .pb-dropdown {
    position: absolute;
    top: calc(100% + 2px);
    left: 0;
    z-index: 300;
    min-width: 150px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 6px;
    padding: 3px 0;
    box-shadow: 0 8px 28px rgba(0,0,0,0.55);
  }
  .pb-dd-item {
    display: block; width: 100%;
    padding: 7px 14px;
    font-size: 0.72rem; font-weight: 500;
    color: var(--st-text-2);
    background: transparent;
    border: none;
    text-align: left;
    cursor: pointer;
    transition: all 0.1s;
  }
  .pb-dd-item:hover { color: var(--st-text); background: color-mix(in srgb, var(--st-blue) 40%, transparent); }
  .pb-dd-item.active { color: var(--st-text-on-accent); background: var(--st-accent-fill); }
  .pb-dd-item:first-child { border-radius: 4px 4px 0 0; }
  .pb-dd-item:last-child { border-radius: 0 0 4px 4px; }
  .pn-toggle {
    padding: 4px 8px;
    font-size: 0.9rem;
    line-height: 1;
    color: var(--st-text-2);
    background: transparent;
    border: 1px solid var(--st-hair);
    border-radius: 4px;
    cursor: pointer;
    flex-shrink: 0;
    margin-left: 6px;
  }
  .pn-toggle:hover { color: var(--st-text); border-color: var(--st-interactive); }
  .pn-settings-gear { font-size: 1rem; }
  .simplified-banner {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 62px;
    z-index: 90;
    width: max-content;
    max-width: calc(100% - 24px);
    margin: 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 10px;
    row-gap: 4px;
    padding: 4px 4px 4px 12px;
    background: color-mix(in srgb, var(--st-surface) 94%, transparent);
    border: 1px solid var(--st-hair-strong);
    border-radius: 10px;
    box-shadow: inset 3px 0 0 var(--st-warn), 0 8px 24px -10px rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(4px);
    font-size: 0.72rem;
    color: var(--st-text-2);
  }
  .simplified-banner.view-only { box-shadow: inset 3px 0 0 var(--st-accent), 0 8px 24px -10px rgba(0, 0, 0, 0.6); }
  .vb-title { color: var(--st-text); font-weight: 600; white-space: nowrap; }
  .simplified-stats { flex: 1 1 120px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--st-text-3); }
  .dropped-loads { flex: none; white-space: nowrap; font-weight: 600; color: var(--st-warn); }
  .view-badge {
    padding: 1px 6px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 3px;
    font-family: var(--st-mono);
    font-size: 0.64rem;
    letter-spacing: 0.04em;
    white-space: nowrap;
    color: var(--st-accent);
  }
  .view-actions { display: flex; gap: 4px; }
  .view-btn {
    padding: 2px 8px;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    color: var(--st-text);
    font: inherit;
    white-space: nowrap;
    cursor: pointer;
  }
  .view-btn:hover { background: var(--st-surface-3); }
  .vb-close {
    flex: none;
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: var(--st-radius);
    background: none;
    color: var(--st-text-3);
    font-size: 0.95rem;
    line-height: 1;
    cursor: pointer;
  }
  .vb-close:hover { background: var(--st-surface-3); color: var(--st-text); }
  @media (min-width: 641px) {
    .viewport-container :global(.containment-notice.published) {
      top: auto;
      bottom: 104px;
      left: 0;
      right: 0;
      width: max-content;
      max-width: min(760px, calc(100% - 24px));
      margin: 0 auto;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 4px 4px 12px;
      border: 1px solid var(--st-hair-strong);
      border-radius: 10px;
      background: color-mix(in srgb, var(--st-surface) 94%, transparent);
      box-shadow: inset 3px 0 0 var(--st-warn), 0 8px 24px -10px rgba(0, 0, 0, 0.6);
      color: var(--st-text-2);
      font-size: 0.72rem;
      pointer-events: auto;
    }
    .viewport-container :global(.containment-notice.published.refused) { box-shadow: inset 3px 0 0 var(--st-danger, #e5484d), 0 8px 24px -10px rgba(0, 0, 0, 0.6); color: var(--st-text); }
    .viewport-container :global(.containment-notice.published p) { flex: 1; min-width: 0; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .viewport-container :global(.containment-notice.published p + p) { display: none; }
    .viewport-container :global(.containment-notice.published .cn-toggle) {
      display: block;
      order: 1;
      flex: none;
      padding: 2px 8px;
      border: 1px solid var(--st-hair-strong);
      border-radius: var(--st-radius);
      background: var(--st-surface-2);
      color: var(--st-text);
      font: inherit;
      cursor: pointer;
    }
    .viewport-container :global(.containment-notice.published.open) { display: block; max-height: 40vh; overflow-y: auto; padding: 8px 12px; }
    .viewport-container :global(.containment-notice.published.open p) { white-space: normal; margin: 4px 0; }
    .viewport-container :global(.containment-notice.published.open p + p) { display: block; }
    .viewport-container :global(.containment-notice.published.open .cn-toggle) { float: right; margin: 0 0 4px 8px; }
  }
  /* The positioned ancestor the panel measures `top: 100%` from. Without it the panel lands
     one whole app-body below the window — see the note beside the button. */

  .pn-actions {
    display: flex;
    gap: 4px;
    margin-left: auto;
    align-items: center;
    flex-shrink: 0;
  }
  .pn-action {
    padding: 3px 10px;
    font-size: 0.7rem;
    font-weight: 600;
    border: 1px solid transparent;
    border-radius: 3px;
    cursor: pointer;
    white-space: nowrap;
  }
  .pn-action:disabled { opacity: 0.35; cursor: not-allowed; }
  /*
     Four commands, four fills, four meanings — none of them stated.
     ───────────────────────────────────────────────────────────────
     Examples was amber, DXF plan turquoise-outlined, Solve and Report solid
     red. Amber is this palette's warning, turquoise its computed value, and
     solid accent is what the shell reserves for the ONE thing you are acting
     on — so a row of four permanent buttons claimed to be a warning, a
     read-out and two active states at once, all before the user had done
     anything.

     They are commands, so they take the shell's command: hairline, no fill
     until hover. Solve keeps the accent, because among these four it is the
     one that acts on the model and the one the whole bar builds toward — and
     it is the only one, so the accent means something again.
  */
  .pn-example,
  .pn-cad,
  .pn-report {
    color: var(--st-text-2);
    background: none;
    border-color: var(--st-hair);
  }

  .pn-example:hover:not(:disabled),
  .pn-cad:hover:not(:disabled),
  .pn-report:hover:not(:disabled) {
    background: var(--st-surface-3);
    color: var(--st-text);
    border-color: var(--st-hair-strong);
  }

  .pn-solve {
    color: var(--st-accent);
    background: none;
    border-color: var(--st-accent);
  }

  .pn-solve:hover:not(:disabled) {
    background: var(--st-selected-bg);
    color: var(--st-accent-hover);
    border-color: var(--st-accent-hover);
  }

  .pro-resize-handle {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 6px;
    cursor: col-resize;
    background: transparent;
    z-index: 100;
    touch-action: none;
  }
  .pro-resize-handle:hover, .pro-resize-handle:active {
    background: color-mix(in srgb, var(--st-value) 50%, transparent);
  }

  .edu-sidebar {
    width: 420px;
    min-width: 420px;
    max-width: 420px;
  }

  .project-name {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 4px;
    color: var(--st-text-2);
    font-size: 1rem;
    padding: 0.2rem 0.4rem;
    width: 200px;
    transition: all 0.2s;
  }

  .project-name:hover {
    border-color: var(--st-hair);
  }

  .project-name:focus {
    outline: none;
    border-color: var(--st-accent);
    color: var(--st-text);
    background: var(--st-surface-2);
  }

  /* An older-than-newest save is not the normal case and must not look like it.
     Tinted in place rather than as a full-width band: the standalone banner this
     replaced pushed the whole application down by its own height on load, which is
     why it was removed upstream. */
  .autosave-older {
    background: var(--st-warn-bg);
    border: 1px solid color-mix(in srgb, var(--st-warn) 45%, transparent);
    border-radius: 4px;
    padding: 0.15rem 0.5rem;
  }

  .autosave-stamp {
    color: var(--st-text-2);
    font-variant-numeric: tabular-nums;
  }

  .autosave-warning {
    color: var(--st-warn);
    max-width: 46rem;
  }

  .banner-btn {
    padding: 0.3rem 0.8rem;
    border: none;
    border-radius: 4px;
    font-size: 0.8rem;
    cursor: pointer;
    transition: all 0.2s;
  }

  .banner-btn.restore {
    background: var(--st-accent-fill);
    color: var(--st-text-on-accent);
  }

  .banner-btn.restore:hover {
    background: var(--st-accent-fill-hover);
  }

  .banner-btn.discard {
    background: var(--st-surface-3);
    color: var(--st-text-2);
  }

  .banner-btn.discard:hover {
    background: var(--st-hair-strong);
    color: var(--st-text);
  }

  /*
     One row, one centre line.
     ─────────────────────────
     This was `align-items: normal`, which in a flex row means stretch — so
     the help button and the language select, having no height of their own,
     grew to the row's 32 px, while the two controls that DO declare a height
     stayed 26 px and were left sitting against the top edge. Four controls
     side by side on three different centre lines.

     `center` is the rule; the two heights below are what keeps centring from
     also making those two look smaller than the pair beside them.
  */
  .header-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-shrink: 0;
  }

  .btn {
    padding: 0.5rem 1rem;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.875rem;
    font-weight: 500;
    transition: all 0.2s;
  }

  .btn-primary {
    background: var(--st-accent-fill);
    color: var(--st-text-on-accent);
  }

  .btn-primary:hover {
    background: var(--st-accent-fill-hover);
  }

  .btn-secondary {
    background: var(--st-surface-2);
    color: var(--st-text);
  }

  .btn-secondary:hover {
    background: var(--st-surface-3);
  }

  /*
     Stabileo AI's entry point, beside Settings.
     ──────────────────────────────────────────
     A dot in `--st-warn` on the corner of the glyph, because the state has to
     be legible BEFORE the panel opens — a reader who has to open something to
     learn it does not work has already spent the trip.
  */
  /*
     Built from `.btn-settings`, its neighbour: same transparent ground, same
     hairline, same `--st-accent` when lit. The corner reads as one row of
     controls that way, and the assistant does not arrive looking like a
     promotion for itself.

     Only two things separate it. The triangle is always `--st-accent` — it is
     the brand mark, not a state — and the radius is a pill rather than a
     circle, because this control carries a word.
  */
  .btn-ai {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    /* 32 px, which is what the help button and the language select come out
       at when they stretch — see `.header-actions`. */
    height: 32px;
    padding: 0 0.55rem;
    background: transparent;
    border: 1px solid var(--st-hair-strong);
    border-radius: 999px;
    color: var(--st-text-2);
    cursor: pointer;
    transition: color 0.15s, border-color 0.15s, background 0.15s;
  }
  .btn-ai:hover { background: var(--st-surface-3); color: var(--st-text); }
  .btn-ai.on { border-color: var(--st-accent); color: var(--st-text); }

  .ai-glyph { font-size: 0.95rem; line-height: 1; color: var(--st-accent); }
  .ai-word { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.07em; }

  /*
     The floating △ is gone; Stabileo AI opens from the header corner. Its
     styles went with it — a fixed 48 px circle that had to dodge the right
     panel's width and hide itself whenever the assistant was open.
  */


  .btn-help {
    background: transparent;
    border: 1px solid var(--st-hair-strong);
    color: var(--st-text-3);
    width: 32px;
    height: 32px;
    padding: 0;
    font-size: 1rem;
    font-weight: 600;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .btn-help:hover {
    border-color: var(--st-interactive);
    color: var(--st-value);
  }

  /*
     `.btn` sets no background, so a button that does not set one of its own
     falls back to the browser's native ButtonFace — a light grey slab in a dark
     shell. Every other button here declares its own; this one had only a colour.
  */
  .btn-settings {
    display: flex;
    align-items: center;
    justify-content: center;
    /* Square, and the same 32 px as everything else in this row. */
    width: 32px;
    height: 32px;
    padding: 0;
    background: transparent;
    border: 1px solid var(--st-hair-strong);
    border-radius: 50%;
    color: var(--st-text-3);
  }

  .btn-settings:hover { color: var(--st-text); border-color: var(--st-hair-strong); }
  .btn-settings.on { color: var(--st-accent); border-color: var(--st-accent); }

  /*
     The control draws itself; what the header owns is the SIZE. 32 px is the
     height of everything else in this row — help, settings — and a control
     that is two pixels short of its neighbours is the kind of thing a reader
     sees without being able to name.
  */
  .hdr-lang { display: flex; gap: 0.3rem; }
  .hdr-lang :global(.ls-btn) {
    height: 32px;
    background: transparent;
    font-size: 0.75rem;
  }

  .btn-toggle {
    background: transparent;
    border: 1px solid var(--st-hair-strong);
    color: var(--st-text-3);
    height: 32px;
    padding: 0 0.5rem;
    font-size: 0.75rem;
    font-weight: 700;
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-toggle:hover {
    border-color: var(--st-interactive);
    color: var(--st-value);
  }

  .btn-toggle.active {
    background: var(--st-surface-3);
    border-color: var(--st-interactive);
    color: var(--st-value);
  }

  .app-body {
    display: flex;
    flex: 1;
    overflow: hidden;
    position: relative;
  }
  .app-body.app-body-pro {
    flex-direction: column;
  }
  @media (min-width: 768px) and (max-width: 1100px) {
    .logo-text { display: none; }
    .header-actions { gap: 0.35rem; }
    .header-actions .btn-help { display: none; }
    .app-header :global(.tab-bar) { min-width: 104px; }
    .hdr-lang :global([data-testid='variant-select']) { display: none; }
  }
  .ribbon-shell {
    display: flex;
    align-items: stretch;
    flex: none;
    min-width: 0;
  }
  .ribbon-shell > :global(.ribbon), .ribbon-shell > :global(.pro-ribbon) { flex: 1; min-width: 0; }
  .panels-left :global(.basic-panel),
  .panels-left .sidebar.right,
  .panels-left .pro-panel-reopen { order: -1; }
  .panels-left .sidebar.right { border-left: none; border-right: 1px solid var(--st-hair); }
  .panels-left .pro-panel-reopen { border-left: none; border-right: 1px solid var(--st-hair); }
  .panels-left .pro-resize-handle { left: auto; right: 0; }
  .panels-left .pro-panel-close { right: 10px; }
  .app-body-inner {
    display: contents;
  }
  .app-body-inner.pro-body-row {
    display: flex;
    flex: 1;
    overflow: hidden;
  }
  /*
   * Design docked: the row becomes a grid of design's parts around the viewer. Head across the
   * top; the rail on the left and the piece sheet on the right, both full height; the viewer in
   * the centre with the canvas under it (the canvas sets its own height, dragged from its edge).
   */
  .app-body-inner.pro-body-row.desk-docked {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    /* The viewer keeps at least a strip on a short window; the canvas takes its height up to what it was dragged to. */
    grid-template-rows: auto minmax(80px, 1fr) minmax(0, min(var(--dd-canvas-h, 40vh), 60vh));
    grid-template-areas: 'head head head' 'rail view sheet' 'rail canvas sheet';
    min-height: 0;
  }
  .desk-docked > .main-area { grid-area: view; min-width: 0; min-height: 0; }
  /*
   * A short window (≤ 600 px): the canvas takes at most half of what is left, so the viewer keeps
   * room for the model and its legend whatever height the canvas was dragged to on a taller one.
   */
  @media (max-height: 600px) {
    .app-body-inner.pro-body-row.desk-docked {
      grid-template-rows: auto minmax(140px, 1fr) minmax(0, min(var(--dd-canvas-h, 40vh), 45vh));
    }
  }
  .desk-docked > :global(.pro-sidebar), .desk-docked > :global(.pro-panel-reopen) { display: none !important; }

  .sidebar {
    width: 250px;
    background: var(--st-surface);
    border-right: 1px solid var(--st-hair);
    overflow-y: auto;
  }

  .sidebar.right {
    width: 340px;
    border-right: none;
    border-left: 1px solid var(--st-hair);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transition: width 0.25s ease;
  }

  .sidebar.right.wizard-open {
    width: min(700px, 50vw);
  }

  .data-table-sidebar {
    flex: 1;
    overflow: hidden;
    min-height: 0;
  }

  .sidebar-toggle-btn {
    position: absolute;
    z-index: 20;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    color: var(--st-text-3);
    cursor: pointer;
    font-size: 0.75rem;
    padding: 0.6rem 0.2rem;
    transition: all 0.2s;
  }
  .sidebar-toggle-btn:hover {
    background: var(--st-bg);
    color: var(--st-value);
    border-color: var(--st-interactive);
  }
  .left-toggle {
    top: 50%;
    left: 250px;
    transform: translateY(-50%);
    border-radius: 0 4px 4px 0;
    border-left: none;
  }
  .left-toggle.sidebar-closed {
    left: 0;
  }

  .right-toggle {
    top: 50%;
    right: 340px;
    transform: translateY(-50%);
    border-radius: 4px 0 0 4px;
    border-right: none;
  }
  .right-toggle.sidebar-closed {
    right: 0;
  }

  .datatable-toggle {
    width: 100%;
    padding: 0.35rem 0.5rem;
    background: var(--st-bg);
    border: none;
    border-bottom: 1px solid var(--st-hair);
    color: var(--st-text-2);
    cursor: pointer;
    font-size: 0.7rem;
    font-weight: 600;
    text-align: left;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    transition: all 0.2s;
    flex-shrink: 0;
  }
  .datatable-toggle:hover {
    background: var(--st-bg);
    color: var(--st-text);
  }

  .main-area {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .viewport-container {
    flex: 1;
    position: relative;
    overflow: hidden;
  }

  .app-footer {
    background: var(--st-surface);
    border-top: 1px solid var(--st-hair);
  }

  /* Toast notifications */
  /*
     The phone's restore offer, over the model rather than in the header.
     ───────────────────────────────────────────────────────────────────
     `absolute` inside `.viewport-container`, so it sits under whichever shell
     the mode has without anything measuring it. Wraps, because "Se encontró un
     proyecto guardado — <nombre> (fecha)" plus two buttons is more than one
     375 px line, and a prompt that clips is the bug this is fixing.
  */
  .autosave-over-model {
    position: absolute;
    top: 8px;
    left: 8px;
    /* Clear of the canvas's own controls, the same lane the toasts leave. */
    right: 56px;
    z-index: 40;
  }

  .autosave-over-model :global(.autosave-inline) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    width: 100%;
    max-width: none;
    padding: 8px 10px;
    border-radius: var(--st-radius);
    background: var(--st-surface);
    border: 1px solid var(--st-accent);
    box-shadow: 0 8px 22px -6px rgba(0, 0, 0, 0.6);
  }

  /* The name and date take the first line; the two answers take the second. */
  .autosave-over-model :global(.autosave-text) { flex: 1 1 100%; min-width: 0; }
  .autosave-over-model :global(.autosave-warning) { flex: 1 1 100%; }

  .autosave-over-model :global(.banner-btn) {
    flex: 1 1 0;
    min-height: 44px;
    min-width: 0;
  }

  .toast-container {
    position: fixed;
    /*
       Below the ribbon and its options bar, not over them. At 60px the toast
       landed across the last commands in the Results group — so the message
       telling you the analysis succeeded covered the diagrams you would press
       next. Anchored to the bottom-right instead: out of the command surface,
       and out of the way of the model's left-anchored drawing.
    */
    bottom: var(--st-toast-bottom, 46px);
    /* Clear of the right panel when one is open — BasicPanel publishes its width. */
    right: var(--st-toast-right, calc(24px + var(--st-right-panel-w, 0px)));
    z-index: 1100;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    /*
       The BOX must not take the tap; only the toasts inside it may.
       ────────────────────────────────────────────────────────────
       This container is `position: fixed` at z-index 1100 and, on a phone, was
       pinned top AND bottom — so while any toast was on screen an invisible
       div covered the entire viewport and swallowed every touch that was not
       on the toast itself. A solve raises a toast, and for the seconds it
       lived the canvas underneath could not be panned, tapped or drawn on.

       Declared here rather than in the phone rule because it is right at every
       width: a notification is something you read, and the empty space around
       it belongs to whatever is underneath.
    */
    pointer-events: none;
  }

  @media (min-width: 768px) {
    .toast-container { bottom: var(--st-toast-bottom, 72px); }
  }

  .toast {
    position: relative;
    padding: 0.5rem 2rem 0.5rem 0.85rem;
    /* The toast itself is interactive again — it has a ✕ and sometimes an action. */
    pointer-events: auto;
    border-radius: 6px;
    font-size: 0.78rem;
    line-height: 1.4;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
    animation: toast-in 0.3s ease;
    max-width: min(460px, calc(100vw - 32px));
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .toast-dismiss {
    position: absolute;
    top: 4px;
    right: 6px;
    background: none;
    border: none;
    color: inherit;
    opacity: 0.5;
    font-size: 1rem;
    line-height: 1;
    cursor: pointer;
    padding: 0 2px;
  }
  .toast-dismiss:hover { opacity: 1; }

  /*
     On a phone the ✕ is the whole point of the toast lasting.
     ────────────────────────────────────────────────────────
     A toast auto-dismisses, so the button exists for the reader who wants it
     gone NOW — it sits over the model. At 0.5 opacity and a 12 px hit area it
     was neither visible enough to notice nor big enough to hit with a thumb,
     which on a touch screen means it may as well not be there.

     Full opacity, a 44 px target, and a ring so it reads as a control rather
     than as part of the message.
  */
  @media (max-width: 767px) {
    .toast {
      padding: 0.7rem 3rem 0.7rem 0.9rem;
    }

    .toast-dismiss {
      top: 50%;
      right: 4px;
      transform: translateY(-50%);
      opacity: 1;
      width: 44px;
      height: 44px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.5rem;
      border-radius: 50%;
      background: rgba(0, 0, 0, 0.22);
    }
  }

  .toast-action {
    align-self: flex-end;
    background: none;
    border: 1px solid var(--st-interactive);
    color: var(--st-value);
    padding: 0.25rem 0.6rem;
    border-radius: 4px;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s;
  }
  .toast-action:hover {
    background: var(--st-accent-fill);
    color: var(--st-text-on-accent);
  }

  .toast-success {
    background: rgba(42, 168, 105, 0.16);
    border: 1px solid var(--st-ok);
    color: var(--st-ok);
  }

  .toast-error {
    background: rgba(232, 112, 95, 0.16);
    border: 1px solid var(--st-accent);
    color: var(--st-danger);
  }

  .toast-info {
    background: var(--st-surface-2);
    border: 1px solid var(--st-interactive);
    color: var(--st-value);
  }

  @keyframes toast-in {
    from { opacity: 0; transform: translateY(-10px); }
    to { opacity: 1; transform: translateY(0); }
  }

  /* Help overlay (shared with Import Coordinates dialog) */
  .help-overlay {
    position: fixed;
    inset: 0;
    z-index: 1000;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .help-backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.6);
  }

  .help-content {
    position: relative;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    border-radius: 8px;
    padding: 1.5rem 2rem;
    max-width: 600px;
    width: 90%;
    max-height: 80vh;
    overflow-y: auto;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
  }

  .help-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
  }

  .help-header h2 {
    font-size: 1.1rem;
    color: var(--st-value);
    margin: 0;
  }

  .help-close {
    background: none;
    border: none;
    color: var(--st-text-3);
    font-size: 1.2rem;
    cursor: pointer;
    padding: 0.25rem;
  }

  .help-close:hover {
    color: var(--st-text);
  }

  /* Embed mode: hide everything except viewport */
  .embed-mode .app-header,
  .embed-mode .app-footer,
  .embed-mode .sidebar {
    display: none !important;
  }

  .embed-mode .app-body {
    height: 100vh;
  }
  .viewer-mode .app-body {
    height: calc(100vh - var(--viewer-bar, 52px));
    height: calc(100dvh - var(--viewer-bar, 52px));
    margin-top: var(--viewer-bar, 52px);
  }

  :global(.edu-tooltip) {
    position: absolute;
    z-index: 10000;
    background: var(--st-surface-3);
    border: 1px solid var(--st-interactive);
    border-radius: 6px;
    padding: 0.5rem 0.75rem;
    max-width: 250px;
    font-size: 0.78rem;
    line-height: 1.4;
    color: var(--st-text);
    pointer-events: none;
    animation: tooltip-fade-in 0.15s ease;
  }

  :global(.edu-tooltip strong) {
    color: var(--st-value);
    display: block;
    margin-bottom: 0.25rem;
    font-size: 0.82rem;
  }

  :global(.edu-tooltip span) {
    color: var(--st-text-2);
  }

  @keyframes tooltip-fade-in {
    from { opacity: 0; transform: translateX(-4px); }
    to { opacity: 1; transform: translateX(0); }
  }

  /* ===== Mobile Drawers ===== */
  .drawer-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 200;
  }

  .drawer {
    position: fixed;
    top: 0;
    bottom: 0;
    width: min(85vw, 320px);
    background: var(--st-surface);
    z-index: 201;
    overflow-y: auto;
    box-shadow: 4px 0 16px rgba(0, 0, 0, 0.4);
    animation: drawer-slide-in 0.25s ease;
  }

  .drawer-left {
    left: 0;
  }

  /* During tour: add bottom padding so user can scroll drawer content above the tour card */
  :global(body.tour-active) .drawer {
    padding-bottom: 55vh;
  }

  .drawer-right {
    right: 0;
    display: flex;
    flex-direction: column;
  }

  .drawer-right.drawer-shut {
    display: none;
  }

  @keyframes drawer-slide-in {
    from { transform: translateX(-100%); }
    to { transform: translateX(0); }
  }

  .drawer-right {
    animation-name: drawer-slide-in-right;
  }

  @keyframes drawer-slide-in-right {
    from { transform: translateX(100%); }
    to { transform: translateX(0); }
  }

  /* Fix issue #14: PropertyPanel inside mobile drawer should not constrain its own height.
     The drawer itself handles scrolling, so PropertyPanel should flow naturally. */
  .drawer-right :global(.panel) {
    max-height: none;
    overflow-y: visible;
  }

  /* ===== Mobile Bottom Bar ===== */
  .mobile-bottom-bar {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    z-index: 100;
    /* Declared, not intrinsic — see `--st-bar-h` in tokens.css. The sheet
       above it and `.app-body` both dodge exactly this many pixels. */
    height: var(--st-bar-h);
    box-sizing: border-box;
    display: flex;
    justify-content: space-around;
    align-items: center;
    background: var(--st-surface);
    border-top: 1px solid var(--st-hair);
    padding: 8px 8px;
    padding-bottom: max(8px, env(safe-area-inset-bottom));
    gap: 8px;
  }

  .mobile-bar-btn {
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    color: var(--st-text);
    width: 44px;
    height: 44px;
    border-radius: 8px;
    font-size: 1.2rem;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.15s;
  }

  .mobile-bar-btn:active {
    background: var(--st-surface-3);
    color: var(--st-text);
  }

  /* ─── Mobile PRO upper toolbar ─── */
  .pmt-wrap { position: relative; flex: none; }

  /* ── PRO's phone bar ─────────────────────────────────────────────────
     Same slot rules as Basic's row: every control is `flex: 1 1 0`, so seven
     slots divide exactly the width there is and nothing scrolls or is cut. The
     old bar was fixed 36×34 buttons with `flex-wrap`, which meant the select
     modes pushed it onto a second line and the whole thing was under the 44 px
     target besides.
     ────────────────────────────────────────────────────────────────── */
  .pro-mobile-toolbar {
    display: flex;
    align-items: stretch;
    gap: 3px;
    padding: 3px 4px;
    background: var(--st-surface-2);
    border-bottom: 1px solid var(--st-hair-strong);
    flex-shrink: 0;
  }
  .pmt-btn {
    flex: 1 1 0;
    min-width: 0;
    min-height: 44px;
    display: flex; align-items: center; justify-content: center;
    font-size: 1rem;
    color: var(--st-text-2);
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    cursor: pointer;
  }
  .pmt-btn:hover { color: var(--st-text); }
  .pmt-btn:disabled { opacity: 0.34; cursor: default; }
  /*
     `active` means "this is open"; `armed` means "this is the mode you are in".
     ─────────────────────────────────────────────────────────────────────────
     One control in the row carries `active` — the results button, lit while
     its panel is up — and one carries `armed`: the pointer, and the camera
     face when the view it names is the current one. Two words because they
     are two claims, and a reader who sees both lit is not looking at a
     contradiction.

     This used to say Project and the stage were the only two that could carry
     it. Both left the bar for the sheet; the rule outlived the controls it
     described.
  */
  .pmt-btn.active {
    background: var(--st-selected-bg);
    border-color: var(--st-accent);
    color: var(--st-accent);
  }

  /*
     Armed and open are NOT that. A pointer mode and an open menu are states of
     the control itself, so they are drawn as a filled key — no accent, nothing
     that could be mistaken for a second selection.
  */
  .pmt-btn.armed,
  .pmt-btn.open {
    background: var(--st-surface-3);
    color: var(--st-text);
  }

  /*
     The select-mode chips moved to the panel — five translated words never fit
     in 375 px, which is why this bar used to wrap onto a second line whenever
     Select was armed. Their styles went with them.
  */

  /* The document trio reads as a group, the same way the ribbon's does. */
  .pmt-rule {
    flex: none;
    width: 1px;
    align-self: stretch;
    background: var(--st-hair);
    margin: 0 2px;
  }

  /*
     The camera split button: a face and a caret, sharing one slot's worth of
     border so it reads as one control rather than two crowded ones.
  */
  .pmt-split {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    align-items: stretch;
    gap: 0;
  }
  .pmt-split .pmt-cam {
    flex: 1 1 0;
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
    border-right: none;
  }
  .pmt-cam-glyph { font-size: 0.95rem; line-height: 1; }

  .pmt-cam-more {
    flex: none;
    width: 20px;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    border-radius: 0 var(--st-radius) var(--st-radius) 0;
    color: var(--st-text-2);
    cursor: pointer;
  }
  .pmt-cam-more.open { background: var(--st-surface-3); color: var(--st-text); }

  .pmt-caret {
    flex: none;
    width: 0; height: 0;
    border-left: 3.5px solid transparent;
    border-right: 3.5px solid transparent;
    border-top: 4px solid currentColor;
    opacity: 0.75;
  }

  /* Icon and name on one row: ⊤ and ⊡ and ⊟ do not explain themselves. */
  .pmt-cam-item {
    display: flex;
    align-items: center;
    gap: 10px;
    text-transform: none;
    letter-spacing: 0.02em;
    font-family: var(--st-sans);
    font-size: 0.8rem;
  }
  .pmt-cam-item-icon {
    flex: none;
    width: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--st-text);
  }

  /* Same pattern as the Basic ribbon's cluster menu, including the backdrop:
     without it the tap that dismisses the menu lands on the model behind it. */
  .pmt-backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: transparent;
  }
  .pmt-menu {
    position: absolute;
    z-index: 71;
    left: 4px;
    right: 4px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-top: none;
    border-radius: 0 0 8px 8px;
    box-shadow: 0 10px 22px -8px rgba(0, 0, 0, 0.55);
    padding: 5px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .pmt-menu-item {
    min-height: 44px;
    padding: 0 12px;
    text-align: left;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-family: var(--st-mono);
    font-size: 0.68rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    cursor: pointer;
  }
  .pmt-menu-item.active {
    background: var(--st-selected-bg);
    border-color: var(--st-accent);
    color: var(--st-text);
  }
  /*
     What was here: a second `.pmt-btn.active`, `.pmt-undo`, `.pmt-results` and
     a duplicate `.pmt-sel`, all for the old fixed-size bar. They described
     classes the markup no longer uses, and the `.pmt-sel` copy sat AFTER the
     new one and quietly won — a 36 px chip painted as a 25 px one, which is
     exactly the kind of cascade collision two rules for one class produce.
  */

  /* ─── Mobile mode selector ─── */
  .mode-select-mobile {
    padding: 5px 24px 5px 8px;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--st-text);
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: 6px;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M0 0l4 5 4-5z' fill='%234ecdc4'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 8px center;
    box-shadow: 0 1px 4px rgba(0,0,0,0.3), inset 0 1px 0 color-mix(in srgb, var(--st-text) 5%, transparent);
    text-shadow: 0 1px 2px rgba(0,0,0,0.4);
  }
  .mode-select-mobile:focus { border-color: var(--st-interactive); outline: none; box-shadow: 0 0 0 2px color-mix(in srgb, var(--st-value) 25%, transparent); }
  .mode-select-mobile option { background: var(--st-surface); color: var(--st-text); font-weight: 500; padding: 6px; }

  /* ===== Mobile Responsive ===== */
  /*
   * Touch targets on a phone.
   *
   * Fourteen controls in this shell sat below the 44 px minimum, and the worst
   * of them are in the header: the mode switcher at 133×26 and the tab-add
   * button at 23×22. A 23 px target is not a small button, it is a button that
   * takes two or three attempts, and the header is the first thing a new user
   * touches.
   *
   * Sized for 375 px — an iPhone SE or a mini. Whatever fits there fits a
   * larger handset; the reverse is what produced this.
   */
  @media (max-width: 767px) {
    .app-header :global(button),
    .app-header select {
      min-height: 44px;
      min-width: 44px;
    }

    /*
     * The language selector leaves the header.
     *
     * It spends a permanent slot on a control a phone user touches once, in
     * the row with the least space in the application. It lives in Settings
     * on a phone, with the other things you set and forget.
     */
    .hdr-lang { display: none; }

    /*
     * The right panel becomes a bottom sheet.
     *
     * As a side drawer it was 319 px of a 375 px screen — 85 % of the width and
     * the full height — so opening the results, the model data or the settings
     * hid the structure they describe. On a phone the two have to share the
     * screen along the axis there is more of, which is vertical.
     *
     * The height comes from `--st-sheet-h`, the same number Basic's panel and
     * PRO's sheet use. It was a literal 58vh here — the value the token was
     * MOVED AWAY from, and tokens.css says why: 58 was chosen to make a
     * results table worth reading and did not manage it, while costing the
     * model more than half the screen. Education kept the old number simply
     * because it was written before the token existed, so the three surfaces
     * disagreed about how tall a sheet is.
     */
    .drawer-right {
      top: auto;
      /*
         Above the bar, not under it. Every shell that draws this sheet on a
         phone also draws the bottom bar — PRO and Education, the two modes
         that are not Basic — so the offset is unconditional here.
      */
      --st-sheet-bottom: var(--st-bar-h);
      bottom: var(--st-sheet-bottom);
      left: 0;
      right: 0;
      width: 100%;
      max-width: none;
      height: var(--st-sheet-h);
      max-height: var(--st-sheet-h);
      border-left: none;
      border-top: 1px solid var(--st-hair-strong);
      border-radius: 12px 12px 0 0;
      animation-name: st-sheet-slide-up;
    }

    /*
       A column, so the handle row stays put and the panel below it scrolls.
       The height is not repeated here any more: the rule above now gives every
       sheet the same token, and two rules setting one value is how these came
       to disagree in the first place.
    */
    .drawer-right.drawer-shared {
      display: flex;
      flex-direction: column;
    }

    /*
       The panel takes the sheet's height, and no more than it.
       ───────────────────────────────────────────────────────
       `.pro-panel` came in as `flex: 0 1 auto` with the default
       `min-height: auto`, which in a flex column means "as tall as my
       contents and never shorter". So the panel ran 26 px past the bottom of
       the sheet that was supposed to be holding it — its own scroller could
       not take the slack, because the box above the scroller had already
       refused to. Everything below that line sat under the phone's bottom
       bar, in every tab, which is why it read as content going missing rather
       than as a panel being too tall.
    */
    .drawer-right.drawer-shared :global(.pro-panel) {
      flex: 1;
      min-height: 0;
    }

    /* The handle row: the grab fills it, the ✕ sits on top at the right. */
    .drawer-sheet-top {
      display: flex;
      align-items: center;
      flex: none;
      position: relative;
    }
    .drawer-sheet-top :global(.grab) { flex: 1; }
    .drawer-sheet-close {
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
      touch-action: manipulation;
    }
  }

  @media (max-width: 767px) {
    .sidebar {
      display: none !important;
    }
    .sidebar-toggle-btn {
      display: none !important;
    }

    .app-footer {
      display: none !important;
    }

    .app-body-bottom-bar {
      padding-bottom: var(--st-bar-h);
    }

    /*
       Both at once, which is the case that was wrong.
       ──────────────────────────────────────────────
       A PRO phone with a panel open wears both classes, and both wrote
       `padding-bottom`. Equal specificity, so the later rule won outright
       instead of adding to the earlier one: the sheet's height was reserved
       and the bar's was not. This says the sum, once.
    */
    .app-body-sheet.app-body-bottom-bar {
      padding-bottom: calc(var(--st-sheet-h) + var(--st-bar-h));
    }

    /*
       The sheet SHARES the screen with the canvas; it does not sit on top of it.
       ─────────────────────────────────────────────────────────────────────────
       As a plain overlay the panel covered the lower 58 % of a canvas that was
       still sized, and framed, to the full viewport — so choosing a moment
       diagram put the diagram behind the panel that had just been opened to
       control it, and the visible strip showed empty grid. The model was drawn;
       it was simply underneath.

       Reserving the height instead makes the canvas the size it appears to be.
       Both viewports carry a ResizeObserver, so the backing store follows on its
       own, and `--st-sheet-h` (in `styles/tokens.css`) is the one place the
       height is written — the panel reads the same token for its own box.
    */
    .app-body-sheet {
      padding-bottom: var(--st-sheet-h);
    }

    .app-header {
      padding: 0.3rem 0.5rem;
    }

    .header-actions .btn-help,
    .header-actions .btn-toggle {
      display: none;
    }

    /*
       Settings keeps its corner and gets a thumb-sized target there. The
       project name gives up the width for it — a truncated title reads the
       same at 84 px as at 120, and the only other control in this row is one
       a reader has to be able to hit.
    */
    .header-actions .btn-settings {
      min-width: 44px;
      min-height: 44px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .project-name {
      max-width: 84px;
      font-size: 0.75rem;
    }

    .logo-text {
      font-size: 0.9rem;
    }

    .logo-icon {
      font-size: 1.1rem;
    }

    .separator {
      font-size: 1rem;
      margin: 0 0.15rem;
    }

    /*
       Below the shell, over the model, never across the commands.
       ──────────────────────────────────────────────────────────
       At `top: 50px` the toast landed on the ribbon: "Cálculo exitoso" covered
       the diagram commands the reader was about to press because of it. The
       header, ribbon and options bar occupy the first 142 px, so the message
       starts just under them and sits on the canvas, which is the one surface
       with nothing to press on it.

       `bottom: auto` matters as much as the `top`. The desktop rule anchors
       the container to the BOTTOM, and setting a top without clearing that
       left a fixed box pinned at both ends — i.e. the full height of the
       screen. See `pointer-events` below for what that cost.
    */
    .toast-container {
      right: 10px;
      left: 10px;
      /*
         At the foot of the screen, and above the sheet when one is open.
         Under the ribbon it covered the tools and, more often than not, the
         model; the sheet's top edge is the one place that is neither.
      */
      top: auto;
      /* Measured in PRO, above the viewer's legends (see `LEGEND_SELECTOR`). */
      bottom: var(--st-toast-bottom, calc(12px + env(safe-area-inset-bottom, 0px)));
    }

    .toast-container.toast-over-sheet {
      bottom: calc(var(--st-sheet-h) + 8px);
    }

    .toast {
      max-width: 100%;
    }

    .help-content {
      padding: 1rem;
      max-width: 95%;
    }
  }

  .live-calc-error {
    position: fixed;
    bottom: 12px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--st-danger-fill);
    color: var(--st-text-on-accent);
    padding: 6px 14px;
    border-radius: 6px;
    font-size: 0.75rem;
    z-index: 9000;
    max-width: 90vw;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: center;
  }
  .live-calc-error-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .live-calc-error-actions button {
    background: var(--st-danger-fill);
    border: none;
    color: var(--st-text-on-accent);
    cursor: pointer;
    font-size: 0.7rem;
    text-decoration: underline;
    padding: 0;
  }
  .live-calc-error-actions button:hover {
    color: white;
  }
  .live-calc-error-sep {
    color: var(--st-text-on-accent);
    font-size: 0.7rem;
  }


  /* Document-level commands: examples and project, beside the document name. */
  .btn-doc {
    background: none;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-size: 0.8rem;
    padding: 0.3rem 0.6rem;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.12s, color 0.12s, border-color 0.12s;
  }

  .btn-doc:hover { background: var(--st-surface-3); color: var(--st-text); }

  .btn-doc.on {
    color: var(--st-accent);
    border-color: var(--st-accent);
  }

  @media (max-width: 1100px) {
    .btn-doc-label { display: none; }
  }

  /* ── Autosave prompt, inline with the tabs ──────────────────────────── */

  .autosave-inline :global(.banner-btn),
  .autosave-inline .banner-btn {
    padding: 0.18rem 0.5rem;
    font-size: 0.72rem;
    border-radius: var(--st-radius);
  }

  /* The name is the only part that may give way when the tabs get long. */
  .autosave-text {
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }

  /*
     `.tab-bar` is `flex: 1`, so it eats the header's spare width and pushes
     anything after it to the far right — the prompt landed beside the help
     button rather than beside the tabs it is about. While the prompt is up the
     tabs take their natural width and the prompt absorbs the slack instead, so
     it sits directly against them and the right-hand controls stay put. The
     tabs get their growth back the moment the prompt is answered.
  */
  .app-header.has-autosave :global(.tab-bar) { flex: 0 1 auto; }
  .autosave-inline { margin-right: auto; }
  .autosave-inline {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin-left: 0.6rem;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--st-hair);
    border-left: 2px solid var(--st-warn);
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    font-size: 0.78rem;
    color: var(--st-text-2);
    white-space: nowrap;
    min-width: 0;
  }

  .ai-text { overflow: hidden; text-overflow: ellipsis; max-width: 30ch; }

  .ai-btn {
    background: none;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-size: 0.74rem;
    padding: 0.15rem 0.45rem;
    cursor: pointer;
    flex: none;
  }

  .ai-btn:hover { background: var(--st-surface-3); color: var(--st-text); }
  .ai-btn.restore { color: var(--st-accent); border-color: var(--st-accent); }

  @media (max-width: 1100px) { .ai-text { max-width: 16ch; } }

  /* ── Header, brought into the token system ──────────────────────────── */

  .app-header { gap: 0.75rem; }

  .logo-text {
    font-family: var(--st-display);
    font-weight: 600;
    font-size: 1.05rem;
    letter-spacing: -0.01em;
  }

  .logo-icon { color: var(--st-accent); font-size: 1.15rem; }

  /*
     On a small phone the header is full, and the wordmark is the part that
     repeats itself.
     ──────────────────────────────────────────────────────────────────────
     At 390px the row was already exactly as wide as the window: logo, mode
     selector and the action buttons came to 387 of 390 available pixels. The
     contact button then pushed Settings off the right edge — a control that
     was still in the DOM, still focusable, and no longer reachable by touch.

     What gives way is the word "Stabileo" beside the triangle, and then the
     word "AI" beside its own triangle. Both are labels on a mark that is
     already the brand: the △ opens the home page and the △ AI opens the
     assistant whether or not the word is spelled out, and every button keeps
     its title and aria-label. Nothing is hidden that was not also said
     another way.
  */
  @media (max-width: 640px) {
    .logo-text { display: none; }
  }

  @media (max-width: 540px) {
    .ai-word { display: none; }
    .btn-ai { width: 32px; padding: 0; justify-content: center; border-radius: 50%; }

    /*
       And the spacing between them, which is the cheapest 30 pixels here.
       The separator is a divider between two groups that are already told
       apart by which edge they sit on.
    */
    .app-header { gap: 0.25rem; padding-left: 0.25rem; padding-right: 0.25rem; }
    .separator { display: none; }
    .header-actions { gap: 0.25rem; }
    .logo { gap: 0.125rem; }
  }

  @media (max-width: 370px) {
    .app-header { gap: 0.125rem; }
    .header-actions { gap: 0.125rem; }
    .logo { gap: 0; }
    .mode-select-mobile { padding-left: 6px; padding-right: 19px; background-position: right 6px center; }
  }

  /*
     The mode switch is the one place the accent belongs up here: it says which
     product you are in. It was a filled pill with a hard red; a rule under the
     active mode reads as navigation rather than as an alert, and matches the
     ribbon's own active treatment.
  */
  .mode-toggle {
    display: flex;
    gap: 0.1rem;
    background: none;
    border: none;
    padding: 0;
  }

  .mode-toggle button {
    background: none;
    border: none;
    border-bottom: 2px solid transparent;
    color: var(--st-text-2);
    font-family: var(--st-sans);
    font-size: 0.82rem;
    font-weight: 500;
    padding: 0.3rem 0.6rem 0.25rem;
    cursor: pointer;
    border-radius: 0;
    transition: color 0.12s, border-color 0.12s;
  }

  .mode-toggle button:hover { color: var(--st-text); background: none; }

  .mode-toggle button.active {
    color: var(--st-text);
    background: none;
    border-bottom-color: var(--st-accent);
  }

  .separator { color: var(--st-hair); font-size: 1rem; }

  .btn-help {
    background: none;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-family: var(--st-sans);
    font-size: 0.8rem;
    padding: 0.3rem 0.5rem;
    cursor: pointer;
  }

  .btn-help:hover { background: var(--st-surface-3); color: var(--st-text); }

  .btn-help { width: 26px; padding: 0.3rem 0; text-align: center; }
</style>
