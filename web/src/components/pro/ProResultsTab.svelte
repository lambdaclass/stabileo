<script lang="ts">
  import { forceSymbol } from '../../lib/i18n/force-symbols';
  import { resultComponents } from '../../lib/axes/result-components';
  import { axesStore } from '../../lib/axes/axes.svelte';
  import { userDof } from '../../lib/axes/typed-frame';
  import { shellStressInputs } from '../../lib/store/shell-contour';
  import { downloadResultText } from '../../lib/export/provenance-attach';
  import { resultCaseName } from '../../lib/engine/settlement-case';
  import { untrack } from 'svelte';
  import { activeQuantity, activeRepresentation, representationsFor, showQuantityAs } from '../../lib/store/result-view';
  import { hasLoadCarrying3D } from '../../lib/engine/solver-service';
  import { modelStore, uiStore, resultsStore } from '../../lib/store';
  import ProResultScopes from './ProResultScopes.svelte';
  import ProNonlinearReport from './ProNonlinearReport.svelte';
  import ProFoundationResults from './ProFoundationResults.svelte';
  import ResultChecks from '../ResultChecks.svelte';
  import ResultSelfChecks from '../ResultSelfChecks.svelte';
  import { certificateStore, formatBound } from '../../lib/store/certificate.svelte';
  import ProResultTableModes, { type TableMode } from './ProResultTableModes.svelte';
  import ProDeflectionTable from './ProDeflectionTable.svelte';
  import ProStoryDriftTable from './ProStoryDriftTable.svelte';
  import * as LevelCentresTable from './ProLevelCentresTable.svelte';
  import { deformedView } from '../../lib/store/deformed-view.svelte';
    import { t } from '../../lib/i18n';
  // The raw forces report is one more answer to "which output am I reading", which is the
  // question this tab's strip already asks. It is NOT in Documentos: §5 keeps raw solver
  // results and reinforcement design as two documents.
  import ProForcesReport from './ProForcesReport.svelte';
  import StaticsCheckPanel from './StaticsCheckPanel.svelte';
  import ProMemberStressTable from './ProMemberStressTable.svelte';
  import ProShellContourOptions from './ProShellContourOptions.svelte';
  import ProShellFacesTable from './ProShellFacesTable.svelte';
  import PlateResults from './plates/PlateResults.svelte';
  import PieceResults from './pieces/PieceResults.svelte';
  import ProRecordVideo from './ProRecordVideo.svelte';
  import { RESULT_CHOICES, currentResultChoice } from '../../lib/pro/result-choices';
  import ResultTiles from './ResultTiles.svelte';
  import LoadPicker from './LoadPicker.svelte';
  import { currentLoadDrawView, loadsLayerDrawn } from '../../lib/viewport3d/load-drawn';
  import { resultsPanelView as resTab } from '../../lib/store/results-panel-view.svelte';
  import ShellComponentPicker from './ShellComponentPicker.svelte';
  import { contourOptions } from '../../lib/store/contour-options.svelte';
  import { proNav } from '../../lib/store/pro-nav.svelte';
  import Icon from '../ribbon/Icon.svelte';
  import { fmtQ, unitQ, shellUnit, toShell } from '../../lib/store/display-units.svelte';
  import QuantityInput from './loads/QuantityInput.svelte';
  import InvertDiagramCheck from '../results/InvertDiagramCheck.svelte';
  import { dofQuantity } from '../../lib/utils/units';
  let wasAnimating = false;
  import {
    diagramTypeToComponent,
    buildQueryRows,
    extremeRow,
    filterByAbsThreshold,
    rowsToCsv,
    type ExtremeMode,
    type QueryExportMeta,
    type SourceKind,
  } from '../../lib/engine/result-query';
  import {
    SHELL_CONTOUR_COMPONENTS, shellComponentLabelKey, shellGroupLabelKey, membranePrincipals,
    shellComponentStats, type ShellComponentGroup,
  } from '../../lib/engine/shell-stress';


  const results = $derived(resultsStore.results3D);
  const components = $derived(resultComponents(axesStore.frame, results));

  // Unified shell rows (plates + quads) with derived principal stresses, for
  // the readable split stress / moment tables.
  const shellRows = $derived.by(() => {
    const r = resultsStore.results3D;
    if (!r) return [] as Array<{ key: string; type: string; id: number; sigmaXx: number; sigmaYy: number; tauXy: number; sigma1: number; sigma2: number; vonMises: number; mx: number; my: number; mxy: number }>;
    const rows = [];
    for (const ps of r.plateStresses ?? []) {
      const pr = membranePrincipals(ps);
      rows.push({ key: 'p' + ps.elementId, type: 'Plate', id: ps.elementId, sigmaXx: ps.sigmaXx, sigmaYy: ps.sigmaYy, tauXy: ps.tauXy, sigma1: pr.sigma1, sigma2: pr.sigma2, vonMises: ps.vonMises, mx: ps.mx, my: ps.my, mxy: ps.mxy });
    }
    for (const qs of r.quadStresses ?? []) {
      const pr = membranePrincipals(qs);
      rows.push({ key: 'q' + qs.elementId, type: 'Quad', id: qs.elementId, sigmaXx: qs.sigmaXx, sigmaYy: qs.sigmaYy, tauXy: qs.tauXy, sigma1: pr.sigma1, sigma2: pr.sigma2, vonMises: qs.vonMises, mx: qs.mx, my: qs.my, mxy: qs.mxy });
    }
    return rows;
  });

  // Honest per-component status (varying / uniform / negligible) for the
  // current shell results — drives the "≈0" hints in the contour selector
  // and the governing/near-zero markers in the result tables.
  const shellStats = $derived.by(() => {
    const r = resultsStore.results3D;
    if (!r) return null;
    const inputs = shellStressInputs(r, resultsStore.shellContourComponent);
    const all = [...inputs.plates, ...inputs.quads];
    return all.length ? shellComponentStats(all) : null;
  });
  /*
   * ── Open on a component that GOVERNS ──────────────────────────────
   *
   * The contour defaulted to von Mises, and on a slab in bending von Mises
   * is ≈ 0: the plate came out one flat colour with a notice underneath
   * saying the component was negligible. That reads as "shell results do not
   * work", and the reader has to already know which of nine components a
   * raft is about in order to find out otherwise.
   *
   * So on the first look at a result set, a component that is actually
   * varying is chosen — bending first, because a slab or a raft is a bending
   * problem and that is the overwhelming majority of what shells are used
   * for here, then membrane, then the rest. Only when the CURRENT choice is
   * negligible: a component picked by hand is never overridden, and moving
   * between load cases does not keep yanking the selector around.
   */
  const GOVERNING_ORDER = ['mx', 'my', 'mxy', 'sigma1', 'sigmaXx', 'sigmaYy', 'tauXy', 'sigma2', 'vonMises'] as const;
  // The result set last looked at, by identity. Not a $state: that would wrap the (raw) result in
  // a proxy that never equals it, and the effect, which writes it, would run forever.
  let autoPickedFor: object | null = null;
  $effect(() => {
    const stats = shellStats;
    const r = resultsStore.results3D;
    if (!stats || !r) return;
    if (autoPickedFor === r) return;
    autoPickedFor = r;
    if (stats[resultsStore.shellContourComponent]?.status !== 'negligible') return;
    const better = GOVERNING_ORDER.find((k) => stats[k]?.status === 'varying');
    if (better) resultsStore.shellContourComponent = better;
  });

  // Components grouped by family for the selector optgroups.
  const shellGroups = $derived.by(() => {
    const groups = new Map<ShellComponentGroup, typeof SHELL_CONTOUR_COMPONENTS>();
    const r = resultsStore.results3D;
    const hasShear = (r?.quadStresses ?? []).some((q) => q.qx !== undefined);
    for (const c of SHELL_CONTOUR_COMPONENTS) {
      if (c.group === 'shear' && !hasShear) continue;
      const arr = groups.get(c.group) ?? [];
      arr.push(c);
      groups.set(c.group, arr);
    }
    return [...groups.entries()];
  });

  // Governing element per shell column (row key with the largest |value|), so
  // the tables can flag the governing cell instead of reading as a flat block.
  const SHELL_TABLE_KEYS = ['sigmaXx', 'sigmaYy', 'tauXy', 'sigma1', 'sigma2', 'vonMises', 'mx', 'my', 'mxy'] as const;
  const shellGov = $derived.by(() => {
    const gov: Record<string, string> = {};
    for (const k of SHELL_TABLE_KEYS) {
      let best = -Infinity, bestKey = '';
      for (const r of shellRows) {
        const v = Math.abs((r as Record<string, number>)[k]);
        if (v > best) { best = v; bestKey = r.key; }
      }
      gov[k] = bestKey;
    }
    return gov;
  });
  function shellPeak(k: string): number { return shellStats?.[k as keyof typeof shellStats]?.peak ?? 0; }
  function shellNegligible(k: string): boolean { return shellStats?.[k as keyof typeof shellStats]?.status === 'negligible'; }

  /* Shells are load-carrying too, so a plates-only raft has results to show;
     see `hasLoadCarrying3D` for why this is not `elements.size > 0`. */
  const hasModel = $derived(modelStore.nodes.size > 0 && hasLoadCarrying3D(modelStore.model));

  // View mode
  // The view, the case and the combination are the results store's; the controls only show and
  // set them. A local copy drifted: after a solve, or from another panel, the buttons and the
  // selects named one thing while the viewport showed another.
  type ViewMode = 'single' | 'combo' | 'envelope';
  const viewMode = $derived<ViewMode>(resultsStore.activeView);
  /** Per table: the result set on screen, or read across the active combinations. */
  let tableModes = $state<Record<'reactions' | 'forces' | 'displacements', TableMode>>({ reactions: 'current', forces: 'current', displacements: 'current' });

  function fmtNum(n: number): string {
    if (n === 0) return '0';
    if (Math.abs(n) < 0.001) return n.toExponential(2);
    if (Math.abs(n) < 1) return n.toFixed(4);
    return n.toFixed(2);
  }

  function onDeformedScaleInput(e: Event) {
    resultsStore.deformedScale = Number((e.target as HTMLInputElement).value);
  }

