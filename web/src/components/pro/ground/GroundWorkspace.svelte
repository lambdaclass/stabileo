<script lang="ts">
  /**
   * The ground studies of the project over the whole window: the studies as tabs, what the one in
   * hand states on the left, its section drawn large in the middle and what the analysis answers
   * on the right. The panes are resized by the bars between them, and the section takes the
   * whole area when asked to.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, resultsStore } from '../../../lib/store';
  import { groundProgressShare, groundStudies } from '../../../lib/store/ground-studies.svelte';
  import { previewGround } from '../../../lib/ground/kernel';
  import { GROUND_FIELDS, type GroundField } from '../../../lib/ground/fields';
  import { GROUND_STUDY_KINDS, type GroundStudy, type GroundStudyKind } from '../../../lib/ground/study';
  import type { SoilMesh } from '../../../lib/ground/engine-types';
  import { stageLabel } from '../../../lib/ground/stage-names';
  import { groundSteps } from '../../../lib/ground/progress';
  import { groundBadge } from '../../../lib/ground/badge';
  import StudyWorkspace from '../fe-studies/StudyWorkspace.svelte';
  import SplitPane from '../fe-studies/SplitPane.svelte';
  import StudyProgress from '../fe-studies/StudyProgress.svelte';
  import GroundKindFigure from './GroundKindFigure.svelte';
  import GroundForm from './GroundForm.svelte';
  import GroundResults from './GroundResults.svelte';
  import GroundViewer, { type GroundDiagram } from './GroundViewer.svelte';

  let { onclose }: { onclose: () => void } = $props();

  let stageId = $state<string | null>(null);
  let field = $state<GroundField>('u');
  let deform = $state(true);
  let showMesh = $state(true);
  let diagram = $state<GroundDiagram>('moment');
  let notice = $state<string | null>(null);
  let wide = $state(false);
  let adding = $state(false);

  const studies = $derived.by(() => { void modelStore.model.groundStudies; return groundStudies.list(); });
  const study = $derived(studies.find((s) => s.id === groundStudies.inHand()) ?? null);
  const footings = $derived.by(() => { void modelStore.modelVersion; return [...modelStore.model.footings.values()].filter((f) => !studies.some((s) => s.kind === 'footing' && s.footingId === f.id)); });
  const build = $derived(study ? groundStudies.build(study.id) : null);
  const run = $derived(study ? groundStudies.runOf(study.id) : null);
  const running = $derived(run?.status === 'running');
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
  const steps = $derived(study && build && 'input' in build && running ? groundSteps(study, build.input, run?.progress ?? null, t, tp) : []);
  const share = $derived(run?.progress ? (run.progress.fraction === null && run.progress.stage === run.progress.stages - 1 ? null : groundProgressShare(run.progress)) : 0);

  function layerOf(region: number): number {
    if (!study || !build || !('input' in build)) return 0;
    const material = build.input.regions[region]?.material ?? '';
    return material.startsWith('layer-') ? study.layers.findIndex((l) => `layer-${l.id}` === material) : -1;
  }
  function add(kind: GroundStudyKind) {
    groundStudies.add(kind, tp('ground.study.default', { kind: t(`ground.kind.${kind}`), n: studies.filter((s) => s.kind === kind).length + 1 }), t('ground.layer.first'));
    adding = false;
    stageId = null;
  }
  function addFooting(footingId: number) {
    groundStudies.addForFooting(footingId, t('ground.layer.first'));
    adding = false;
    stageId = null;
  }
  async function analyze() {
    if (!study) return;
    notice = null;
    stageId = null;
    await groundStudies.analyze(study.id);
  }
  function apply(modulus: number) {
    if (study && groundStudies.applySubgradeModulus(study.id, modulus)) notice = tp('ground.result.applied', { value: Math.round(modulus).toLocaleString() });
  }
  function remove(s: GroundStudy) {
    groundStudies.remove(s.id);
    stageId = null;
  }
</script>

{#snippet starter()}
  <div class="gw-kinds">
    {#each GROUND_STUDY_KINDS as kind (kind)}
      <button type="button" class="gw-kind" onclick={() => add(kind)} data-testid="ground-new-{kind}">
        <GroundKindFigure {kind} />
        <strong>{t(`ground.kind.${kind}`)}</strong>
        <span>{t(`ground.kind.${kind}.desc`)}</span>
      </button>
    {/each}
  </div>
  {#if footings.length}
    <label class="gw-from">{t('ground.fromFooting')}
      <select onchange={(e) => { const v = Number(e.currentTarget.value); e.currentTarget.value = ''; if (v) addFooting(v); }} data-testid="ground-from-footing">
        <option value="">{t('ground.fromFooting.pick')}</option>
        {#each footings as f (f.id)}<option value={f.id}>{f.name} · {f.B} × {f.L} m</option>{/each}
      </select>
    </label>
  {/if}
{/snippet}

<StudyWorkspace title={t('ground.title')} testid="ground-workspace" {onclose}>
  {#snippet items()}
    {#each studies as s (s.id)}
      {@const b = groundBadge(groundStudies.runOf(s.id))}
      <span class="gw-tab" class:on={study?.id === s.id}>
        <button type="button" class="gw-tab-open" role="tab" aria-selected={study?.id === s.id} onclick={() => { groundStudies.pick(s.id); stageId = null; adding = false; }} data-testid="ground-study">
          <span>{s.name}</span>{#if b.text}<small data-state={b.state}>{b.text}</small>{/if}
        </button>
        <button type="button" class="gw-tab-x" onclick={() => remove(s)} aria-label={tp('ground.remove', { name: s.name })} title={tp('ground.remove', { name: s.name })}>×</button>
      </span>
    {/each}
    {#if studies.length}
      <button type="button" class="gw-add" class:on={adding} onclick={() => (adding = !adding)} aria-expanded={adding} data-testid="ground-add">+ {t('ground.new')}</button>
    {/if}
  {/snippet}
  {#snippet tools()}
    {#if study && build}
      {#if run?.status === 'done' && fresh}<span class="gw-time" data-testid="ground-done">{tp('ground.done', { seconds: run.seconds.toFixed(1) })}</span>{/if}
      <button type="button" class="gw-btn gw-go" onclick={analyze} disabled={!('input' in build) || running} data-testid="ground-analyze">{running ? t('ground.analyzing') : t('ground.analyze')}</button>
    {/if}
  {/snippet}

  {#if !study || adding}
    <div class="gw-start" data-testid="ground-start">
      <h2>{t(studies.length ? 'ground.new' : 'ground.start.title')}</h2>
      <p>{t('ground.intro')}</p>
      {@render starter()}
      {#if studies.length === 0}<p class="gw-dim" data-testid="ground-empty">{t('ground.empty')}</p>{/if}
    </div>
  {:else if build}
    <SplitPane storageKey="ground-form" size={360} min={280} minOther={420} only={wide ? 'second' : null} label={t('ground.pane.model')}>
      {#snippet first()}
        <section class="gw-pane" data-testid="ground-pane-model">
          <h3>{t('ground.tab.model')}</h3>
          <div class="gw-scroll">
            <GroundForm {study} onchange={(patch) => groundStudies.update(study.id, patch)} canRefresh={!!linked} onrefresh={() => { notice = groundStudies.refreshLoads(study.id) ? t('ground.load.refreshed') : t('ground.load.noResults'); }} />
          </div>
        </section>
      {/snippet}
      {#snippet second()}
        <SplitPane storageKey="ground-results" sized="second" size={400} min={300} minOther={360} only={wide || !(fresh && analysed) ? 'first' : null} label={t('ground.pane.results')}>
          {#snippet first()}
            <section class="gw-pane gw-view">
              <div class="gw-bar">
                {#if fresh && analysed}
                  <label>{t('ground.view.stage')}
                    <select value={stage?.id ?? ''} onchange={(e) => (stageId = e.currentTarget.value)} data-testid="ground-stage-select">
                      {#each analysed.result.stages.filter((s) => s.ran) as s (s.id)}<option value={s.id}>{stageLabel(study, s.id, t)}</option>{/each}
                    </select>
                  </label>
                  <label>{t('ground.view.field')}
                    <select bind:value={field} data-testid="ground-field">
                      {#each GROUND_FIELDS as f (f)}<option value={f}>{t(`ground.field.${f}`)}</option>{/each}
                    </select>
                  </label>
                  <label class="gw-check"><input type="checkbox" bind:checked={deform} /> {t('ground.view.deformed')}</label>
                  {#if study.kind === 'excavation'}
                    <label>{t('ground.view.diagram')}
                      <select bind:value={diagram}>
                        {#each ['none', 'moment', 'shear', 'axial'] as const as d (d)}<option value={d}>{t(`ground.diagram.${d}`)}</option>{/each}
                      </select>
                    </label>
                  {/if}
                {/if}
                <label class="gw-check"><input type="checkbox" bind:checked={showMesh} /> {t('ground.view.mesh')}</label>
                <button type="button" class="gw-btn gw-wide" onclick={() => (wide = !wide)} aria-pressed={wide} title={t(wide ? 'feStudy.restore' : 'feStudy.maximize')} data-testid="ground-maximize">{wide ? '⤡' : '⤢'} <span>{t(wide ? 'feStudy.restore' : 'feStudy.maximize')}</span></button>
              </div>
              {#if !('input' in build)}
                <p class="gw-bad" data-testid="ground-blocked">{t(build.blockedKey)}</p>
              {:else if preview && 'error' in preview}
                <p class="gw-bad" data-testid="ground-blocked">{preview.error}</p>
              {/if}
              {#if run?.status === 'failed' && run.message}<p class="gw-bad" data-testid="ground-failed">{run.message}</p>{/if}
              {#if run?.status === 'stopped'}<p class="gw-dim" data-testid="ground-stopped">{t('ground.stopped')}</p>{/if}
              {#if run?.status === 'done' && !fresh}<p class="gw-dim" data-testid="ground-stale">{t('ground.stale')}</p>{/if}
              {#if notice}<p class="gw-dim" data-testid="ground-notice">{notice}</p>{/if}
              <div class="gw-canvas">
                {#if mesh && 'input' in build}
                  <GroundViewer {mesh} input={build.input} {stage} field={stage ? field : 'none'} deform={deform && !!stage} {showMesh} {diagram} {layerOf} />
                {/if}
                {#if running && run}
                  <div class="gw-over">
                    <StudyProgress title={t('ground.progress.title')} {share} since={run.startedAt} {steps} onstop={() => groundStudies.stop(study.id)} />
                  </div>
                {/if}
              </div>
            </section>
          {/snippet}
          {#snippet second()}
            <section class="gw-pane" data-testid="ground-pane-results">
              <h3>{t('ground.tab.results')}</h3>
              <div class="gw-scroll">
                {#if analysed}
                  <GroundResults {study} plan={analysed.plan} result={analysed.result} stageId={stage?.id ?? null} onstage={(id) => (stageId = id)} canApply={!!profiled} onapply={apply} />
                {/if}
              </div>
            </section>
          {/snippet}
        </SplitPane>
      {/snippet}
    </SplitPane>
  {/if}
</StudyWorkspace>

<style>
  .gw-tab { flex: none; display: inline-flex; align-items: stretch; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); overflow: hidden; }
  .gw-tab.on { border-color: var(--st-accent); background: var(--st-surface-3); }
  .gw-tab-open { display: inline-flex; align-items: baseline; gap: 6px; font: inherit; font-size: 0.76rem; padding: 3px 4px 3px 10px; border: 0; background: none; color: var(--st-text-2); cursor: pointer; white-space: nowrap; }
  .gw-tab.on .gw-tab-open { color: var(--st-text); font-weight: 600; }
  .gw-tab-open small { font-family: var(--st-mono); font-weight: 400; font-variant-numeric: tabular-nums; color: var(--st-text-3); }
  .gw-tab-open small[data-state='ok'] { color: var(--st-ok); }
  .gw-tab-open small[data-state='bad'] { color: var(--st-danger); }
  .gw-tab-x { border: 0; background: none; color: var(--st-text-3); cursor: pointer; padding: 0 7px; font-size: 0.9rem; }
  .gw-tab-x:hover { color: var(--st-danger); }
  .gw-add, .gw-btn { flex: none; font: inherit; font-size: 0.74rem; padding: 3px 10px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; white-space: nowrap; }
  .gw-add.on { border-color: var(--st-accent); }
  .gw-go { background: var(--st-accent, var(--st-surface-3)); color: var(--st-on-accent, var(--st-text)); border-color: var(--st-accent); font-weight: 600; padding: 4px 14px; }
  .gw-btn:disabled { opacity: 0.55; cursor: default; }
  .gw-time { color: var(--st-text-2); font-variant-numeric: tabular-nums; font-size: 0.72rem; }
  .gw-start { flex: 1; overflow: auto; padding: 32px max(16px, calc(50% - 30rem)); }
  .gw-start h2 { margin: 0 0 6px; font-family: var(--st-display); font-size: 1.1rem; }
  .gw-start p { margin: 0 0 16px; max-width: 70ch; color: var(--st-text-2); line-height: 1.5; }
  .gw-kinds { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 12px; margin-bottom: 16px; }
  .gw-kind { display: flex; flex-direction: column; gap: 6px; text-align: left; font: inherit; padding: 14px; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .gw-kind:hover { border-color: var(--st-accent); }
  .gw-kind strong { font-size: 0.86rem; }
  .gw-kind span { color: var(--st-text-2); line-height: 1.45; font-size: 0.74rem; }
  .gw-from { display: grid; gap: 4px; max-width: 26rem; color: var(--st-text-2); }
  .gw-dim { margin: 0; color: var(--st-text-2); }
  .gw-bad { margin: 0; color: var(--st-red-text); }
  .gw-pane { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .gw-pane h3 { flex: none; margin: 0; padding: 8px 12px 6px; font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-3); }
  .gw-scroll { flex: 1; min-height: 0; overflow: auto; padding: 0 12px 16px; }
  .gw-view { padding: 8px 10px; gap: 6px; }
  .gw-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
  .gw-bar label { display: flex; align-items: center; gap: 4px; color: var(--st-text-2); font-size: 0.74rem; }
  .gw-wide { margin-left: auto; }
  select { font: inherit; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  .gw-canvas { flex: 1; min-height: 12rem; position: relative; }
  .gw-over { position: absolute; inset: 0; display: grid; place-items: center; background: color-mix(in srgb, var(--st-surface) 55%, transparent); }
  button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  @media (max-width: 760px) { .gw-wide span { display: none; } }
</style>
