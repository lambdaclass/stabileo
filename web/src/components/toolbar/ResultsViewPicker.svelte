<script lang="ts">
  import { caseNameShown, combinationNameShown } from '../../lib/axes/case-names';
  /**
   * Which result the drawing shows (the loads together, a case, a combination, the envelope) and
   * which to compare it with. In the results panel, and in Basic's options bar under the ribbon
   * while load cases and combinations are on (`uiStore.loadCasesEnabled`).
   */
  import { resultCaseName } from '../../lib/engine/settlement-case';
  import { uiStore, resultsStore, modelStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  import { primaryViewChoice } from '../../lib/store/result-view-choice';

  let { showsPrimary = true, showsSecondary = false, inBar = false }: { showsPrimary?: boolean; showsSecondary?: boolean; inBar?: boolean } = $props();
  const is3D = $derived(uiStore.is3DWorkspace);
  const sets = $derived(is3D ? resultsStore.displaySets3D : resultsStore.displaySets2D);
  function caseLabel(id: number) {
    const lc = modelStore.loadCases.find(c => c.id === id);
    return lc ? caseNameShown(lc) : resultCaseName(id, [], t('svc.settlementCase'), `${t('results.caseFallback')} `);
  }
  const caseKeys = $derived([...sets.cases.keys()]);
  const comboKeys = $derived([...sets.combos.keys()]);
  const choice = $derived(primaryViewChoice(is3D));
  /** A deformed shape or a colour map is of one load state: an envelope has neither. */
  const envelopeFits = $derived(resultsStore.diagramType !== 'deformed' && resultsStore.diagramType !== 'colorMap');
  $effect(() => {
    if (envelopeFits || resultsStore.activeView !== 'envelope') return;
    resultsStore.activeCaseId = null;
    resultsStore.activeView = 'single';
  });
</script>

<div class="rvp" class:in-bar={inBar} data-testid={inBar ? 'results-view-bar' : 'results-view-panel'}>
{#if showsPrimary}
  <div class="input-group">
    <!--
      No visible label: every option names itself ("Simple loads",
      a case, a combination), so the word in front of them spent a
      third of a narrow panel's width restating the obvious. The
      accessible name stays for anyone who cannot see that.
    -->
    <select
      aria-label={t('results.primary')}
      value={choice.value}
      onchange={(e) => {
        const val = (e.target as HTMLSelectElement).value;
        const clearOverlay = () => { if (is3D) resultsStore.setOverlay3D(null); else resultsStore.setOverlay(null); };
        if (val === 'single') {
          resultsStore.activeCaseId = null;
          resultsStore.activeView = 'single';
          clearOverlay();
        } else if (val === 'envelope') {
          resultsStore.activeCaseId = null;
          resultsStore.activeView = 'envelope';
          clearOverlay();
        } else if (val.startsWith('case_')) {
          resultsStore.activeCaseId = Number(val.replace('case_', ''));
          clearOverlay();
        } else if (val.startsWith('combo_')) {
          resultsStore.activeCaseId = null;
          resultsStore.activeView = 'combo';
          resultsStore.activeComboId = Number(val.replace('combo_', ''));
        }
      }}>
      <option value="single">{t('results.simpleLoads')}</option>
      {#each caseKeys as caseId}
        <option value={`case_${caseId}`}>{caseLabel(caseId)}</option>
      {/each}
      {#each comboKeys as comboId}
        {@const combo = modelStore.model.combinations.find(c => c.id === comboId)}
        <option value={`combo_${comboId}`}>{(combo ? combinationNameShown(combo) : undefined) ?? `${t('results.comboFallback')} ${comboId}`}</option>
      {/each}
      {#if choice.envelope && envelopeFits}<option value="envelope">{choice.envelope.name ?? t('results.envelope')}{#if !choice.envelope.available} · {t('pro.noResults')}{/if}</option>{/if}
    </select>
  </div>
  <!--
    Comparison overlays a second DIAGRAM on the first. There is
    nothing to overlay when the result is painted onto the members
    themselves: two colours on one bar is one colour.
  -->
  {#if showsSecondary}
    <div class="input-group">
      <label>{t('results.compare')}:</label>
      <select onchange={(e) => {
        const val = (e.target as HTMLSelectElement).value;
        if (val === 'none') {
          if (is3D) resultsStore.setOverlay3D(null);
          else resultsStore.setOverlay(null);
        } else if (val === 'single') {
          if (is3D) resultsStore.setOverlay3D(resultsStore.singleResults3D, t('results.simpleLoads'));
          else resultsStore.setOverlay(resultsStore.singleResults, t('results.simpleLoads'));
        } else if (val === 'envelope') {
          const label = choice.envelope?.name ?? t('results.envelope');
          if (is3D) resultsStore.setOverlay3D(resultsStore.fullEnvelope3D?.maxAbsResults3D ?? null, label);
          else resultsStore.setOverlay(resultsStore.fullEnvelope?.maxAbsResults ?? null, label);
        } else if (val.startsWith('case_')) {
          const id = Number(val.replace('case_', ''));
          const label = caseLabel(id);
          if (is3D) {
            const r3d = resultsStore.displaySets3D.cases.get(id);
            if (r3d) resultsStore.setOverlay3D(r3d, label);
          } else {
            const r = resultsStore.displaySets2D.cases.get(id);
            if (r) resultsStore.setOverlay(r, label);
          }
        } else if (val.startsWith('combo_')) {
          const id = Number(val.replace('combo_', ''));
          const combo = modelStore.model.combinations.find(c => c.id === id);
          const label = (combo ? combinationNameShown(combo) : undefined) ?? `${t('results.comboFallback')} ${id}`;
          if (is3D) {
            const r3d = resultsStore.displaySets3D.combos.get(id);
            if (r3d) resultsStore.setOverlay3D(r3d, label);
          } else {
            const r = resultsStore.displaySets2D.combos.get(id);
            if (r) resultsStore.setOverlay(r, label);
          }
        }
      }}>
        <option value="none">{t('results.noComparison')}</option>
        {#if is3D ? resultsStore.singleResults3D : resultsStore.singleResults}
          <option value="single">{t('results.simpleLoads')}</option>
        {/if}
        {#each caseKeys as caseId}
          <option value={`case_${caseId}`}>{caseLabel(caseId)}</option>
        {/each}
        {#each comboKeys as comboId}
          {@const combo = modelStore.model.combinations.find(c => c.id === comboId)}
          <option value={`combo_${comboId}`}>{(combo ? combinationNameShown(combo) : undefined) ?? `${t('results.comboFallback')} ${comboId}`}</option>
        {/each}
        {#if choice.envelope?.available && envelopeFits}
          <option value="envelope">{choice.envelope.name ?? t('results.envelope')}</option>
        {/if}
      </select>
    </div>
  {/if}
{/if}
</div>

<style>
  .rvp { display: contents; }
  .rvp.in-bar { display: flex; align-items: center; gap: 0.5rem; }
  .rvp.in-bar .input-group { display: flex; align-items: center; gap: 0.3rem; font-size: 0.72rem; color: var(--st-text-2); }
  .rvp.in-bar select {
    background: var(--st-surface-2);
    color: var(--st-text);
    border: 1px solid var(--st-hair-strong);
    border-radius: 3px;
    padding: 2px 4px;
    font-size: 0.72rem;
  }
</style>
