<script lang="ts">
  import { resultComponents } from '../../lib/axes/result-components';
  import { axesStore } from '../../lib/axes/axes.svelte';
  const components = $derived(resultComponents(axesStore.frame, uiStore.is3DWorkspace ? resultsStore.results3D : resultsStore.results));
  import { combinationNameShown } from '../../lib/axes/case-names';
  import { resultCaseName } from '../../lib/engine/settlement-case';
  import { modelStore, uiStore, resultsStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  import { primaryViewChoice } from '../../lib/store/result-view-choice';
  import { knownIssueMessage } from '../../lib/engine/known-issue-message';
  import { withoutIssueRef } from '../../lib/pro/diagnostic-text';
  import NoticeRow from '../notices/NoticeRow.svelte';
  import { shellRef } from '../../lib/engine/model-findings';
  import { toDisplay, unitLabel } from '../../lib/utils/units';
  import {
    TWO_D_DISPLACEMENT_LABELS,
    TWO_D_REACTION_LABELS,
    get2DDisplayDisplacementVertical,
    get2DDisplayMoment,
    get2DDisplayReactionVertical,
    get2DDisplayRotation,
  } from '../../lib/geometry/coordinate-system';

  /*
   * Display units. The table used to print mm, kN and kN·m whatever the unit
   * setting — honestly labelled, but not converted. Displacements are mm in SI
   * and in in Imperial; rotations stay mrad.
   */
  const imperial = $derived(uiStore.unitSystem !== 'SI');
  const uDisp = $derived(imperial ? unitLabel('displacement', uiStore.unitSystem) : 'mm');
  const uF = $derived(unitLabel('force', uiStore.unitSystem));
  const uM = $derived(unitLabel('moment', uiStore.unitSystem));
  const dsp = (m: number) => (imperial ? toDisplay(m, 'displacement', uiStore.unitSystem) : m * 1000).toFixed(4);
  const frc = (kN: number, digits = 4) => toDisplay(kN, 'force', uiStore.unitSystem).toFixed(digits);
  const mom = (kNm: number, digits = 4) => toDisplay(kNm, 'moment', uiStore.unitSystem).toFixed(digits);

  let resultsSubTab = $state<'displacements' | 'reactions' | 'forces' | 'diagnostics'>('displacements');

  /** The first member, quad or plate a diagnostic names, labelled by its kind. */
  function entityLabel(d: { elementIds?: number[]; shellKeys?: string[] }): string {
    if (d.shellKeys && d.shellKeys.length > 0) {
      const { kind, id } = shellRef(d.shellKeys[0]);
      return t(kind === 'plate' ? 'results.plateLabel' : 'results.quadLabel').replace('{id}', String(id));
    }
    if (d.elementIds && d.elementIds.length > 0) return t('results.elemLabel').replace('{id}', String(d.elementIds[0]));
    return '';
  }

  // Merge assembly + solver diagnostics into a single list
  const allDiagnostics = $derived((() => {
    const items: Array<{ source: string; type: string; message: string; severity: string }> = [];
    const is3D = uiStore.is3DWorkspace;
    const asmDiags = is3D ? resultsStore.diagnostics3D : resultsStore.diagnostics;
    // What the pre-solve gates found about the model. Shell findings carry
    // `shellKeys`, not `elementIds`, so they are never labelled as a frame.
    const modelDiags = is3D ? resultsStore.structuredDiagnostics3D : resultsStore.structuredDiagnostics;
    for (const d of [...asmDiags, ...modelDiags]) {
      items.push({ source: entityLabel(d) || d.source, type: d.code, message: 'phase' in d && typeof d.phase === 'string' ? knownIssueMessage({ ...d, phase: d.phase }) : d.message, severity: d.severity });
    }
    const solverDiags = is3D ? resultsStore.solverDiagnostics3D : resultsStore.solverDiagnostics;
    for (const d of solverDiags) {
      items.push({ source: d.source, type: d.code, message: d.message, severity: d.severity });
    }
    const known = is3D ? resultsStore.knownIssues3D : resultsStore.knownIssues;
    for (const message of known.messages) {
      if (!items.some((i) => i.message === message)) items.push({ source: 'engine', type: 'known_issue', message, severity: known.refused ? 'error' : 'warning' });
    }
    return items;
  })());

  const containment = $derived(uiStore.is3DWorkspace ? resultsStore.knownIssues3D : resultsStore.knownIssues);

  /** Individual load cases, in the order the solver produced them. */
  const sets = $derived(uiStore.is3DWorkspace ? resultsStore.displaySets3D : resultsStore.displaySets2D);
  const caseKeys = $derived([...sets.cases.keys()]);
  const choice = $derived(primaryViewChoice(uiStore.is3DWorkspace));
</script>

{#if __PUBLIC_FEATURES__.proPlatesUnified}
  {#if containment.refused}
    <div role="alert" class="withheld-banner" data-testid="results-withheld">
      <NoticeRow kind="withheld" level="blocking" summary={t('notices.kind.withheld')} details={containment.messages} open />
    </div>
  {/if}
{:else if containment.refused}
  {#each containment.messages as message}<div role="alert" class="containment-refusal">{message}</div>{/each}
{/if}
<!--
  Which load state the table describes.
  
  It was a row of buttons — one per combination, plus the envelope — which grew
  a wrapping wall on any real model and offered no way to see the SIMPLE loads
  at all: the two states the diagram selector above does offer, all loads
  together and each case on its own. A table that cannot show what the canvas
  is showing is not the same view of the same result.
  
  A select, because this is one choice from a list that gets long, and because
  it is the same control the diagram selector uses for the same question.
-->
<!-- Basic with load cases off has no case, combination or envelope to choose. -->
{#if resultsStore.hasDisplayChoices && uiStore.showLoadCasePicker}
  <div class="results-case-bar">
    <!--
      No visible label. Every option in the list names itself — "Simple loads",
      a case name, a combination — so the word in front of them added a column
      of chrome and no information. The accessible name stays, for a reader who
      cannot see that the options are self-describing.
    -->
    <select
      id="results-case"
      aria-label={t('results.primary')}
      value={choice.value}
      onchange={(e) => {
        const v = (e.currentTarget as HTMLSelectElement).value;
        if (v === 'single') { resultsStore.activeCaseId = null; resultsStore.activeView = 'single'; }
        else if (v === 'envelope') { resultsStore.activeCaseId = null; resultsStore.activeView = 'envelope'; }
        else if (v.startsWith('case_')) { resultsStore.activeCaseId = Number(v.slice(5)); }
        else if (v.startsWith('combo_')) {
          resultsStore.activeCaseId = null;
          resultsStore.activeView = 'combo';
          resultsStore.activeComboId = Number(v.slice(6));
        }
      }}
    >
      <option value="single">{t('results.simpleLoads')}</option>
      {#each caseKeys as id}
        <option value={`case_${id}`}>{resultCaseName(id, modelStore.model.loadCases, t('svc.settlementCase'), `${t('results.caseFallback')} `)}</option>
      {/each}
      {#each modelStore.combinations.filter(c => sets.combos.has(c.id)) as combo}
        <option value={`combo_${combo.id}`}>{combinationNameShown(combo)}</option>
      {/each}
      {#if choice.envelope}
        <option value="envelope">{choice.envelope.name ?? t('resultsTable.envelope')}{#if !choice.envelope.available} · {t('pro.noResults')}{/if}</option>
      {/if}
    </select>
  </div>
{/if}
{#if !containment.refused || resultsStore.independentSelection}
<div class="results-sub-tabs">
  <button class:active={resultsSubTab === 'displacements'} onclick={() => resultsSubTab = 'displacements'}>{t('resultsTable.displacements')}</button>
  <button class:active={resultsSubTab === 'reactions'} onclick={() => resultsSubTab = 'reactions'}>{t('resultsTable.reactions')}</button>
  <button class:active={resultsSubTab === 'forces'} onclick={() => resultsSubTab = 'forces'}>{t('resultsTable.internalForces')}</button>
  {#if allDiagnostics.length > 0}
    <button class:active={resultsSubTab === 'diagnostics'} onclick={() => resultsSubTab = 'diagnostics'}>
      {t('resultsTable.diagnostics')} ({allDiagnostics.length})
    </button>
  {/if}
</div>

<div class="results-content">
  {#if resultsStore.results3D && uiStore.is3DWorkspace}
    <!-- 3D Results -->
    {#if resultsSubTab === 'displacements'}
      <table>
        <thead>
          <tr><th>{t('table.nodeLabel')}</th><th>ux ({uDisp})</th><th>uy ({uDisp})</th><th>uz ({uDisp})</th><th>rx (mrad)</th><th>ry (mrad)</th><th>rz (mrad)</th></tr>
        </thead>
        <tbody>
          {#each resultsStore.results3D.displacements as d}
            {@const u = components.vec(d.ux, d.uy, d.uz)}
            {@const r = components.rot(d.rx, d.ry, d.rz)}
            <tr>
              <td class="id-cell">{d.nodeId}</td>
              {#each u as c}<td class="num">{dsp(c)}</td>{/each}
              {#each r as c}<td class="num">{(c * 1000).toFixed(4)}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>

    {:else if resultsSubTab === 'reactions'}
      <table>
        <thead>
          <tr><th>{t('table.nodeLabel')}</th><th>Rx ({uF})</th><th>Ry ({uF})</th><th>Rz ({uF})</th><th>Mx ({uM})</th><th>My ({uM})</th><th>Mz ({uM})</th></tr>
        </thead>
        <tbody>
          {#each resultsStore.results3D.reactions as r}
            {@const f = components.vec(r.fx, r.fy, r.fz)}
            {@const m = components.rot(r.mx, r.my, r.mz)}
            <tr>
              <td class="id-cell">{r.nodeId}</td>
              {#each f as c}<td class="num">{frc(c)}</td>{/each}
              {#each m as c}<td class="num">{mom(c)}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>

    {:else if resultsSubTab === 'forces'}
      <table>
        <thead>
          <tr><th>{t('table.elemLabel')}</th><th>Ni ({uF})</th><th>Nj ({uF})</th><th>Vyi ({uF})</th><th>Vyj ({uF})</th><th>Vzi ({uF})</th><th>Vzj ({uF})</th><th>Mxi ({uM})</th><th>Mxj ({uM})</th><th>Myi ({uM})</th><th>Myj ({uM})</th><th>Mzi ({uM})</th><th>Mzj ({uM})</th></tr>
        </thead>
        <tbody>
          {#each resultsStore.results3D.elementForces as ef}
            <tr>
              <td class="id-cell">{ef.elementId}</td>
              <td class="num">{frc(ef.nStart, 2)}</td>
              <td class="num">{frc(ef.nEnd, 2)}</td>
              <td class="num">{frc(ef.vyStart, 2)}</td>
              <td class="num">{frc(ef.vyEnd, 2)}</td>
              <td class="num">{frc(ef.vzStart, 2)}</td>
              <td class="num">{frc(ef.vzEnd, 2)}</td>
              <td class="num">{mom(-ef.mxStart, 2)}</td>
              <td class="num">{mom(-ef.mxEnd, 2)}</td>
              <td class="num">{mom(-ef.myStart, 2)}</td>
              <td class="num">{mom(-ef.myEnd, 2)}</td>
              <td class="num">{mom(-ef.mzStart, 2)}</td>
              <td class="num">{mom(-ef.mzEnd, 2)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}

  {:else if resultsStore.results}
    <!-- 2D Results -->
    {#if resultsSubTab === 'displacements'}
      <table>
        <thead>
          <tr><th>{t('table.nodeLabel')}</th><th>{TWO_D_DISPLACEMENT_LABELS.horizontal} ({uDisp})</th><th>{TWO_D_DISPLACEMENT_LABELS.vertical} ({uDisp})</th><th>{TWO_D_DISPLACEMENT_LABELS.rotation} (mrad)</th></tr>
        </thead>
        <tbody>
          {#each resultsStore.results.displacements as d}
            <tr>
              <td class="id-cell">{d.nodeId}</td>
              <td class="num">{dsp(components.plane(d.ux, 'x'))}</td>
              <td class="num">{dsp(components.plane(get2DDisplayDisplacementVertical(d), 'z'))}</td>
              <td class="num">{(components.plane(get2DDisplayRotation(d), 'rot') * 1000).toFixed(4)}</td>
            </tr>
          {/each}
        </tbody>
      </table>

    {:else if resultsSubTab === 'reactions'}
      <table>
        <thead>
          <tr><th>{t('table.nodeLabel')}</th><th>{TWO_D_REACTION_LABELS.horizontal} ({uF})</th><th>{TWO_D_REACTION_LABELS.vertical} ({uF})</th><th>{TWO_D_REACTION_LABELS.moment} ({uM})</th></tr>
        </thead>
        <tbody>
          {#each resultsStore.results.reactions as r}
            <tr>
              <td class="id-cell">{r.nodeId}</td>
              <td class="num">{frc(components.plane(r.rx, 'x'))}</td>
              <td class="num">{frc(components.plane(get2DDisplayReactionVertical(r), 'z'))}</td>
              <td class="num">{mom(components.plane(get2DDisplayMoment(r), 'rot', -1))}</td>
            </tr>
          {/each}
        </tbody>
      </table>

    {:else if resultsSubTab === 'forces'}
      <table>
        <thead>
          <tr><th>{t('table.elemLabel')}</th><th>Ni ({uF})</th><th>Nj ({uF})</th><th>Vi ({uF})</th><th>Vj ({uF})</th><th>Mi ({uM})</th><th>Mj ({uM})</th></tr>
        </thead>
        <tbody>
          {#each resultsStore.results.elementForces as ef}
            <tr>
              <td class="id-cell">{ef.elementId}</td>
              <td class="num">{frc(ef.nStart)}</td>
              <td class="num">{frc(ef.nEnd)}</td>
              <td class="num">{frc(ef.vStart)}</td>
              <td class="num">{frc(ef.vEnd)}</td>
              <td class="num">{mom(-ef.mStart)}</td>
              <td class="num">{mom(-ef.mEnd)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/if}

  {#if resultsSubTab === 'diagnostics' && allDiagnostics.length > 0}
    <table>
      <thead>
        <tr><th>{t('results.diagSource')}</th><th>{t('results.diagType')}</th><th>{t('results.diagMessage')}</th><th>{t('results.diagSeverity')}</th></tr>
      </thead>
      <tbody>
        {#each allDiagnostics as d}
          <tr>
            <td class="id-cell">{d.source}</td>
            <td>{d.type}</td>
            {#if __PUBLIC_FEATURES__.proPlatesUnified}
              <td title={withoutIssueRef(d.message) !== d.message ? d.message : undefined} data-testid="results-diag-message">{withoutIssueRef(d.message)}</td>
            {:else}
              <td>{d.message}</td>
            {/if}
            <td class={d.severity === 'warning' ? 'severity-warn' : d.severity === 'error' ? 'severity-err' : ''}>{d.severity}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

{/if}

<style>
  .containment-refusal { margin: 6px 8px; padding: 6px 8px; border-left: 3px solid var(--st-danger); background: var(--st-danger-bg); color: var(--st-text); font-size: 0.72rem; line-height: 1.4; }
  .withheld-banner { margin-bottom: 8px; }
  .results-case-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-bottom: 1px solid var(--st-border);
  }
  .results-case-bar select {
    flex: 1;
    min-width: 0;
    padding: 3px 6px;
    border-radius: var(--st-radius, 3px);
    border: 1px solid var(--st-border);
    background: var(--st-surface-3);
    color: var(--st-text);
    font-size: 0.74rem;
  }

  table {
    width: max-content;
    min-width: 100%;
    border-collapse: collapse;
  }

  th {
    text-align: left;
    padding: 0.25rem 0.35rem;
    color: var(--st-text-3);
    font-weight: 500;
    font-size: 0.65rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    border-bottom: 1px solid var(--st-surface-3);
    position: sticky;
    top: 0;
    background: var(--st-surface-2);
    white-space: nowrap;
  }

  td {
    padding: 0.2rem 0.35rem;
    border-bottom: 1px solid var(--st-bg);
    color: var(--st-text-2);
    white-space: nowrap;
  }

  .id-cell {
    color: var(--st-value);
    font-weight: 600;
  }

  .num {
    font-family: 'Courier New', monospace;
    text-align: right;
  }

  tr:hover {
    background: color-mix(in srgb, var(--st-value) 5%, transparent);
  }

  .results-sub-tabs {
    display: flex;
    gap: 0;
    border-bottom: 1px solid var(--st-surface-3);
    background: var(--st-surface-2);
    flex-shrink: 0;
  }

  .results-sub-tabs button {
    padding: 0.35rem 0.75rem;
    border: none;
    background: transparent;
    color: var(--st-text-3);
    cursor: pointer;
    font-size: 0.72rem;
    border-bottom: 2px solid transparent;
  }
  .results-sub-tabs button:hover { color: var(--st-text); }
  /*
     An active tab takes the accent, like every other active control in the
     shell. These were amber, which this palette reserves for a warning — so
     "Displacements is the tab you are on" was drawn in the colour that
     elsewhere means "something needs your attention".
  */
  .results-sub-tabs button.active {
    color: var(--st-accent);
    border-bottom-color: var(--st-accent);
  }

  .combo-view-tabs {
    background: var(--st-surface-2) !important;
  }
  .combo-view-tabs button.active {
    color: var(--st-accent) !important;
    border-bottom-color: var(--st-accent) !important;
  }

  .results-content {
    flex: 1;
    overflow: auto;
  }

  .severity-warn { color: var(--st-warn); font-weight: 600; }
  .severity-err { color: var(--st-accent); font-weight: 600; }
</style>
