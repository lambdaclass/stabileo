import type { PhoneBarSide } from '../ui/phone-bar';
import { designStageOffered, reinforcementSheets, unifiedPlates } from '../features';
// UI state store

import { DEFAULT_OSNAP, OSNAP_MODES, type OsnapMode } from '../model/osnap-modes';
import { shellLayout } from './shell-layout.svelte';
import type { NodeStylePref } from '../three/nodes-instanced';
import { DEFAULT_WORKING_PLANE, VERTICAL_AXIS, type ViewportPresentation3D } from '../geometry/coordinate-system';
import { isUnitSystem, type UnitSystem } from '../utils/units';
import type { DrawPlane } from '../geometry/plane-projection';
import { is3DWorkspace, isAnalysisMode, type AnalysisMode } from '../utils/workspace';

/**
 * `moveNodes` is a pointer mode, not a builder.
 *
 * Moving a node used to live inside the NODE tool's create-mode: arm Node,
 * drag an existing one and it moves, miss it by a hand's width and you have
 * placed a new node instead. One gesture, two outcomes, decided by whether
 * you hit something — and the only way to find it was to try.
 *
 * The select tool deliberately does not drag, and should not: a pointer used
 * for reading results must not move the model when a click wanders. So
 * moving nodes gets its own mode, where a drag on a node moves it and
 * everything else does nothing at all.
 */
export type Tool = 'select' | 'node' | 'element' | 'support' | 'load' | 'pan' | 'influenceLine' | 'moveNodes';

/**
 * How big the controls inside a panel are on a phone.
 *
 * `compact` is the density the panels were written at — 22–25 px rows, made
 * for a desktop sidebar. `comfortable` lifts them to a 44 px touch target at
 * the cost of a taller, more-scrolled panel. Neither is right for everybody,
 * which is why this is a preference and not a fix.
 */
export type TouchDensity = 'compact' | 'comfortable';

/**
 * Tools that build the model, as opposed to selecting or panning.
 *
 * THE one list. The tool setter, the view-mode rules, the ribbon and the data
 * table all decide "is this editing" from it; it had been re-spelled in four
 * places, which is how the copies drift. It lives here — not in view-mode.ts —
 * because this store cannot import that module without closing an import cycle.
 */
export const EDIT_TOOLS: readonly Tool[] = ['node', 'element', 'support', 'load'];

export { ANALYSIS_MODES, isAnalysisMode, type AnalysisMode } from '../utils/workspace';
export type ILQuantity = import('./model.svelte').InfluenceQuantity;
export type SupportTool = 'fixed' | 'pinned' | 'roller' | 'spring';
/**
 * Which creator a viewport node-pick is filling. Named rather than written inline at each use
 * site, which is how one of them gets missed when a creator is added.
 */
export type ShellPickTarget = 'plate' | 'quad' | 'mesh';
export type LoadTool = 'nodal' | 'distributed' | 'thermal';
export type NodalLoadDir = 'fz' | 'fx' | 'my';
export type SelectMode = 'nodes' | 'elements' | 'shells' | 'loads' | 'stress' | 'supports';
/** How member local-axis triads are shown in the 3D viewport. */
export type LocalAxesDisplayMode = 'always' | 'selected' | 'never';
export type ElementMode = 'create' | 'hinge';
// `hinge` is the joint-placement mode (kept for back-compat); the actual joint
// kind is chosen via jointType/jointAxis below.
export type NodeMode = 'create' | 'hinge';
/** Internal joint kind placed in the Joints / Articulaciones tool. */
export type JointType = 'hinge' | 'slideX' | 'slideZ';
/** Axis frame for sliding joints: world (global) or member-local. */
export type JointAxisMode = 'global' | 'local';
export type { ElementColorMode } from '../viewport/element-colour';
import type { ElementColorMode } from '../viewport/element-colour';

/** The parts of PRO's Specifications, and what each one selects. */
export type SpecSection = 'physical' | 'members' | 'prestress' | 'supports' | 'links' | 'surfaces' | 'placement' | 'analysis' | 'list';
const SPEC_SELECT = { physical: 'elements', members: 'elements', prestress: 'elements', supports: 'supports', links: 'nodes', surfaces: 'shells', placement: 'elements', analysis: 'elements', list: 'elements' } as const;
export type SupportType = 'fixed' | 'pinned' | 'rollerX' | 'rollerY' | 'rollerZ' | 'guidedX' | 'guidedZ' | 'spring';

// 3D-specific types
export type NodalLoadDir3D = 'fx' | 'fy' | 'fz' | 'mx' | 'my' | 'mz';
export type SupportTool3D = 'fixed3d' | 'pinned3d' | 'rollerXZ' | 'rollerXY' | 'rollerYZ' | 'spring3d' | 'custom3d';

// Migrate old storage keys
function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch { return false; }
}

if (hasLocalStorage()) {
  for (const key of ['floating-tools', 'tooltips', 'help-panel', 'unitSystem']) {
    const old = localStorage.getItem(`dedaliano-${key}`);
    if (old !== null && localStorage.getItem(`stabileo-${key}`) === null) {
      localStorage.setItem(`stabileo-${key}`, old);
      localStorage.removeItem(`dedaliano-${key}`);
    }
  }
}

/**
 * The 2D zoom's range, in pixels per metre: from a kilometre-long model on one
 * screen to a millimetre a couple of centimetres wide, so a small part and a
 * long bridge can both be drawn at true scale.
 */
export const ZOOM_2D_MIN = 0.5;
export const ZOOM_2D_MAX = 50_000;
export function clampZoom2D(v: number): number {
  return Number.isFinite(v) ? Math.max(ZOOM_2D_MIN, Math.min(ZOOM_2D_MAX, v)) : 50;
}

