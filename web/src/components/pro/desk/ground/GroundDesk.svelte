<script lang="ts">
  /**
   * The ground studies of the project as a place of design: the list, the study in hand drawn as
   * a section with its analysis, and beside it what it states and what it answers. A study is
   * made from scratch or from a footing of the model, whose size, forces and soil it takes.
   */
  import { t, tp } from '../../../../lib/i18n';
  import { modelStore, resultsStore } from '../../../../lib/store';
  import { groundStudies } from '../../../../lib/store/ground-studies.svelte';
  import { previewGround } from '../../../../lib/ground/kernel';
  import { GROUND_FIELDS, type GroundField } from '../../../../lib/ground/fields';
  import { GROUND_STUDY_KINDS, type GroundStudy, type GroundStudyKind } from '../../../../lib/ground/study';
  import type { SoilMesh } from '../../../../lib/ground/engine-types';
  import { stageLabel } from '../../../../lib/ground/stage-names';
  import GroundForm from './GroundForm.svelte';
  import GroundResults from './GroundResults.svelte';
  import GroundViewer, { type GroundDiagram } from './GroundViewer.svelte';

  let side = $state<'model' | 'results'>('model');
  let stageId = $state<string | null>(null);
  let field = $state<GroundField>('u');
  let deform = $state(true);
  let showMesh = $state(true);
  let diagram = $state<GroundDiagram>('moment');
  let notice = $state<string | null>(null);

  const studies = $derived.by(() => { void modelStore.model.groundStudies; return groundStudies.list(); });
  const study = $derived(studies.find((s) => s.id === groundStudies.inHand()) ?? null);
  const footings = $derived.by(() => { void modelStore.modelVersion; return [...modelStore.model.footings.values()].filter((f) => !studies.some((s) => s.kind === 'footing' && s.footingId === f.id)); });
  const build = $derived(study ? groundStudies.build(study.id) : null);
  const run = $derived(study ? groundStudies.runOf(study.id) : null);
  const fresh = $derived.by(() => { void modelStore.model.groundStudies; return study ? groundStudies.current(study.id) : false; });
  const analysed = $derived(run?.status === 'done' && run.result && run.plan ? { result: run.result, plan: run.plan } : null);
  const preview = $derived.by((): SoilMesh | { error: string } | null => {
    if (!build || !('input' in build)) return null;
    try { return previewGround(build.input); } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  });
  const mesh = $derived(fresh && analysed ? analysed.result.mesh : preview && 'nodes' in preview ? preview : null);
  const stage = $derived(fresh && analysed ? analysed.result.stages.find((s) => s.id === stageId) ?? analysed.result.stages[analysed.result.stages.length - 1] ?? null : null);
  const linked = $derived.by(() => { void modelStore.modelVersion; void resultsStore.perCombo3D; return study?.kind === 'footing' && study.footingId !== null && modelStore.model.footings.has(study.footingId); });
  const profiled = $derived.by(() => { void modelStore.model.geotechnical; return study?.kind === 'footing' && study.profileId !== null && !!modelStore.model.geotechnical?.profiles.some((p) => p.id === study.profileId); });

  function layerOf(region: number): number {
    if (!study || !build || !('input' in build)) return 0;
    const material = build.input.regions[region]?.material ?? '';
    return material.startsWith('layer-') ? study.layers.findIndex((l) => `layer-${l.id}` === material) : -1;
  }

  function add(kind: GroundStudyKind) {
    groundStudies.add(kind, tp('ground.study.default', { kind: t(`ground.kind.${kind}`), n: studies.filter((s) => s.kind === kind).length + 1 }), t('ground.layer.first'));
    side = 'model';
  }
  function addFooting(footingId: number) {
    if (groundStudies.addForFooting(footingId, t('ground.layer.first')) !== null) side = 'model';
  }
  async function analyze() {
    if (!study) return;
    notice = null;
    stageId = null;
    await groundStudies.analyze(study.id);
    if (groundStudies.runOf(study.id)?.status === 'done') side = 'results';
  }
  function apply(modulus: number) {
    if (study && groundStudies.applySubgradeModulus(study.id, modulus)) notice = tp('ground.result.applied', { value: Math.round(modulus).toLocaleString() });
  }
  const badge = (s: GroundStudy) => {
    const r = groundStudies.runOf(s.id);
    if (r?.status === 'running') return '…';
    if (r?.status === 'failed') return '!';
    const factors = r?.result?.stages.flatMap((st) => (st.safety ? [st.safety.factor] : [])) ?? [];
    return factors.length ? `FS ${Math.min(...factors).toFixed(2)}` : '—';
  };
