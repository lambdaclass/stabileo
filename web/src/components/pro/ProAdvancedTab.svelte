<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  import ModalResultsTable from './dynamics/ModalResultsTable.svelte';
  import { caseNameShown, combinationNameShown } from '../../lib/axes/case-names';
  import { axisName, signedModelName } from '../../lib/axes/display';
  import { axisNamesIn, planNamesIn } from '../../lib/axes/typed-frame';
  import KnownIssueResult from "../KnownIssueResult.svelte";
  import { knownIssueResultDisposition } from '../../lib/engine/known-issues';
  import { centerlineInput, meshedCenterlineInput, meshedDynamicInput } from '../../lib/store/dynamic-input';
  import { onMembers, onMemberNodes } from '../../lib/engine/eigen-mesh';
  import EigenDivisionsPicker from '../advanced/EigenDivisionsPicker.svelte';
  import { eigenDivisionsOf, EIGEN_DIVISIONS_RECOMMENDED, type EigenDivisions } from '../../lib/engine/analysis-settings';
  import type { Subdivision } from '../../lib/model/edit/analysis-subdivision';
  import { previewCodeSpectrum, spectrumFromProject } from '../../lib/store/spectrum-preview';
  import { lateralPatternLoads } from '../../lib/engine/pushover-pattern';
  import { incrementalOutcome, convergedPercent } from '../../lib/engine/incremental-outcome';
  import TimeHistoryPanel from './dynamics/TimeHistoryPanel.svelte';
  import ProMovingLoadsPanel from './ProMovingLoadsPanel.svelte';
  import ProStagedPanel from './ProStagedPanel.svelte';
  import { formatAmplitudeMm } from '../../lib/engine/pro-report';
  import BucklingCertificate from '../advanced/BucklingCertificate.svelte';
  import PDeltaCertificate from '../advanced/PDeltaCertificate.svelte';
  import FiniteSpectrumWarning from '../advanced/FiniteSpectrumWarning.svelte';
  import ModalCertificate from '../advanced/ModalCertificate.svelte';
  import HarmonicCertificate from '../advanced/HarmonicCertificate.svelte';
  import { densityRecord, modalUntilMass } from '../../lib/engine/dynamics/requests';
  import { modelStore, resultsStore, uiStore } from '../../lib/store';
  import { recheckStore } from '../../lib/store/recheck.svelte';
  import { engineStatus } from '../../lib/store/engine-status.svelte';
  import { engineForSolve } from '../../lib/engine/engine-for-solve';
  import { t, tp } from '../../lib/i18n';
  import { te, localizeEngineText } from '../../lib/i18n/engine-text';
  import { modelHasMemberOffsets } from '../../lib/engine/member-offsets';
  import { modelHasShellOffsets } from '../../lib/engine/shell-offsets';
  import { hasLoadCarrying3D } from '../../lib/engine/solver-service';
  import { plasticInput3D } from '../../lib/engine/plastic-moments';
  import { withNotionalLoads, notionalLoadsRefusal, plasticForSolve, pushoverNonSteel } from '../../lib/engine/advanced-analyses';
  import { caseSolverLoads3D } from '../../lib/engine/solver-service';
  import { pushoverFrames } from '../../lib/engine/pushover-curve';
  import PushoverView from './nonlinear/PushoverView.svelte';
  import ProRecordVideo from './ProRecordVideo.svelte';
  import { formatPDeltaFactor } from '../../lib/engine/pdelta-result';
  import {
    isSolverReady,
    solveModal3D as wasmModal3D,
    solveBuckling3D as wasmBuckling3D,
    solvePlastic3D,
    solveCorotational3D,
    solveHarmonic3DAsync,
    computeInfluenceLine3D,
  } from '../../lib/engine/wasm-solver';
  import { solvePDelta3D as wasmPDelta3D } from '../../lib/engine/wasm-solver';
  import { amplification } from '../../lib/engine/pdelta-amplification';
  // Every solver below is a WASM export that throws a bare string, which has no
  // `.message`. Reading it with `e.message` reported "Error" for every engine
  // refusal and discarded the sentence the solver wrote.
  import { errorText } from '../../lib/utils/error-text';
  import { eigenRefusalText } from '../../lib/engine/finite-spectrum-warning';
  import { isBlocked, spectralOrdinate, type SeismicZone, type SiteClass } from '../../lib/codes/cirsoc103/spectrum';
  import { regulationsStore } from '../../lib/store/regulations.svelte';
  import { isVariableMember } from '../../lib/section/variable';
  import { collapseVariableResults, variableExpansionFor } from '../../lib/engine/variable-members';
  import QuantityInput from './loads/QuantityInput.svelte';
  import { onMount, untrack } from 'svelte';
  import { offerStudy, type StudySettings } from '../../lib/store/study-runs';
  import { bucklingFacts, influenceFacts, modalFacts, moved, peakOf } from '../../lib/engine/study-facts';
  import { proAnalyses, analysisGroup, PRO_ANALYSIS_GROUPS, PRO_ANALYSES, type ProAnalysis } from '../../lib/store/pro-analyses.svelte';
  import { proNav } from '../../lib/store/pro-nav.svelte';
  import { loadSourceOptions, loadSourceRefusal, loadSourceNotice, withLoadSource, type LoadSource } from '../../lib/engine/advanced-load-source';

  // Expose advanced results to parent via bindable props
  type AdvancedResults3D = NonNullable<import('../../lib/engine/pro-report').ReportData['advancedResults']>;

  let { advancedResults = $bindable({}) }: { advancedResults: AdvancedResults3D } = $props();

  let solving = $state(false);
  let solveError = $state<string | null>(null);

  let modalElapsed = $state<number | null>(null);
  let bucklingElapsed = $state<number | null>(null);
  let pdeltaElapsed = $state<number | null>(null);
  let harmonicElapsed = $state<number | null>(null);

  /* Shells carry load too: a plates-only model has something to analyse, and the buttons used to
     sit disabled over it with no reason given. See `hasLoadCarrying3D`. */
  const hasModel = $derived(modelStore.nodes.size > 0 && hasLoadCarrying3D(modelStore.model));
  /*
   * What these analyses leave out, said before they run rather than after. Offsets are not
   * expanded here (the linear solve expands them), and internal joints and sliders are refused.
   */
  const limits = $derived.by(() => {
    const out: string[] = [];
    if (modelHasMemberOffsets(modelStore.elements.values()) || modelHasShellOffsets(modelStore.plates, modelStore.quads)) out.push('pro.advLimitOffsets');
    if (modelStore.hasJoint3D()) out.push('advanced.jointsUnsupported');
    // Semi-rigid ends are expanded by the linear solve only; here the ends are rigid.
    if ([...modelStore.elements.values()].some((e) => e.semiRigid && (e.semiRigid.i || e.semiRigid.j))) out.push('pro.advLimitSemiRigid');
    if (modelStore.hasSlidingJoints()) out.push('advanced.slidingUnsupported');
    if (modelStore.nodes.size > 0 && !hasLoadCarrying3D(modelStore.model)) out.push('pro.advLimitEmpty');
    return out;
  });
  const wasmAvailable = $derived(engineStatus.ready || isSolverReady());
  const elementIds = $derived([...modelStore.elements.keys()]);
  const nodeIds = $derived([...modelStore.nodes.keys()]);

  function fmtNum(n: number): string {
    if (n === 0) return '0';
    if (Math.abs(n) < 0.001) return n.toExponential(2);
    if (Math.abs(n) < 1) return n.toFixed(4);
    return n.toFixed(2);
  }

  /*
   * Not here: arc-length, displacement control, cable and model reduction.
   *
   * All four deserialise a 2D `SolverInput` in the engine, so a PRO model —
   * which is spatial — collapses on the way in (that is where cable's
   * "element has zero length" came from). They were listed here and failed on
   * every model this workspace can produce. Their wrappers and wire contracts
   * are still covered by engine/__tests__/advanced-wire-contracts.test.ts for
   * whoever surfaces them in a 2D workspace.
   */

  /** A free node worth reading a response at: the highest unsupported one,
   *  which on a building is the roof. */
  function defaultFreeNode(): number | null {
    let best: { id: number; z: number } | null = null;
    for (const [id, n] of modelStore.nodes) {
      if (modelStore.supports.has(id)) continue;
      const z = (n as { z?: number }).z ?? 0;
      if (!best || z > best.z) best = { id, z };
    }
    return best?.id ?? nodeIds[0] ?? null;
  }

  /** The static input on the centerline, with the options of `centerlineInput` (`store/dynamic-input.ts`). */
  const buildInput = (opts: { uncut?: boolean; caseDisplacements?: boolean } = {}) => centerlineInput(opts);

  type Sourced = 'buckling' | 'secondOrder' | 'pushover';
  let loadSources = $state<Record<Sourced, LoadSource>>({ buckling: 'all', secondOrder: 'all', pushover: 'all' });
  const sourceChoices = $derived(loadSourceOptions(modelStore.model.loadCases, modelStore.model.combinations));
  $effect(() => {
    for (const a of Object.keys(loadSources) as Sourced[]) {
      if (!sourceChoices.some((o) => o.value === loadSources[a])) loadSources[a] = 'all';
    }
  });
  const sourceIssue = (a: Sourced) => loadSourceRefusal(modelStore.model as never, loadSources[a]);
  const sourceNotice = (a: Sourced) => loadSourceNotice(modelStore.model as never, loadSources[a]);
  function sourceText(o: { kind: 'all' | 'case' | 'combo'; id?: number }): string {
    if (o.kind === 'all') return t('proAnalysis.loadsAll');
    if (o.kind === 'case') { const c = modelStore.model.loadCases.find((x) => x.id === o.id); return c ? caseNameShown(c) : ''; }
    const c = modelStore.model.combinations.find((x) => x.id === o.id);
    return c ? combinationNameShown(c) : '';
  }
  function sourceLabel(a: Sourced): string {
    const label = sourceText(sourceChoices.find((o) => o.value === loadSources[a]) ?? { kind: 'all' });
    const notice = sourceNotice(a);
    return notice ? `${label} (${t(notice)})` : label;
  }

  function sourcedInput(a: Sourced, opts: { caseDisplacements?: boolean } = { caseDisplacements: true }): any {
    const source = loadSources[a];
    const input = buildInput({ caseDisplacements: !!opts.caseDisplacements && source === 'all' });
    return withLoadSource(modelStore.model as never, input, source, uiStore.includeSelfWeight, uiStore.axisConvention3D === 'leftHand');
  }

  const modelStamp = () => `${modelStore.loadEpoch}:${modelStore.modelVersion}:${uiStore.includeSelfWeight}:${uiStore.axisConvention3D}`;
  function settingsKey(a: ProAnalysis): string {
    switch (a) {
      case 'buckling': return JSON.stringify([loadSources.buckling, numBucklingModes]);
      case 'secondOrder': return JSON.stringify([soMethod, loadSources.secondOrder, imperfOn, imperfOn ? imperfRatio : null, imperfOn ? imperfDir : null, soMethod === 'corotational' ? [nlMaxIter, nlTol, nlIncrements] : null]);
      case 'pushover': return JSON.stringify([pushPattern, pushPattern === 'loads' ? loadSources.pushover : pushDir, nlMaxHinges, pushTargetKind, pushTargetKind === 'none' ? null : pushTarget]);
      case 'harmonic': return JSON.stringify([harmFMin, harmFMax, harmNPoints, harmDamping, harmDir, harmNodeId]);
      case 'influenceLines': return JSON.stringify([ilResponse, ilResponse === 'reaction' ? ilNodeId : [ilElementId, ilPosition]]);
      case 'staged': return proAnalyses.stagedRunKey;
      default: return '';
    }
  }
  const eigenDivisions = $derived(eigenDivisionsOf(modelStore.analysis));
  function setEigenDivisions(n: EigenDivisions) {
    if (n !== eigenDivisions) modelStore.setAnalysis({ eigenDivisions: n === EIGEN_DIVISIONS_RECOMMENDED ? undefined : n });
  }
  const runStamp = (a: ProAnalysis) => `${modelStamp()}|${settingsKey(a)}`;
  let stamps = $state<Partial<Record<ProAnalysis, string>>>({});
  let ranWith = $state<Partial<Record<Sourced, string>>>({});
  let stagedResult = $state<any | null>(null);
  function secondOrderSettings(): string {
    const method = soMethod === 'pdelta' ? 'P-Δ' : t('proAnalysis.largeDisplacements');
    const imperf = imperfOn ? ` · ${t('pro.imperfectionsTitle')} ${imperfRatio} ${signedModelName(imperfDir === 'X' ? 0 : 1, 1)}` : '';
    return `${method} · ${sourceLabel('secondOrder')}${imperf}`;
  }
  function stamp(a: ProAnalysis) { stamps = { ...stamps, [a]: runStamp(a) }; }
  $effect(() => {
    const now = Object.fromEntries(PRO_ANALYSES.map((a) => [a, runStamp(a)]));
    untrack(() => {
      for (const [a, at] of Object.entries(stamps) as Array<[ProAnalysis, string]>) if (at !== now[a]) forget(a);
    });
  });
  let epochSeen = modelStore.loadEpoch;
  $effect(() => {
    const epoch = modelStore.loadEpoch;
    untrack(() => {
      if (epoch === epochSeen) return;
      epochSeen = epoch;
      harmNodeId = null;
      ilElementId = null;
      ilNodeId = null;
    });
  });
  function forget(a: ProAnalysis) {
    const { [a]: _gone, ...rest } = stamps;
    stamps = rest;
    if (a in ranWith) { const { [a as Sourced]: _ran, ...kept } = ranWith; ranWith = kept; }
    if (a === 'modal') forgetModal();
    else if (a === 'buckling') forgetBuckling();
    else if (a === 'secondOrder') { forgetPDelta(); nlCorot = null; }
    else if (a === 'pushover') nlResult = null;
    else if (a === 'harmonic') harmResult = null;
    else if (a === 'influenceLines') ilResult = null;
    else if (a === 'staged') stagedResult = null;
    const key = REPORT_KEY[a];
    if (key && key in advancedResults) { const { [key]: _report, ...kept } = advancedResults; advancedResults = kept; }
  }
  const REPORT_KEY: Partial<Record<ProAnalysis, keyof AdvancedResults3D>> = { pushover: 'pushover', harmonic: 'harmonic' };

  const diaphragmCount = $derived(modelStore.constraints.filter((c) => c.type === 'diaphragm').length);

  const view = $derived(proAnalyses.view);
  const group = $derived(PRO_ANALYSIS_GROUPS.find((g) => g.id === analysisGroup(view))!);
  function tabKey(e: KeyboardEvent) {
    const list: readonly ProAnalysis[] = group.analyses;
    const i = list.indexOf(view);
    const next = e.key === 'ArrowRight' ? list[(i + 1) % list.length]
      : e.key === 'ArrowLeft' ? list[(i - 1 + list.length) % list.length]
      : e.key === 'Home' ? list[0]
      : e.key === 'End' ? list[list.length - 1]
      : null;
    if (!next) return;
    e.preventDefault();
    proAnalyses.view = next;
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`#adv-tab-${next}`)?.focus();
  }
  $effect(() => { void view; untrack(() => { solveError = null; }); });

  /**
   * The input every dynamic analysis runs on: the model, its mass source, then the diaphragm.
   *
   * One builder for modal, spectral, time history and harmonic, so the four cannot disagree
   * about how heavy the structure is.
   */
  function buildDynamicInput(): { input: any; densities: Map<number, number>; sub: Subdivision } {
    const d = meshedDynamicInput();
    proAnalyses.massReport = d.report;
    return { input: d.input, densities: d.densities, sub: d.sub };
  }

  /**
   * A result this panel shows, as the model has it: members of variable section back to one each,
   * the pieces and interior nodes the solve cut them into out (`engine/variable-members.ts`). What
   * it publishes goes through the results store, which does the same.
   */
  const asModel = (r: any) => (r?.elementForces ? collapseVariableResults(r, variableExpansionFor(modelStore.model as never)) : r);

  // ─── 1. P-Delta ─────────────────────────────────────────────────

  /** What the run gave: convergence, iterations, and the amplification and stability as `amplification` reads them. */
  let pdeltaResult = $state<(import('../../lib/engine/result-types').PDeltaResult3D & { b2: number; stable: boolean }) | null>(null);
  /**
   * Why the run is not published as a P-Δ result, or null when it is. The criterion is the one the
   * combinations use (`solver-service.ts`, `amplification`): with no second-order equilibrium at
   * this load, or without convergence, the engine hands back first-order displacements, and those
   * are not shown as if they were second-order ones.
   */
  let pdeltaRefused = $state<string | null>(null);

  /**
   * A run that failed says so and nothing else: the previous run's result, its refusal, its line
   * in the report and its published displacements went on showing under the error as this run's.
   */
  function forgetPDelta() {
    pdeltaResult = null;
    pdeltaRefused = null;
    if (advancedResults.pdelta) { const { pdelta: _gone, ...rest } = advancedResults; advancedResults = rest; }
    if (resultsStore.pdeltaResult3D) resultsStore.clearPDelta3D();
  }

  function handlePDelta() {
    forgetPDelta();
    nlCorot = null;
    solveError = null;
    solving = true;
    pdeltaElapsed = null;
    try {
      const input = imperfect(sourcedInput('secondOrder'));
      let res: any;
      const t0 = performance.now();
      res = wasmPDelta3D(input);
      const elapsed = performance.now() - t0;
      if (typeof res === 'string') { forgetPDelta(); solveError = tp('adv.failed', { analysis: t('adv.name.pdelta'), error: errorText(res, t('pro.unknownError')) }); solving = false; return; }
      const containment = knownIssueResultDisposition(res);
      if (containment.refused) { forgetPDelta(); solveError = tp('adv.failed', { analysis: t('adv.name.pdelta'), error: containment.messages.join('\n') }); solving = false; return; }
      pdeltaElapsed = elapsed;
      const amp = res.results ? amplification(res) : { b2: Infinity, stable: false };
      const converged = !!res.converged;
      pdeltaResult = { ...res, converged, iterations: res.iterations ?? 0, b2: amp.b2, stable: amp.stable };
      pdeltaRefused = !amp.stable ? t('pro.pdeltaUnstable') : !converged ? tp('pro.pdeltaNotConverged', { n: res.iterations ?? 0 }) : null;
      if (pdeltaRefused === null) resultsStore.setPDeltaResult3D(res);
      // A result of an earlier run is not left on screen as if it were this one's.
      else if (resultsStore.pdeltaResult3D) resultsStore.clearPDelta3D();
      advancedResults = { ...advancedResults, pdelta: { disposition: containment, converged, iterations: res.iterations, b2Factor: amp.b2, isStable: amp.stable, loads: sourceLabel('secondOrder'), ...(imperfOn ? { imperfection: imperfRatio, imperfectionDirection: imperfDir } : {}) } };
      ranWith = { ...ranWith, secondOrder: secondOrderSettings() };
      stamp('secondOrder');
    } catch (e: any) {
      forgetPDelta();
      solveError = tp('adv.failed', { analysis: t('adv.name.pdelta'), error: errorText(e, t('pro.unknownError')) });
    }
    solving = false;
  }

  // ─── 2. Modal ───────────────────────────────────────────────────

  let modalResult = $state<any | null>(null);
  let modalResults = $state<HTMLDivElement | undefined>();
  /* A run's modes come into view, centred, so a notice that lands above them does not push them out. */
  $effect(() => { if (modalResult) modalResults?.scrollIntoView({ block: 'center' }); });
  let numModes = $state(6);
  /** Add modes until 90 % of the mass participates in X and in Y (INPRES-CIRSOC 103 asks for it). */
  let modalAuto = $state(false);
  let modalAutoSummary = $state<{ kind: 'mass'; reached: boolean; modes: number; x: number; y: number } | { kind: 'constrained' } | null>(null);
  const modalAutoNote = $derived(modalAutoSummary === null ? null : modalAutoSummary.kind === 'constrained' ? t('pro.modalAutoConstrained') : planNamesIn(tp(modalAutoSummary.reached ? 'pro.modalAutoReached' : 'pro.modalAutoShort', { n: modalAutoSummary.modes, x: (modalAutoSummary.x * 100).toFixed(1), y: (modalAutoSummary.y * 100).toFixed(1) })));

  /*
   * With constraints (rigid links, diaphragms — the building examples have 28), the engine reduces
   * the influence vector as if it were a force, C^T·r, where a rigid translation needs the r_s with
   * C·r_s = r. Participation, effective mass and their ratios come out inflated: the 7-storey
   * example reports a cumulative X ratio of 817 339 against 0,976 for the same mass without the
   * constraints. Frequencies and shapes are unaffected. Until the engine is corrected those
   * numbers are not shown, and the spectral run — which combines modes by them — is refused.
   */
  let modalConstrained = $state(false);
  /** The model the modal result describes. Spectral reuses its modes and must not outlive it. */
  let modalModelVersion = $state<number | null>(null);
  const published: { modal: unknown; buckling: unknown } = { modal: null, buckling: null };

  function forgetModal() {
    modalResult = null;
    modalModelVersion = null;
    modalAutoSummary = null;
    const { modal: _modal, spectral: _spectral, ...rest } = advancedResults;
    advancedResults = rest;
    if (resultsStore.modalResult3D) resultsStore.clearModal3D();
    resultsStore.clearSpectral3D();
  }

  function handleModal() {
    forgetModal();
    solveError = null;
    solving = true;
    modalElapsed = null;
    try {
      const { input, densities, sub } = buildDynamicInput();
      let res: any;
      const t0 = performance.now();
      modalConstrained = (input.constraints?.length ?? 0) > 0;
      modalAutoSummary = null;
      if (modalAuto && !modalConstrained) {
        const r = modalUntilMass((n) => onMembers(wasmModal3D(input, densities, n), sub), numModes);
        res = r.result;
        if (typeof res !== 'string') modalAutoSummary = { kind: 'mass', reached: r.reached, modes: r.modes, x: r.x, y: r.y };
      } else {
        res = onMembers(wasmModal3D(input, densities, numModes), sub);
        if (modalAuto) modalAutoSummary = { kind: 'constrained' };
      }
      const elapsed = performance.now() - t0;
      if (typeof res === 'string') { forgetModal(); solveError = tp('adv.failed', { analysis: t('adv.name.modal'), error: eigenRefusalText(errorText(res, t('pro.unknownError')), t) }); solving = false; return; }
      const containment = knownIssueResultDisposition(res);
      if (containment.refused) { forgetModal(); solveError = tp('adv.failed', { analysis: t('adv.name.modal'), error: containment.messages.join('\n') }); solving = false; return; }
      modalElapsed = elapsed;
      modalResult = res;
      resultsStore.setModalResult3D(res);
      published.modal = resultsStore.modalResult3D;
      modalModelVersion = modelStore.modelVersion;
      if (res.modes || res.frequencies) {
        const modes = (res.modes ?? res.frequencies ?? []).map((m: any, i: number) => ({
          frequency: m.frequency ?? m.freq ?? (res.frequencies?.[i] ?? 0),
          period: m.period ?? (m.frequency ? 1 / m.frequency : 0),
          // Participation and mass ratios are withheld with constraints — see `modalConstrained`.
          ...(modalConstrained ? {} : {
            participationX: m.participationX ?? m.partX,
            participationY: m.participationY ?? m.partY,
            participationZ: m.participationZ ?? m.partZ,
            massRatioX: m.massRatioX, massRatioY: m.massRatioY, massRatioZ: m.massRatioZ,
          }),
        }));
        advancedResults = { ...advancedResults, modal: { disposition: containment, modes, totalMass: res.totalMass, finiteSpectrumDiagnostic: res.finiteSpectrumDiagnostic, ratiosWithheld: modalConstrained, structuredDiagnostics: res.structuredDiagnostics } };
      }
      stamp('modal');
    } catch (e: any) {
      forgetModal();
      solveError = tp('adv.failed', { analysis: t('adv.name.modal'), error: eigenRefusalText(errorText(e, t('pro.unknownError')), t) });
    }
    solving = false;
  }

  /*
   * The regulation's elastic spectrum a generated ground motion is made compatible with
   * (`codes/cirsoc103/spectrum.ts`), at the project's zone and site unless changed for this run.
   */
  const seismicSettings = $derived(regulationsStore.binding('seismic')?.settings as { zone?: SeismicZone; site?: SiteClass } | undefined);
  const projectZone = (s: typeof seismicSettings): SeismicZone => (s?.zone && s.zone > 0 ? s.zone : 3);
  let seismicZone = $state<SeismicZone>(untrack(() => projectZone(seismicSettings)));
  let siteClass = $state<SiteClass>(untrack(() => seismicSettings?.site ?? 'SD'));
  const projectZoneNow = $derived(projectZone(seismicSettings));
  const projectSiteNow = $derived<SiteClass>(seismicSettings?.site ?? 'SD');
  $effect(() => {
    const zone = projectZoneNow, site = projectSiteNow;
    untrack(() => { seismicZone = zone; siteClass = site; });
  });
  const fromProject = $derived(spectrumFromProject(seismicSettings, seismicZone, siteClass));
  const codeSpectrum = $derived(previewCodeSpectrum({ zone: seismicZone, site: siteClass }));

  // ─── 4. Buckling ───────────────────────────────────────────────

  let bucklingResult = $state<any | null>(null);
  let numBucklingModes = $state(4);

  function forgetBuckling() {
    bucklingResult = null;
    const { buckling: _buckling, ...rest } = advancedResults;
    advancedResults = rest;
    if (resultsStore.bucklingResult3D) resultsStore.clearBuckling3D();
  }

  function handleBuckling() {
    forgetBuckling();
    solveError = null;
    solving = true;
    bucklingElapsed = null;
    try {
      const meshed = meshedCenterlineInput();
      const input = withLoadSource({ ...modelStore.model, ...meshed.sub.model } as never, meshed.input, loadSources.buckling, uiStore.includeSelfWeight, uiStore.axisConvention3D === 'leftHand');
      let res: any;
      const t0 = performance.now();
      res = onMembers(wasmBuckling3D(input, numBucklingModes), meshed.sub);
      const elapsed = performance.now() - t0;
      if (typeof res === 'string') { forgetBuckling(); solveError = tp('adv.failed', { analysis: t('adv.name.buckling'), error: eigenRefusalText(errorText(res, t('pro.unknownError')), t) }); solving = false; return; }
      const containment = knownIssueResultDisposition(res);
      if (containment.refused) { forgetBuckling(); solveError = tp('adv.failed', { analysis: t('adv.name.buckling'), error: containment.messages.join('\n') }); solving = false; return; }
      bucklingElapsed = elapsed;
      bucklingResult = res;
      resultsStore.setBucklingResult3D(res);
      published.buckling = resultsStore.bucklingResult3D;
      const factors = res.factors ?? res.eigenvalues ?? (res.modes?.map((m: any) => m.loadFactor ?? m.factor ?? m.eigenvalue) ?? []);
      advancedResults = { ...advancedResults, buckling: { disposition: containment, factors, loads: sourceLabel('buckling') } };
      ranWith = { ...ranWith, buckling: sourceLabel('buckling') };
      stamp('buckling');
    } catch (e: any) {
      forgetBuckling();
      solveError = tp('adv.failed', { analysis: t('adv.name.buckling'), error: eigenRefusalText(errorText(e, t('pro.unknownError')), t) });
    }
    solving = false;
  }

  // ─── 6b. Harmonic Response ───────────────────────────────────

  let harmFMin = $state(0.1);
  let harmFMax = $state(50);
  let harmNPoints = $state(200);
  let harmDamping = $state(0.05);
  let harmDir = $state<'X' | 'Y' | 'Z'>('X');
  let harmNodeId = $state<number | null>(null);
  let harmResult = $state<any | null>(null);

  let harmRunning = $state(false);
  let harmError = $state<string | null>(null);

  /** How long a sweep the assistant asked for may run: it waits for it within its turn. */
  const ASKED_HARMONIC_LIMIT_MS = 30_000;
  /** How many frequencies it sweeps when it says none: the panel's own are for a person who watches it run. */
  const ASKED_HARMONIC_POINTS = 40;
  let harmAbort: AbortController | null = null;
  let harmAskedPoints: number | null = null;

  async function handleHarmonic(limitMs?: number, points = harmNPoints) {
    const stop = (harmAbort = new AbortController());
    harmError = null;
    harmResult = null;
    if (advancedResults.harmonic) { const { harmonic: _gone, ...rest } = advancedResults; advancedResults = rest; }
    harmRunning = true;
    harmonicElapsed = null;
    const at = runStamp('harmonic');
    const direction = harmDir, damping = harmDamping;
    try {
      const dyn = buildDynamicInput();
      const input = dyn.input;
      const densities = densityRecord(dyn.densities);
      const span = points > 1 ? (harmFMax - harmFMin) / (points - 1) : 0;
      const frequencies = Array.from({ length: Math.max(1, points) }, (_, i) => harmFMin + i * span);
      const responseNodeId = harmNodeId ?? defaultFreeNode();
      if (responseNodeId == null) throw new Error(t('advanced.emptyModel'));
      const t0 = performance.now();
      const res = onMemberNodes(await solveHarmonic3DAsync({
        solver: input,
        densities,
        frequencies,
        dampingRatio: damping,
        responseNodeId,
        responseDof: direction.toLowerCase(),
      }, undefined, { signal: stop.signal, ...(limitMs === undefined ? {} : { limitMs }) }), dyn.sub);
      if (at !== runStamp('harmonic')) { harmError = t('proAnalysis.discardedStale'); return; }
      harmonicElapsed = performance.now() - t0;
      harmResult = res;
      if (!knownIssueResultDisposition(res).refused) {
        recheckStore.noteSolved('harmonic');
        advancedResults = { ...advancedResults, harmonic: { disposition: knownIssueResultDisposition(res), node: responseNodeId, direction, damping, peakAmplitude: res.peakAmplitude, peakFrequency: res.peakFrequency } };
      }
      stamp('harmonic');
    } catch (e: any) {
      harmError = at !== runStamp('harmonic')
        ? t('proAnalysis.discardedStale')
        : e?.name === 'SolveStoppedError' ? (e.why === 'limit' ? tp('adv.harmonicLimit', { s: Math.round(e.afterMs / 1000) }) : t('adv.harmonicCancelled'))
        : e?.name === 'HarmonicNeedsWorkerError' ? t('adv.harmonicNeedsWorker')
        : tp('adv.failed', { analysis: t('adv.name.harmonic'), error: errorText(e, t('pro.unknownError')) });
    } finally {
      if (harmAbort === stop) harmAbort = null;
      harmRunning = false;
    }
  }

  let soMethod = $state<'pdelta' | 'corotational'>('pdelta');
  function helpFor(a: string): string {
    if (a === 'modal') return axisNamesIn(t('adv.help.modal'));
    if (a === 'harmonic') return t('adv.help.harmonic');
    if (a === 'buckling') return t('adv.help.buckling');
    if (a === 'secondOrder') return t(soMethod === 'pdelta' ? 'proAnalysis.pdeltaHelp' : 'proAnalysis.corotHelp');
    if (a === 'pushover') return t('proAnalysis.pushoverHelp');
    if (a === 'influenceLines') return t('adv.help.influence');
    if (a === 'staged') return `${t('adv.help.staged')} ${t('adv.stagedNote')}`;
    return '';
  }
  const viewHelp = $derived(helpFor(view));
  let nlMaxIter = $state(50);
  let nlTol = $state(1e-6);
  let nlIncrements = $state(10);
  let nlCorot = $state<any | null>(null);
  // The incremental solve's outcome: an unconverged one shows how far it got, never displacements.
  const corotOutcome = $derived(nlCorot && nlCorot.converged != null ? incrementalOutcome(nlCorot) : null);
  const corotDisplacements = $derived(corotOutcome?.kind === 'converged' ? corotOutcome.displacements : []);

  /**
   * Geometric imperfections as notional loads, an out-of-plumbness ratio (1/200 in EC3 and AISC) of
   * each node's whole downward load: nodal loads, member loads lumped to their ends, self-weight.
   * The engine builds them from nodal loads only, which left a frame loaded along its members
   * short of its sway force (78 % on the seven-storey building).
   */
  let imperfOn = $state(false);
  let imperfRatio = $state(0.005);
  let imperfDir = $state<'X' | 'Y'>('X');
  function imperfect(input: any): any {
    if (!imperfOn) return input;
    const refusal = notionalLoadsRefusal(input, imperfRatio, imperfDir);
    if (refusal) throw new Error(axisNamesIn(t(refusal === 'noGravity' ? 'adv.imperfNoGravity' : 'adv.imperfRestrained')).replace('{dir}', signedModelName(imperfDir === 'X' ? 0 : 1, 1)));
    return withNotionalLoads(input, imperfRatio, imperfDir).input;
  }

  function handleSecondOrder() {
    if (soMethod === 'pdelta') handlePDelta();
    else handleCorotational();
  }

  function handleCorotational() {
    solveError = null;
    nlCorot = null;
    forgetPDelta();
    solving = true;
    try {
      const co: any = solveCorotational3D(imperfect(sourcedInput('secondOrder')), nlMaxIter, nlTol, nlIncrements);
      nlCorot = co?.results ? { ...co, results: asModel(co.results) } : co;
      ranWith = { ...ranWith, secondOrder: secondOrderSettings() };
      if (!knownIssueResultDisposition(nlCorot).refused) recheckStore.noteSolved('nonlinear');
      stamp('secondOrder');
    } catch (e: any) {
      const turned = /member (\d+) turn ([\d.]+) rad/.exec(errorText(e, ''));
      const bent = /chord of member (\d+) and its ends may be up to ([\d.]+) rad/.exec(errorText(e, ''));
      const stepped = /end of member (\d+) turned more than .* within one load increment/.exec(errorText(e, ''));
      solveError = turned
        ? tp('pro.corotMemberTurns', { id: turned[1], turn: turned[2] })
        : bent
        ? tp('pro.corotChordTurns', { id: bent[1], turn: bent[2] })
        : stepped
        ? tp('pro.corotIncrementTurns', { id: stepped[1] })
        : tp('adv.failed', { analysis: t('proAnalysis.secondOrder'), error: errorText(e, t('pro.unknownError')) });
    }
    solving = false;
  }

  let nlMaxHinges = $state(20);
  // ── What the pushover pushes with, and its target (`engine/pushover-pattern.ts`) ──
  let pushPattern = $state<'loads' | 'uniform' | 'triangular' | 'modal'>('loads');
  let pushDir = $state<'X' | 'Y'>('X');
  let pushTargetKind = $state<'none' | 'shear' | 'displacement'>('none');
  let pushTarget = $state(0);
  /** The loads the push scales, by the pattern chosen; a message when it cannot be had. */
  function pushLoads(input: any): any[] | string {
    const lh = uiStore.axisConvention3D === 'leftHand';
    const md = modelStore.model as never;
    if (pushPattern === 'loads') return input.loads;
    // The gravity that weighs each node: the dead-load cases and their self-weight.
    const dead = modelStore.model.loadCases.filter((c) => c.type === 'D');
    const per = caseSolverLoads3D(md, dead, uiStore.includeSelfWeight, lh);
    const gravity = dead.flatMap((c) => per.get(c.id) ?? []);
    let shape: Map<number, { ux: number; uy: number }> | undefined;
    if (pushPattern === 'modal') {
      if (!modalResult || modalModelVersion !== modelStore.modelVersion) return t('pushover.needModal');
      const k = pushDir === 'X' ? 'massRatioX' : 'massRatioY';
      const mode = [...modalResult.modes].sort((a: any, b: any) => (b[k] ?? 0) - (a[k] ?? 0))[0];
      shape = new Map((mode?.displacements ?? []).map((d: any) => [d.nodeId, { ux: d.ux, uy: d.uy }]));
    }
    return lateralPatternLoads(input, gravity, pushPattern, pushDir, shape, lh) ?? t('pushover.noWeight');
  }
  let nlResult = $state<any | null>(null);
  /** Sections whose Mp rests on an assumption (fy absent, or Zp estimated from A and I). */
  let nlAssumed = $state<string[]>([]);
  /** The model version the pushover result describes. */
  let nlVersion = $state(0);
  // Pushover gives each step's increment, so the state at collapse is their sum; the last step's
  // alone is only the last increment.
  const nlDisplacements = $derived(nlResult?.steps ? pushoverFrames(nlResult).peakDisplacements : []);

  function handlePushover() {
    solveError = null;
    nlResult = null;
    if (advancedResults.pushover) { const { pushover: _gone, ...rest } = advancedResults; advancedResults = rest; }
    solving = true;
    try {
      const input = pushPattern === 'loads' ? sourcedInput('pushover', { caseDisplacements: false }) : buildInput();
      /*
       * A section has no material — its members do — so `sec.materialId` was always undefined,
       * sent as 0, found nowhere, and every section went in at the default 250 MPa. `b` and `h`
       * went as 0 when a section had neither, and the engine then computed Mp = 0 and a collapse
       * factor of 0. And with them present, the engine's Mp is the solid rectangle's b·h²/4:
       * 3,7 times the real one for an IPN 300. Now the material is the members', absent
       * dimensions stay absent, and Mp about both axes comes from the section's own geometry
       * (`plastic-moments.ts`), through the `mpOverrides` the engine already honours.
       */
      /*
       * Hinges form at Mp = fy·Zp, a steel section's plastic moment. A concrete member's `fy`
       * holds f'c, and f'c·Zp is no plastic moment at all, so a model with concrete members is
       * refused by name rather than pushed over on numbers that mean nothing.
       */
      // Hinges are placed and named by member, and Mp read from the member's section.
      if (hasPieces()) { solveError = t('advanced.variableUnsupported'); solving = false; return; }
      const nonSteel = pushoverNonSteel(modelStore.elements.values(), modelStore.materials as never);
      if (nonSteel.length > 0) {
        solveError = tp('adv.pushoverNonSteel', { materials: nonSteel.join(', ') });
        solving = false;
        return;
      }
      // Keyed by the sections the solve uses: a member with stiffness modifiers is solved on a
      // section of its own, which had no Mp and took it as infinite.
      const loads = pushLoads(input);
      if (typeof loads === 'string') { solveError = loads; solving = false; return; }
      const { assumed, ...payload } = plasticForSolve(
        plasticInput3D(modelStore.sections, modelStore.materials, modelStore.elements),
        { ...input, loads },
      );
      nlAssumed = assumed;
      nlResult = solvePlastic3D({ ...payload, maxHinges: nlMaxHinges });
      nlVersion = modelStore.modelVersion;
      ranWith = { ...ranWith, pushover: pushPattern === 'loads' ? sourceLabel('pushover') : `${t(`pushover.pattern.${pushPattern}`)}, ${signedModelName(pushDir === 'X' ? 0 : 1, 1)}` };
      if (!knownIssueResultDisposition(nlResult).refused) {
        recheckStore.noteSolved('nonlinear');
        advancedResults = { ...advancedResults, pushover: { disposition: knownIssueResultDisposition(nlResult), loads: pushPattern === 'loads' ? sourceLabel('pushover') : t(`pushover.pattern.${pushPattern}`), ...(pushPattern === 'loads' ? {} : { direction: pushDir }), collapseFactor: nlResult.collapseFactor, hinges: nlResult.hinges?.length ?? 0, mechanism: !!nlResult.isMechanism } };
      }
      stamp('pushover');
    } catch (e: any) {
      solveError = tp('adv.failed', { analysis: t('proAnalysis.pushover'), error: errorText(e, t('pro.unknownError')) });
    }
    solving = false;
  }

  /** Analyses whose input names members (stages, an influence path) do not take one cut into pieces. */
  // Members the solve cuts into pieces (`section/variable.ts`): one whose section at J it does not use is solved prismatic.
  const hasVariable = () => [...modelStore.elements.values()].some((e) => isVariableMember(modelStore.sections, e));
  // Or cut at a concentrated moment or axial force inside its span (`variable-members.ts`), in any
  // case: stages and hinges, which name members and take the loads, lose such a member to its pieces.
  const hasPieces = () => variableExpansionFor(modelStore.model as never) !== undefined;

  // ─── 14. Influence Lines 3D ──────────────────────────────────

  let ilElementId = $state<number | null>(null);
  let ilNodeId = $state<number | null>(null);
  let ilResponse = $state<'moment' | 'shear' | 'axial' | 'reaction'>('moment');
  let ilPosition = $state(0.5);
  let ilResult = $state<any | null>(null);

  /**
   * The engine asks for a QUANTITY by its 3D name and a target that depends on
   * it: an element plus a position along it for internal forces, a node for a
   * reaction. `elementId` + `responseType` meant nothing to it, and the run
   * stopped on the missing `quantity`. Names follow the 2D-plane convention
   * used everywhere else here: bending is My, shear is Vz.
   */
  const IL_QUANTITY = { moment: 'My_diag', shear: 'Vz', axial: 'N', reaction: 'Fz' } as const;

  function handleInfluenceLine3D() {
    ilResult = null;
    solveError = null;
    if (hasVariable()) { solveError = t('advanced.variableUnsupported'); return; }
    solving = true;
    try {
      // The unloaded structure: no member cut for a load, and no case's imposed displacement.
      let input = buildInput({ uncut: true });
      ilResult = computeInfluenceLine3D({
        solver: input,
        quantity: IL_QUANTITY[ilResponse],
        ...(ilResponse === 'reaction'
          ? { targetNodeId: ilNodeId ?? undefined }
          : { targetElementId: ilElementId ?? undefined, targetPosition: ilPosition }),
        gravityDirection: 'z',
      });
      stamp('influenceLines');
    } catch (e: any) {
      solveError = tp('adv.failed', { analysis: t('adv.name.influence3d'), error: errorText(e, t('pro.unknownError')) });
    }
    solving = false;
  }

  /** The value given, or the one in the panel. */
  const given = <T,>(s: StudySettings, key: string, now: T): T => (s[key] === undefined ? now : s[key] as T);
  function ready(source: Sourced | null): string | null {
    if (!hasModel) return t('advanced.emptyModel');
    if (solving || harmRunning) return t('pro.solving');
    const issue = source ? sourceIssue(source) : null;
    return issue ? t(issue) : null;
  }
  /** Runs one as its button does, with the settings given put in the panel first. */
  function offered(a: ProAnalysis, set: (s: StudySettings) => void, run: () => void | Promise<void>, read: () => Record<string, unknown> | null, source: () => Sourced | null = () => null) {
    return offerStudy(a, async (s) => {
      set(s);
      const refused = await engineForSolve() ?? ready(source());
      if (refused) return { ok: false, error: refused };
      await run();
      const error = a === 'harmonic' ? harmError : a === 'secondOrder' ? solveError ?? pdeltaRefused : solveError;
      const data = error ? null : read();
      return data ? { ok: true, data } : { ok: false, error: error ?? t('pro.unknownError') };
    });
  }
  const loadsFor = (a: Sourced, s: StudySettings) => { loadSources[a] = given(s, 'loads', loadSources[a]); };
  onMount(() => {
    const gone = [
      offered('modal', (s) => { numModes = given(s, 'modes', numModes); if (s.modes !== undefined) modalAuto = false; }, handleModal, () => modalResult && modalFacts(modalResult, modalConstrained)),
      offered('buckling', (s) => { loadsFor('buckling', s); numBucklingModes = given(s, 'modes', numBucklingModes); }, handleBuckling, () => bucklingResult && bucklingFacts(bucklingResult), () => 'buckling'),
      offered('secondOrder', (s) => {
        loadsFor('secondOrder', s); soMethod = given(s, 'method', soMethod);
        imperfOn = s.imperfection === undefined ? imperfOn : true; imperfRatio = given(s, 'imperfection', imperfRatio); imperfDir = given(s, 'direction', imperfDir);
      }, handleSecondOrder, () => (soMethod === 'pdelta'
        ? pdeltaResult && { B2: pdeltaResult.b2, stable: pdeltaResult.stable, converged: pdeltaResult.converged, iterations: pdeltaResult.iterations }
        : nlCorot && { converged: nlCorot.converged ?? null, maxDisplacementM: peakOf(corotDisplacements) }), () => 'secondOrder'),
      offered('pushover', (s) => { loadsFor('pushover', s); pushPattern = given(s, 'pattern', pushPattern); pushDir = given(s, 'direction', pushDir); nlMaxHinges = given(s, 'maxHinges', nlMaxHinges); }, async () => {
        if (pushPattern === 'modal' && modalModelVersion !== modelStore.modelVersion) handleModal();
        if (!solveError) handlePushover();
      }, () => nlResult && { collapseFactor: nlResult.collapseFactor, hinges: nlResult.hinges?.length ?? 0, mechanism: !!nlResult.isMechanism }, () => (pushPattern === 'loads' ? 'pushover' : null)),
      offered('harmonic', (s) => {
        harmNodeId = given(s, 'node', harmNodeId); harmDir = given(s, 'direction', harmDir); harmDamping = given(s, 'damping', harmDamping);
        harmFMin = given(s, 'fromHz', harmFMin); harmFMax = given(s, 'toHz', harmFMax);
        harmAskedPoints = given(s, 'points', Math.min(harmNPoints, ASKED_HARMONIC_POINTS));
      }, () => handleHarmonic(ASKED_HARMONIC_LIMIT_MS, harmAskedPoints ?? harmNPoints), () => harmResult && { node: harmNodeId ?? defaultFreeNode(), direction: harmDir, peakAmplitudeM: moved(harmResult.peakAmplitude), peakFrequencyHz: harmResult.peakFrequency }),
      offered('influenceLines', (s) => {
        ilResponse = given(s, 'response', ilResponse); ilElementId = given(s, 'member', ilElementId); ilNodeId = given(s, 'node', ilNodeId); ilPosition = given(s, 'position', ilPosition);
      }, () => {
        ilElementId ??= elementIds[0] ?? null;
        ilNodeId ??= [...modelStore.supports.values()][0]?.nodeId ?? null;
        handleInfluenceLine3D();
      }, () => ilResult && { response: ilResponse, ...(ilResponse === 'reaction' ? { node: ilNodeId } : { member: ilElementId, position: ilPosition }), ...influenceFacts(ilResult) }),
    ];
    return () => gone.forEach((end) => end());
  });