/** The result on screen, from the list the ribbon's results menu shows. */
  const currentChoice = $derived(currentResultChoice(resultsStore.diagramType, resultsStore.colorMapKind));
  const cur = $derived(RESULT_CHOICES.find((c) => c.id === currentChoice));
  function pickResult(id: string) {
    const c = RESULT_CHOICES.find((x) => x.id === id);
    if (!c) return;
    if (c.id === 'stress') resultsStore.colorMapKind = 'stress';
    resultsStore.diagramType = c.diagram as never;
  }
  /** The cases, the combinations and the envelope as one choice: what the results on screen are for. */
  const loadValue = $derived(viewMode === 'envelope' ? 'env' : viewMode === 'combo' ? `combo:${resultsStore.activeComboId}` : resultsStore.activeCaseId == null ? 'all' : `case:${resultsStore.activeCaseId}`);
  /** A deformed shape or a stress map is of one load state: an envelope has neither. */
  const envelopeShown = $derived(!!resultsStore.fullEnvelope3D && resultsStore.diagramType !== 'deformed' && resultsStore.diagramType !== 'colorMap');
  $effect(() => {
    if (envelopeShown || viewMode !== 'envelope') return;
    if (resultsStore.singleResults3D) pickLoad('all');
    else if (comboKeys.length) pickLoad(`combo:${comboKeys[0]}`);
    else if (caseKeys.length) pickLoad(`case:${caseKeys[0]}`);
  });
  function pickLoad(v: string) {
    if (v === 'env') { resultsStore.activeView = 'envelope'; return; }
    if (v === 'all') { resultsStore.activeCaseId = null; resultsStore.activeView = 'single'; return; }
    const [kind, id] = v.split(':');
    if (kind === 'combo') { resultsStore.activeComboId = Number(id); resultsStore.activeView = 'combo'; return; }
    resultsStore.activeView = 'single';
    resultsStore.activeCaseId = Number(id);
  }
  /** The outputs in the order a reader checks a solve: equilibrium, then how it moves, then what it carries. */
  const OUT_GROUPS = [
    { key: 'proResults.grpEquilibrium', ids: ['statics', 'reactions', 'constraints'] },
    { key: 'proResults.grpDisplacements', ids: ['displacements', 'deflections', 'drift', 'centres'] },
    { key: 'proResults.grpForces', ids: ['forces', 'memberStress', 'shells', 'nodalShells'] },
    { key: 'proResults.grpTools', ids: ['query', 'report', 'diagnostics'] },
  ];
  let outOpen = $state(false);
  let pickOpen = $state(false);

  const caseKeys = $derived([...resultsStore.displaySets3D.cases.keys()]);
  const comboKeys = $derived([...resultsStore.displaySets3D.combos.keys()]);

  // ─── Result query layer ──────────────────────────────────────
  // The query is ALWAYS linked to the active view: its component derives from
  // resultsStore.diagramType, and its source follows whatever data is shown in
  // resultsStore.results3D (driven by the existing Case/Combo/Envelope controls).
  let queryScope = $state<'selected' | 'all' | 'id'>('all');
  let queryIdInput = $state('');
  let queryMode = $state<ExtremeMode>('absmax');
  let queryThreshold = $state(0);

  // Component is derived from the active diagram (null for non-force diagrams).
  const queryComponent = $derived(diagramTypeToComponent(resultsStore.diagramType));
  const isForceDiagram = $derived(queryComponent !== null);

  /** Element id filter from the scope selector, or undefined for "all". */
  const scopeIds = $derived.by<number[] | undefined>(() => {
    if (queryScope === 'selected') {
      // selectedElements is shared between frame elements and plates/quads
      // (colliding id counters); in shells select-mode those ids are SHELL
      // ids — resolving them against elementForces would show forces for
      // frame elements the user never selected.
      if (uiStore.selectMode === 'shells') return [];
      return [...uiStore.selectedElements];
    }
    if (queryScope === 'id') {
      return queryIdInput.split(/[\s,]+/).map((s) => parseInt(s, 10)).filter((n) => Number.isFinite(n));
    }
    return undefined;
  });

  // Envelope view holds maxAbsResults3D: per field, the SIGNED value of the
  // combo with the largest magnitude. 'max'/'min' over those rows do NOT give
  // the true envelope extremes (those live in pos/negValues of the envelope
  // diagrams) — only 'absmax' is semantically valid, so coerce.
  const isEnvelopeView = $derived(resultsStore.activeView === 'envelope');
  $effect(() => {
    if (isEnvelopeView && queryMode !== 'absmax') queryMode = 'absmax';
  });

  const activeRows = $derived.by(() => {
    if (!results || !queryComponent) return [];
    return buildQueryRows(results.elementForces, queryComponent, scopeIds ? { elementIds: scopeIds } : {});
  });
  const filteredRows = $derived(filterByAbsThreshold(activeRows, queryThreshold));
  // DOM cap: scope='all' yields 2 rows per element — a 10k-element model would
  // mount 20k <tr> in a 180px scroll box. The CSV export still uses the FULL
  // filteredRows; only rendering is capped.
  const MAX_RENDER_ROWS = 500;
  const renderRows = $derived(filteredRows.length > MAX_RENDER_ROWS ? filteredRows.slice(0, MAX_RENDER_ROWS) : filteredRows);
  const activeExtreme = $derived(extremeRow(filteredRows, queryMode));

  // Single source descriptor derived from resultsStore.activeView (the source
  // of truth for what results3D holds). Both the on-screen label and the CSV
  // metadata read THIS object — two parallel branch chains would drift.
  const activeSource = $derived.by<{ kind: SourceKind; id: number | null; name: string }>(() => {
    const view = resultsStore.activeView;
    if (view === 'envelope') return { kind: 'envelope', id: null, name: t('pro.viewEnvelope') };
    if (view === 'combo' && resultsStore.activeComboId !== null) {
      const id = resultsStore.activeComboId;
      return { kind: 'combo', id, name: modelStore.combinations.find((c) => c.id === id)?.name ?? `${t('pro.comboN')}${id}` };
    }
    if (view === 'single' && resultsStore.activeCaseId !== null) {
      const id = resultsStore.activeCaseId;
      return { kind: 'case', id, name: modelStore.loadCases.find((c) => c.id === id)?.name ?? `${t('pro.caseN')}${id}` };
    }
    // The all-loads single solve (no case selected): label it as such instead
    // of pretending it's a per-case result with a blank id.
    return { kind: 'case', id: null, name: t('pro.queryAllLoads') };
  });
  const activeSourceLabel = $derived(activeSource.name);

  /** What the queried component is, for the threshold, the card and the rows in the display units. */
  const queryQty = $derived<'force' | 'moment'>(queryComponent === 'N' || queryComponent === 'Vy' || queryComponent === 'Vz' ? 'force' : 'moment');
  const exportCount = $derived(filteredRows.length);

  // Element ids the current query resolves to (for viewport highlight).
  const queryElementIds = $derived(filteredRows.map((r) => r.elementId));

  function sameSet(a: Set<number>, b: Iterable<number>): boolean {
    const bs = b instanceof Set ? b : new Set(b);
    if (a.size !== bs.size) return false;
    for (const x of a) if (!bs.has(x)) return false;
    return true;
  }

  // Always-linked: highlight the queried element set via the existing selection
  // path. Skip when no force diagram is active (don't wipe the user's selection),
  // skip scope='selected' (selection IS the scope → redundant + loop risk), and
  // skip an empty query (a blank By-ID input must not clear the selection).
  // The selection itself is read inside untrack(): the effect pushes the query
  // set when the QUERY changes, but a manual click (viewport, table row, or the
  // governing card) must stick — tracking selectedElements made the effect
  // instantly revert any manual selection, defeating click-to-select.
  $effect(() => {
    if (!isForceDiagram || queryScope === 'selected') return;
    if (queryElementIds.length === 0) return;
    const target = new Set(queryElementIds);
    // A query over every member marks nothing: the whole model in the selection colour hides the diagram it reads.
    if (target.size >= modelStore.elements.size) return;
    untrack(() => {
      // Never override a MANUAL selection (click / box-select): the query
      // pushes its set only over result-driven or empty selections, so a
      // user's click survives query re-evaluations too (untrack alone only
      // covers selection-triggered re-runs).
      if (uiStore.elementSelectionManual) return;
      if (sameSet(uiStore.selectedElements, target)) return;
      uiStore.selectMode = 'elements';
      // Result-driven highlight (manual=false) → local-axis "When selected" ignores it.
      uiStore.setSelection(new Set(uiStore.selectedNodes), target);
    });
  });

  function selectQueryElement(id: number) {
    uiStore.selectMode = 'elements';
    uiStore.selectElement(id, false);
  }

  // Manual toggle: turning loads ON while a diagram is active must also clear
  // the "hide loads with diagram" suppression so they actually render.
  function onToggleLoads(e: Event) {
    const on = (e.target as HTMLInputElement).checked;
    uiStore.showLoads3D = on;
    if (on) uiStore.hideLoadsWithDiagram = false;
  }

  /** Source provenance for the CSV export, repeated on every row. Follows the active view. */
  const exportMeta = $derived.by<QueryExportMeta>(() => ({
    sourceKind: activeSource.kind,
    sourceId: activeSource.id,
    sourceName: activeSource.name,
    scopeMode: queryScope,
    scopeIds: scopeIds ?? [],
    threshold: queryThreshold || 0,
    extremeMode: queryMode,
  }));

  function exportQueryCsv() {
    const csv = rowsToCsv(filteredRows, exportMeta);
    void downloadResultText(csv, `stabileo-query-${queryComponent}-${exportMeta.sourceKind}.csv`, 'text/csv;charset=utf-8;');
  }


  /*
   * Which output is being read.
   *
   * Reactions, not the query. The query interrogates the ACTIVE force diagram,
   * so with none chosen — which is how the panel opens — it could only say
   * "select a force diagram", and that was the first thing anyone saw after
   * solving. Reactions exist the moment a solve does. The query keeps its
   * place, last, because it is the specialised one: you go to it with a
   * question.
   */
  let resSection = $state('reactions');

  /**
   * `always` marks a section that is offered whatever the counts say.
   *
   * The strip disables a section with nothing in it — that is the point of showing the counts.
   * Two sections are not tables of results and have nothing to count: the query, and the forces
   * report, whose own blockers explain what is missing in words.
   */
  type ResSection = { id: string; labelKey: string; count: () => number; always?: boolean };

  const RES_SECTIONS: ResSection[] = $derived([
    { id: 'reactions', labelKey: 'pro.reactionsTitle', count: () => results?.reactions.length ?? 0 },
    // ΣF and ΣM of the loads against the reactions, per case and per combination.
    { id: 'statics', labelKey: 'pro.statics.title', count: () => (results ? Math.max(1, resultsStore.perCase3D.size + resultsStore.perCombo3D.size) : 0) },
    { id: 'forces', labelKey: 'pro.forcesTitle', count: () => results?.elementForces.length ?? 0 },
    { id: 'displacements', labelKey: 'pro.displacementsTitle', count: () => results?.displacements.length ?? 0 },
    { id: 'memberStress', labelKey: 'mstress.title', count: () => results?.elementForces.length ?? 0 },
    // Relative to each member's chord — the number a span limit is written for.
    { id: 'deflections', labelKey: 'defl.title', count: () => (results ? [...modelStore.elements.values()].filter(e => e.type === 'frame').length : 0) },
    { id: 'drift', labelKey: 'drift.title', count: () => !results ? 0 : modelStore.model.loadCases.filter((c) => (c.type || '').toUpperCase() === 'E').length },
    ...(__PUBLIC_FEATURES__.proPlatesUnified ? [{ id: 'centres', labelKey: 'centres.title', count: () => LevelCentresTable.centreLevels().length }] : []),
    { id: 'shells', labelKey: 'pro.shellStresses', count: () => shellRows.length },
    // These two are computed inside the markup as `{@const}`, so the counts are
    // taken from the same source rather than from a binding that is not in
    // scope here.
    { id: 'nodalShells', labelKey: 'pro.nodalShellStresses',
      count: () => results?.quadStresses?.filter(qs => qs.nodalVonMises?.length).length ?? 0 },
    { id: 'constraints', labelKey: 'pro.constraintForces',
      count: () => (results?.constraintForces?.length ?? 0) || resultsStore.constraintForces3D.length },
    { id: 'diagnostics', labelKey: __PUBLIC_FEATURES__.proPlatesUnified ? 'pro.elementQualityTitle' : 'pro.diagnosticsTitle', count: () => results?.diagnostics?.length ?? 0 },
    { id: 'query', labelKey: 'pro.queryTitle', count: () => 1, always: true },
    // Always offered, like the query: a report you cannot reach until the model is solved is a
    // report whose configuration you cannot read either, and its own blockers say what is
    // missing far better than a greyed-out tab does.
    { id: 'report', labelKey: 'design.forcesReport.title', count: () => 1, always: true },
  ]);

  /*
   * A section that empties under you is not somewhere to be left standing —
   * and the fallback is the first output that HAS something, not the query.
   * Falling back to the query meant that before the first solve, when every
   * count is zero, the panel landed on the one view that can say nothing
   * without a diagram, and never came back once results arrived.
   */
  $effect(() => {
    const cur = RES_SECTIONS.find(x => x.id === resSection);
    if (!cur || cur.always || cur.count() > 0) return;
    const next = RES_SECTIONS.find(x => !x.always && x.count() > 0);
    // Nothing anywhere means there is no solve yet, and the selection is still
    // a perfectly good intention — moving it would strand the panel on the
    // query, which is where it used to end up and never come back from.
    if (next) resSection = next.id;
  });

  /*
   * The six plotted along a member, so their ordinate can be scaled.
   *
   * Only the deformed shape had a slider, so the drawings whose height is
   * arbitrary — a moment plotted along a member — could not be made readable
   * on a tall frame or a long span. They use a different store because they
   * scale a different thing: the deformed shape multiplies a displacement, a
   * diagram multiplies an ordinate.
   */
  const DIAGRAM_KINDS = ['axial', 'momentY', 'momentZ', 'shearY', 'shearZ', 'torsion'];