</script>

<div class="gd" data-testid="ground-desk">
  <aside class="gd-side">
    <h3>{t('ground.title')}</h3>
    {#if studies.length === 0}<p class="gd-note">{t('ground.intro')}</p>{/if}
    <div class="gd-actions">
      {#each GROUND_STUDY_KINDS as kind}
        <button class="gd-btn" onclick={() => add(kind)} data-testid="ground-new-{kind}">+ {t(`ground.kind.${kind}`)}</button>
      {/each}
    </div>
    {#if footings.length}
      <label class="gd-from">{t('ground.fromFooting')}
        <select onchange={(e) => { const v = Number((e.currentTarget as HTMLSelectElement).value); (e.currentTarget as HTMLSelectElement).value = ''; if (v) addFooting(v); }} data-testid="ground-from-footing">
          <option value="">{t('ground.fromFooting.pick')}</option>
          {#each footings as f (f.id)}<option value={f.id}>{f.name} · {f.B} × {f.L} m</option>{/each}
        </select>
      </label>
    {/if}
    <ul class="gd-items">
      {#each studies as s (s.id)}
        <li class:on={study?.id === s.id}>
          <button class="gd-item" onclick={() => { groundStudies.pick(s.id); stageId = null; }} data-testid="ground-study">
            <span>{s.name}</span><span class="gd-badge">{badge(s)}</span>
          </button>
          <button class="gd-x" onclick={() => groundStudies.remove(s.id)} aria-label={tp('ground.remove', { name: s.name })}>×</button>
        </li>
      {/each}
    </ul>
    {#if studies.length === 0}<p class="gd-note" data-testid="ground-empty">{t('ground.empty')}</p>{/if}

    {#if study}
      <div class="gd-tabs" role="tablist">
        <button role="tab" aria-selected={side === 'model'} class:on={side === 'model'} onclick={() => (side = 'model')} data-testid="ground-tab-model">{t('ground.tab.model')}</button>
        <button role="tab" aria-selected={side === 'results'} class:on={side === 'results'} onclick={() => (side = 'results')} disabled={!analysed} data-testid="ground-tab-results">{t('ground.tab.results')}</button>
      </div>
      {#if side === 'results' && analysed}
        <GroundResults {study} plan={analysed.plan} result={analysed.result} stageId={stage?.id ?? null} onstage={(id) => (stageId = id)} canApply={!!profiled} onapply={apply} />
      {:else}
        <GroundForm {study} onchange={(patch) => groundStudies.update(study.id, patch)} canRefresh={!!linked} onrefresh={() => { notice = groundStudies.refreshLoads(study.id) ? t('ground.load.refreshed') : t('ground.load.noResults'); }} />
      {/if}
    {/if}
  </aside>

  <section class="gd-main">
    {#if study && build}
      <div class="gd-bar">
        <button class="gd-btn gd-go" onclick={analyze} disabled={!('input' in build) || run?.status === 'running'} data-testid="ground-analyze">{run?.status === 'running' ? t('ground.analyzing') : t('ground.analyze')}</button>
        {#if run?.status === 'running'}<button class="gd-btn" onclick={() => groundStudies.stop(study.id)}>{t('ground.stop')}</button>{/if}
        {#if fresh && analysed}
          <label>{t('ground.view.stage')}
            <select value={stage?.id ?? ''} onchange={(e) => (stageId = (e.currentTarget as HTMLSelectElement).value)} data-testid="ground-stage-select">
              {#each analysed.result.stages.filter((s) => s.ran) as s (s.id)}<option value={s.id}>{stageLabel(study, s.id, t)}</option>{/each}
            </select>
          </label>
          <label>{t('ground.view.field')}
            <select bind:value={field} data-testid="ground-field">
              {#each GROUND_FIELDS as f}<option value={f}>{t(`ground.field.${f}`)}</option>{/each}
            </select>
          </label>
          <label class="gd-check"><input type="checkbox" bind:checked={deform} /> {t('ground.view.deformed')}</label>
          {#if study.kind === 'excavation'}
            <label>{t('ground.view.diagram')}
              <select bind:value={diagram}>
                {#each ['none', 'moment', 'shear', 'axial'] as const as d}<option value={d}>{t(`ground.diagram.${d}`)}</option>{/each}
              </select>
            </label>
          {/if}
        {/if}
        <label class="gd-check"><input type="checkbox" bind:checked={showMesh} /> {t('ground.view.mesh')}</label>
        {#if run?.status === 'done' && fresh}<span class="gd-time" data-testid="ground-done">{tp('ground.done', { seconds: run.seconds.toFixed(1) })}</span>{/if}
      </div>
      {#if !('input' in build)}
        <p class="gd-bad" data-testid="ground-blocked">{t(build.blockedKey)}</p>
      {:else if preview && 'error' in preview}
        <p class="gd-bad" data-testid="ground-blocked">{preview.error}</p>
      {/if}
      {#if run?.status === 'failed' && run.message}<p class="gd-bad" data-testid="ground-failed">{run.message}</p>{/if}
      {#if run?.status === 'done' && !fresh}<p class="gd-note" data-testid="ground-stale">{t('ground.stale')}</p>{/if}
      {#if notice}<p class="gd-note" data-testid="ground-notice">{notice}</p>{/if}
      <div class="gd-canvas">
        {#if mesh && 'input' in build}
          <GroundViewer {mesh} input={build.input} {stage} field={stage ? field : 'none'} deform={deform && !!stage} {showMesh} {diagram} {layerOf} />
        {/if}
      </div>
    {:else}
      <p class="gd-note">{t('ground.pick')}</p>
    {/if}
  </section>
</div>

<style>
  .gd { display: grid; grid-template-columns: minmax(16rem, 21rem) minmax(0, 1fr); gap: 10px; height: 100%; min-height: 0; padding: 8px; font-size: 0.74rem; color: var(--st-text); }
  .gd-side { min-height: 0; overflow: auto; }
  .gd-main { min-height: 0; display: flex; flex-direction: column; gap: 6px; }
  .gd-canvas { flex: 1; min-height: 12rem; }
  h3 { margin: 0 0 6px; font-size: 0.8rem; }
  .gd-note { margin: 4px 0; color: var(--st-text-2); }
  .gd-bad { margin: 0; color: var(--st-red-text); }
  .gd-actions, .gd-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
  .gd-bar label { display: flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  .gd-from { display: grid; gap: 2px; margin: 6px 0; color: var(--st-text-2); }
  select { font: inherit; padding: 1px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  .gd-btn { font: inherit; font-size: 0.7rem; padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-3); color: var(--st-text); cursor: pointer; }
  .gd-go { border-color: var(--st-accent); }
  .gd-btn:disabled { opacity: 0.5; cursor: default; }
  .gd-time { color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .gd-items { list-style: none; margin: 6px 0 0; padding: 0; }
  .gd-items li { display: flex; align-items: stretch; border-top: 1px solid var(--st-hair); }
  .gd-items li.on { background: var(--st-surface-2); }
  .gd-item { flex: 1; display: flex; justify-content: space-between; gap: 6px; font: inherit; padding: 3px 4px; border: 0; background: none; color: var(--st-text); cursor: pointer; text-align: left; }
  .gd-badge { font-variant-numeric: tabular-nums; color: var(--st-text-2); }
  .gd-x { border: 0; background: none; color: var(--st-text-2); cursor: pointer; font-size: 0.9rem; padding: 0 6px; }
  .gd-tabs { display: flex; gap: 4px; margin: 8px 0 6px; }
  .gd-tabs button { flex: 1; font: inherit; padding: 3px 6px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-3); color: var(--st-text); cursor: pointer; }
  .gd-tabs button.on { border-color: var(--st-accent); }
  .gd-tabs button:disabled { opacity: 0.5; cursor: default; }
  button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }
  @media (max-width: 700px) { .gd { grid-template-columns: 1fr; height: auto; } }
</style>