function createUIStore() {
  const initialWindowWidth = typeof window !== 'undefined' ? window.innerWidth : 1440;
  let currentTool = $state<Tool>('pan');
  /**
   * Which of the two the Move panel is set to.
   *
   * Kept apart from `currentTool` because it must survive leaving the mode:
   * a reader who chose "mover nodos", went to Selection to check something
   * and came back to Move would otherwise be dropped into panning every
   * time, with the panel silently undoing their choice.
   */
  let moveMode = $state<'view' | 'nodes'>('view');

  /**
   * Whether Basic offers the Educational panel.
   *
   * Educational is a whole mode at the top level, beside Básico and PRO, and
   * that placement claims it is a different application. It is not: it is the
   * same model, the same solver and the same canvas, with a panel that turns
   * an exercise into a sequence of questions. A student who wants to check
   * something in the ordinary way has to leave the exercise to do it.
   *
   * So Basic can opt into it: off by default, because most sessions are not
   * teaching, and remembered per browser because it is a preference about how
   * you work rather than a property of the model.
   */
  /**
   * Basic: load cases and combinations, switched on from the loads' Combinations fold. Off, a
   * Basic model has one load case to the eye: no case picker, no case column, no results by case,
   * combination or envelope. Set for each model that comes in (`loadCasesOnOpen`), not stored.
   */
  let loadCasesEnabled = $state(false);
  let eduInBasic = $state(
    hasLocalStorage() ? localStorage.getItem('stabileo-edu-in-basic') === '1' : false,
  );
  /**
   * Whether PRO offers the normative design (members, reinforcement, detailing, drawings).
   *
   * It is still being built, and PRO's modelling and analysis stand on their own: a model is
   * drawn or imported, solved, read and exported without it. So it is off by default and turned
   * on from PRO's settings, as Basic's Educational is, and remembered per browser for the same
   * reason. Off, its stage, desk and places are not offered and nothing of it runs; what a project
   * holds of it (bars, decisions, sheets) stays in the file untouched.
   */
  let designInPro = $state(
    designStageOffered() && hasLocalStorage() ? localStorage.getItem('stabileo-design-in-pro') === '1' : false,
  );
  let supportType = $state<SupportTool>('pinned');
  let loadType = $state<LoadTool>('nodal');
  let nodalLoadDir = $state<NodalLoadDir>('fz'); // direction for nodal load placement
  let loadValue = $state<number>(-10); // kN, negative = downward
  let loadValueJ = $state<number>(-10); // kN/m at node J (for trapezoidal)
  // A distributed load on part of the member: from and to, in m from its node I. Null is the
  // member's own end: from node I, to L.
  let distLoadPartial = $state<boolean>(false);
  let distLoadFrom = $state<number | null>(null);
  let distLoadTo = $state<number | null>(null);

  // Spring stiffnesses for spring support tool
  let springKx = $state<number>(1000); // kN/m
  let springKy = $state<number>(1000); // kN/m
  let springKz = $state<number>(0);    // kN·m/rad

  // Prescribed displacements for support tool
  let supportDx = $state<number>(0); // m
  let supportDy = $state<number>(0); // m
  let supportDrz = $state<number>(0); // rad

  // Thermal load defaults
  let thermalDT = $state<number>(30);  // °C uniform
  let thermalDTg = $state<number>(0);  // °C gradient

  // Load angle & coordinate system
  let loadAngle = $state<number>(0);       // degrees, default 0
  let loadIsGlobal = $state<boolean>(false); // false = local/perpendicular (default), true = displayed global Z

  // Roller support configuration
  let supportIsGlobal = $state<boolean>(true); // true = ejes globales (default)
  let supportDirection = $state<'x' | 'y'>('x'); // x/y en global, i/j en local
  let supportAngle = $state<number>(0); // ángulo custom en grados

  let gridSize = $state<number>(1); // meters
  let snapToGrid = $state<boolean>(true);
  let showGrid = $state<boolean>(true);

  // Basic-mode modeling option: when ON, clicking with the node tool on the
  // interior of an existing element subdivides that element into two by
  // placing the new node on it. Defaults ON — the natural intent when a
  // user clicks on top of a bar is "I want a node on that bar". When the
  // setting is ON together with snap-to-grid, the click is grid-snapped
  // *first* and then projected onto the element, so the new node lands at
  // a grid-aligned position on the bar (not at an arbitrary projected
  // point).
  let autoSplitOnNodePlace = $state<boolean>(true);

  let zoom = $state<number>(50); // pixels per meter
  let panX = $state<number>(400);
  let panY = $state<number>(300);

  let selectMode = $state<SelectMode>('elements');

  /**
   * Selecting more than one KIND of thing at a time.
   *
   * On by default with every kind: a first click takes whatever lies under it,
   * and pressing one kind from there narrows to it (`toggleSelectKind`).
   *
   * `selectMode` stays the primary kind, because two dozen callers read it.
   * Shells keep their own selection channel (`selectedShells`), so Delete never
   * mistakes a shell for a frame with the same id (`delete-selection.ts`).
   */
  let multiKindSelect = $state<boolean>(true);

  /** Kinds a click or a drag picks up. Never empty: one is always active. */
  let selectKinds = $state<Set<SelectMode>>(new Set(['elements', 'nodes', 'shells', 'supports', 'loads']));

  /**
   * Called when a build tool is armed, so the results view can stand down.
   *
   * A hook rather than a direct call: this store must not import the results
   * store, and the alternative — every caller remembering — is what failed.
   */
  let _onEditToolArmed: (() => void) | null = null;
  let selectedNodes = $state<Set<number>>(new Set());
  let selectedElements = $state<Set<number>>(new Set());
  // True only when selectedElements was set by a genuine MANUAL element action
  // (viewport click, box-select, element-row click). False for any bulk/result-
  // driven highlight (result-query, diagrams, AI, diagnostics, paste, select-all).
  // Local-axes "When selected" shows triads only when this is true.
  let elementSelectionManual = $state<boolean>(false);
  let selectedLoads = $state<Set<number>>(new Set());
  let selectedSupports = $state<Set<number>>(new Set());
  // Shell (plate/quad) selection, keyed "p{id}" / "q{id}" to avoid colliding
  // with element ids. Separate channel from selectedElements (frames/trusses).
  let selectedShells = $state<Set<string>>(new Set());
  /**
   * Physical plates selected whole (`store/physical-plates.ts`), by group id. A meshed one also has
   * its shells in `selectedShells`, so every shell tool reaches its mesh; it stays selected while
   * all of them do. One with no mesh is selected only here.
   */
  let selectedPlates = $state<Set<number>>(new Set());
  /** What a click on a plate's mesh picks: the plate whole, or the one element clicked. */
  let shellPickScope = $state<'plate' | 'element'>('plate');
  /** Whether a meshed physical plate is drawn with its mesh's edges or as the piece (its outline); null follows whether there are results. Picking does not depend on it. */
  let platesShowMesh = $state<boolean | null>(null);
  let plateShells: ((id: number) => string[]) | null = null;
  /** What a click on a member picks in PRO: the whole piece (an arc, a member a mesh cut) or one segment. */
  let memberPickScope = $state<'piece' | 'segment'>('piece');
  function setShells(v: Set<string>, keepPlates = false) {
    selectedShells = v;
    if (keepPlates || selectedPlates.size === 0) return;
    const kept = [...selectedPlates].filter((id) => { const k = plateShells?.(id) ?? []; return k.length > 0 && k.every((x) => v.has(x)); });
    if (kept.length !== selectedPlates.size) selectedPlates = new Set(kept);
  }
  // Shell node-pick: click nodes in the 3D viewport to fill a shell/mesh
  // creator instead of typing IDs. `target` says which creator is collecting.
  let shellNodePick = $state<{ active: boolean; target: ShellPickTarget | null; picked: number[]; capacity: number }>(
    { active: false, target: null, picked: [], capacity: 0 },
  );

  let mouseX = $state<number>(0);
  let mouseY = $state<number>(0);
  let worldX = $state<number>(0);
  let worldY = $state<number>(0);

  // Inline editing state
  let editingNodeId = $state<number | null>(null);
  let editingElementId = $state<number | null>(null);
  let editScreenPos = $state<{ x: number; y: number }>({ x: 0, y: 0 });

  // Data table
  let showDataTable = $state<boolean>(true);

  // Material/Section editing
  let editingMaterialId = $state<number | null>(null);
  let editingSectionId = $state<number | null>(null);

  // Visualization toggles
  let showNodeLabels = $state<boolean>(false);
  /**
   * The keys to what the viewport draws (the colour scales, the diagram's name and colour), in the
   * bottom-right corner. On by default: a gradient with no scale says where the peaks are and not
   * how big they are. A preference, kept per browser, for a reader who wants the pixels back.
   */
  let showResultLegend = $state<boolean>(hasLocalStorage() ? localStorage.getItem('stabileo-result-legend') !== '0' : true);
  let showElementLabels = $state<boolean>(false);
  let showLengths = $state<boolean>(false);
  let elementColorMode = $state<ElementColorMode>('uniform');
  let showLoads = $state<boolean>(true);
  /*
   * Supports drawn or not, like the loads: a reader checking a dense frame or
   * reading values at the base may want them out of the way. Basic and PRO
   * keep their own, as they do for loads.
   */
  let selfWeightCaseId = $state<number | null>(null);
  /** Basic 3D distributed loads: along the global axes (default) or the member's local ones. */
  let distLoadFrame3D = $state<'global' | 'local' | 'projected'>('global');
  let showSupports_basic = $state<boolean>(true);
  let showSupports_pro = $state<boolean>(true);
  /** Size of the text on the drawing (ids, values, labels), 2D and 3D; persisted. */
  const LABEL_SCALE_RANGE = [0.6, 2.5] as const;
  let labelScale = $state<number>((() => {
    if (!hasLocalStorage()) return 1;
    const v = parseFloat(localStorage.getItem('stabileo-label-scale') ?? '');
    return Number.isFinite(v) ? Math.max(LABEL_SCALE_RANGE[0], Math.min(LABEL_SCALE_RANGE[1], v)) : 1;
  })());
  let hideLoadsWithDiagram = $state<boolean>(true);
  /** Basic 3D node markers: dots, small balls, or dots that turn into balls while modelling (default). Persisted. */
  let nodeStyle3D = $state<NodeStylePref>((() => {
    if (!hasLocalStorage()) return 'auto';
    const v = localStorage.getItem('stabileo-node-style-3d');
    return v === 'points' || v === 'spheres' || v === 'auto' ? v : 'auto';
  })());
  /**
   * Basic, desktop: the right panel's scrollbars always drawn where its content overflows, not
   * only while scrolling. Not every mouse or touchpad scrolls sideways. Persisted; on by default.
   */
  let panelScrollbars = $state<boolean>((() => {
    if (!hasLocalStorage()) return true;
    return localStorage.getItem('stabileo-panel-scrollbars') !== '0';
  })());

  // Result selector visibility
  let showPrimarySelector = $state<boolean>(true);
  let showSecondarySelector = $state<boolean>(true);

  // 3D rendering mode — per-mode
  let renderMode3D_basic = $state<'wireframe' | 'solid' | 'sections'>('wireframe');
  let renderMode3D_pro = $state<'wireframe' | 'solid' | 'sections'>('wireframe');

  // Smooth-orbit LOD: when on, collapse to the batched wireframe during camera
  // motion for ANY model (not just heavy ones). Opt-in so the default "keep full
  // detail while orbiting" behaviour is preserved for those who prefer it.
  let smoothOrbit3D = $state<boolean>(false);

  // 3D moment visualization style — per-mode
  let momentStyle3D_basic = $state<'double-arrow' | 'curved'>('curved');
  let momentStyle3D_pro = $state<'double-arrow' | 'curved'>('curved');

  // 3D camera mode
  let cameraMode3D = $state<'perspective' | 'orthographic'>('perspective');
  /**
   * The plan view: the model seen from above on the working level, the view held there (no
   * orbit), a drag sliding over the floor and the storeys above it cut away.
   */
  let planView3D = $state<boolean>(false);
  /**
   * Where the plan view cuts the storeys above away, m: its own cut, apart from the cut plane a
   * person sets (`clippingEnabled`). Null outside the plan view.
   */
  let planCutZ = $state<number | null>(null);
  let planBelow = $state<'hidden' | 'ghost'>('hidden');
  let planRotation = $state<number>(0);
  /** What a left drag does with the Pan tool in 3D: orbit the model, or slide over the view's plane. */
  let dragMode3D = $state<'orbit' | 'slide'>('orbit');

  // 3D clipping plane
  let clippingEnabled = $state<boolean>(false);
  let clippingAxis = $state<'x' | 'y' | 'z'>(VERTICAL_AXIS);
  let clippingPosition = $state<number>(0);

  // 3D working plane and snap
  let workingPlane = $state<'XZ' | 'XY' | 'YZ'>(DEFAULT_WORKING_PLANE);

  // Duplicate along axis
  let duplicateAxis = $state<'x' | 'y' | 'z'>('z');
  let duplicateDistance = $state<number>(3);

  // Clipboard

  // Self-weight — per-mode so switching modes doesn't affect each other
  let selfWeightBasico = $state(false);
  let selfWeightEducativo = $state(false);
  let selfWeightPro = $state(true);
  let selfWeightMark = 0;
  let selfWeightMarks = 0;
  const selfWeightToggleOf = (mode: AnalysisMode) => (mode === 'pro' || mode === 'edu' ? mode : 'basic');

  // Element creation type
  let elementCreateType = $state<'frame' | 'truss'>('frame');
  /**
   * How the member tool strings its clicks: `polyline` continues each member
   * from the end of the last one, `single` makes one member per two clicks.
   * PRO has no options strip to change it, so it keeps drawing single members.
   */
  let memberDrawMode = $state<'single' | 'polyline'>('polyline');
  /**
   * A tag with ΔX, ΔZ and the length while a 2D member is stretched. One
   * setting, reached from the member tool and from Settings; persisted.
   */
  let showMemberDimensions = $state<boolean>(
    !hasLocalStorage() || localStorage.getItem('stabileo-member-dims') !== 'false',
  );
  let elementMode = $state<ElementMode>('create');
  let nodeMode = $state<NodeMode>('create');
  let jointType = $state<JointType>('hinge');
  let jointAxis = $state<JointAxisMode>('global');
  // Basic 3D joint placement mask [dx,dy,dz,θx,θy,θz] applied on element click.
  let jointDof3d = $state<boolean[]>([false, false, false, false, false, false]);
  // Despiece / free-body view: which interaction vectors to show.
  let despieceVectorMode = $state<'all' | 'members' | 'nodes'>('all');
  let despieceBasis = $state<'local' | 'global'>('local');
  let despieceVectorSize = $state<number>(1);   // arrow/glyph length multiplier
  let despieceLabelSize = $state<number>(1);     // label font multiplier
  // "Combined vectors": compose internal end actions into a single force + single
  // moment glyph (OFF = separate components: N, Vy, Vz and per-axis moments).
  let despieceCombineVectors = $state<boolean>(false);
  // Applied loads in Free-body mode: off | resultant (equivalent point glyphs) |
  // all (full representation). External actions, drawn once, never mirrored.
  let despieceLoadMode = $state<'off' | 'resultant' | 'all'>('off');
  // Click inspection target while Despiece is active (null = none).
  /**
   * Why the selected joint draws nothing, as i18n keys. Empty when it draws.
   *
   * `jointSceneLayout` has always produced these; the viewport used to drop them and return,
   * which made «this joint has no drawable geometry» indistinguishable from «no joint is
   * selected». The connections panel renders them, so an empty viewport says why it is empty.
   */
  let jointSceneEmptyReasons = $state<string[]>([]);
  let despieceInspect = $state<{ type: 'node' | 'member'; id: number } | null>(null);

  // Active load case for load tool
  let activeLoadCaseId = $state<number>(1);

  // Influence line quantity
  let ilQuantity = $state<ILQuantity>('Rz');
  /** The influence line's unit load: down, or across to +X (a wall, a column). */
  let ilDirection = $state<'vertical' | 'horizontal'>('vertical');

  // Help overlay
  let showHelp = $state<boolean>(false);

  // Embed mode (hides header, sidebars, footer when loaded via #embed= URL)
  let embedMode = $state<boolean>(false);
  /** The public viewer (`?view`): the model read, nothing of it edited or saved until it is duplicated. */
  let viewerMode = $state<boolean>(false);

  // Floating tools bar (persisted in localStorage)
  const savedFloatingTools = hasLocalStorage() ? localStorage.getItem('stabileo-floating-tools') : null;
  let showFloatingTools = $state<boolean>(savedFloatingTools !== 'false'); // default true

  // How many rows the floating tools bar currently has (1=main, 2=main+options, 3=main+options+load-edit)
  // Updated by FloatingTools.svelte via $effect
  let floatingToolsRows = $state<number>(1);

  // Educational tooltips (persisted in localStorage)
  const savedTooltips = hasLocalStorage() ? localStorage.getItem('stabileo-tooltips') : null;
  let showTooltips = $state<boolean>(savedTooltips !== 'false'); // default true

  // Contextual help panel (persisted in localStorage)
  const savedHelpPanel = hasLocalStorage() ? localStorage.getItem('stabileo-help-panel') : null;
  let showHelpPanel = $state<boolean>(savedHelpPanel === 'true'); // default false

  // Unit system — persisted in localStorage
  const savedUnitSystem = hasLocalStorage() ? localStorage.getItem('stabileo-unitSystem') : null;
  let unitSystem = $state<UnitSystem>(isUnitSystem(savedUnitSystem) ? savedUnitSystem : 'SI');

  /*
   * How big the controls INSIDE a panel are on a phone. Persisted.
   *
   * The panels were written for a 320 px desktop sidebar, so their rows are
   * 22–25 px tall. That is dense but it is also legible and it fits a lot in a
   * sheet — which is why it stays the default. It is not right for everyone or
   * for every hand, and "44 px everywhere" is not either: it pushes the
   * results table a further 125 px down a sheet that already scrolls.
   *
   * So it is a setting rather than a verdict. Read as an attribute on the root
   * element (see `applyTouchDensity`), because the rules that answer to it live
   * across several components and a global stylesheet is the one place that can
   * reach all of them at once.
   */
  const savedDensity = hasLocalStorage() ? localStorage.getItem('stabileo-touch-density') : null;
  let phoneBarSide = $state<PhoneBarSide>(hasLocalStorage() && localStorage.getItem('stabileo-phone-bar') === 'bottom' ? 'bottom' : 'top');
  let touchDensity = $state<TouchDensity>(savedDensity === 'comfortable' ? 'comfortable' : 'compact');

  /*
   * Written to the DOM rather than threaded through components.
   *
   * The rows this governs belong to ToolbarResults, the DataTable and the
   * selectors around them — components that share no parent worth passing a
   * prop through, and whose own styles are scoped. An attribute on the root and
   * one global stylesheet reaches all of them, and adding a control to the set
   * later is a CSS edit rather than a new prop on four components.
   */
  function applyTouchDensity() {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.touchDensity = touchDensity;
  }
  applyTouchDensity();

  // What-If exploration mode (not persisted — temporary)
  let showWhatIf = $state<boolean>(false);

  // Kinematic analysis panel (not persisted — temporary)
  let showKinematicPanel = $state<boolean>(false);

  // Mobile responsive
  let windowWidth = $state(initialWindowWidth);
  let windowHeight = $state(typeof window === 'undefined' ? 900 : window.innerHeight);
  let coarsePointer = $state(typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  let rightDrawerOpen = $state(false);
  let mobileResultsPanelOpen = $state(false);

  // Desktop sidebar toggles
  let rightSidebarOpen = $state(false);
  let proPanelVisible = $state(true);

  // PRO panel active tab (shared so App.svelte can render the nav strip)
  let proActiveTab = $state('nodes');
  /** Which part of Specifications is open: members, supports, links, surfaces, analysis, list. */
  let specSection = $state<SpecSection>('members');

  // AI drawer
  let aiDrawerOpen = $state(false);

  // Context menu
  let contextMenu = $state<{ x: number; y: number; nodeId?: number; elementId?: number } | null>(null);

  // Toast notifications
  // actionId: optional string identifier for an in-toast button (e.g. 'kinematic')
  // Action handlers are defined in the component that renders toasts (App.svelte)
  let toasts = $state<Array<{ id: number; message: string; type: 'success' | 'error' | 'info'; actionId?: string }>>([]);
  let toastCounter = 0;

  // Live calculation
  let liveCalc = $state(hasLocalStorage() && localStorage.getItem('liveCalc') === 'true');
  let releaseLiveScreen: (() => void) | undefined;
  let liveCalcError = $state<string | null>(null);

  // Analysis mode: 2D, 3D, PRO or EDU (educational)
  let analysisMode = $state<AnalysisMode>('2d');

  // 2D drawing plane: controls which 3D plane is shown in 2D mode.
  // 'xy' = default 2D convention (X horizontal, Y vertical)
  // 'xz' = X horizontal, Z vertical (e.g. for models built in the XZ plane)
  // 'yz' = Y horizontal, Z vertical
  let analysisPlane2D = $state<DrawPlane | undefined>('xy');

  /**
   * Whether the "what do we carry into 2D" dialog is open.
   *
   * State rather than a component-local flag because the thing that OPENS it
   * — the ribbon's dimension button — and the dialog itself live in different
   * subtrees, and passing a callback down through the ribbon's command table
   * would put a piece of this workflow inside a data structure that describes
   * buttons.
   */
  let switchTo2DPrompt = $state(false);

  // Simplified 2D model mode — when a 3D model is projected or sliced to 2D,
  // editing is disabled: the model on screen is a derivative, and an edit to it
  // would have nowhere to go back to in the 3D original.
  let simplified2DMode = $state(false);
  /**
   * What the conversion did, for the banner.
   *
   * The dropped counts and the plane are optional because a projection has no
   * cut to report and the older callers do not set them — an absent count is
   * "not applicable here", which is what the banner needs to distinguish.
   */
  let simplified2DStats = $state<{
    mergedNodes: number; removedElements: number; duplicateElements: number;
    droppedCrossing?: number; droppedElsewhere?: number; droppedLoads?: number;
    plane?: 'xy' | 'xz' | 'yz'; offset?: number;
  } | null>(null);
  // Explicit 3D viewport presentation mode.
  // `upright2dIn3d` is only for flat 2D models intentionally shown standing up on XZ.
  let viewportPresentation3D = $state<ViewportPresentation3D>('native3d');

  // Injected by store/index.ts to avoid a circular import with modelStore.
  let _isModelFlat2D: (() => boolean) | null = null;

  // === 3D-specific state ===
  // 3D load direction (6 DOF)
  // Defaults point down: in 3D, Z is vertical. They used to be Fy and qY, horizontal —
  // and the distributed tool always sent qY = loadValue (−10), so a user who typed
  // only qZ got an unrequested lateral load as well.
  let nodalLoadDir3D = $state<NodalLoadDir3D>('fz');
  let loadValueZ = $state<number>(-10); // qZI (3D distributed)
  let loadValueZJ = $state<number>(-10); // qZJ (3D distributed)
  let loadValueY3D = $state<number>(0); // qYI (3D distributed), its own field, not the 2D qI
  let loadValueYJ3D = $state<number>(0); // qYJ (3D distributed)

  // 3D support type
  let supportType3D = $state<SupportTool3D>('pinned3d');

  // 3D spring rotational stiffnesses
  let springKrx = $state<number>(0); // kN·m/rad
  let springKry = $state<number>(0); // kN·m/rad
  let springKrz = $state<number>(0); // kN·m/rad

  // 3D support prescribed displacements (additional DOFs)
  let supportDz = $state<number>(0);  // m
  let supportDrx = $state<number>(0); // rad
  let supportDry = $state<number>(0); // rad

  // 3D per-DOF support creation state
  let supportFrame3D = $state<'global' | 'local'>('global');
  let sup3dTx = $state(true);
  let sup3dTy = $state(true);
  let sup3dTz = $state(true);
  let sup3dRx = $state(false);
  let sup3dRy = $state(false);
  let sup3dRz = $state(false);
  // Spring stiffnesses per DOF (used when DOF unchecked and user wants spring)
  let sup3dKx = $state(0);
  let sup3dKy = $state(0);
  let sup3dKz = $state(0);
  let sup3dKrx = $state(0);
  let sup3dKry = $state(0);
  let sup3dKrz = $state(0);

  // Node creation Y level for 3D (ground plane height)
  let nodeCreateZ = $state<number>(0);
  // Snap new points to the structural grid's axes (PRO, when the model has a grid).
  let snapToAxes = $state<boolean>(true);
  /** The object snaps on the background drawings that are on (`model/osnap.ts`), remembered per browser. */
  const OSNAP_KEY = 'stabileo-osnap';
  let osnapModes = $state<Set<OsnapMode>>((() => {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(OSNAP_KEY) : null;
      if (raw) return new Set((JSON.parse(raw) as string[]).filter((m): m is OsnapMode => (OSNAP_MODES as readonly string[]).includes(m)));
    } catch { /* private mode, or a value from elsewhere */ }
    return new Set(DEFAULT_OSNAP);
  })());

  // Measurement tool
  let measureMode = $state<boolean>(false);
  let measurePoints = $state<Array<{x: number; y: number; z: number}>>([]);

  // Show axes (2D)
  let showAxes = $state<boolean>(true);

  // Independent 3D visualization config — Basic 3D mode
  let showGrid3D_basic = $state<boolean>(true);
  let snapToGrid3D_basic = $state<boolean>(true);
  let gridSize3D_basic = $state<number>(1);
  let gridExtent3D_basic = $state<number>(100);
  let showNodeLabels3D_basic = $state<boolean>(false);
  let showElementLabels3D_basic = $state<boolean>(false);
  let showShellLabels3D_basic = $state<boolean>(false);
  let showLengths3D_basic = $state<boolean>(false);
  let showLoads3D_basic = $state<boolean>(true);
  let visibleLoadCases3D_basic = $state<number[] | null>(null);
  let showAxes3D_basic = $state<boolean>(true);
  let localAxesMode3D_basic = $state<LocalAxesDisplayMode>('selected');
  let shellAxesMode3D_basic = $state<LocalAxesDisplayMode>('selected');

  // Independent 3D visualization config — PRO mode
  let showGrid3D_pro = $state<boolean>(true);
  let snapToGrid3D_pro = $state<boolean>(true);
  let gridSize3D_pro = $state<number>(1);
  /*
   * PRO models are buildings and sites, not test frames: 50 m of floor runs
   * out before the model does. A kilometre by default, and the control goes
   * to ten; `updateGrid` draws a patch around the view, so the line count stays sane.
   */
  let gridExtent3D_pro = $state<number>(1000);
  let showNodeLabels3D_pro = $state<boolean>(false);
  let showElementLabels3D_pro = $state<boolean>(false);
  /* Plate ids. PRO is where shells are modelled, so this is where it matters —
     Basic keeps the state so the getter has one shape in both modes. */
  let showShellLabels3D_pro = $state<boolean>(false);
  let showLengths3D_pro = $state<boolean>(false);
  let showLoads3D_pro = $state<boolean>(true);
  /**
   * The reader's factor on the size of every load drawn (arrows, heads, moment arcs), 2D and 3D,
   * beside the scale to the largest load. Persisted, like the label size.
   */
  const LOAD_SCALE_RANGE = [0.5, 3] as const;
  let loadArrowScale = $state<number>((() => {
    if (!hasLocalStorage()) return 1;
    const v = parseFloat(localStorage.getItem('stabileo-load-scale') ?? '');
    return Number.isFinite(v) && v > 0 ? Math.min(20, v) : 1;
  })());
  let visibleLoadCases3D_pro = $state<number[] | null>(null);
  let showAxes3D_pro = $state<boolean>(true);
  let localAxesMode3D_pro = $state<LocalAxesDisplayMode>('selected');
  let shellAxesMode3D_pro = $state<LocalAxesDisplayMode>('selected');

  // 3D axis convention: terna derecha (right-hand, default) or terna izquierda (left-hand)
  let axisConvention3D = $state<'rightHand' | 'leftHand'>('rightHand');

  // 3D camera state (synced from Viewport3D via saveCameraState, restored on tab switch)
  let cameraPosition3D = $state<{ x: number; y: number; z: number }>({ x: 10, y: 8, z: 10 });
  let cameraTarget3D = $state<{ x: number; y: number; z: number }>({ x: 0, y: 0, z: 0 });
  /** The orthographic camera's zoom, published like the position. */
  let cameraOrthoZoom3D = $state(1);

  // Pending auto-solve from URL sharing (stores the diagramType to restore after solve)
  let pendingSolveFromURL = $state<string | null>(null);

  // Continuous rendering override (forces requestAnimationFrame loop like old behavior)
  let continuousRendering = $state<boolean>(false);

  // Session state kept outside this store, reset with it (see onSessionReset)
  const sessionResetHooks = new Set<() => void>();

  /** Change selectMode, clearing element selection when crossing the
   *  elements↔shells boundary. Frame elements and plates/quads have
   *  independent id counters but share the selectedElements set, so ids kept
   *  across that boundary would be reinterpreted as the other entity type
   *  (wrong highlight, wrong Delete target). */
  /*
   * The member selection set aside while shells are picked, and given back when members are again.
   * Crossing to shells must empty the shared set (above), but a reader moving between
   * Specifications › Members and Surfaces lost the members they had picked every time.
   * It is given back only to a mode that picks members, and a clear or a session reset drops it:
   * restored anywhere else, a member the reader had cleared — or another tab's member ids —
   * came back selected, and Delete removed them.
   */
  let elementsAside: Set<number> | null = null;
  const PICKS_MEMBERS: ReadonlySet<SelectMode> = new Set<SelectMode>(['elements', 'stress']);
  function applySelectMode(v: SelectMode) {
    if (v !== selectMode && v === 'shells') {
      elementsAside = selectedElements.size ? new Set(selectedElements) : null;
      selectedElements = new Set();
    } else if (v !== selectMode && selectMode === 'shells') {
      selectedElements = PICKS_MEMBERS.has(v) && elementsAside ? elementsAside : new Set();
      elementsAside = null;
    }
    selectMode = v;
    // The set follows the primary kind whenever multi is off, so the two can
    // never disagree about what a single-kind selection means.
    if (!multiKindSelect) selectKinds = new Set([v]);
    else selectKinds = new Set([...selectKinds, v]);
  }

  /**
   * In PRO, what is selected of a kind no longer armed is let go when the kinds are changed by
   * hand: Multi turned off, a kind ticked off or switched to in the selection panel, the kind set
   * by a panel or a table row (`PickKind`, the tables). Left lit, a support selected with Multi on
   * stayed selected after Multi went off, out of the panel's sight, and the next Delete removed
   * it. A tab that switches the kind (`proActiveTab`, `specSection`) keeps the selection: the
   * context menu selects a node and opens the supports or loads card on it. Basic keeps #264's
   * behaviour.
   */
  function dropUnarmed() {
    if (analysisMode !== 'pro') return;
    const takes = (k: SelectMode) => (multiKindSelect ? selectKinds.has(k) : selectMode === k);
    if (!takes('nodes') && selectedNodes.size) selectedNodes = new Set();
    if (!takes('elements') && !takes('stress') && selectedElements.size) selectedElements = new Set();
    if (!takes('shells') && selectedShells.size) setShells(new Set());
    if (!takes('supports') && selectedSupports.size) selectedSupports = new Set();
    if (!takes('loads') && selectedLoads.size) selectedLoads = new Set();
  }

  return {
    get loadCasesEnabled() { return loadCasesEnabled; },
    set loadCasesEnabled(v: boolean) { loadCasesEnabled = v; },
    /** Whether load cases show at all: always in PRO and EDU, in Basic when switched on. */
    get showLoadCasePicker() { return analysisMode === 'pro' || analysisMode === 'edu' || loadCasesEnabled; },
    get eduInBasic() { return eduInBasic; },
    set eduInBasic(v: boolean) {
      eduInBasic = v;
      try { localStorage.setItem('stabileo-edu-in-basic', v ? '1' : '0'); } catch { /* private mode */ }
    },

    get buildingDesignInputsAvailable() { return reinforcementSheets() || designInPro; },
    get designInPro() { return designInPro; },
    set designInPro(v: boolean) {
      if (v && !designStageOffered()) return;
      designInPro = v;
      try { localStorage.setItem('stabileo-design-in-pro', v ? '1' : '0'); } catch { /* private mode */ }
    },
    /**
     * Design on for this session only, the browser's setting untouched. Called from the reader's
     * own answer to a link that names a place of design (`askDesignForLink`), never by the link.
     */
    designForSession() { designInPro = designStageOffered(); },

    get moveMode() { return moveMode; },
    set moveMode(v: 'view' | 'nodes') { moveMode = v; },

    get currentTool() { return currentTool; },
    /**
     * Arming a tool is a MODE change, so it carries the rule with it.
     *
     * The rule — that building and reading results are exclusive — lived in the
     * callers, and there turned out to be six of them: the ribbon, the results
     * toolbar, the floating tools, the keyboard shortcuts, the data tabs and
     * the selected-entity panel. Two coordinated. The other four armed a tool
     * and left whatever diagram was on screen exactly where it was, so the app
     * claimed you were placing nodes on a moment diagram — which is what a user
     * kept seeing.
     *
     * Putting it here makes it unevadable. The dependency is inverted through a
     * hook rather than importing the results store, which would make the two
     * import each other.
     */
    set currentTool(v: Tool) {
      // Only the plane view drags nodes; asked for in space (a shortcut, a remembered Move), it pans.
      if (v === 'moveNodes' && is3DWorkspace(analysisMode)) { v = 'pan'; moveMode = 'view'; }
      currentTool = v;
      /*
       * Drawing a plate in PRO is a corner pick, not a pointer tool, so picking any tool (from the
       * ribbon, a Draw button, Escape) left it running, with its bar, under the new one. Any tool
       * ends it, as it ends drawing nodes or members.
       */
      if (analysisMode === 'pro' && shellNodePick.target === 'quad' && (shellNodePick.active || shellNodePick.picked.length > 0)) {
        shellNodePick = { active: false, target: null, picked: [], capacity: 0 };
      }
      if (EDIT_TOOLS.includes(v)) _onEditToolArmed?.();
    },

    get supportType() { return supportType; },
    set supportType(v: SupportTool) { supportType = v; },

    get loadType() { return loadType; },
    set loadType(v: LoadTool) { loadType = v; },

    get nodalLoadDir() { return nodalLoadDir; },
    set nodalLoadDir(v: NodalLoadDir) { nodalLoadDir = v; },

    get loadValue() { return loadValue; },
    set loadValue(v: number) { loadValue = v; },

    get loadValueJ() { return loadValueJ; },
    set loadValueJ(v: number) { loadValueJ = v; },

    get distLoadPartial() { return distLoadPartial; },
    set distLoadPartial(v: boolean) { distLoadPartial = v; },
    get distLoadFrom() { return distLoadFrom; },
    set distLoadFrom(v: number | null) { distLoadFrom = v; },
    get distLoadTo() { return distLoadTo; },
    set distLoadTo(v: number | null) { distLoadTo = v; },

    get springKx() { return springKx; },
    set springKx(v: number) { springKx = v; },
    get springKy() { return springKy; },
    set springKy(v: number) { springKy = v; },
    get springKz() { return springKz; },
    set springKz(v: number) { springKz = v; },

    get supportDx() { return supportDx; },
    set supportDx(v: number) { supportDx = v; },
    get supportDy() { return supportDy; },
    set supportDy(v: number) { supportDy = v; },
    get supportDrz() { return supportDrz; },
    set supportDrz(v: number) { supportDrz = v; },

    get supportIsGlobal() { return supportIsGlobal; },
    set supportIsGlobal(v: boolean) { supportIsGlobal = v; },
    get supportDirection() { return supportDirection; },
    set supportDirection(v: 'x' | 'y') { supportDirection = v; },
    get supportAngle() { return supportAngle; },
    set supportAngle(v: number) { supportAngle = v; },

    get thermalDT() { return thermalDT; },
    set thermalDT(v: number) { thermalDT = v; },
    get thermalDTg() { return thermalDTg; },
    set thermalDTg(v: number) { thermalDTg = v; },

    get loadAngle() { return loadAngle; },
    set loadAngle(v: number) { loadAngle = v; },
    get loadIsGlobal() { return loadIsGlobal; },
    set loadIsGlobal(v: boolean) { loadIsGlobal = v; },

    get gridSize() { return gridSize; },
    set gridSize(v: number) { gridSize = v; },

    get snapToGrid() { return snapToGrid; },
    set snapToGrid(v: boolean) { snapToGrid = v; },

    get showGrid() { return showGrid; },
    set showGrid(v: boolean) { showGrid = v; },

    get autoSplitOnNodePlace() { return autoSplitOnNodePlace; },
    set autoSplitOnNodePlace(v: boolean) { autoSplitOnNodePlace = v; },

    get zoom() { return zoom; },
    set zoom(v: number) { zoom = clampZoom2D(v); },

    get panX() { return panX; },
    set panX(v: number) { panX = v; },

    get panY() { return panY; },
    set panY(v: number) { panY = v; },

    /** Register the reaction to arming a build tool. Called once, at startup. */
    onEditToolArmed(fn: () => void) { _onEditToolArmed = fn; },

    get selectMode() { return selectMode; },
    set selectMode(v: SelectMode) { applySelectMode(v); dropUnarmed(); },

    get multiKindSelect() { return multiKindSelect; },
    /**
     * Turning it OFF collapses to the primary kind rather than to whatever
     * happens to be first in the set: the user picked that one, and a setting
     * that resets to something else on being switched off is a setting that
     * loses work.
     */
    set multiKindSelect(v: boolean) {
      multiKindSelect = v;
      if (!v) { selectKinds = new Set([selectMode]); dropUnarmed(); }
    },

    get selectKinds() { return selectKinds; },

    /** Whether a click or a drag currently picks up this kind of thing. */
    selectsKind(k: SelectMode): boolean {
      return multiKindSelect ? selectKinds.has(k) : selectMode === k;
    },

    /**
     * Add or remove a kind, only meaningful while multi is on.
     *
     * Refuses to remove the last one: a selection tool that selects nothing is
     * not a mode, it is a broken tool, and the user would have to guess that
     * ticking something is what brings it back.
     */
    toggleSelectKind(k: SelectMode): void {
      if (!multiKindSelect) { applySelectMode(k); dropUnarmed(); return; }
      // From All, a kind pressed is the kind wanted: it narrows to that one, not to all but it.
      const every: SelectMode[] = analysisMode === 'pro' ? ['elements', 'nodes', 'shells', 'supports', 'loads'] : ['elements', 'nodes', 'supports', 'loads'];
      if (every.every((x) => selectKinds.has(x))) { multiKindSelect = false; applySelectMode(k); dropUnarmed(); return; }
      const next = new Set(selectKinds);
      if (next.has(k)) {
        if (next.size === 1) return;
        next.delete(k);
        if (selectMode === k) selectMode = [...next][0];
      } else {
        next.add(k);
      }
      selectKinds = next;
      dropUnarmed();
    },

    /** Every kind on, the primary kept: "select everything" in one press. */
    selectAllKinds(kinds: readonly SelectMode[]): void {
      if (kinds.length === 0) return;
      multiKindSelect = true;
      selectKinds = new Set(kinds);
      if (!selectKinds.has(selectMode)) selectMode = kinds[0];
      dropUnarmed();
    },

    allKindsOn(kinds: readonly SelectMode[]): boolean {
      return multiKindSelect && kinds.every((k) => selectKinds.has(k));
    },

    /** All on, or back to the primary kind alone when they already are. */
    toggleAllKinds(kinds: readonly SelectMode[]): void {
      if (this.allKindsOn(kinds)) this.multiKindSelect = false;
      else this.selectAllKinds(kinds);
    },

    get selectedNodes() { return selectedNodes; },
    get selectedElements() { return selectedElements; },
    get selectedLoads() { return selectedLoads; },
    set selectedLoads(v: Set<number>) { selectedLoads = v; },
    clearSelectedLoads() { selectedLoads = new Set(); },
    deleteSelectedLoad(id: number) {
      const s = new Set(selectedLoads);
      s.delete(id);
      selectedLoads = s;
    },

    get selectedSupports() { return selectedSupports; },
    /**
     * Settable, like `selectedLoads` beside it.
     *
     * Box select needs to hand back a whole set at once; without a setter the
     * only way in was one-at-a-time through `selectSupport`, which clears the
     * others unless shift is held and would make a marquee select exactly one.
     */
    set selectedSupports(v: Set<number>) { selectedSupports = v; },
    clearSelectedSupports() { selectedSupports = new Set(); },
    get selectedShells() { return selectedShells; },
    get selectedPlates() { return selectedPlates; },
    get shellPickScope() { return shellPickScope; },
    get memberPickScope() { return memberPickScope; },
    set memberPickScope(v: 'piece' | 'segment') { memberPickScope = v; },
    /** Select several members by a click: a whole piece (`store/curved-members.ts`). */
    selectElements(ids: readonly number[], addToSelection = false) {
      elementSelectionManual = true;
      if (addToSelection) { selectedElements = new Set([...selectedElements, ...ids]); return; }
      selectedNodes = new Set();
      selectedElements = new Set(ids);
      setShells(new Set());
    },
    get platesShowMesh() { return unifiedPlates() ? platesShowMesh : platesShowMesh ?? true; },
    set platesShowMesh(v: boolean | null) { platesShowMesh = v; },
    set shellPickScope(v: 'plate' | 'element') { shellPickScope = v; },
    /** How the store finds a plate's shells; set once by `physical-plates.ts`. */
    setPlateShellResolver(fn: (id: number) => string[]) { plateShells = fn; },
    /** Select physical plates whole: each one and its mesh, if it has one. */
    selectPlates(ids: readonly number[], addToSelection = false) {
      const plates = new Set(addToSelection ? [...selectedPlates, ...ids] : ids);
      const keys = new Set(addToSelection ? selectedShells : []);
      for (const id of ids) for (const k of plateShells?.(id) ?? []) keys.add(k);
      if (!addToSelection) {
        selectedNodes = new Set();
        selectedElements = new Set();
        selectedSupports = new Set();
        selectedLoads = new Set();
      }
      selectedPlates = plates;
      setShells(keys, true);
    },

    get mouseX() { return mouseX; },
    get mouseY() { return mouseY; },
    get worldX() { return worldX; },
    get worldY() { return worldY; },

    get editingNodeId() { return editingNodeId; },
    set editingNodeId(v: number | null) { editingNodeId = v; },
    get editingElementId() { return editingElementId; },
    set editingElementId(v: number | null) { editingElementId = v; },
    get editScreenPos() { return editScreenPos; },
    set editScreenPos(v: { x: number; y: number }) { editScreenPos = v; },
    get showDataTable() { return showDataTable; },
    set showDataTable(v: boolean) { showDataTable = v; },

    get editingMaterialId() { return editingMaterialId; },
    set editingMaterialId(v: number | null) { editingMaterialId = v; },
    get editingSectionId() { return editingSectionId; },
    set editingSectionId(v: number | null) { editingSectionId = v; },

    get workingPlane() { return workingPlane; },
    set workingPlane(v: 'XZ' | 'XY' | 'YZ') { workingPlane = v; },

    /** Snap world coordinates to 3D grid */
    snapWorld3D(wx: number, wy: number, wz: number): { x: number; y: number; z: number } {
      const snap = analysisMode === 'pro' ? snapToGrid3D_pro : snapToGrid3D_basic;
      const grid = analysisMode === 'pro' ? showGrid3D_pro : showGrid3D_basic;
      const g = analysisMode === 'pro' ? gridSize3D_pro : gridSize3D_basic;
      if (!snap || !grid) return { x: wx, y: wy, z: wz };
      return {
        x: Math.round(wx / g) * g,
        y: Math.round(wy / g) * g,
        z: Math.round(wz / g) * g,
      };
    },

    get duplicateAxis() { return duplicateAxis; },
    set duplicateAxis(v: 'x' | 'y' | 'z') { duplicateAxis = v; },
    get duplicateDistance() { return duplicateDistance; },
    set duplicateDistance(v: number) { duplicateDistance = v; },

    get showNodeLabels() { return showNodeLabels; },
    set showNodeLabels(v: boolean) { showNodeLabels = v; },

    get showResultLegend() { return showResultLegend; },
    set showResultLegend(v: boolean) {
      showResultLegend = v;
      try { localStorage.setItem('stabileo-result-legend', v ? '1' : '0'); } catch { /* private mode */ }
    },
    get showElementLabels() { return showElementLabels; },
    set showElementLabels(v: boolean) { showElementLabels = v; },
    get showLengths() { return showLengths; },
    set showLengths(v: boolean) { showLengths = v; },
    get elementColorMode() { return elementColorMode; },
    set elementColorMode(v: ElementColorMode) { elementColorMode = v; },
    get showSupports() { return analysisMode === 'pro' ? showSupports_pro : showSupports_basic; },
    set showSupports(v: boolean) { if (analysisMode === 'pro') showSupports_pro = v; else showSupports_basic = v; },
    get labelScale() { return labelScale; },
    set labelScale(v: number) {
      labelScale = Math.max(LABEL_SCALE_RANGE[0], Math.min(LABEL_SCALE_RANGE[1], Number.isFinite(v) ? v : 1));
      if (hasLocalStorage()) { try { localStorage.setItem('stabileo-label-scale', String(labelScale)); } catch { /* private mode */ } }
    },
    labelScaleRange: LABEL_SCALE_RANGE,
    get nodeStyle3D() { return nodeStyle3D; },
    set nodeStyle3D(v: NodeStylePref) {
      nodeStyle3D = v;
      if (hasLocalStorage()) { try { localStorage.setItem('stabileo-node-style-3d', v); } catch { /* private mode */ } }
    },
    get panelScrollbars() { return panelScrollbars; },
    set panelScrollbars(v: boolean) {
      panelScrollbars = v;
      if (hasLocalStorage()) { try { localStorage.setItem('stabileo-panel-scrollbars', v ? '1' : '0'); } catch { /* private mode */ } }
    },
    get showLoads() { return showLoads; },
    set showLoads(v: boolean) { showLoads = v; },
    get hideLoadsWithDiagram() { return hideLoadsWithDiagram; },
    set hideLoadsWithDiagram(v: boolean) { hideLoadsWithDiagram = v; },

    get showPrimarySelector() { return showPrimarySelector; },
    set showPrimarySelector(v: boolean) { showPrimarySelector = v; },
    get showSecondarySelector() { return showSecondarySelector; },
    set showSecondarySelector(v: boolean) { showSecondarySelector = v; },

    get renderMode3D() { return analysisMode === 'pro' ? renderMode3D_pro : renderMode3D_basic; },
    set renderMode3D(v: 'wireframe' | 'solid' | 'sections') {
      const m = (v as string) === 'physical' ? 'sections' : v;
      if (analysisMode === 'pro') renderMode3D_pro = m; else renderMode3D_basic = m;
    },
    get smoothOrbit3D() { return smoothOrbit3D; },
    set smoothOrbit3D(v: boolean) { smoothOrbit3D = v; },

    get momentStyle3D() { return analysisMode === 'pro' ? momentStyle3D_pro : momentStyle3D_basic; },
    set momentStyle3D(v: 'double-arrow' | 'curved') { if (analysisMode === 'pro') momentStyle3D_pro = v; else momentStyle3D_basic = v; },

    get cameraMode3D() { return cameraMode3D; },
    set cameraMode3D(v: 'perspective' | 'orthographic') { cameraMode3D = v; },
    get planView3D() { return planView3D; },
    set planView3D(v: boolean) { planView3D = v; },
    get planCutZ() { return planCutZ; },
    set planCutZ(v: number | null) { planCutZ = v; },
    get planBelow() { return planBelow; },
    set planBelow(v: 'hidden' | 'ghost') { planBelow = v; },
    get planRotation() { return planRotation; },
    set planRotation(v: number) { planRotation = ((Math.round(v / 90) * 90) % 360 + 360) % 360; },
    get dragMode3D() { return dragMode3D; },
    set dragMode3D(v: 'orbit' | 'slide') { dragMode3D = v; },

    get clippingEnabled() { return clippingEnabled; },
    set clippingEnabled(v: boolean) { clippingEnabled = v; },
    get clippingAxis() { return clippingAxis; },
    set clippingAxis(v: 'x' | 'y' | 'z') { clippingAxis = v; },
    get clippingPosition() { return clippingPosition; },
    set clippingPosition(v: number) { clippingPosition = v; },


    get includeSelfWeight() {
      if (analysisMode === 'pro') return selfWeightPro;
      if (analysisMode === 'edu') return selfWeightEducativo;
      return selfWeightBasico;
    },
    set includeSelfWeight(v: boolean) {
      selfWeightMark = ++selfWeightMarks;
      if (analysisMode === 'pro') selfWeightPro = v;
      else if (analysisMode === 'edu') selfWeightEducativo = v;
      else selfWeightBasico = v;
    },

    /**
     * The load case Basic's self-weight goes in (Loads › Combinations). Null:
     * the first dead-load case, or the first case when there is none. Once, in
     * one case: with two dead-load cases it is no longer counted in both.
     * Saved with the project, and reset for a new one.
     */
    get distLoadFrame3D() { return distLoadFrame3D; },
    set distLoadFrame3D(v: 'global' | 'local' | 'projected') { distLoadFrame3D = v; },
    get selfWeightCaseId() { return selfWeightCaseId; },
    set selfWeightCaseId(v: number | null) { selfWeightMark = ++selfWeightMarks; selfWeightCaseId = v; },
    /**
     * A number never used before, taken each time self-weight or its case is set, by anyone, and
     * when the workspace starts reading another toggle. A tab brings its own back, and one kept
     * from an earlier session is never handed out again here. The undo step of an applied draft
     * keeps it to tell whether the setting is still as the draft left it.
     */
    get selfWeightMark() { return selfWeightMark; },
    set selfWeightMark(v: number) { selfWeightMark = v; selfWeightMarks = Math.max(selfWeightMarks, v); },

    get elementCreateType() { return elementCreateType; },
    set elementCreateType(v: 'frame' | 'truss') { elementCreateType = v; },

    get memberDrawMode() { return memberDrawMode; },
    set memberDrawMode(v: 'single' | 'polyline') { memberDrawMode = v; },
    /** The mode the member tool actually draws in (see memberDrawMode). */
    get showMemberDimensions() { return showMemberDimensions; },
    set showMemberDimensions(v: boolean) {
      showMemberDimensions = v;
      if (hasLocalStorage()) { try { localStorage.setItem('stabileo-member-dims', String(v)); } catch { /* private mode */ } }
    },
    get memberChains() { return analysisMode !== 'pro' && memberDrawMode === 'polyline'; },

    get elementMode() { return elementMode; },
    set elementMode(v: ElementMode) { elementMode = v; },

    get nodeMode() { return nodeMode; },
    set nodeMode(v: NodeMode) { nodeMode = v; },
    get jointType() { return jointType; },
    set jointType(v: JointType) { jointType = v; },
    get jointAxis() { return jointAxis; },
    set jointAxis(v: JointAxisMode) { jointAxis = v; },
    get jointDof3d() { return jointDof3d; },
    set jointDof3d(v: boolean[]) { jointDof3d = v; },
    toggleJointDof3d(i: number) { const next = [...jointDof3d]; next[i] = !next[i]; jointDof3d = next; },
    get despieceVectorMode() { return despieceVectorMode; },
    set despieceVectorMode(v: 'all' | 'members' | 'nodes') { despieceVectorMode = v; },
    get despieceBasis() { return despieceBasis; },
    set despieceBasis(v: 'local' | 'global') { despieceBasis = v; },
    get despieceVectorSize() { return despieceVectorSize; },
    set despieceVectorSize(v: number) { despieceVectorSize = Math.max(0.5, Math.min(2, v)); },
    get despieceLabelSize() { return despieceLabelSize; },
    set despieceLabelSize(v: number) { despieceLabelSize = Math.max(0.6, Math.min(2, v)); },
    get despieceCombineVectors() { return despieceCombineVectors; },
    set despieceCombineVectors(v: boolean) { despieceCombineVectors = v; },
    get despieceLoadMode() { return despieceLoadMode; },
    set despieceLoadMode(v: 'off' | 'resultant' | 'all') { despieceLoadMode = v; },
    get jointSceneEmptyReasons() { return jointSceneEmptyReasons; },
    set jointSceneEmptyReasons(v: string[]) { jointSceneEmptyReasons = v; },
    get despieceInspect() { return despieceInspect; },
    set despieceInspect(v: { type: 'node' | 'member'; id: number } | null) { despieceInspect = v; },

    get activeLoadCaseId() { return activeLoadCaseId; },
    set activeLoadCaseId(v: number) { activeLoadCaseId = v; },

    get ilQuantity() { return ilQuantity; },
    set ilQuantity(v: ILQuantity) { ilQuantity = v; },
    get ilDirection() { return ilDirection; },
    set ilDirection(v: 'vertical' | 'horizontal') { ilDirection = v; },

    get showHelp() { return showHelp; },
    set showHelp(v: boolean) { showHelp = v; },

    get embedMode() { return embedMode; },
    set embedMode(v: boolean) { embedMode = v; },
    get viewerMode() { return viewerMode; },
    set viewerMode(v: boolean) { viewerMode = v; },

    get showFloatingTools() { return showFloatingTools; },
    set showFloatingTools(v: boolean) {
      showFloatingTools = v;
      if (hasLocalStorage()) localStorage.setItem('stabileo-floating-tools', String(v));
    },

    get floatingToolsRows() { return floatingToolsRows; },
    set floatingToolsRows(v: number) { floatingToolsRows = v; },

    /** Top offset (px) for viewport overlay buttons (zoom, camera controls, clip panel) */
    get floatingToolsTopOffset(): number {
      /*
       * Basic does not mount FloatingTools at any width.
       *
       * The offset exists to clear a strip that FLOATS OVER the canvas. Basic's
       * commands are on the ribbon, which sits above the viewport and takes its
       * own space, so there is nothing here to clear — but `showFloatingTools`
       * is a persisted user setting rather than a statement about what is
       * mounted, and it stays true from whenever the strip was last used. The
       * result was the zoom and camera buttons hanging 44 px below the top of a
       * canvas with nothing above them.
       */
      // `appMode === 'basico'`, spelled from the local it derives from.
      if (analysisMode !== 'pro' && analysisMode !== 'edu') return 12;
      if (!showFloatingTools) return 12;
      // rows=1 → 56px (main bar only), rows=2 → 86px, rows=3 → 116px
      return 12 + 44 + (floatingToolsRows - 1) * 30;
    },

    get showTooltips() { return showTooltips; },
    set showTooltips(v: boolean) {
      showTooltips = v;
      if (hasLocalStorage()) localStorage.setItem('stabileo-tooltips', String(v));
    },

    get phoneBarSide() { return phoneBarSide; },
    set phoneBarSide(v: PhoneBarSide) {
      phoneBarSide = v;
      if (hasLocalStorage()) localStorage.setItem('stabileo-phone-bar', v);
    },

    get touchDensity() { return touchDensity; },
    set touchDensity(v: TouchDensity) {
      touchDensity = v;
      if (hasLocalStorage()) localStorage.setItem('stabileo-touch-density', v);
      applyTouchDensity();
    },

    get showHelpPanel() { return showHelpPanel; },
    set showHelpPanel(v: boolean) {
      showHelpPanel = v;
      if (hasLocalStorage()) localStorage.setItem('stabileo-help-panel', String(v));
    },

    get showWhatIf() { return showWhatIf; },
    set showWhatIf(v: boolean) { showWhatIf = v; },

    get showKinematicPanel() { return showKinematicPanel; },
    set showKinematicPanel(v: boolean) { showKinematicPanel = v; },

    get unitSystem() { return unitSystem; },
    set unitSystem(v: UnitSystem) {
      unitSystem = v;
      if (hasLocalStorage()) localStorage.setItem('stabileo-unitSystem', v);
    },

    // Mobile responsive
    get isMobile() { return windowWidth < 768; },
    /** Phones in landscape are tablet-wide but too short for the tab strip. */
    get compactTabs() { return windowWidth < 768 || (coarsePointer && windowHeight < 500); },
    get windowHeight() { return windowHeight; },
    set windowHeight(h: number) { windowHeight = h; },
    set coarsePointer(v: boolean) { coarsePointer = v; },
    get windowWidth() { return windowWidth; },
    set windowWidth(w: number) { windowWidth = w; },
    get rightDrawerOpen() { return rightDrawerOpen; },
    set rightDrawerOpen(v: boolean) { rightDrawerOpen = v; },
    get mobileResultsPanelOpen() { return mobileResultsPanelOpen; },
    set mobileResultsPanelOpen(v: boolean) { mobileResultsPanelOpen = v; },
    get rightSidebarOpen() { return rightSidebarOpen; },
    set rightSidebarOpen(v: boolean) { rightSidebarOpen = v; },
    get proPanelVisible() { return proPanelVisible; },
    set proPanelVisible(v: boolean) { proPanelVisible = v; },
    get proPanelWidth() { return Math.max(360, shellLayout.panelWidth); },
    set proPanelWidth(v: number) { shellLayout.panelWidth = v; },
    get proActiveTab() { return proActiveTab; },
    set proActiveTab(v: string) {
      if (v === 'rcSheets' && !__PUBLIC_FEATURES__.proRcSheets) return;
      // Constraints and connectors are edited in Specifications › Links; the old destination
      // still leads there.
      if (v === 'constraints') { specSection = 'links'; v = 'specifications'; }
      // The physical elements are a part of Specifications, the first.
      if (v === 'physical') { specSection = 'physical'; v = 'specifications'; }
      proActiveTab = v;
      if (v === 'specifications') { applySelectMode(SPEC_SELECT[specSection]); return; }
      // Auto-align selectMode when entering a geometry subsection so that
      // row-click selection targets the correct entity class.
      if (v === 'nodes') applySelectMode('nodes');
      else if (v === 'elements') applySelectMode('elements');
      else if (v === 'shells') applySelectMode('shells');
      else if (v === 'supports') applySelectMode('supports');
      else if (v === 'loads') applySelectMode('loads');
    },
    get specSection() { return specSection; },
    set specSection(v: SpecSection) {
      if (v === 'placement' && !reinforcementSheets()) return;
      specSection = v;
      if (proActiveTab === 'specifications') applySelectMode(SPEC_SELECT[v]);
    },
    get aiDrawerOpen() { return aiDrawerOpen; },
    set aiDrawerOpen(v: boolean) { aiDrawerOpen = v; },

    get contextMenu() { return contextMenu; },
    set contextMenu(v: { x: number; y: number; nodeId?: number; elementId?: number } | null) { contextMenu = v; },

    get toasts() { return toasts; },
    /** `sticky`: kept until it is acted on or dismissed, for a question the reader has to answer. */
    toast(message: string, type: 'success' | 'error' | 'info' = 'info', actionId?: string, sticky = false) {
      const at = unifiedPlates() ? toasts.findIndex(t => t.message === message && t.type === type) : -1;
      if (at >= 0) { actionId ??= toasts[at]!.actionId; toasts.splice(at, 1); }
      const id = ++toastCounter;
      const same = toasts.findIndex(t => t.message === message && t.type === type && t.actionId === actionId);
      if (same >= 0) toasts.splice(same, 1);
      toasts.push({ id, message, type, actionId });
      if (sticky) return;
      setTimeout(() => {
        const idx = toasts.findIndex(t => t.id === id);
        if (idx >= 0) toasts.splice(idx, 1);
      }, actionId || type === 'error' ? 8000 : 4000);
    },
    /** Takes back the toasts that say only this: what a card that stays says in their place. */
    dismissToastsSaying(message: string) {
      for (let i = toasts.length - 1; i >= 0; i--) if (toasts[i]!.message === message && !toasts[i]!.actionId) toasts.splice(i, 1);
    },
    dismissToast(id: number) {
      const idx = toasts.findIndex(t => t.id === id);
      if (idx >= 0) toasts.splice(idx, 1);
    },

    _setReleaseLiveScreen(fn: () => void) { releaseLiveScreen = fn; },
    get liveCalc() { return liveCalc; },
    set liveCalc(v: boolean) {
      liveCalc = v;
      if (!v) releaseLiveScreen?.();
      if (hasLocalStorage()) localStorage.setItem('liveCalc', String(v));
    },
    get liveCalcError() { return liveCalcError; },
    set liveCalcError(v: string | null) { liveCalcError = v; },

    get analysisMode() { return analysisMode; },
    /** Basic 3D or PRO: see `is3DWorkspace`. */
    get is3DWorkspace() { return is3DWorkspace(analysisMode); },
    set analysisMode(v: AnalysisMode) {
      // The union says nothing at runtime, and the value often comes from outside
      // the program (a link, a .ded, an autosave, a tab). Every reader compares it
      // with `===`, so a string outside the union would leave the app in none of
      // its modes: keep the current one instead.
      if (!isAnalysisMode(v)) return;
      if (selfWeightToggleOf(v) !== selfWeightToggleOf(analysisMode)) selfWeightMark = ++selfWeightMarks;
      analysisMode = v;
      // Dragging nodes is the plane view's alone: a space workspace has no such pointer.
      if (is3DWorkspace(v) && currentTool === 'moveNodes') { currentTool = 'pan'; moveMode = 'view'; }
      this.choosePresentation3D();
    },
    /**
     * A flat 2D model in a space workspace stands upright in the XZ plane instead of lying on XY;
     * anything else is shown as stored. For a mode switch, and for an undo to a step taken in 2D.
     */
    choosePresentation3D() {
      viewportPresentation3D = is3DWorkspace(analysisMode) && _isModelFlat2D?.() === true ? 'upright2dIn3d' : 'native3d';
    },
    _setModelFlatnessProvider(fn: () => boolean) { _isModelFlat2D = fn; },
    get drawPlane2D() { return analysisPlane2D ?? 'xy'; },
    set drawPlane2D(v: DrawPlane) { analysisPlane2D = v; },
    get analysisPlane2D() { return analysisPlane2D; },
    set analysisPlane2D(v: DrawPlane | undefined) { analysisPlane2D = v; },
    get switchTo2DPrompt() { return switchTo2DPrompt; },
    set switchTo2DPrompt(v: boolean) { switchTo2DPrompt = v; },
    get simplified2DMode() { return simplified2DMode; },
    set simplified2DMode(v: boolean) { simplified2DMode = v; },
    get simplified2DStats() { return simplified2DStats; },
    set simplified2DStats(v: typeof simplified2DStats) { simplified2DStats = v; },
    get viewportPresentation3D() { return viewportPresentation3D; },
    set viewportPresentation3D(v: ViewportPresentation3D) { viewportPresentation3D = v; },
    useNative3DPresentation() { viewportPresentation3D = 'native3d'; },
    useUpright2DIn3DPresentation() { viewportPresentation3D = 'upright2dIn3d'; },

    /** Top-level app mode derived from analysisMode */
    get appMode(): 'basico' | 'educativo' | 'pro' {
      if (analysisMode === 'pro') return 'pro';
      if (analysisMode === 'edu') return 'educativo';
      return 'basico';
    },

    // 3D-specific getters/setters
    get nodalLoadDir3D() { return nodalLoadDir3D; },
    set nodalLoadDir3D(v: NodalLoadDir3D) { nodalLoadDir3D = v; },
    get loadValueZ() { return loadValueZ; },
    set loadValueZ(v: number) { loadValueZ = v; },
    get loadValueZJ() { return loadValueZJ; },
    set loadValueZJ(v: number) { loadValueZJ = v; },
    get loadValueY3D() { return loadValueY3D; },
    set loadValueY3D(v: number) { loadValueY3D = v; },
    get loadValueYJ3D() { return loadValueYJ3D; },
    set loadValueYJ3D(v: number) { loadValueYJ3D = v; },
    get supportType3D() { return supportType3D; },
    set supportType3D(v: SupportTool3D) { supportType3D = v; },
    get springKrx() { return springKrx; },
    set springKrx(v: number) { springKrx = v; },
    get springKry() { return springKry; },
    set springKry(v: number) { springKry = v; },
    get springKrz() { return springKrz; },
    set springKrz(v: number) { springKrz = v; },
    get supportDz() { return supportDz; },
    set supportDz(v: number) { supportDz = v; },
    get supportDrx() { return supportDrx; },
    set supportDrx(v: number) { supportDrx = v; },
    get supportDry() { return supportDry; },
    set supportDry(v: number) { supportDry = v; },
    // Per-DOF support creation state (3D)
    get supportFrame3D() { return supportFrame3D; },
    set supportFrame3D(v: 'global' | 'local') { supportFrame3D = v; },
    get sup3dTx() { return sup3dTx; },
    set sup3dTx(v: boolean) { sup3dTx = v; },
    get sup3dTy() { return sup3dTy; },
    set sup3dTy(v: boolean) { sup3dTy = v; },
    get sup3dTz() { return sup3dTz; },
    set sup3dTz(v: boolean) { sup3dTz = v; },
    get sup3dRx() { return sup3dRx; },
    set sup3dRx(v: boolean) { sup3dRx = v; },
    get sup3dRy() { return sup3dRy; },
    set sup3dRy(v: boolean) { sup3dRy = v; },
    get sup3dRz() { return sup3dRz; },
    set sup3dRz(v: boolean) { sup3dRz = v; },
    get sup3dKx() { return sup3dKx; },
    set sup3dKx(v: number) { sup3dKx = v; },
    get sup3dKy() { return sup3dKy; },
    set sup3dKy(v: number) { sup3dKy = v; },
    get sup3dKz() { return sup3dKz; },
    set sup3dKz(v: number) { sup3dKz = v; },
    get sup3dKrx() { return sup3dKrx; },
    set sup3dKrx(v: number) { sup3dKrx = v; },
    get sup3dKry() { return sup3dKry; },
    set sup3dKry(v: number) { sup3dKry = v; },
    get sup3dKrz() { return sup3dKrz; },
    set sup3dKrz(v: number) { sup3dKrz = v; },
    /** Set per-DOF preset for 3D support creation */
    setSupport3DPreset(preset: 'fixed' | 'pinned' | 'spring') {
      if (preset === 'fixed') {
        sup3dTx = true; sup3dTy = true; sup3dTz = true;
        sup3dRx = true; sup3dRy = true; sup3dRz = true;
      } else if (preset === 'pinned') {
        sup3dTx = true; sup3dTy = true; sup3dTz = true;
        sup3dRx = false; sup3dRy = false; sup3dRz = false;
      } else {
        sup3dTx = false; sup3dTy = false; sup3dTz = false;
        sup3dRx = false; sup3dRy = false; sup3dRz = false;
      }
    },
    get nodeCreateZ() { return nodeCreateZ; },
    set nodeCreateZ(v: number) { nodeCreateZ = v; },
    get snapToAxes() { return snapToAxes; },
    set snapToAxes(v: boolean) { snapToAxes = v; },
    get osnapModes(): ReadonlySet<OsnapMode> { return osnapModes; },
    /** Turn one object snap on or off, and remember the choice. */
    toggleOsnap(m: OsnapMode) {
      const next = new Set(osnapModes);
      if (next.has(m)) next.delete(m); else next.add(m);
      osnapModes = next;
      try { localStorage.setItem(OSNAP_KEY, JSON.stringify([...next])); } catch { /* private mode */ }
    },
    /** Work on a level: new points land on its plane, and the grid is drawn there. */
    setActiveLevel(z: number) { nodeCreateZ = z; workingPlane = 'XY'; },

    get measureMode() { return measureMode; },
    set measureMode(v: boolean) { measureMode = v; },
    get measurePoints() { return measurePoints; },
    set measurePoints(v: Array<{x: number; y: number; z: number}>) { measurePoints = v; },

    get showAxes() { return showAxes; },
    set showAxes(v: boolean) { showAxes = v; },

    // Independent 3D visualization config — mode-aware getters route to Basic or PRO backing state
    get showGrid3D() { return analysisMode === 'pro' ? showGrid3D_pro : showGrid3D_basic; },
    set showGrid3D(v: boolean) { if (analysisMode === 'pro') showGrid3D_pro = v; else showGrid3D_basic = v; },
    get snapToGrid3D() { return analysisMode === 'pro' ? snapToGrid3D_pro : snapToGrid3D_basic; },
    set snapToGrid3D(v: boolean) { if (analysisMode === 'pro') snapToGrid3D_pro = v; else snapToGrid3D_basic = v; },
    get gridSize3D() { return analysisMode === 'pro' ? gridSize3D_pro : gridSize3D_basic; },
    set gridSize3D(v: number) { if (analysisMode === 'pro') gridSize3D_pro = v; else gridSize3D_basic = v; },
    get gridExtent3D() { return analysisMode === 'pro' ? gridExtent3D_pro : gridExtent3D_basic; },
    set gridExtent3D(v: number) { if (analysisMode === 'pro') gridExtent3D_pro = v; else gridExtent3D_basic = v; },
    /** Node ids off in every mode: what a loaded example opens with. */
    hideNodeIds(): void { showNodeLabels = false; showNodeLabels3D_basic = false; showNodeLabels3D_pro = false; },
    get showNodeLabels3D() { return analysisMode === 'pro' ? showNodeLabels3D_pro : showNodeLabels3D_basic; },
    set showNodeLabels3D(v: boolean) { if (analysisMode === 'pro') showNodeLabels3D_pro = v; else showNodeLabels3D_basic = v; },
    get showElementLabels3D() { return analysisMode === 'pro' ? showElementLabels3D_pro : showElementLabels3D_basic; },
    set showElementLabels3D(v: boolean) { if (analysisMode === 'pro') showElementLabels3D_pro = v; else showElementLabels3D_basic = v; },
    get showShellLabels3D() { return analysisMode === 'pro' ? showShellLabels3D_pro : showShellLabels3D_basic; },
    set showShellLabels3D(v: boolean) { if (analysisMode === 'pro') showShellLabels3D_pro = v; else showShellLabels3D_basic = v; },
    get showLengths3D() { return analysisMode === 'pro' ? showLengths3D_pro : showLengths3D_basic; },
    set showLengths3D(v: boolean) { if (analysisMode === 'pro') showLengths3D_pro = v; else showLengths3D_basic = v; },
    get loadArrowScale() { return loadArrowScale; },
    set loadArrowScale(v: number) {
      loadArrowScale = Number.isFinite(v) && v > 0 ? Math.min(20, v) : 1;
      if (hasLocalStorage()) { try { localStorage.setItem('stabileo-load-scale', String(loadArrowScale)); } catch { /* private mode */ } }
    },
    /** The Settings slider's reach; PRO's own list goes further, and the setter takes it. */
    loadArrowScaleRange: LOAD_SCALE_RANGE,
    get showLoads3D() { return analysisMode === 'pro' ? showLoads3D_pro : showLoads3D_basic; },
    set showLoads3D(v: boolean) { if (analysisMode === 'pro') showLoads3D_pro = v; else showLoads3D_basic = v; },
    get visibleLoadCases3D() { return analysisMode === 'pro' ? visibleLoadCases3D_pro : visibleLoadCases3D_basic; },
    set visibleLoadCases3D(v: number[] | null) { if (analysisMode === 'pro') visibleLoadCases3D_pro = v; else visibleLoadCases3D_basic = v; },
    get showAxes3D() { return analysisMode === 'pro' ? showAxes3D_pro : showAxes3D_basic; },
    set showAxes3D(v: boolean) { if (analysisMode === 'pro') showAxes3D_pro = v; else showAxes3D_basic = v; },
    get localAxesMode3D() { return analysisMode === 'pro' ? localAxesMode3D_pro : localAxesMode3D_basic; },
    set localAxesMode3D(v: LocalAxesDisplayMode) { if (analysisMode === 'pro') localAxesMode3D_pro = v; else localAxesMode3D_basic = v; },
    get shellAxesMode3D() { return analysisMode === 'pro' ? shellAxesMode3D_pro : shellAxesMode3D_basic; },
    set shellAxesMode3D(v: LocalAxesDisplayMode) { if (analysisMode === 'pro') shellAxesMode3D_pro = v; else shellAxesMode3D_basic = v; },

    get axisConvention3D() { return axisConvention3D; },
    set axisConvention3D(v: 'rightHand' | 'leftHand') { axisConvention3D = v; },

    // 3D camera state (persisted for tab switching)
    get cameraPosition3D() { return cameraPosition3D; },
    set cameraPosition3D(v: { x: number; y: number; z: number }) { cameraPosition3D = v; },
    get cameraOrthoZoom3D() { return cameraOrthoZoom3D; },
    set cameraOrthoZoom3D(v: number) { cameraOrthoZoom3D = v; },
    get cameraTarget3D() { return cameraTarget3D; },
    set cameraTarget3D(v: { x: number; y: number; z: number }) { cameraTarget3D = v; },

    get pendingSolveFromURL() { return pendingSolveFromURL; },
    set pendingSolveFromURL(v: string | null) { pendingSolveFromURL = v; },

    get continuousRendering() { return continuousRendering; },
    set continuousRendering(v: boolean) { continuousRendering = v; },

    setMouse(mx: number, my: number, wx: number, wy: number) {
      mouseX = mx;
      mouseY = my;
      worldX = wx;
      worldY = wy;
    },

    selectNode(id: number, addToSelection = false) {
      if (addToSelection) {
        selectedNodes = new Set([...selectedNodes, id]);
      } else {
        selectedNodes = new Set([id]);
        selectedElements = new Set();
        setShells(new Set());
        // Emptied element selection can't stay 'manual' — a stale true here
        // permanently suppresses the result-query highlight.
        elementSelectionManual = false;
      }
    },

    selectElement(id: number, addToSelection = false) {
      elementSelectionManual = true; // manual click selection
      if (addToSelection) {
        selectedElements = new Set([...selectedElements, id]);
      } else {
        selectedNodes = new Set();
        selectedElements = new Set([id]);
        setShells(new Set());
      }
    },

    // ─── Shell node-pick (viewport click → creator) ───
    get shellNodePick() { return shellNodePick; },
    /** Begin collecting `capacity` node clicks for a shell/mesh creator. */
    startShellNodePick(target: ShellPickTarget, capacity: number) {
      shellNodePick = { active: true, target, picked: [], capacity };
      selectedNodes = new Set();
      selectedElements = new Set();
      setShells(new Set());
    },
    /** Push a clicked node id into the active pick buffer (ignores duplicates).
     *  Auto-stops when capacity is reached. Highlights picked nodes. */
    pushShellNodePick(id: number) {
      if (!shellNodePick.active) return;
      if (shellNodePick.picked.includes(id)) return;
      const picked = [...shellNodePick.picked, id];
      const active = picked.length < shellNodePick.capacity;
      shellNodePick = { ...shellNodePick, picked, active };
      selectedNodes = new Set(picked); // visual feedback
    },
    cancelShellNodePick() {
      shellNodePick = { active: false, target: null, picked: [], capacity: 0 };
    },

    /** Select a shell (plate/quad). `key` is "p{id}" or "q{id}". */
    selectShell(key: string, addToSelection = false) {
      if (addToSelection) {
        setShells(new Set([...selectedShells, key]));
      } else {
        setShells(new Set([key]));
        selectedNodes = new Set();
        selectedElements = new Set();
        selectedSupports = new Set();
        selectedLoads = new Set();
      }
    },

    selectLoad(id: number, addToSelection = false) {
      if (!addToSelection) {
        selectedLoads = new Set([id]);
        selectedNodes = new Set();
        selectedElements = new Set();
        selectedSupports = new Set();
        setShells(new Set());
        elementSelectionManual = false;
      } else {
        selectedLoads = new Set([...selectedLoads, id]);
      }
    },

    selectSupport(id: number, addToSelection = false) {
      if (!addToSelection) {
        selectedSupports = new Set([id]);
        selectedNodes = new Set();
        selectedElements = new Set();
        selectedLoads = new Set();
        setShells(new Set());
        elementSelectionManual = false;
      } else {
        selectedSupports = new Set([...selectedSupports, id]);
      }
    },

    clearSelection() {
      elementSelectionManual = false;
      elementsAside = null;
      selectedNodes = new Set();
      selectedElements = new Set();
      selectedLoads = new Set();
      selectedSupports = new Set();
      setShells(new Set());
    },

    /** Bulk-set node and element selection. `manual` = true only for genuine
     *  manual element actions (box-select, element-row click); leave false for
     *  result/query/AI/diagnostic highlighting so local-axes "When selected"
     *  ignores it. */
    setSelection(nodes: Set<number>, elements: Set<number>, manual = false, shells: Set<string> = new Set()) {
      elementSelectionManual = manual;
      selectedNodes = nodes;
      selectedElements = elements;
      setShells(shells);
    },

    /** True only when the element selection came from a manual action. */
    get elementSelectionManual() { return elementSelectionManual; },
    /** Hand selection control back to result-query driving (call when the user
     *  interacts with the query controls). */
    releaseManualSelection() { elementSelectionManual = false; },

    /** Run `hook` on every session reset (tab switch, new project) — for session state kept
     *  outside this store, such as the selection history, which would otherwise hand back
     *  another project's ids. */
    onSessionReset(hook: () => void) { sessionResetHooks.add(hook); },

    /** Reset all transient/session state while preserving visualization settings */
    resetSession() {
      // Transient editing state → reset
      editingNodeId = null;
      editingElementId = null;
      editingMaterialId = null;
      editingSectionId = null;
      editScreenPos = { x: 0, y: 0 };
      contextMenu = null;
      showWhatIf = false;
      showKinematicPanel = false;
      mobileResultsPanelOpen = false;
      measureMode = false;
      measurePoints = [];
      liveCalcError = null;
      toasts = [];
      showHelp = false;
      currentTool = 'pan';
      pendingSolveFromURL = null;
      // Clear selection
      selectedNodes = new Set();
      selectedElements = new Set();
      selectedLoads = new Set();
      selectedSupports = new Set();
      setShells(new Set());
      elementsAside = null;
      for (const hook of sessionResetHooks) hook();
      // NOT reset: grid, showGrid, snapToGrid, zoom/pan, labels, analysisMode,
      // showNodeLabels, showElementLabels, showLengths, elementColorMode, showLoads,
      // unitSystem, embedMode, showFloatingTools, showTooltips, showHelpPanel, etc.
    },

    // Convert screen to world coordinates
    screenToWorld(sx: number, sy: number): { x: number; y: number } {
      const x = (sx - panX) / zoom;
      const y = -(sy - panY) / zoom; // Y is inverted
      return { x, y };
    },

    // Convert world to screen coordinates
    worldToScreen(wx: number, wy: number): { x: number; y: number } {
      const x = wx * zoom + panX;
      const y = -wy * zoom + panY; // Y is inverted
      return { x, y };
    },

    // Snap world coordinates to grid
    snapWorld(wx: number, wy: number): { x: number; y: number } {
      if (!snapToGrid || !showGrid) return { x: wx, y: wy };
      return {
        x: Math.round(wx / gridSize) * gridSize,
        y: Math.round(wy / gridSize) * gridSize,
      };
    },

    // Zoom to fit all nodes with padding
    zoomToFit(nodes: Iterable<{ x: number; y: number }>, canvasWidth: number, canvasHeight: number): void {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      let count = 0;
      for (const n of nodes) {
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
        count++;
      }
      if (count === 0) return;

      if (!(canvasWidth > 0 && canvasHeight > 0)) return;
      // A margin for distributed loads and labels: 120 px, or a sixth of a side
      // on a canvas too small for that (a phone in landscape), which left
      // nothing to frame in and fell to the farthest zoom.
      const availW = canvasWidth - 2 * Math.min(120, canvasWidth / 6);
      const availH = canvasHeight - 2 * Math.min(120, canvasHeight / 6);
      // A model with no width or no height (a beam, a column) frames on the other
      // dimension alone, filling the screen as it did; framing it as a square of
      // its length used half the width. A lone node has no size to frame: it
      // keeps the old framing, a metre across at most 200 px/m, so the next
      // click lands a grid square away.
      const span = Math.max(maxX - minX, maxY - minY);
      if (span < 1e-9) {
        zoom = clampZoom2D(Math.min(availW, availH, 200));
      } else {
        const fit = (avail: number, extent: number) => (extent > span * 1e-6 ? avail / extent : Infinity);
        zoom = clampZoom2D(Math.min(fit(availW, maxX - minX), fit(availH, maxY - minY)));
      }

      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      panX = canvasWidth / 2 - cx * zoom;
      panY = canvasHeight / 2 + cy * zoom; // Y inverted
    },
  };
}

export const uiStore = createUIStore();
