<script lang="ts">
  import { fmtPeak, smallUnit } from '../../lib/store/display-units.svelte';
  import { onMount } from 'svelte';
  import { offerStudy } from '../../lib/store/study-runs';
  import { peakOf } from '../../lib/engine/study-facts';
  import { caseNameShown } from '../../lib/axes/case-names';
  import { knownIssueResultDisposition } from '../../lib/engine/known-issues';
  import { modelStore, uiStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { localizeEngineText } from '../../lib/i18n/engine-text';
  import { errorText } from '../../lib/utils/error-text';
  import { centerlineInput } from '../../lib/store/dynamic-input';
  import { caseSolverLoads3D } from '../../lib/engine/solver-service';
  import { stagedLoadsByCase, stagedStagesPayload, stagedRefusal, stagedDefaultCaseIds, stagedCasesRefusal, stageIdsBad, stageFieldBad, stageDraftsWithout, type PanelStage, type StageIdField, type StageDrafts } from '../../lib/engine/advanced-analyses';
  import { variableExpansionFor } from '../../lib/engine/variable-members';
  import { solveStaged3D } from '../../lib/engine/wasm-solver';
  import { siteData, stagesForAnalysis } from '../../lib/store/site.svelte';
  import { proAnalyses, stageKnownIds as knownFor } from '../../lib/store/pro-analyses.svelte';

  let { result = $bindable(null), solving = $bindable(false), disabled, onError, onRan }: {
    result: any | null;
    solving: boolean;
    disabled: boolean;
    onError: (message: string | null) => void;
    onRan: () => void;
  } = $props();

  const stages = $derived(proAnalyses.stages);
  const elementIds = $derived([...modelStore.elements.keys()]);
  const plateIds = $derived([...modelStore.plates.keys()]);
  const quadIds = $derived([...modelStore.quads.keys()]);
  const hasPhases = $derived(siteData().phases.length > 0);

  const peak = (ds: any[]) => fmtPeak(Math.max(...ds.map((d: any) => Math.hypot(d.ux ?? 0, d.uy ?? 0, d.uz ?? 0))));

  const drafts = $derived(proAnalyses.stageDrafts);
  const setDrafts = (next: StageDrafts) => { proAnalyses.stageDrafts = next; };
  const badIds = $derived(stageIdsBad(stages, drafts, knownFor));
  const badOf = (i: number, f: StageIdField) => stageFieldBad(stages[i][f], drafts[`${i}:${f}`], knownFor(f)).length > 0;
  const idText = (i: number, f: StageIdField) => drafts[`${i}:${f}`] ?? stages[i][f].join(',');
  const named = (i: number, f: StageIdField) => stages[i][f].length > 0 || drafts[`${i}:${f}`] !== undefined;

  function edit(i: number, patch: Partial<PanelStage>) {
    proAnalyses.stages = stages.map((s, k) => (k === i ? { ...s, ...patch } : s));
  }

  function editIds(i: number, f: StageIdField, text: string) {
    setDrafts({ ...drafts, [`${i}:${f}`]: text });
  }

  function removeStage(i: number) {
    const kept = stages.filter((_, k) => k !== i);
    setDrafts(stageDraftsWithout(drafts, i));
    proAnalyses.stages = kept;
  }

  function fromPhases() {
    setDrafts({});
    proAnalyses.stages = stagesForAnalysis();
  }

  function addStage() {
    const first = stages.length === 0;
    proAnalyses.stages = [...stages, {
      name: t('pro.stageN').replace('{n}', String(stages.length + 1)),
      elementsAdded: first ? [...elementIds] : [],
      elementsRemoved: [],
      caseIds: first ? stagedDefaultCaseIds(modelStore.model) : [],
      platesAdded: first ? [...plateIds] : [],
      quadsAdded: first ? [...quadIds] : [],
      platesRemoved: [], quadsRemoved: [],
    }];
  }

  function handleStaged(tell: (m: string) => void = () => {}) {
    const refuse = (m: string) => { onError(m); tell(m); };
    onError(null);
    result = null;
    if (badIds.length > 0) { refuse(tp('adv.stageIdsInvalid', { ids: badIds.join(', ') })); return; }
    if (variableExpansionFor(modelStore.model as never) !== undefined) { refuse(t('advanced.variableUnsupported')); return; }
    const caseRefusal = stagedCasesRefusal(modelStore.model, stages);
    if (caseRefusal) { refuse(t(caseRefusal)); return; }
    solving = true;
    try {
      const base = centerlineInput();
      const refusal = stagedRefusal(base);
      if (refusal) { refuse(t(refusal)); solving = false; return; }
      const cases = caseSolverLoads3D(modelStore.model as never, modelStore.model.loadCases, uiStore.includeSelfWeight, uiStore.axisConvention3D === 'leftHand');
      const { loads, indicesOf } = stagedLoadsByCase(cases);
      const supportNodes = [...new Set([...modelStore.supports.values()].map((sp) => sp.nodeId))];
      result = solveStaged3D({ solver: { ...base, loads }, stages: stagedStagesPayload(stages, indicesOf, supportNodes) });
      onRan();
    } catch (e: any) {
      refuse(tp('adv.failed', { analysis: t('adv.name.staged'), error: localizeEngineText(errorText(e, t('pro.unknownError'))) }));
    }
    solving = false;
  }

  onMount(() => offerStudy('staged', (s) => {
    if (disabled || solving) return { ok: false, error: t(disabled ? 'advanced.emptyModel' : 'pro.solving') };
    const asked = s.stages as Array<{ name: string; members: number[]; cases: number[] }> | undefined;
    if (asked) {
      setDrafts({});
      proAnalyses.stages = asked.map((g, i) => ({
        name: g.name, elementsAdded: g.members, elementsRemoved: [], caseIds: g.cases,
        platesAdded: i === 0 ? [...plateIds] : [], quadsAdded: i === 0 ? [...quadIds] : [], platesRemoved: [], quadsRemoved: [],
      }));
    } else if (stages.length === 0) addStage();
    let failed: string | null = null;
    handleStaged((m) => { failed = m; });
    return result && !failed ? { ok: true, data: { stages: (result.stages ?? []).map((g: any, i: number) => ({ stage: stages[i]?.name, maxDisplacementM: peakOf(g.results?.displacements ?? g.displacements) })) } } : { ok: false, error: failed ?? t('pro.unknownError') };
  }));
</script>

<div class="adv-panel" data-testid="staged-panel">
  <div class="adv-row">
    <button class="adv-btn-sm" onclick={addStage} data-testid="stage-add">{t('pro.addStage')}</button>
    {#if hasPhases}<button class="adv-btn-sm" onclick={fromPhases} data-testid="stages-from-phases">{t('site.ui.stagesFromPhases')}</button>{/if}
  </div>
  {#each stages as stage, i (i)}
    <div class="adv-stage-card" data-testid="stage-{i}">
      <div class="adv-stage-header">
        <input type="text" class="adv-stage-name" value={stage.name} oninput={(e) => edit(i, { name: (e.target as HTMLInputElement).value })} />
        <button class="adv-rm" onclick={() => removeStage(i)} aria-label={t('pro.delete')} data-testid="stage-remove-{i}">x</button>
      </div>
      <label class="adv-label">{t('pro.addElemIds')} <input type="text" class="adv-text" class:adv-text-bad={badOf(i, 'elementsAdded')} aria-invalid={badOf(i, 'elementsAdded')} value={idText(i, 'elementsAdded')} oninput={(e) => editIds(i, 'elementsAdded', (e.target as HTMLInputElement).value)} data-testid="stage-elements-{i}" /></label>
      <label class="adv-label">{t('pro.removeElemIds')} <input type="text" class="adv-text" class:adv-text-bad={badOf(i, 'elementsRemoved')} aria-invalid={badOf(i, 'elementsRemoved')} value={idText(i, 'elementsRemoved')} oninput={(e) => editIds(i, 'elementsRemoved', (e.target as HTMLInputElement).value)} /></label>
      {#if plateIds.length || named(i, 'platesAdded') || named(i, 'platesRemoved')}
        <label class="adv-label">{t('pro.addPlateIds')} <input type="text" class="adv-text" class:adv-text-bad={badOf(i, 'platesAdded')} aria-invalid={badOf(i, 'platesAdded')} value={idText(i, 'platesAdded')} oninput={(e) => editIds(i, 'platesAdded', (e.target as HTMLInputElement).value)} /></label>
        <label class="adv-label">{t('pro.removePlateIds')} <input type="text" class="adv-text" class:adv-text-bad={badOf(i, 'platesRemoved')} aria-invalid={badOf(i, 'platesRemoved')} value={idText(i, 'platesRemoved')} oninput={(e) => editIds(i, 'platesRemoved', (e.target as HTMLInputElement).value)} /></label>
      {/if}
      {#if quadIds.length || named(i, 'quadsAdded') || named(i, 'quadsRemoved')}
        <label class="adv-label">{t('pro.addQuadIds')} <input type="text" class="adv-text" class:adv-text-bad={badOf(i, 'quadsAdded')} aria-invalid={badOf(i, 'quadsAdded')} value={idText(i, 'quadsAdded')} oninput={(e) => editIds(i, 'quadsAdded', (e.target as HTMLInputElement).value)} /></label>
        <label class="adv-label">{t('pro.removeQuadIds')} <input type="text" class="adv-text" class:adv-text-bad={badOf(i, 'quadsRemoved')} aria-invalid={badOf(i, 'quadsRemoved')} value={idText(i, 'quadsRemoved')} oninput={(e) => editIds(i, 'quadsRemoved', (e.target as HTMLInputElement).value)} /></label>
      {/if}
      <span class="adv-label">{t('adv.stageCases')}:
        {#each modelStore.model.loadCases.filter((lc) => !lc.spectral || stage.caseIds.includes(lc.id)) as lc (lc.id)}
          <label class="adv-check"><input type="checkbox" checked={stage.caseIds.includes(lc.id)}
            onchange={(e) => { const on = (e.target as HTMLInputElement).checked; edit(i, { caseIds: on ? [...stage.caseIds, lc.id] : stage.caseIds.filter((c) => c !== lc.id) }); }} /> {caseNameShown(lc)}</label>
        {/each}
      </span>
    </div>
  {/each}
  {#if badIds.length > 0}<div class="adv-alert" role="alert" data-testid="stage-ids-invalid">{tp('adv.stageIdsInvalid', { ids: badIds.join(', ') })}</div>{/if}
  <button class="adv-run-btn" onclick={() => handleStaged()} disabled={disabled || solving || stages.length === 0 || badIds.length > 0} data-testid="adv-run-staged">{solving ? t('pro.solving') : t('pro.solveStaged')}</button>
</div>
{#if badIds.length === 0}
{#each knownIssueResultDisposition(result).messages as message}<div class="adv-alert" role="alert">{message}</div>{/each}
{#if result && !knownIssueResultDisposition(result).refused}
  <div class="adv-inline" data-testid="staged-summary">
    {#each result.stages ?? [] as sr, i}
      <div>{t('pro.stageN').replace('{n}', String(i + 1))}: {sr.stageName}{#if sr.results?.displacements?.length} — δmax={peak(sr.results.displacements)} {smallUnit()}{/if}</div>
    {/each}
    {#if result.finalResults?.displacements?.length}<span>{t('pro.totalMaxDisp')}: {peak(result.finalResults.displacements)} {smallUnit()}</span>{/if}
  </div>
{/if}
{/if}

<style>
  .adv-panel { display: flex; flex-direction: column; gap: 6px; padding: 6px 0; }
  .adv-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .adv-hint { font-size: 0.75rem; color: var(--st-text-3); font-style: italic; }
  .adv-label { font-size: 0.75rem; color: var(--st-text-3); display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
  .adv-check { font-size: 0.75rem; color: var(--st-text-2); display: flex; align-items: center; gap: 4px; cursor: pointer; }
  .adv-text { flex: 1; min-width: 80px; padding: 3px 5px; font-size: 0.75rem; background: var(--st-surface); border: 1px solid var(--st-surface-3); border-radius: 3px; color: var(--st-text-2); }
  .adv-text-bad { border-color: var(--st-danger); }
  .adv-btn-sm { padding: 3px 10px; font-size: 0.75rem; color: var(--st-text-2); background: var(--st-surface-2); border: 1px solid var(--st-surface-3); border-radius: 3px; cursor: pointer; }
  .adv-btn-sm:hover { color: var(--st-text); background: var(--st-surface-3); }
  .adv-rm { background: none; border: none; color: var(--st-text-3); cursor: pointer; font-size: 0.75rem; }
  .adv-rm:hover { color: var(--st-danger); }
  .adv-stage-card { background: var(--st-surface); border: 1px solid var(--st-surface-3); border-radius: 4px; padding: 6px 8px; display: flex; flex-direction: column; gap: 4px; }
  .adv-stage-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .adv-stage-name { flex: 1; min-width: 0; padding: 3px 5px; font-size: 0.75rem; font-weight: 600; background: transparent; border: none; border-bottom: 1px solid var(--st-surface-3); color: var(--st-text-2); }
  .adv-stage-name:focus { border-color: var(--st-value); outline: none; }
  .adv-run-btn { align-self: flex-start; padding: 5px 14px; font-size: 0.75rem; font-weight: 600; color: var(--st-text); background: linear-gradient(135deg, var(--st-surface-3), var(--st-hair-strong)); border: 1px solid var(--st-value); border-radius: 4px; cursor: pointer; }
  .adv-run-btn:disabled { opacity: 0.35; cursor: not-allowed; }
  .adv-inline { font-size: 0.75rem; color: var(--st-text-2); padding: 2px 0; font-family: monospace; }
  .adv-alert { margin: 4px 0; padding: 4px 8px; font-size: 0.75rem; line-height: 1.4; color: var(--st-warn); background: var(--st-surface-2); border-radius: 3px; }
</style>