</script>

<!-- The certified bound on a shell resultant's error (`store/certificate.svelte.ts`), when there is one. -->
{#snippet shellPm(type: string, id: number, k: 'sigmaXx' | 'sigmaYy' | 'tauXy' | 'mx' | 'my' | 'mxy')}
  {@const b = certificateStore.shellBound(type === 'Plate' ? 'plate' : 'quad', id)}
  {#if b}<span class="cert-pm" title={t('certificate.shellTooltip')}> ± {formatBound(toShell(b[k], k.startsWith('m') ? 'moment' : 'stress'))}</span>{/if}
{/snippet}


<svelte:window onpointerdown={(e) => { const el = e.target as Element; if (outOpen && !el.closest?.('.rp-out')) outOpen = false; if (pickOpen && !el.closest?.('.rp-pick')) pickOpen = false; }} onkeydown={(e) => { if (e.key === 'Escape') { outOpen = false; pickOpen = false; } }} />

{#snippet loadsField()}
  {#if comboKeys.length || caseKeys.length || resultsStore.fullEnvelope3D}
    <div class="rp-field"><span>{t('proResults.loads')}</span>
      <LoadPicker value={loadValue} hasAll={!!resultsStore.singleResults3D} hasEnvelope={envelopeShown} onpick={pickLoad}
        cases={caseKeys.map((cid) => ({ id: cid, name: resultCaseName(cid, modelStore.loadCases, t('svc.settlementCase'), t('pro.caseN')), type: modelStore.loadCases.find((c) => c.id === cid)?.type ?? '' }))}
        combos={comboKeys.map((cid) => { const cb = modelStore.combinations.find((c) => c.id === cid); return { id: cid, name: cb ? cb.name : `${t('pro.comboN')}${cid}` }; })} />
    </div>
  {/if}
{/snippet}

<div class="pro-res">
  <ResultSelfChecks />
  <div class="pro-res-header">
    <!--
      Solve lives in the ribbon, once. It was here too — a filled slab at the
      top of the panel — so the command that runs the analysis existed twice
      on screen with two different appearances, and the panel copy sat above
      the results it would replace.
    -->
    {#if results}
      <span class="pro-res-status">{t('pro.solvedStatus').replace('{reactions}', String(results.reactions.length)).replace('{elements}', String(results.elementForces.length))}</span>
    {/if}
  </div>

  {#if results}
    <div class="rp-tabs" role="tablist">
      <button role="tab" class:on={resTab.view === 'graphics'} aria-selected={resTab.view === 'graphics'} onclick={() => (resTab.view = 'graphics')} data-testid="pr-results-tab-graphics">{t('proResults.tabGraphics')}</button>
      <button role="tab" class:on={resTab.view === 'tables'} aria-selected={resTab.view === 'tables'} onclick={() => (resTab.view = 'tables')} data-testid="pr-results-tab-tables">{t('proResults.tabTables')}</button>
    </div>

    {#if resTab.view === 'graphics'}
    <section class="rp-card" data-testid="pr-results-what">
      <h4 class="rp-title">{t('proResults.cardShow')}</h4>
      <div class="rp-field"><span>{t('proResults.result')}</span>
        <div class="rp-pick">
          <button class="rp-out-btn" aria-haspopup="menu" aria-expanded={pickOpen} onclick={() => (pickOpen = !pickOpen)} data-testid="pr-result-select">
            <span class="rp-pick-icon"><Icon name={cur?.icon ?? 'data'} rotate={cur?.rotate ?? 0} size={18} /></span>
            <span>{cur ? (cur.label ? `${cur.label} · ${t(cur.labelKey)}` : t(cur.labelKey)) : t('proResults.otherView')}</span>
            <span aria-hidden="true">▾</span>
          </button>
          {#if pickOpen}
            <div class="rp-pop">
              <ResultTiles label={t('proResults.result')}
                tiles={RESULT_CHOICES.map((c) => ({ id: c.id, icon: c.icon, rotate: c.rotate, symbol: c.label, name: t(c.labelKey), enabled: true, active: c.id === currentChoice }))}
                onpick={(id) => { pickResult(id); pickOpen = false; }} />
            </div>
          {/if}
        </div>
      </div>
      {@render loadsField()}
      <ProResultScopes />
    </section>

    <section class="rp-card">
    <h4 class="rp-title">{t('proResults.cardDraw')}</h4>
    <div class="pro-viz-section">
      <div class="pro-viz-row">
        <!--
          The diagram moved to the ribbon, where Basic keeps it and where it is
          one click away instead of eleven entries down a dropdown. What stays
          here is the part that is NOT a quantity: how axial gets drawn.
        -->
        <!--
          ── How the chosen quantity is drawn, through Basic's own control ──
          This offered Diagram / Member colour for AXIAL alone, and a colour
          map was a separate ribbon button of its own — so the ribbon named
          "the moment" in one place and "a colour map (of what?)" in another.
          A colour map is not a quantity, it is a way of drawing one.

          `representationsFor` and `showQuantityAs` are the same functions
          Basic's panel calls, deliberately: two implementations of "show N as
          a colour map" is how the modes drift, and member colour stays
          axial-only in both for the reason stated there — it is red/blue by
          SIGN, and a moment's sign is a convention about which fibre is in
          tension.
        -->
        {#if activeQuantity()}
          {@const shownQuantity = activeQuantity()!}
          {@const how = activeRepresentation()}
          <label class="pro-viz-label">{t('results.shownAs')}</label>
          <div class="pro-seg" role="group" aria-label={t('results.shownAs')}>
            {#each representationsFor(shownQuantity) as rep}
              <button
                class="pro-seg-btn"
                class:on={how === rep}
                onclick={() => showQuantityAs(shownQuantity, rep)}
                data-testid={rep === 'diagram' ? 'pro-shown-as-diagram'
                  : rep === 'memberColour' ? 'pro-shown-as-colour' : 'pro-shown-as-map'}
              >{rep === 'diagram' ? t('results.asDiagram')
                : rep === 'memberColour' ? t('results.asMemberColour')
                : t('results.asColourMap')}</button>
            {/each}
          </div>
        {/if}
      </div>

      <!--
        ── Stress: which kinds are painted ────────────────────────────
        Stress was two entries in the dropdown below — von Mises for members,
        "shell contour" for plates — so a structure made of both could only
        ever be half painted and a reader had to know which half they were
        looking at. Both are on, and either switches off for a reader who
        wants one alone.
      -->
      {#if resultsStore.diagramType === 'colorMap' && resultsStore.colorMapKind === 'stress'}
        <div class="pro-viz-row">
          <label class="pro-viz-label">{t('pro.stressOn')}</label>
          <label class="pro-viz-check">
            <input type="checkbox" data-testid="pro-stress-members"
              checked={resultsStore.stressShowMembers}
              onchange={(e) => (resultsStore.stressShowMembers = e.currentTarget.checked)} />
            <span>{t('pro.tabElements')}</span>
          </label>
          <label class="pro-viz-check">
            <input type="checkbox" data-testid="pro-stress-shells"
              checked={resultsStore.stressShowShells}
              onchange={(e) => (resultsStore.stressShowShells = e.currentTarget.checked)} />
            <span>{t('pro.tabShells')}</span>
          </label>
        </div>
      {/if}

      {#if resultsStore.diagramType === 'colorMap' && resultsStore.colorMapKind !== 'stress'}
        <div class="pro-viz-row">
          <label class="pro-viz-label">{t('pro.variableLabel')}</label>
          <select class="pro-viz-sel" bind:value={resultsStore.colorMapKind}>
            <option value="moment">{t('pro.varMoment')}</option>
            <option value="shear">{t('pro.varShear')}</option>
            <option value="axial">{t('pro.varAxial')}</option>
            <option value="stressRatio">{t('pro.varStressRatio')}</option>
            <option value="vonMises">Von Mises (σ)</option>
            <option value="shellVonMises">{t('pro.shellContour')}</option>
          </select>
        </div>
      {/if}
      {#if resultsStore.diagramType === 'colorMap'}
        {#if resultsStore.colorMapKind === 'shellVonMises' || resultsStore.colorMapKind === 'shellBending' || (resultsStore.colorMapKind === 'stress' && resultsStore.stressShowShells)}
          <ShellComponentPicker available={shellGroups.map(([g]) => g)} stats={shellStats as never} />
          <div class="pro-viz-row">
            <span class="pro-viz-label">{t('contour.style')}</span>
            <div class="pro-seg" role="group" aria-label={t('contour.style')}>
              {#each ['fill', 'lines', 'both'] as const as st (st)}
                <button class="pro-seg-btn" class:on={contourOptions.style === st} onclick={() => (contourOptions.style = st)} data-testid="contour-style-{st}">{t(`contour.style.${st}`)}</button>
              {/each}
            </div>
          </div>
          <details class="rp-more" data-testid="contour-more">
            <summary>{t('contour.more')}</summary>
            <ProShellContourOptions />
          </details>
        {/if}
      {/if}

      {#if resultsStore.diagramType === 'deformed'}
        <div class="pro-viz-row">
          <label class="pro-viz-label">{t('pro.scaleLabel')}</label>
          <input
            type="range"
            class="pro-viz-range"
            min={1}
            max={1000}
            step={1}
            value={resultsStore.deformedScale}
            oninput={onDeformedScaleInput}
          />
          <span class="pro-viz-val">{Math.round(resultsStore.deformedScale)}×</span>
        </div>
        <div class="pro-viz-row">
          <label class="pro-viz-label">{t('annot.deformed')}</label>
          <select class="pro-viz-sel" value={deformedView.exact ? 'exact' : 'quick'} onchange={(e) => (deformedView.exact = (e.target as HTMLSelectElement).value === 'exact')} data-testid="pr-deformed-mode" title={t('annot.deformedHint')}>
            <option value="exact">{t('annot.exact')}</option>
            <option value="quick">{t('annot.quick')}</option>
          </select>
        </div>
        <div class="pro-viz-row">
          <label class="pro-viz-label"><input type="checkbox" bind:checked={resultsStore.animateDeformed} data-testid="pr-animate" /> {t('video.animate')}</label>
          {#if resultsStore.animateDeformed}
            <input type="range" class="pro-viz-range" min={0.25} max={3} step={0.25} bind:value={resultsStore.animSpeed} aria-label={t('video.speed')} />
            <span class="pro-viz-val">{resultsStore.animSpeed}×</span>
          {/if}
        </div>
        <ProRecordVideo
          before={() => { wasAnimating = resultsStore.animateDeformed; resultsStore.animateDeformed = true; }}
          after={() => { resultsStore.animateDeformed = wasAnimating; }}
        />
        {:else if DIAGRAM_KINDS.includes(resultsStore.diagramType)}
          <div class="pro-viz-row">
            <label class="pro-viz-label">{t('pro.scaleLabel')}</label>
            <input
              type="range"
              class="pro-viz-range"
              min={0.1}
              max={5}
              step={0.1}
              value={resultsStore.diagramScale}
              oninput={(e) => (resultsStore.diagramScale = Number((e.target as HTMLInputElement).value))}
              data-testid="pro-diagram-scale"
            />
            <span class="pro-viz-val">{resultsStore.diagramScale.toFixed(1)}×</span>
          </div>
          <div class="pro-viz-row"><InvertDiagramCheck /></div>
        {/if}

      {#if resultsStore.diagramType === 'deformed'}
        <div class="pro-viz-row">
          <label class="pro-viz-check">
            <input type="checkbox" bind:checked={resultsStore.showDeformedValues} data-testid="pr-show-displacements" />
            {t('results.showDisplacements')}
          </label>
        </div>
      {/if}
      <div class="pro-viz-row">
        <label class="pro-viz-check">
          <input type="checkbox" checked={loadsLayerDrawn(currentLoadDrawView())} onchange={onToggleLoads} data-testid="pr-show-loads" />
          {t('pro.showLoads')}
        </label>
      </div>
      <div class="pro-viz-row">
        <label class="pro-viz-check">
          <input type="checkbox" bind:checked={resultsStore.showReactions} />
          {t('pro.showReactions3D')}
        </label>
      </div>
      <div class="pro-viz-row">
        <label class="pro-viz-check">
          <input type="checkbox" bind:checked={resultsStore.showConstraintForces} />
          {t('config.showConstraintForces')}
        </label>
      </div>
      <div class="pro-viz-row">
        <label class="pro-viz-check" title={t('annot.valuesHint')}>
          <input type="checkbox" bind:checked={resultsStore.showDiagramValues} data-testid="pr-show-values" />
          {t('config.showValues')}
        </label>
        <button class="pro-viz-png" onclick={() => window.dispatchEvent(new CustomEvent('stabileo-export-png'))} title={t('annot.pngHint')} data-testid="pr-export-png">{t('annot.png')}</button>
      </div>
      <div class="pro-viz-row">
        <label class="pro-viz-check">
          <input type="checkbox" bind:checked={uiStore.showResultLegend} data-testid="pr-show-legend" />
          {t('results.showScale')}
        </label>
      </div>
    </div>
    </section>

    <ProFoundationResults />
    <ProNonlinearReport />
    <button class="rp-export" onclick={() => window.dispatchEvent(new Event('stabileo-open-report'))} data-testid="pr-results-export-report">{t('proResults.exportReport')} →</button>
    {:else}
    <div>
      <button class="rp-export" onclick={() => proNav.ask('data')} data-testid="pr-results-export-tables">{t('proResults.exportTables')} →</button>
      <div class="rp-tables-loads">{@render loadsField()}</div>
      <PlateResults />
      <PieceResults />

      <!-- Result query / extraction -->
      <!--
        One result table at a time, chosen from a strip that shows the counts.
        ─────────────────────────────────────────────────────────────────────
        These were eight collapsible sections, all open by default, stacked in
        one column: reactions, forces, displacements, shell stresses, nodal
        shell stresses, constraint forces, diagnostics and the query. On a real
        model that is thousands of rows in a single scroll, so reading the
        reactions meant scrolling past the query and reading the forces meant
        scrolling past the reactions — and every table got a sliver of the
        panel's height because it was sharing with seven others.

        They are not eight things to see at once; they are eight answers to
        "which output am I reading", which is one question. The strip asks it
        once, carries each answer's row count so the shape of the results is
        visible without opening anything, and disables what this model has none
        of rather than hiding it — a model with no shells should still say that
        shell stresses exist.

        The chosen table then gets the whole panel, which is more rows than any
        of them had before.
      -->
      <div class="rp-tables-head">
        <h4 class="rp-title">{t('proResults.outputs')}</h4>
        {#each RES_SECTIONS.filter((x) => x.id === resSection) as cur (cur.id)}
          <div class="rp-out">
            <button class="rp-out-btn" aria-haspopup="listbox" aria-expanded={outOpen} onclick={() => (outOpen = !outOpen)} data-testid="res-section">
              <span>{t(cur.labelKey)}</span>{#if !cur.always}<span class="res-tab-n">{cur.count()}</span>{/if}<span aria-hidden="true">▾</span>
            </button>
            <div class="rp-out-list" role="listbox" aria-label={t('proResults.outputs')} hidden={!outOpen}>
              {#each OUT_GROUPS as g (g.key)}
                {@const secs = g.ids.map((id) => RES_SECTIONS.find((x) => x.id === id)).filter((x) => !!x)}
                {#if secs.length}
                  <p class="rp-out-group">{t(g.key)}</p>
                  {#each secs as sec (sec.id)}
                    {@const n = sec.count()}
                    <button class="res-tab" class:on={resSection === sec.id} role="option" aria-selected={resSection === sec.id}
                      disabled={n === 0 && !sec.always} onclick={() => { resSection = sec.id; outOpen = false; }} data-testid="res-tab-{sec.id}">
                      <span>{t(sec.labelKey)}</span>{#if !sec.always}<span class="res-tab-n">{n}</span>{/if}
                    </button>
                  {/each}
                {/if}
              {/each}
            </div>
          </div>
        {/each}
      </div>

      {#if resSection === 'report'}
        <ProForcesReport />
      {/if}

      {#if resSection === 'query'}
        <div class="pro-query">
          {#if !isForceDiagram}
            <div class="pro-query-empty">{t('pro.querySelectForceDiagram')}</div>
          {:else}
            <div class="pro-viz-row">
              <label class="pro-viz-label">{t('pro.queryScope')}</label>
              <select class="pro-viz-sel" bind:value={queryScope} onchange={() => uiStore.releaseManualSelection()}>
                <option value="all">{t('pro.queryScopeAll')}</option>
                <option value="selected">{t('pro.queryScopeSelected')} ({uiStore.selectedElements.size})</option>
                <option value="id">{t('pro.queryScopeId')}</option>
              </select>
            </div>
            {#if queryScope === 'id'}
              <div class="pro-viz-row">
                <label class="pro-viz-label"></label>
                <input class="pro-viz-sel" type="text" bind:value={queryIdInput} oninput={() => uiStore.releaseManualSelection()} placeholder={t('pro.queryIdPlaceholder')} />
              </div>
            {/if}
            <div class="pro-viz-row">
              <label class="pro-viz-label">{t('pro.queryMode')}</label>
              <select class="pro-viz-sel" bind:value={queryMode}>
                <option value="absmax">{t('pro.queryModeAbsmax')}</option>
                <!-- Envelope data is abs-max winners: signed max/min over it is
                     not the true envelope extreme, so those modes are disabled. -->
                <option value="max" disabled={isEnvelopeView}>{t('pro.queryModeMax')}</option>
                <option value="min" disabled={isEnvelopeView}>{t('pro.queryModeMin')}</option>
              </select>
            </div>
            <div class="pro-viz-row">
              <label class="pro-viz-label">{t('pro.queryThreshold')}</label>
              <QuantityInput bind:value={queryThreshold} quantity={queryQty} min={0} cls="pro-viz-sel pq-threshold" wrap="pq-threshold-wrap" />
            </div>

            <!-- Extreme value card (follows active component + view) -->
            {#if activeExtreme}
              <div class="pro-query-card" onclick={() => selectQueryElement(activeExtreme.elementId)} role="button" tabindex="0" onkeydown={(e) => e.key === 'Enter' && selectQueryElement(activeExtreme.elementId)}>
                <span class="pqc-label">{t('pro.queryGoverningValue')}</span>
                <span class="pqc-val">{forceSymbol(queryComponent ?? '')} = {fmtQ(activeExtreme.value, queryQty)} {unitQ(queryQty)}</span>
                <span class="pqc-meta">{t('pro.elemLabel')} {activeExtreme.elementId} · {t('pro.queryEnd')} {activeExtreme.end} · {activeSourceLabel}</span>
              </div>
            {:else}
              <div class="pro-query-empty">{t('pro.queryNoRows')}</div>
            {/if}

            <!-- Rows table -->
            {#if filteredRows.length}
              <div class="pro-query-rowcount">{t('pro.queryRowCount').replace('{n}', String(filteredRows.length))}</div>
              <div class="pro-res-table-wrap pro-query-tablewrap">
                <table class="pro-res-table">
                  <thead><tr>
                    <th>{t('pro.elemLabel')}</th><th>{t('pro.queryEnd')}</th><th>{t('pro.queryValue')} ({unitQ(queryQty)})</th>
                  </tr></thead>
                  <tbody>
                    {#each renderRows as r (r.elementId + '-' + r.end)}
                      <tr onclick={() => selectQueryElement(r.elementId)} style="cursor:pointer" class:pq-extreme={activeExtreme && r.elementId === activeExtreme.elementId && r.end === activeExtreme.end}>
                        <td class="col-id">{r.elementId}</td>
                        <td class="col-end">{r.end}</td>
                        <td class="col-num">{fmtQ(r.value, queryQty)}</td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
              {#if filteredRows.length > MAX_RENDER_ROWS}
                <div class="pro-query-rowcount">{t('pro.queryRowsShown').replace('{shown}', String(MAX_RENDER_ROWS)).replace('{total}', String(filteredRows.length))}</div>
              {/if}
            {/if}

            <button class="pro-query-export" onclick={exportQueryCsv} disabled={!exportCount}>
              {t('pro.queryExportCsv')}
            </button>
            {#if exportCount}
              <div class="pro-query-export-cap">
                {t('pro.queryExportCaption')
                  .replace('{kind}', exportMeta.sourceKind)
                  .replace('{source}', exportMeta.sourceName)
                  .replace('{component}', forceSymbol(queryComponent ?? ''))
                  .replace('{n}', String(exportCount))}
              </div>
            {/if}
          {/if}
        </div>
      {/if}

      {#if resSection === 'memberStress'}
        <ProMemberStressTable />
      {/if}
      {#if resSection === 'statics'}
        <StaticsCheckPanel />
      {/if}
      {#if resSection === 'reactions'}
        <ProResultTableModes kind="reactions" bind:mode={tableModes.reactions} />
        {#if tableModes.reactions === 'current'}
        <div class="pro-res-table-wrap">
          <table class="pro-res-table">
            <thead>
              <tr>
                <th>{t('pro.nodeLabel')}</th>
                <th>Fx ({unitQ('force')})</th>
                <th>Fy ({unitQ('force')})</th>
                <th>Fz ({unitQ('force')})</th>
                <th>Mx ({unitQ('moment')})</th>
                <th>My ({unitQ('moment')})</th>
                <th>Mz ({unitQ('moment')})</th>
              </tr>
            </thead>
            <tbody>
              {#each results.reactions as r}
                <tr onclick={() => { uiStore.selectMode = 'nodes'; uiStore.selectNode(r.nodeId, false); }} style="cursor:pointer">
                  <td class="col-id">{r.nodeId}</td>
                  {#each components.vec(r.fx, r.fy, r.fz) as c}<td class="col-num">{fmtQ(c, 'force')}</td>{/each}
                  {#each components.rot(r.mx, r.my, r.mz) as c}<td class="col-num">{fmtQ(c, 'moment')}</td>{/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {/if}
      {/if}

      {#if resSection === 'forces'}
        <ProResultTableModes kind="forces" bind:mode={tableModes.forces} hint={t('pro.forcesSignHint')} />
        {#if tableModes.forces === 'current'}
        <div class="pro-res-table-wrap">
          <table class="pro-res-table">
            <thead>
              <tr>
                <th>{t('pro.elemLabel')}</th>
                <th>{t('report.ext')}</th>
                <th>{forceSymbol('N')} ({unitQ('force')})</th>
                <th>{forceSymbol('Vy')} ({unitQ('force')})</th>
                <th>{forceSymbol('Vz')} ({unitQ('force')})</th>
                <th>{forceSymbol('T')} ({unitQ('moment')})</th>
                <th>My ({unitQ('moment')})</th>
                <th>Mz ({unitQ('moment')})</th>
              </tr>
            </thead>
            <tbody>
              {#each results.elementForces as ef}
                <tr onclick={() => { uiStore.selectMode = 'elements'; uiStore.selectElement(ef.elementId, false); }} style="cursor:pointer">
                  <td class="col-id" rowspan="2">{ef.elementId}</td>
                  <td class="col-end">i</td>
                  <td class="col-num">{fmtQ(ef.nStart, 'force')}</td>
                  <td class="col-num">{fmtQ(ef.vyStart, 'force')}</td>
                  <td class="col-num">{fmtQ(ef.vzStart, 'force')}</td>
                  <td class="col-num">{fmtQ(ef.mxStart, 'moment')}</td>
                  <td class="col-num">{fmtQ(ef.myStart, 'moment')}</td>
                  <td class="col-num">{fmtQ(ef.mzStart, 'moment')}</td>
                </tr>
                <tr>
                  <td class="col-end">j</td>
                  <td class="col-num">{fmtQ(ef.nEnd, 'force')}</td>
                  <td class="col-num">{fmtQ(ef.vyEnd, 'force')}</td>
                  <td class="col-num">{fmtQ(ef.vzEnd, 'force')}</td>
                  <td class="col-num">{fmtQ(ef.mxEnd, 'moment')}</td>
                  <td class="col-num">{fmtQ(ef.myEnd, 'moment')}</td>
                  <td class="col-num">{fmtQ(ef.mzEnd, 'moment')}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {/if}
      {/if}

      {#if resSection === 'displacements'}
        <ProResultTableModes kind="displacements" bind:mode={tableModes.displacements} />
        {#if tableModes.displacements === 'current'}
        <div class="pro-res-table-wrap">
          <table class="pro-res-table">
            <thead>
              <tr>
                <th>{t('pro.nodeLabel')}</th>
                <th>ux ({unitQ('displacement')})</th>
                <th>uy ({unitQ('displacement')})</th>
                <th>uz ({unitQ('displacement')})</th>
                <th>&#x03B8;x (rad)</th>
                <th>&#x03B8;y (rad)</th>
                <th>&#x03B8;z (rad)</th>
              </tr>
            </thead>
            <tbody>
              {#each results.displacements as d}
                <tr onclick={() => { uiStore.selectMode = 'nodes'; uiStore.selectNode(d.nodeId, false); }} style="cursor:pointer">
                  <td class="col-id">{d.nodeId}</td>
                  {#each components.vec(d.ux, d.uy, d.uz) as c}<td class="col-num">{fmtQ(c, 'displacement')}</td>{/each}
                  {#each components.rot(d.rx, d.ry, d.rz) as c}<td class="col-num">{fmtQ(c, 'rotation')}</td>{/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {/if}
      {/if}

      
      <!-- Outside the shell block below: a frame with no plates has deflections too. -->
      {#if resSection === 'deflections'}
        <ProDeflectionTable />
      {/if}
      {#if resSection === 'drift'}
        <ProStoryDriftTable />
      {/if}
      {#if __PUBLIC_FEATURES__.proPlatesUnified}
        {#if resSection === 'centres'}<LevelCentresTable.default />{/if}
      {/if}

      {#if shellRows.length}
      {#if resSection === 'shells'}
          <div class="shell-table-legend">{t('pro.shellTableLegend')}</div>
          <div class="pro-res-table-wrap">
            <!-- Membrane + principal stresses -->
            <div class="shell-table-label">{t('pro.shellMembraneStresses')} <span class="shell-unit">[{shellUnit('stress')}]</span></div>
            <table class="pro-res-table">
              <thead><tr>
                <th>{t('pro.elemLabel')}</th><th>{t('pro.typeLabel')}</th>
                {#each [['sigmaXx','σxx'],['sigmaYy','σyy'],['tauXy','τxy'],['sigma1','σ1'],['sigma2','σ2'],['vonMises',t('pro.vonMisesShort')]] as [k, lbl]}
                  <th class="col-num" class:th-zero={shellNegligible(k)}>{@html lbl}{#if shellNegligible(k)}<span class="zero-badge" title={t('pro.shellNearZero')}>≈0</span>{/if}</th>
                {/each}
              </tr></thead>
              <tbody>
                {#each shellRows as r}
                  <tr class:selected={uiStore.selectedShells.has(r.key)} onclick={() => { uiStore.selectMode = 'shells'; uiStore.selectShell(r.key, false); }} style="cursor:pointer">
                    <td class="col-id">{r.id}</td>
                    <td class="col-type">{r.type}</td>
                    <td class="col-num" class:gov={shellGov.sigmaXx === r.key}>{fmtNum(toShell(r.sigmaXx, 'stress'))}{@render shellPm(r.type, r.id, 'sigmaXx')}</td>
                    <td class="col-num" class:gov={shellGov.sigmaYy === r.key}>{fmtNum(toShell(r.sigmaYy, 'stress'))}{@render shellPm(r.type, r.id, 'sigmaYy')}</td>
                    <td class="col-num" class:gov={shellGov.tauXy === r.key}>{fmtNum(toShell(r.tauXy, 'stress'))}{@render shellPm(r.type, r.id, 'tauXy')}</td>
                    <td class="col-num" class:gov={shellGov.sigma1 === r.key}>{fmtNum(toShell(r.sigma1, 'stress'))}</td>
                    <td class="col-num" class:gov={shellGov.sigma2 === r.key}>{fmtNum(toShell(r.sigma2, 'stress'))}</td>
                    <td class="col-num col-max" class:gov={shellGov.vonMises === r.key}>{fmtNum(toShell(r.vonMises, 'stress'))}</td>
                  </tr>
                {/each}
              </tbody>
              <tfoot><tr class="shell-peak-row">
                <td colspan="2">{t('pro.shellPeakAbs')}</td>
                {#each ['sigmaXx','sigmaYy','tauXy','sigma1','sigma2','vonMises'] as k}
                  <td class="col-num">{fmtNum(toShell(shellPeak(k), 'stress'))}</td>
                {/each}
              </tr></tfoot>
            </table>
            <!-- Bending moments per unit width -->
            <div class="shell-table-label">{t('pro.shellBendingMoments')} <span class="shell-unit">[{shellUnit('moment')}]</span></div>
            <table class="pro-res-table">
              <thead><tr>
                <th>{t('pro.elemLabel')}</th><th>{t('pro.typeLabel')}</th>
                {#each [['mx','m<sub>x</sub>'],['my','m<sub>y</sub>'],['mxy','m<sub>xy</sub>']] as [k, lbl]}
                  <th class="col-num" class:th-zero={shellNegligible(k)}>{@html lbl}{#if shellNegligible(k)}<span class="zero-badge" title={t('pro.shellNearZero')}>≈0</span>{/if}</th>
                {/each}
              </tr></thead>
              <tbody>
                {#each shellRows as r}
                  <tr class:selected={uiStore.selectedShells.has(r.key)} onclick={() => { uiStore.selectMode = 'shells'; uiStore.selectShell(r.key, false); }} style="cursor:pointer">
                    <td class="col-id">{r.id}</td>
                    <td class="col-type">{r.type}</td>
                    <td class="col-num" class:gov={shellGov.mx === r.key}>{fmtNum(toShell(r.mx, 'moment'))}{@render shellPm(r.type, r.id, 'mx')}</td>
                    <td class="col-num" class:gov={shellGov.my === r.key}>{fmtNum(toShell(r.my, 'moment'))}{@render shellPm(r.type, r.id, 'my')}</td>
                    <td class="col-num" class:gov={shellGov.mxy === r.key}>{fmtNum(toShell(r.mxy, 'moment'))}{@render shellPm(r.type, r.id, 'mxy')}</td>
                  </tr>
                {/each}
              </tbody>
              <tfoot><tr class="shell-peak-row">
                <td colspan="2">{t('pro.shellPeakAbs')}</td>
                {#each ['mx','my','mxy'] as k}
                  <td class="col-num">{fmtNum(toShell(shellPeak(k), 'moment'))}</td>
                {/each}
              </tr></tfoot>
            </table>
            <ProShellFacesTable />
          </div>
      {/if}
      {/if}

      {#if results.quadStresses?.some(qs => qs.nodalVonMises?.length)}
        {@const nodalQuads = results.quadStresses!.filter(qs => qs.nodalVonMises?.length)}
      {#if resSection === 'nodalShells'}
          <div class="pro-res-table-wrap">
            <table class="pro-res-table">
              <thead><tr>
                <th>{t('pro.elemLabel')}</th>
                <th>{t('pro.nodalVmNode')} 1 ({shellUnit('stress')})</th>
                <th>{t('pro.nodalVmNode')} 2</th>
                <th>{t('pro.nodalVmNode')} 3</th>
                <th>{t('pro.nodalVmNode')} 4</th>
                <th>{t('pro.queryModeMin')} ({shellUnit('stress')})</th>
                <th>{t('pro.queryModeMax')} ({shellUnit('stress')})</th>
              </tr></thead>
              <tbody>
                {#each nodalQuads as qs}
                  {@const nvm = qs.nodalVonMises!}
                  {@const quadDef = modelStore.quads.get(qs.elementId)}
                  {@const vmMin = Math.min(...nvm)}
                  {@const vmMax = Math.max(...nvm)}
                  <tr onclick={() => { uiStore.selectMode = 'shells'; uiStore.selectShell('q' + qs.elementId, false); }} style="cursor:pointer">
                    <td class="col-id">{qs.elementId}</td>
                    {#each nvm as vm, i}
                      <td class="col-num" title="{quadDef ? t('pro.nodeLabel') + ' ' + quadDef.nodes[i] : ''}">
                        {fmtNum(toShell(vm, 'stress'))}
                      </td>
                    {/each}
                    {#if nvm.length < 4}
                      {#each { length: 4 - nvm.length } as _}
                        <td class="col-num">—</td>
                      {/each}
                    {/if}
                    <td class="col-num col-min">{fmtNum(toShell(vmMin, 'stress'))}</td>
                    <td class="col-num col-max">{fmtNum(toShell(vmMax, 'stress'))}</td>
                  </tr>
                  {#if quadDef}
                    <tr class="nodal-ids-row">
                      <td></td>
                      {#each quadDef.nodes as nid}
                        <td class="col-node-id">N{nid}</td>
                      {/each}
                      <td></td><td></td>
                    </tr>
                  {/if}
                {/each}
              </tbody>
            </table>
          </div>
      {/if}
      {/if}

      {#if (results.constraintForces?.length ?? 0) > 0 || resultsStore.constraintForces3D.length > 0}
        {@const cForces = results.constraintForces?.length ? results.constraintForces : resultsStore.constraintForces3D}
      {#if resSection === 'constraints'}
          <div class="pro-res-table-wrap">
            <table class="pro-res-table">
              <thead><tr>
                <th>{t('pro.nodeLabel')}</th><th>DOF</th><th>{t('pro.forceLabel')}</th>
              </tr></thead>
              <tbody>
                {#each cForces as cf0}
                  {@const u = userDof(cf0.dof, cf0.force)}
                  {@const cf = { ...cf0, dof: u.dof, force: u.value }}
                  <tr onclick={() => { uiStore.selectMode = 'nodes'; uiStore.selectNode(cf.nodeId, false); }} style="cursor:pointer">
                    <td class="col-id">{cf.nodeId}</td>
                    <td>{cf.dof}</td>
                    <!-- A force on a translation, a moment on a rotation, a bimoment on warping, each in the chosen units. -->
                    <td class="col-num">{fmtQ(cf.force, dofQuantity(cf.dof))} {unitQ(dofQuantity(cf.dof))}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
      {/if}
      {/if}

      
      {#if results.diagnostics?.length}
      {#if resSection === 'diagnostics'}
          <div class="pro-res-table-wrap">
            <table class="pro-res-table">
              <thead><tr>
                <th>{t('pro.elemLabel')}</th><th>{t('pro.metricLabel')}</th><th>{t('pro.valueLabel')}</th><th>{t('pro.thresholdLabel')}</th><th>{t('pro.messageLabel')}</th>
              </tr></thead>
              <tbody>
                {#each results.diagnostics as diag}
                  <tr onclick={() => { uiStore.selectMode = 'elements'; uiStore.selectElement(diag.elementId, false); }} style="cursor:pointer">
                    <td class="col-id">{diag.elementId}</td>
                    <td>{diag.metric}</td>
                    <td class="col-num">{fmtNum(diag.value)}</td>
                    <td class="col-num">{fmtNum(diag.threshold)}</td>
                    <td style="font-size:0.62rem">{diag.message}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
      {/if}
      {/if}

    </div>
    {/if}
    <ResultChecks />
  {:else}
    <div class="pro-empty">
      {#if hasModel}
        {t('pro.pressCalculate')}
      {:else}
        {t('pro.defineModelFirst')}
      {/if}
    </div>
  {/if}


</div>

<style>
  /* ── The output selector ───────────────────────────────────────────── */



  .res-tab {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    background: none;
    border: 1px solid transparent;
    border-radius: var(--st-radius);
    color: var(--st-text-3);
    font-family: var(--st-sans);
    font-size: 0.72rem;
    padding: 0.18rem 0.45rem;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.12s, color 0.12s, border-color 0.12s;
  }

  .res-tab:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .res-tab:disabled { opacity: 0.35; cursor: not-allowed; }
  .res-tab.on { color: var(--st-accent); border-color: var(--st-accent); }

  /* The count is a value, so it takes the value colour and the mono face. */
  .res-tab-n {
    font-family: var(--st-mono);
    font-size: 0.62rem;
    color: var(--st-value);
  }

  .res-tab.on .res-tab-n { color: var(--st-accent); }
  .res-tab:disabled .res-tab-n { color: var(--st-text-3); }

  /* A two-state choice reads as one control, not two buttons. */

  .pro-seg {
    display: inline-flex;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    overflow: hidden;
  }

  .pro-seg-btn {
    background: none;
    border: none;
    color: var(--st-text-2);
    font-family: var(--st-sans);
    font-size: 0.72rem;
    padding: 0.22rem 0.5rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .pro-seg-btn + .pro-seg-btn { border-left: 1px solid var(--st-hair); }
  .pro-seg-btn:hover { background: var(--st-surface-3); color: var(--st-text); }
  .pro-seg-btn.on { background: var(--st-selected-bg); color: var(--st-accent); }

  .pro-res { display: flex; flex-direction: column; }

  .pro-res-header {
    padding: 8px 10px;
    border-bottom: 1px solid var(--st-surface-3);
    flex-shrink: 0;
  }

  .pro-res-solve-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .pro-solve-btn {
    padding: 6px 20px;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--st-text-on-accent);
    background: var(--st-accent-fill);
    border: 1px solid var(--st-accent-fill);
    border-radius: 4px;
    cursor: pointer;
  }

  .pro-solve-btn:hover { background: var(--st-accent-fill-hover); }
  .pro-solve-btn:disabled { opacity: 0.4; cursor: not-allowed; }

  .pro-sw-label {
    font-size: 0.65rem;
    color: var(--st-text-3);
    display: flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
  }

  .pro-sw-label input { cursor: pointer; }

  .pro-res-status {
    display: block;
    margin: 8px 10px 0;
    font-size: 0.72rem;
    color: var(--st-value);
    font-weight: 500;
  }

  /* Visualization controls */
  .pro-viz-section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    flex-shrink: 0;
  }

  /*
   * The panel in the order it is read: what the screen shows (the result and the loads it is
   * for), how it is drawn, then the tables, chosen from one list grouped by what they answer.
   */
  .rp-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 8px 10px 0;
    padding: 10px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: 6px;
  }
  .rp-title { margin: 0; font-family: var(--st-mono); font-size: 0.62rem; font-weight: 400; letter-spacing: 0.12em; text-transform: uppercase; color: var(--st-text-3); }
  .rp-field { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr); align-items: center; column-gap: 10px; font-size: 0.75rem; color: var(--st-text-2); }
  .rp-sel {
    min-height: 30px;
    padding: 3px 8px;
    background: var(--st-bg);
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text);
    font: inherit;
    font-size: 0.78rem;
    cursor: pointer;
  }
  .rp-sel:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 0; }
  .rp-more summary { cursor: pointer; font-size: 0.75rem; color: var(--st-interactive); }
  .rp-more[open] summary { margin-bottom: 6px; }
  .rp-tables-loads { margin: 10px 10px 0; }
  .rp-tabs { display: flex; margin: 8px 10px 0; border: 1px solid var(--st-hair-strong); border-radius: 6px; overflow: hidden; }
  .rp-tabs button { flex: 1; padding: 7px 10px; border: none; background: none; color: var(--st-text-2); font: inherit; font-size: 0.8rem; cursor: pointer; }
  .rp-tabs button + button { border-left: 1px solid var(--st-hair); }
  .rp-tabs button.on { background: var(--st-surface-3); color: var(--st-accent); box-shadow: inset 0 -2px 0 var(--st-accent); }
  .rp-export { align-self: flex-start; margin: 10px 10px 0; padding: 0; border: none; background: none; color: var(--st-interactive); font: inherit; font-size: 0.78rem; cursor: pointer; }
  .rp-export:hover { text-decoration: underline; }
  .rp-pick { position: relative; min-width: 0; }
  .rp-pick-icon { display: flex; flex: none !important; color: var(--st-text-2); }
  .rp-pop { position: absolute; z-index: 30; top: calc(100% + 4px); left: 0; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 8px; box-shadow: 0 10px 28px -12px rgba(0, 0, 0, 0.6); }
  .rp-tables-head { display: flex; align-items: center; gap: 10px; margin: 8px 10px 6px; }
  .rp-tables-head .rp-title { flex: none; width: 5.5rem; margin: 0; }
  .rp-out { position: relative; flex: 1; min-width: 0; }
  .rp-out-btn {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 30px;
    padding: 3px 10px;
    background: var(--st-bg);
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text);
    font: inherit;
    font-size: 0.78rem;
    text-align: left;
    cursor: pointer;
  }
  .rp-out-btn > span:first-child, .rp-pick .rp-out-btn > span:nth-child(2) { flex: 1; }
  .rp-out-list {
    position: absolute;
    z-index: 30;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    display: flex;
    flex-direction: column;
    max-height: 60vh;
    overflow-y: auto;
    padding: 4px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 6px;
    box-shadow: 0 10px 28px -12px rgba(0, 0, 0, 0.6);
  }
  .rp-out-list[hidden] { display: none; }
  .rp-out-group { margin: 6px 6px 2px; font-family: var(--st-mono); font-size: 0.62rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--st-text-3); }
  .rp-out-list .res-tab { justify-content: space-between; width: 100%; padding: 5px 8px; font-size: 0.76rem; color: var(--st-text-2); }
  .rp-out-list .res-tab.on { border-color: transparent; background: var(--st-surface-3); }

  .pro-viz-row:empty { display: none; }
  .pro-viz-row {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 26px;
  }

  .pro-viz-label {
    flex: none;
    width: 5.5rem;
    font-size: 0.75rem;
    font-weight: 400;
    color: var(--st-text-2);
  }

  .pro-viz-sel {
    min-height: 28px;
    padding: 3px 8px;
    font-size: 0.76rem;
    background: var(--st-bg);
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text);
    cursor: pointer;
    flex: 1;
  }

  .pro-viz-range {
    flex: 1;
    height: 14px;
    accent-color: var(--st-accent);
  }

  .pro-viz-val {
    font-size: 0.72rem;
    font-family: monospace;
    color: var(--st-value);
    min-width: 36px;
    text-align: right;
  }

  .pro-viz-check {
    font-size: 0.75rem;
    color: var(--st-text-2);
    display: flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
  }

  .pro-viz-check input { cursor: pointer; }

  /* View mode selector */




  /* Collapsible result sections */
  .res-detail {
    border-bottom: 1px solid var(--st-surface-3);
  }

  .res-detail > summary {
    cursor: pointer;
    user-select: none;
    list-style: none;
  }

  .res-detail > summary::-webkit-details-marker { display: none; }

  .res-detail > summary::before {
    content: '▸ ';
    font-size: 0.62rem;
    color: var(--st-text-3);
  }

  .res-detail[open] > summary::before {
    content: '▾ ';
  }

  .pro-res-section-title {
    padding: 5px 10px;
    font-size: 0.62rem;
    font-weight: 600;
    color: var(--st-text-2);
    text-transform: uppercase;
    background: var(--st-surface);
    border-bottom: 1px solid var(--st-surface-3);
  }

  .res-count {
    font-weight: 400;
    color: var(--st-text-3);
    font-size: 0.62rem;
  }

  .pro-res-table-wrap { overflow-x: auto; }

  .pro-res-table { width: 100%; border-collapse: collapse; font-size: 0.68rem; }
  .pro-res-table thead { position: sticky; top: 0; z-index: 1; }
  .pro-res-table th {
    padding: 4px 5px; text-align: left; font-size: 0.62rem; font-weight: 600;
    color: var(--st-text-3); text-transform: uppercase; background: var(--st-surface); border-bottom: 1px solid var(--st-surface-3);
  }
  .pro-res-table td { padding: 3px 5px; border-bottom: 1px solid var(--st-surface-2); color: var(--st-text-2); }
  .col-id { width: 30px; color: var(--st-text-3); font-family: monospace; text-align: center; }
  .col-num { font-family: monospace; text-align: right; font-size: 0.66rem; }
  .col-end { font-size: 0.62rem; color: var(--st-text-3); font-weight: 600; text-align: center; width: 20px; }
  .col-type { font-size: 0.62rem; color: var(--st-info); text-align: center; width: 40px; }

  .shell-table-label {
    font-size: 0.66rem; font-weight: 600; color: var(--st-text-2);
    margin: 8px 0 3px; display: flex; gap: 6px; align-items: baseline;
  }
  .shell-table-label:first-child { margin-top: 0; }
  .shell-unit { color: var(--st-text-3); font-weight: 400; font-family: monospace; }
  .pro-res-table tr.selected td { background: rgba(0, 255, 255, 0.12); }

  .shell-table-legend {
    font-size: 0.62rem; color: var(--st-text-2); line-height: 1.4; margin: 2px 0 6px;
    padding: 4px 6px; border-left: 1px solid var(--st-hair-strong); background: rgba(40, 70, 90, 0.25);
  }
  /* Governing cell (largest |value|) in a shell column */
  .pro-res-table td.gov {
    color: var(--st-warn); font-weight: 700;
    background: rgba(255, 209, 102, 0.10);
  }
  /* Negligible-column header marker */
  .pro-res-table th.th-zero { color: var(--st-text-3); }
  .zero-badge {
    font-size: 0.62rem; font-weight: 700; color: var(--st-surface); background: var(--st-text-3);
    border-radius: 3px; padding: 0 3px; margin-left: 3px; vertical-align: middle;
  }
  /* Peak |value| summary footer row */
  .pro-res-table tfoot .shell-peak-row td {
    border-top: 1px solid var(--st-surface-3); font-size: 0.62rem; color: var(--st-value);
    font-weight: 600; background: color-mix(in srgb, var(--st-surface-3) 60%, transparent);
  }
  .pro-res-table tfoot .shell-peak-row td:first-child { text-align: left; font-family: inherit; }

  .nodal-ids-row td {
    padding: 1px 5px;
    border-bottom: 1px solid var(--st-surface-2);
  }

  .col-node-id {
    font-size: 0.62rem;
    font-family: monospace;
    color: var(--st-text-3);
    text-align: right;
  }

  .col-min { color: var(--st-value); }
  .col-max { color: var(--st-accent); }

  .pro-empty {
    text-align: center;
    color: var(--st-text-3);
    font-style: italic;
    padding: 40px 10px;
  }

  /* Result query */
  .pro-query {
    padding: 6px 10px 10px;
    display: flex;
    flex-direction: column;
    gap: 5px;
    background: var(--st-surface);
  }

  .pro-query .pro-viz-sel[type="text"],
  .pro-query .pro-viz-sel[type="number"] {
    font-family: monospace;
  }
  /* The threshold's input is drawn by `QuantityInput`: the field's look, reached from here. */
  .pro-query :global(.pq-threshold-wrap) { flex: 1; min-width: 0; }
  .pro-query :global(input.pq-threshold) {
    flex: 1; min-width: 0; padding: 2px 4px; font-size: 0.64rem; font-family: monospace;
    background: var(--st-surface-3); border: 1px solid var(--st-surface-3); border-radius: 3px; color: var(--st-text-2);
  }

  .pro-query-card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 8px;
    margin-top: 3px;
    background: var(--st-surface-3);
    border: 1px solid var(--st-surface-3);
    border-radius: 4px;
    cursor: pointer;
  }
  .pro-query-card:hover { border-color: var(--st-value); }
  .pqc-label { font-size: 0.62rem; color: var(--st-text-3); text-transform: uppercase; font-weight: 600; }
  .pqc-val { font-size: 0.9rem; font-family: monospace; color: var(--st-value); font-weight: 600; }
  .pqc-meta { font-size: 0.62rem; color: var(--st-text-3); font-family: monospace; }

  .pro-query-empty {
    padding: 6px 8px;
    margin-top: 3px;
    font-size: 0.66rem;
    font-style: italic;
    color: var(--st-text-3);
    text-align: center;
  }

  .pro-query-rowcount {
    font-size: 0.62rem;
    color: var(--st-text-3);
    margin-top: 4px;
  }

  .pro-query-tablewrap {
    max-height: 180px;
    overflow-y: auto;
    border: 1px solid var(--st-surface-3);
    border-radius: 3px;
  }

  .pq-extreme { background: color-mix(in srgb, var(--st-value) 12%, transparent); }
  .pq-extreme .col-num { color: var(--st-value); font-weight: 600; }

  .pro-query-export {
    align-self: flex-start;
    margin-top: 6px;
    padding: 4px 12px;
    font-size: 0.64rem;
    font-weight: 600;
    color: var(--st-text-2);
    background: var(--st-surface-3);
    border: 1px solid var(--st-surface-3);
    border-radius: 3px;
    cursor: pointer;
  }
  .pro-query-export:hover { color: var(--st-text); background: var(--st-surface-3); }
  .pro-query-export:disabled { opacity: 0.4; cursor: not-allowed; }

  .pro-query-export-cap {
    margin-top: 4px;
    font-size: 0.62rem;
    color: var(--st-text-3);
    font-style: italic;
  }

  .pro-viz-png {
    margin-left: auto; padding: 1px 7px; font-size: 0.62rem; color: var(--st-text-2); background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong); border-radius: 3px; cursor: pointer;
  }
  .pro-res-hint { margin: 2px 8px 6px; font-size: 0.62rem; color: var(--st-text-3); }
  .cert-pm { opacity: 0.7; font-size: 0.85em; cursor: help; white-space: nowrap; }
</style>