</script>

{#snippet divisions()}
  <div class="adv-divisions"><EigenDivisionsPicker value={eigenDivisions} onchange={setEigenDivisions} usedBy /></div>
{/snippet}

{#snippet loadPicker(a: Sourced)}
  <label class="adv-label">{t('proAnalysis.loads')}:
    <select class="adv-sel" bind:value={loadSources[a]} data-testid="adv-load-source">
      <option value="all">{t('proAnalysis.loadsAll')}</option>
      {#if modelStore.model.combinations.length}
        <optgroup label={t('pro.combos')}>
          {#each sourceChoices.filter((o) => o.kind === 'combo') as o (o.value)}<option value={o.value}>{sourceText(o)}</option>{/each}
        </optgroup>
      {/if}
      {#if modelStore.model.loadCases.length}
        <optgroup label={t('pro.loadCases')}>
          {#each sourceChoices.filter((o) => o.kind === 'case') as o (o.value)}<option value={o.value}>{sourceText(o)}</option>{/each}
        </optgroup>
      {/if}
    </select>
  </label>
  {#if sourceIssue(a)}<p class="adv-refused" role="alert" data-testid="adv-load-source-refused">{t(sourceIssue(a)!)}</p>{/if}
  {#if sourceNotice(a)}<p class="adv-hint" data-testid="adv-load-source-notice">{t(sourceNotice(a)!)}</p>{/if}
{/snippet}

{#snippet ranWithLine(a: Sourced)}
  {#if ranWith[a]}<p class="adv-hint" data-testid="{a}-ran-with">{t('proAnalysis.ranWith')}: {ranWith[a]}</p>{/if}
{/snippet}

<div class="adv-tab" data-testid="adv-panel" data-analysis={view}>
  <div class="adv-picker-row">
  <div class="adv-picker" role="tablist" aria-label={t(group.labelKey)} tabindex="-1" onkeydown={tabKey}>
    {#each group.analyses as a (a)}
      <button class="adv-chip" class:on={view === a} role="tab" id="adv-tab-{a}" aria-selected={view === a} aria-controls="adv-tabpanel"
        tabindex={view === a ? 0 : -1} onclick={() => (proAnalyses.view = a)} data-testid="adv-tab-{a}">{t(`proAnalysis.${a}`)}</button>
    {/each}
  </div>
  {#if viewHelp}<InfoTip text={viewHelp} testid="pro-adv-help" />{/if}
  </div>
  {#if limits.length > 0}
    <ul class="adv-limits" data-testid="adv-limits">
      {#each limits as k (k)}<li>{t(k)}</li>{/each}
    </ul>
  {/if}
  {#if !wasmAvailable}
    <span class="adv-wasm-warn">{t('pro.wasmNotReady')}</span>
  {/if}

  {#if solveError}
    <div class="adv-error">{localizeEngineText(solveError)}</div>
  {/if}

  <div class="adv-scroll" id="adv-tabpanel" role="tabpanel" aria-labelledby="adv-tab-{view}">
    {#if view === 'modal'}
    <div class="adv-group modal-group">
      <div class="adv-panel">
        <div class="adv-form">
          <label class="adv-label">
            {t('adv.modes')}:
            <input type="number" class="adv-num" bind:value={numModes} min={1} max={50} />
          </label>
          <label class="adv-check"><input type="checkbox" bind:checked={modalAuto} data-testid="modal-auto" /> {t('pro.modalAuto')}</label>
          <button class="adv-link" onclick={() => proAnalyses.openMassAndSpectra()} title={t('proAnalysis.massFromLoads')} data-testid="adv-open-mass">{t('proAnalysis.massAndSpectra')} →</button>
        </div>
        {@render divisions()}
        <button class="adv-run-btn" onclick={handleModal} disabled={!hasModel || solving || !wasmAvailable} data-testid="adv-run-modal">{t('pro.adv.modal')}</button>
      </div>
      {#if diaphragmCount > 0}<p class="adv-hint" data-testid="adv-diaphragms">{tp('pro.diaphragmsFromModel', { n: diaphragmCount })}</p>{/if}
      {#each knownIssueResultDisposition(modalResult).messages as message}<div class="adv-alert" role="alert">{message}</div>{/each}
      {#if modalResult && !knownIssueResultDisposition(modalResult).refused}
        <div class="adv-results">
        <ModalCertificate result={resultsStore.modalResult3D ?? modalResult} mode={resultsStore.diagramType === 'modeShape' ? resultsStore.activeModeIndex : null} />
        <FiniteSpectrumWarning result={modalResult} />
        <div class="adv-inline">
          {#if modalResult.totalMass != null}{t('pro.modalMass')}: {fmtNum(modalResult.totalMass)} t — {/if}
          {tp('adv.modesCount', { n: modalResult.modes?.length ?? 0 })}{#if modalElapsed != null} — {modalElapsed >= 1000 ? (modalElapsed / 1000).toFixed(2) + ' s' : modalElapsed.toFixed(0) + ' ms'}{#if wasmAvailable} (WASM){/if}{/if}
        </div>
        {#if modalConstrained}<div class="adv-hint" data-testid="modal-constrained">{t('pro.modalConstrained')}</div>{/if}
        {#if modalAutoNote}<div class="adv-hint" data-testid="modal-auto-note">{modalAutoNote}</div>{/if}
        <div bind:this={modalResults}>
          <ModalResultsTable modes={modalResult.modes} withheld={modalConstrained}
            activeMode={resultsStore.diagramType === 'modeShape' ? resultsStore.activeModeIndex : undefined}
            selectMode={(i) => { if (resultsStore.modalResult3D !== published.modal) { resultsStore.setModalResult3D(modalResult); published.modal = resultsStore.modalResult3D; } resultsStore.activeModeIndex = i; resultsStore.diagramType = 'modeShape'; }} />
        </div>
        <ProRecordVideo testid="modal-record" />
        </div>
      {/if}
    </div>
    {:else if view === 'timeHistory'}
    <div class="adv-group">
      <div class="adv-panel">
      <div class="adv-form">
        <label class="adv-label">{t('autoLoad.zone')}:
          <select class="adv-sel" bind:value={seismicZone} data-testid="spectral-zone">
            <option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option>
          </select>
        </label>
        <label class="adv-label">{t('spectral.site')}:
          <select class="adv-sel" bind:value={siteClass} data-testid="spectral-site">
            {#each ['SA', 'SB', 'SC', 'SD', 'SE', 'SF'] as sc (sc)}<option value={sc}>{sc}</option>{/each}
          </select>
        </label>
      </div>
      <div class="adv-hint" data-testid="spectral-basis">
        {#if isBlocked(codeSpectrum)}
          {te(codeSpectrum.blocked)}
        {:else}
          {tp('proAnalysis.thSpectrumBasis', { zone: seismicZone, site: siteClass, ca: codeSpectrum.ca.toFixed(2), cv: codeSpectrum.cv.toFixed(2) })}
          {#if fromProject}· {t('spectral.fromProject')}{/if}
        {/if}
      </div>
      {@render divisions()}
      </div>
      <TimeHistoryPanel {buildDynamicInput} disabled={!hasModel || solving || !wasmAvailable} onError={(m) => (solveError = m)}
        spectrumSa={isBlocked(codeSpectrum) ? null : (T) => spectralOrdinate(T, codeSpectrum as never)} />
    </div>
    {:else if view === 'harmonic'}
    <div class="adv-group">
      <div class="adv-panel">
        <div class="adv-form">
          <label class="adv-label">{t('proAnalysis.fMin')}: <input type="number" class="adv-num" bind:value={harmFMin} min={0.01} max={100} step={0.1} /></label>
          <label class="adv-label">{t('proAnalysis.fMax')}: <input type="number" class="adv-num" bind:value={harmFMax} min={0.1} max={500} step={1} /></label>
          <label class="adv-label">{t('adv.points')}: <input type="number" class="adv-num" bind:value={harmNPoints} min={10} max={2000} step={10} /></label>
          <label class="adv-label">&#x03BE;: <input type="number" class="adv-num" bind:value={harmDamping} min={0} max={1} step={0.01} /></label>
          <label class="adv-label">{t('adv.direction')}: <select class="adv-sel" bind:value={harmDir}><option value="X">{axisName(0)}</option><option value="Y">{axisName(1)}</option><option value="Z">{axisName(2)}</option></select></label>
          <label class="adv-label">{t('pro.responseNode')}:
            <select class="adv-sel" bind:value={harmNodeId}>
              <option value={null}>{t('pro.autoTopNode')}</option>
              {#each nodeIds as nid}<option value={nid}>{nid}</option>{/each}
            </select>
          </label>
        </div>
        {@render divisions()}
        <button class="adv-run-btn" onclick={() => handleHarmonic()} disabled={!hasModel || harmRunning || !wasmAvailable} data-testid="adv-run-harmonic">{harmRunning ? t('pro.solving') : t('pro.runHarmonic')}</button>
        {#if harmRunning}
          <span class="adv-hint" data-testid="harmonic-running">{t('proAnalysis.runningInBackground')}</span>
          <button class="adv-run-btn" onclick={() => harmAbort?.abort()} data-testid="adv-cancel-harmonic">{t('advanced.cancelBtn')}</button>
        {/if}
      {#if harmError}<div class="adv-error" data-testid="harmonic-error">{localizeEngineText(harmError)}</div>{/if}
      </div>
      {#each knownIssueResultDisposition(harmResult).messages as message}<div class="adv-alert" role="alert">{message}</div>{/each}
      {#if harmResult && !knownIssueResultDisposition(harmResult).refused}
        <div class="adv-inline" data-testid="harmonic-summary">
          {#if harmResult.peakAmplitude != null}{t('pro.peakAmplitude')}: {formatAmplitudeMm(harmResult.peakAmplitude)} mm{/if}
          {#if harmResult.peakFrequency != null} — {t('proAnalysis.peakSampledFrequency')}: {fmtNum(harmResult.peakFrequency)} Hz{/if}
          {#if harmonicElapsed != null} — {harmonicElapsed >= 1000 ? (harmonicElapsed / 1000).toFixed(2) + ' s' : harmonicElapsed.toFixed(0) + ' ms'} (WASM){/if}
        </div>
        <HarmonicCertificate result={harmResult} />
        {#if harmResult.responsePoints?.length}
          <details>
            <summary class="adv-steps-toggle">{t('pro.frfCurve')}</summary>
            <div class="adv-frf-table">
              <table class="adv-table">
                <thead><tr><th>f (Hz)</th><th>|H| (m/kN)</th></tr></thead>
                <tbody>
                  {#each harmResult.responsePoints.filter((_: any, i: number) => i % Math.max(1, Math.floor(harmResult.responsePoints.length / 20)) === 0) as pt}
                    <tr><td class="col-num">{fmtNum(pt.frequency)}</td><td class="col-num">{pt.amplitude.toExponential(3)}</td></tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </details>
        {/if}
      {/if}
    </div>
    {:else if view === 'buckling'}
    <div class="adv-group">
      <div class="adv-panel">
        <div class="adv-form">
          <label class="adv-label">
            {t('adv.modes')}:
            <input type="number" class="adv-num" bind:value={numBucklingModes} min={1} max={20} />
          </label>
          {@render loadPicker('buckling')}
        </div>
        {@render divisions()}
        <button class="adv-run-btn" onclick={handleBuckling} disabled={!hasModel || solving || !wasmAvailable || !!sourceIssue('buckling')} data-testid="adv-run-buckling">{t('pro.adv.buckling')}</button>
      </div>
      {#each knownIssueResultDisposition(bucklingResult).messages as message}<div class="adv-alert" role="alert">{message}</div>{/each}
      {#if bucklingResult && !knownIssueResultDisposition(bucklingResult).refused}
        {@render ranWithLine('buckling')}
        {#if bucklingElapsed != null}
          <div class="adv-inline">{bucklingElapsed >= 1000 ? (bucklingElapsed / 1000).toFixed(2) + ' s' : bucklingElapsed.toFixed(0) + ' ms'}{#if wasmAvailable} (WASM){/if}</div>
        {/if}
        <div class="adv-table-scroll">
          <table class="adv-table">
            <thead><tr><th>{t('adv.mode')}</th><th>&#x03BB;cr</th></tr></thead>
            <tbody>
              {#each bucklingResult.modes as mode, i}
                <tr class="adv-mode-row" class:adv-mode-on={resultsStore.diagramType === 'bucklingMode' && resultsStore.activeBucklingMode === i}
                  onclick={() => { if (resultsStore.bucklingResult3D !== published.buckling) { resultsStore.setBucklingResult3D(bucklingResult); published.buckling = resultsStore.bucklingResult3D; } resultsStore.activeBucklingMode = i; resultsStore.diagramType = 'bucklingMode'; }}
                  title={t('pro.showMode')} data-testid="adv-buckling-row-{i}">
                  <td class="col-id">{i + 1}</td>
                  <td class="col-num">{fmtNum(mode.loadFactor)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <BucklingCertificate certificate={bucklingResult.certificate} />
      {/if}
    </div>
    {:else if view === 'secondOrder'}
    <div class="adv-group">
      <div class="adv-panel">
        <div class="adv-form">
          <label class="adv-label">{t('proAnalysis.method')}:
            <select class="adv-sel" bind:value={soMethod} data-testid="so-method">
              <option value="pdelta">P-Δ</option>
              <option value="corotational">{t('proAnalysis.largeDisplacements')}</option>
            </select>
          </label>
          {@render loadPicker('secondOrder')}
          {#if soMethod === 'corotational'}
            <label class="adv-label">{t('adv.maxIter')}: <input type="number" class="adv-num" bind:value={nlMaxIter} min={1} max={500} /></label>
            <label class="adv-label">{t('pro.tolerance')}: <input type="number" class="adv-num adv-num-wide" bind:value={nlTol} min={1e-12} max={1} step={1e-6} /></label>
            <label class="adv-label">{t('adv.increments')}: <input type="number" class="adv-num" bind:value={nlIncrements} min={1} max={200} /></label>
          {/if}
        </div>
        <div class="adv-form">
          <label class="adv-check"><input type="checkbox" bind:checked={imperfOn} data-testid="so-imperfections" /> {t('pro.imperfectionsTitle')}</label>
          {#if imperfOn}
            <label class="adv-label">{t('pro.imperfRatio')}: <input type="number" class="adv-num adv-num-wide" bind:value={imperfRatio} min={0.0001} max={0.1} step={0.0005} /></label>
            <label class="adv-label">{t('adv.direction')}: <select class="adv-sel" bind:value={imperfDir}><option value="X">{signedModelName(0, 1)}</option><option value="Y">{signedModelName(1, 1)}</option></select></label>
          {/if}
        </div>
        <button class="adv-run-btn" onclick={handleSecondOrder} disabled={!hasModel || solving || !wasmAvailable || !!sourceIssue('secondOrder')} data-testid="adv-run-second-order">{t('pro.run')}</button>
      </div>
      <p class="adv-hint" data-testid="so-solve-rule">
        {t('proAnalysis.secondOrderRule')}
        <button class="adv-link" onclick={() => proNav.showTab('specifications')} data-testid="so-open-rule">{t('proAnalysis.secondOrderRuleOpen')}</button>
      </p>
      {#if pdeltaResult || nlCorot}{@render ranWithLine('secondOrder')}{/if}
      {#each knownIssueResultDisposition(pdeltaResult).messages as message}<div class="adv-alert" role="alert">{message}</div>{/each}
      {#if pdeltaResult && !knownIssueResultDisposition(pdeltaResult).refused}
        <div class="adv-inline" data-testid="pdelta-summary">
          {pdeltaResult.converged ? t('pro.converged') : t('pro.notConverged')} — {pdeltaResult.iterations} {t('pro.iterationsAbbr')}
          — {pdeltaResult.stable ? t('advanced.stable') : t('advanced.unstable')}
          — B2 = {formatPDeltaFactor(pdeltaResult.b2)}
          {#if pdeltaElapsed != null} — {pdeltaElapsed >= 1000 ? (pdeltaElapsed / 1000).toFixed(2) + ' s' : pdeltaElapsed.toFixed(0) + ' ms'}{/if}
        </div>
        {#if pdeltaRefused}<p class="adv-refused" role="alert" data-testid="pdelta-refused">{pdeltaRefused}</p>{:else}<PDeltaCertificate result={resultsStore.pdeltaResult3D} />{/if}
      {/if}
      {#each knownIssueResultDisposition(nlCorot).messages as message}<div class="adv-alert" role="alert">{message}</div>{/each}
      {#if nlCorot && !knownIssueResultDisposition(nlCorot).refused}
        <div class="adv-inline" data-testid="corot-summary">
          {#if corotOutcome?.kind === 'converged'}{t('pro.converged')}{/if}
          {#if nlCorot.steps != null} — {nlCorot.steps.length} {t('pro.steps')}{/if}
          {#if corotDisplacements.length} — δmax={fmtNum(Math.max(...corotDisplacements.map((d: any) => Math.hypot(d.ux ?? 0, d.uy ?? 0, d.uz ?? 0))))} m{/if}
        </div>
        {#if corotOutcome?.kind === 'notConverged'}
          <p class="adv-refused" role="alert" data-testid="nl-not-converged">{tp('pro.corotNotConverged', { pct: convergedPercent(corotOutcome.loadFactor) })}</p>
        {/if}
      {/if}
    </div>
    {:else if view === 'pushover'}
    <div class="adv-group">
      <div class="adv-panel">
        <div class="adv-form">
          <label class="adv-label">{t('pro.maxHinges')}: <input type="number" class="adv-num adv-num-wide" bind:value={nlMaxHinges} min={1} max={200} /></label>
          <label class="adv-label"><span>{t('pushover.pattern')}:{#if pushPattern !== 'loads'}<InfoTip text={t('pushover.patternHint')} />{/if}</span>
            <select class="adv-sel" bind:value={pushPattern} data-testid="push-pattern">
              <option value="loads">{t('proAnalysis.pushLoads')}</option>
              <option value="uniform">{t('pushover.pattern.uniform')}</option>
              <option value="triangular">{t('pushover.pattern.triangular')}</option>
              <option value="modal">{t('pushover.pattern.modal')}</option>
            </select>
          </label>
          {#if pushPattern === 'loads'}
            {@render loadPicker('pushover')}
          {:else}
            <select class="adv-sel" bind:value={pushDir} data-testid="push-dir"><option value="X">{signedModelName(0, 1)}</option><option value="Y">{signedModelName(1, 1)}</option></select>
          {/if}
          <label class="adv-label">{t('pushover.target')}:
            <select class="adv-sel" bind:value={pushTargetKind} data-testid="push-target-kind">
              <option value="none">{t('pushover.target.none')}</option>
              <option value="shear">{t('pushover.target.shear')}</option>
              <option value="displacement">{t('pushover.target.displacement')}</option>
            </select>
          </label>
          {#if pushTargetKind !== 'none'}<QuantityInput cls="adv-num adv-num-wide" bind:value={pushTarget} quantity={pushTargetKind === 'shear' ? 'force' : 'displacement'} testid="push-target" />{/if}
        </div>
        <button class="adv-run-btn" onclick={handlePushover} disabled={!hasModel || solving || !wasmAvailable || (pushPattern === 'loads' && !!sourceIssue('pushover'))} data-testid="adv-run-pushover">{t('pro.run')}</button>
      </div>
      {#each knownIssueResultDisposition(nlResult).messages as message}<div class="adv-alert" role="alert">{message}</div>{/each}
      {#if nlResult && !knownIssueResultDisposition(nlResult).refused}
        {@render ranWithLine('pushover')}
        <div class="adv-inline" data-testid="pushover-summary">
          {#if nlResult.collapseFactor != null}λ_c={fmtNum(nlResult.collapseFactor)}{/if}
          {#if nlResult.hinges != null} — {nlResult.hinges.length} {t('pro.hinges')}{/if}
          {#if nlResult.isMechanism != null} — {nlResult.isMechanism ? t('pro.mechanism') : t('pro.stable')}{/if}
          {#if nlResult.steps != null} — {nlResult.steps.length} {t('pro.steps')}{/if}
          {#if nlDisplacements.length} — δmax={fmtNum(Math.max(...nlDisplacements.map((d: any) => Math.hypot(d.ux ?? 0, d.uy ?? 0, d.uz ?? 0))))} m{/if}
          {#if nlAssumed.length > 0}<div class="adv-hint" data-testid="pushover-assumed">{tp('pro.pushoverAssumed', { names: nlAssumed.join(', ') })}</div>{/if}
        </div>
        {#if nlResult.steps?.length}
          <PushoverView result={nlResult} modelVersion={nlVersion} target={pushTargetKind === 'none' ? null : { kind: pushTargetKind, value: pushTarget }} />
        {/if}
      {/if}
    </div>
    {:else if view === 'staged'}
    <div class="adv-group">
      <ProStagedPanel bind:result={stagedResult} bind:solving disabled={!hasModel || !wasmAvailable}
        onError={(m) => (solveError = m)} onRan={() => stamp('staged')} />
    </div>
    {:else if view === 'influenceLines'}
    <div class="adv-group">
      <div class="adv-panel">
        <div class="adv-form">
          <label class="adv-label">{t('pro.response')}:
            <select class="adv-sel" bind:value={ilResponse}>
              <option value="moment">My</option>
              <option value="shear">Vz</option>
              <option value="axial">N</option>
              <option value="reaction">R{axisName(2).toLowerCase()}</option>
            </select>
          </label>
          {#if ilResponse === 'reaction'}
            <label class="adv-label">{t('pro.nodeLabel')}:
              <select class="adv-sel" bind:value={ilNodeId}>
                <option value={null}>--</option>
                {#each nodeIds as nid}<option value={nid}>{nid}</option>{/each}
              </select>
            </label>
          {:else}
            <label class="adv-label">{t('pro.element')}:
              <select class="adv-sel" bind:value={ilElementId}>
                <option value={null}>--</option>
                {#each elementIds as eid}<option value={eid}>{eid}</option>{/each}
              </select>
            </label>
            <label class="adv-label">x/L: <input type="number" class="adv-num" bind:value={ilPosition} min={0} max={1} step={0.05} /></label>
          {/if}
        </div>
        <button
          class="adv-run-btn"
          onclick={handleInfluenceLine3D}
          disabled={!hasModel || solving || !wasmAvailable || (ilResponse === 'reaction' ? ilNodeId == null : ilElementId == null)}
        >{solving ? t('pro.solving') : t('pro.computeIL')}</button>
      </div>
      <KnownIssueResult result={ilResult}>
      {#if ilResult?.points?.length}
        <div class="adv-inline">
          {t('pro.maxPos')}: {fmtNum(Math.max(...ilResult.points.map((p: any) => p.value)))}
          — {t('pro.maxNeg')}: {fmtNum(Math.min(...ilResult.points.map((p: any) => p.value)))}
          — {ilResult.points.length} pts
        </div>
        <details>
          <summary class="adv-steps-toggle">{t('pro.ilOrdinates')}</summary>
          <div class="adv-frf-table">
            <table class="adv-table">
              <thead><tr><th>{t('pro.element')}</th><th>x/L</th><th>{t('pro.ilValue')}</th></tr></thead>
              <tbody>
                {#each ilResult.points.filter((_: any, i: number) => i % Math.max(1, Math.floor(ilResult.points.length / 25)) === 0) as pt}
                  <tr><td class="col-id">{pt.elementId}</td><td class="col-num">{pt.t.toFixed(2)}</td><td class="col-num">{fmtNum(pt.value)}</td></tr>
                {/each}
              </tbody>
            </table>
          </div>
        </details>
      {/if}
      </KnownIssueResult>
    </div>
    {:else if view === 'movingLoads'}
    <div class="adv-group">
      <ProMovingLoadsPanel disabled={!hasModel || !wasmAvailable} />
    </div>
    {/if}
  </div>
</div>

<style>
  .adv-divisions { margin: 0.35rem 0; max-width: 22rem; }
  /*
   * One look for every analysis, and for the panels it embeds (time history, staged construction,
   * load trains): the analyses as one segmented control, what the analysis computes first, its
   * parameters on one card with the names aligned on the left, one primary Run at the card's foot,
   * then the results. The rules reach into the embedded panels on purpose (`:global`, under
   * `.adv-scroll`), so their own copies of these classes read the same.
   */
  .adv-tab { display: flex; flex-direction: column; height: 100%; overflow: hidden; }
  .adv-scroll { flex: 1; overflow-y: auto; min-height: 0; }
  .adv-results { display: flex; flex-direction: column; gap: 8px; scroll-margin-top: 6px; }

  .adv-picker-row { display: flex; align-items: center; gap: 6px; margin: 10px 12px 8px; }
  .adv-picker {
    display: flex;
    flex-wrap: wrap;
    align-self: flex-start;
    border: 1px solid var(--st-hair-strong);
    border-radius: 6px;
    overflow: hidden;
  }
  .adv-chip {
    padding: 6px 12px;
    border: none;
    border-right: 1px solid var(--st-hair);
    background: none;
    color: var(--st-text-2);
    font-family: var(--st-sans);
    font-size: 0.76rem;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.12s, color 0.12s;
  }
  .adv-chip:last-child { border-right: none; }
  .adv-chip:hover { background: var(--st-surface-3); color: var(--st-text); }
  .adv-chip.on { background: var(--st-surface-3); color: var(--st-accent); box-shadow: inset 0 -2px 0 var(--st-accent); }
  .adv-chip:focus { outline: none; }
  .adv-chip:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: -2px; }

  .adv-limits {
    margin: 0 12px 8px;
    padding: 6px 10px 6px 24px;
    border-left: 2px solid var(--st-warn);
    border-radius: 4px;
    background: color-mix(in srgb, var(--st-warn) 8%, transparent);
    color: var(--st-text-2);
    font-size: 0.75rem;
    line-height: 1.45;
  }
  .adv-limits li::marker { color: var(--st-warn); }
  .adv-wasm-warn { margin: 0 12px 6px; font-size: 0.75rem; color: var(--st-warn); }
  .adv-error { margin: 0 12px 8px; padding: 6px 10px; border-left: 2px solid var(--st-danger); border-radius: 4px; background: color-mix(in srgb, var(--st-danger) 10%, transparent); color: var(--st-text); font-size: 0.75rem; flex-shrink: 0; }

  .adv-group { display: flex; flex-direction: column; gap: 10px; padding: 2px 12px 18px; }

  .adv-scroll :global(.adv-panel) {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: 6px;
  }
  .adv-scroll :global(.adv-form), .adv-scroll :global(.adv-row) { display: flex; flex-direction: column; align-items: stretch; gap: 7px; }
  /* A field is its name and its control on one line: the names aligned in one column. */
  .adv-tab .adv-scroll :global(.adv-label) {
    display: grid;
    grid-template-columns: 8.5rem minmax(0, 1fr);
    align-items: center;
    column-gap: 10px;
    font-size: 0.75rem;
    color: var(--st-text-2);
    text-align: right;
    white-space: normal;
  }
  .adv-tab .adv-scroll :global(.adv-label > *) { justify-self: start; text-align: left; }
  .adv-tab .adv-scroll :global(.adv-label > span:first-child:not(:last-child)) { justify-self: end; text-align: right; }
  .adv-tab .adv-scroll :global(.adv-check) { display: flex; align-items: center; gap: 6px; margin-left: calc(8.5rem + 10px); font-size: 0.75rem; color: var(--st-text-2); cursor: pointer; }
  .adv-tab .adv-scroll :global(:is(.adv-num, .adv-sel)) {
    min-height: 28px;
    padding: 3px 8px;
    background: var(--st-bg);
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text);
    font: inherit;
    font-size: 0.76rem;
  }
  .adv-tab .adv-scroll :global(.adv-num) { width: 90px; text-align: right; }
  .adv-tab .adv-scroll :global(.adv-num-wide) { width: 110px; }
  .adv-tab .adv-scroll :global(.adv-sel) { max-width: 100%; cursor: pointer; }
  .adv-tab .adv-scroll :global(:is(.adv-num, .adv-sel):focus-visible) { outline: 2px solid var(--st-interactive); outline-offset: 0; }

  .adv-tab .adv-scroll :global(.adv-run-btn) {
    width: 100%;
    min-height: 34px;
    padding: 6px 14px;
    border: 1px solid var(--st-accent-fill);
    border-radius: 5px;
    background: var(--st-accent-fill);
    color: var(--st-text-on-accent);
    font-family: var(--st-sans);
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }
  .adv-tab .adv-scroll :global(.adv-run-btn:hover:not(:disabled)) { filter: brightness(1.08); }
  .adv-tab .adv-scroll :global(.adv-run-btn:disabled) { background: var(--st-surface-3); border-color: var(--st-hair-strong); color: var(--st-text-3); cursor: not-allowed; }
  .adv-tab .adv-scroll :global(.adv-link) { align-self: flex-start; margin: 0; padding: 0; border: none; background: none; color: var(--st-interactive); font: inherit; font-size: 0.75rem; text-decoration: none; cursor: pointer; }
  .adv-tab .adv-scroll :global(.adv-link:hover) { text-decoration: underline; }

  .adv-tab .adv-scroll :global(.adv-hint) { margin: 0; font-size: 0.75rem; font-style: normal; line-height: 1.45; color: var(--st-text-3); }
  .adv-inline {
    padding: 7px 10px;
    border-left: 2px solid var(--st-ok);
    border-radius: 4px;
    background: var(--st-surface-2);
    color: var(--st-text);
    font-family: var(--st-mono);
    font-size: 0.75rem;
    line-height: 1.5;
  }
  .adv-alert, .adv-refused { margin: 0; padding: 6px 10px; border-left: 2px solid var(--st-warn); border-radius: 4px; background: color-mix(in srgb, var(--st-warn) 8%, transparent); color: var(--st-text); font-size: 0.75rem; line-height: 1.45; }

  .adv-table-scroll { max-width: 100%; max-height: 220px; overflow: auto; border: 1px solid var(--st-hair); border-radius: 4px; }
  .adv-table { width: 100%; border-collapse: collapse; font-size: 0.75rem; }
  .adv-table th { position: sticky; top: 0; padding: 5px 8px; text-align: left; font-family: var(--st-mono); font-size: 0.75rem; font-weight: 400; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-text-3); background: var(--st-surface); border-bottom: 1px solid var(--st-hair-strong); }
  .adv-table td { padding: 4px 8px; border-bottom: 1px solid var(--st-hair); color: var(--st-text-2); }
  .col-id { color: var(--st-text-3); font-family: var(--st-mono); text-align: center; }
  .col-num { font-family: var(--st-mono); text-align: right; font-size: 0.75rem; }
  .adv-steps-toggle { font-size: 0.75rem; color: var(--st-interactive); cursor: pointer; }
  .adv-mode-row { cursor: pointer; }
  .adv-mode-row:hover td { background: var(--st-surface-3); }
  .adv-mode-on td { color: var(--st-accent); }

  @media (max-width: 810px) {
    .adv-tab :global(*) { min-width: 0; font-size: max(12px, 0.75rem); overflow-wrap: anywhere; }
    .adv-tab :global(button), .adv-tab :global(input), .adv-tab :global(select), .adv-tab :global(summary) { min-height: 44px; min-width: 44px; max-width: 100%; box-sizing: border-box; }
    .adv-tab .adv-scroll :global(.adv-label) { grid-template-columns: minmax(0, 1fr); text-align: left; row-gap: 4px; }
    .adv-tab .adv-scroll :global(.adv-check) { margin-left: 0; }
    button, input, select, summary, .adv-check { min-height: 44px; min-width: 44px; font-size: max(12px, 0.75rem); }
    .adv-label, .adv-run-btn, .adv-chip { white-space: normal; }
    .adv-mode-row { height: 44px; }
  }
</style>
