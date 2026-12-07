<script lang="ts">
  /**
   * The selected joint analysed by finite elements: its typology as plates with their welds, bolts
   * and contact, under the member forces of each combination. Drawn in 3D as assembled and, after
   * the analysis, with a field over the deformed plates and every check from the most used down.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, resultsStore } from '../../../lib/store';
  import { ALL_LOADS_CASE, JOINT_FE_QUALITIES, governingCase, jointFeSetup, jointFeStore, jointRunShare, setJointApart, type JointFeQuality } from '../../../lib/store/joint-fe.svelte';
  import StudyProgress from '../fe-studies/StudyProgress.svelte';
  import { jointDesignStore } from '../../../lib/store/joint-design.svelte';
  import { openDeskAt } from '../../../lib/pro/design-navigation';
  import { JOINT_FE_FIELDS, JOINT_FE_UNITS, deformationScale, fieldRange, type JointFeField, type JointResultView } from '../../../lib/three/joint-fe-meshes';
  import { checkShown, partLabel, rankedChecks } from '../../../lib/connection/fe/labels';
  import type { FeCaseResult } from '../../../lib/connection/fe/types';
  import JointFeViewer from './JointFeViewer.svelte';

  let { nodeId, elementIds, viewerHeight = '24rem', embedded = false }: {
    nodeId: number;
    elementIds: readonly number[];
    viewerHeight?: string;
    /** Shown inside the place of the joints set apart, which lists and opens them itself. */
    embedded?: boolean;
  } = $props();
  let quality = $state<JointFeQuality>('normal');
  let field = $state<JointFeField>('stress');
  let deformation = $state<'none' | 'true' | 'auto'>('auto');
  let mesh = $state(false);
  let findLimit = $state(true);
  let picked = $state<string | null>(null);
  let every = $state(false);

  const setup = $derived.by(() => { void modelStore.model.jointDesigns; void resultsStore.results3D; void resultsStore.perCombo3D; return jointFeSetup(nodeId, elementIds, quality, findLimit); });
  const apart = $derived.by(() => { void modelStore.model.jointDesigns; return !!jointDesignStore.choicesFor(nodeId).fe?.apart; });
  const input = $derived('input' in setup ? setup.input : null);
  const key = $derived(input ? JSON.stringify(input) : '');
  const drawn = $derived('geometry' in setup ? setup.geometry : null);
  const run = $derived(jointFeStore.runOf(nodeId));
  const fresh = $derived(run && run.key === key ? run : null);
  const solved = $derived((fresh?.cases ?? []).filter((c): c is FeCaseResult => c !== null));
  const governing = $derived(fresh ? governingCase(fresh.cases) : null);
  const active = $derived(solved.find((c) => c.id === picked) ?? governing);
  const strainLimit = $derived(input?.options?.strainLimit ?? 0.05);
  const view = $derived<JointResultView>({
    field, mesh, strainLimit,
    range: active ? fieldRange(active.analysis, field, strainLimit) : { min: 0, max: 1 },
    deformation: !active || deformation === 'none' ? 0 : deformation === 'true' ? 1 : deformationScale(active.analysis),
  });
  const checks = $derived(active ? rankedChecks(active.checks, every ? Infinity : 12) : []);
  const fmt = (x: number) => (Number.isFinite(x) ? (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2)) : '∞');
  const percent = (x: number) => Math.round(100 * x);
  const caseName = (id: string) => (id === ALL_LOADS_CASE ? t('jointFe.allLoads') : modelStore.model.combinations.find((c) => String(c.id) === id)?.name ?? id);
  const carries = (c: FeCaseResult) => c.analysis.loadFactor >= 1 - 1e-9;
  const verdict = (c: FeCaseResult) => (carries(c) ? (c.passes ? 'ok' : 'bad') : 'short');
  const unbalanced = (c: FeCaseResult) => ({ force: Math.hypot(...c.unbalancedForce), moment: Math.hypot(...c.unbalancedMoment) });

  const progressSteps = $derived(run?.status === 'running' ? run.cases.map((c, i) => {
    const under = run.under[i];
    const label = caseName(input?.cases[i]?.id ?? '');
    return c ? { label, state: 'done' as const } : under ? { label, state: 'now' as const, note: `×${under.multiple.toFixed(2)}` } : { label, state: 'next' as const };
  }) : []);

  function analyse() { if (input) { picked = null; void jointFeStore.analyze(nodeId, input); } }
</script>

<section class="jf" class:embedded data-testid="joint-fe">
  <header class="jf-head">
    {#if !embedded}
      <h4>{t('jointFe.title')}</h4>
      <p>{t('jointFe.subtitle')}</p>
      <div class="jf-row">
        <label class="jf-check"><input type="checkbox" checked={apart} onchange={(e) => setJointApart(nodeId, e.currentTarget.checked)} data-testid="joint-fe-apart" /> {t('jointFe.apart')}</label>
        <button class="jf-link" onclick={() => openDeskAt('jointFe')} data-testid="joint-fe-open-calculator">{t('jointFe.openCalculator')}</button>
      </div>
    {/if}
  </header>

  {#if 'blockedKey' in setup}
    <p class="jf-why" data-testid="joint-fe-blocked">{tp(setup.blockedKey, { message: setup.message ?? '' })}</p>
  {:else if drawn}
    <div class="jf-row">
      {#if run?.status === 'running'}
        <button class="jf-btn" onclick={() => jointFeStore.stop(nodeId)} data-testid="joint-fe-stop">{t('jointFe.stop')}</button>
        <span class="jf-progress" data-testid="joint-fe-progress">{tp('jointFe.progress', { done: run.cases.filter((c) => c).length, total: run.cases.length })}</span>
      {:else}
        <button class="jf-btn jf-run" onclick={analyse} data-testid="joint-fe-run">{t(fresh ? 'jointFe.rerun' : 'jointFe.run')}</button>
      {/if}
      <label>{t('jointFe.quality')}
        <select bind:value={quality} disabled={run?.status === 'running'} data-testid="joint-fe-quality">
          {#each Object.keys(JOINT_FE_QUALITIES) as q (q)}<option value={q}>{t(`jointFe.quality.${q}`)}</option>{/each}
        </select>
      </label>
      <label class="jf-check" title={t('jointFe.findLimit.why')}><input type="checkbox" bind:checked={findLimit} disabled={run?.status === 'running'} data-testid="joint-fe-find-limit" /> {t('jointFe.findLimit')}</label>
      {#if active}
        <label>{t('jointFe.combination')}
          <select value={active.id} onchange={(e) => (picked = e.currentTarget.value)} data-testid="joint-fe-case">
            {#each solved as c (c.id)}<option value={c.id}>{caseName(c.id)} · {carries(c) ? `η ${fmt(c.utilization)}` : `${percent(c.analysis.loadFactor)} %`}</option>{/each}
          </select>
        </label>
        <label>{t('jointFe.field')}
          <select bind:value={field} data-testid="joint-fe-field">
            {#each JOINT_FE_FIELDS as f (f)}<option value={f}>{t(`jointFe.field.${f}`)}</option>{/each}
          </select>
        </label>
        <label>{t('jointFe.deformation')}
          <select bind:value={deformation} data-testid="joint-fe-deformation">
            <option value="none">×0</option>
            <option value="true">×1</option>
            <option value="auto">×{deformationScale(active.analysis)}</option>
          </select>
        </label>
        <label class="jf-check"><input type="checkbox" bind:checked={mesh} /> {t('jointFe.mesh')}</label>
      {/if}
    </div>

    {#if run?.status === 'running'}
      <div class="jf-running"><StudyProgress title={t('jointFe.progress.title')} share={jointRunShare(run)} since={run.startedAt} compact steps={progressSteps} /></div>
    {/if}
    {#if run && !fresh && run.status !== 'running'}<p class="jf-note" data-testid="joint-fe-stale">{t('jointFe.stale')}</p>{/if}
    {#if fresh?.status === 'failed'}<p class="jf-why" data-testid="joint-fe-failed">{tp('jointFe.failed', { message: fresh.message ?? '' })}</p>{/if}

    {#if active}
      {@const state = verdict(active)}
      <p class="jf-verdict" data-state={state} data-testid="joint-fe-verdict">
        {#if state === 'short'}{tp(active.analysis.stop === 'collapse' || active.analysis.gaveWay ? 'jointFe.short.collapse' : 'jointFe.short.unconverged', { percent: percent(active.analysis.loadFactor) })}
          {#if active.analysis.gaveWay}{tp('jointFe.gaveWay', { part: active.analysis.gaveWay.plate ? partLabel(active.analysis.gaveWay.plate, t) : t('jointFe.gaveWay.fastener') })}{/if}
        {:else}{tp(`jointFe.verdict.${state}`, { ratio: fmt(active.utilization) })}{/if}
      </p>
      {#if active.limit}<p class="jf-limit" data-testid="joint-fe-limit">{tp(active.limit.reached ? 'jointFe.limit.reached' : 'jointFe.limit.beyond', { factor: fmt(active.limit.factor) })}</p>{/if}
    {/if}

    <JointFeViewer height={viewerHeight} geometry={fresh?.geometry && active ? fresh.geometry : drawn} result={active} {view} legendTitle={t(`jointFe.field.${field}`)} legendUnit={JOINT_FE_UNITS[field]} fitLabel={t('jointFe.fit')} ariaLabel={t('jointFe.view')} />

    {#if active}
      {@const u = unbalanced(active)}
      {#if u.force > 0.5 || u.moment > 0.5}<p class="jf-note" data-testid="joint-fe-unbalanced">{tp('jointFe.unbalanced', { force: fmt(u.force), moment: fmt(u.moment) })}</p>{/if}
      <table class="jf-t" data-testid="joint-fe-checks">
        <thead><tr><th>{t('jointFe.col.part')}</th><th>{t('jointFe.col.check')}</th><th class="num">{t('joint.typ.demand')}</th><th class="num">{t('joint.typ.capacity')}</th><th class="num">η</th></tr></thead>
        <tbody>
          {#each checks as c, i (i)}
            {@const s = checkShown(c)}
            <tr class:bad={c.decides && c.ratio > 1} class:level={!c.decides}><td>{partLabel(c.part, t)}</td><td>{t(`jointFe.check.${c.kind}`)}</td><td class="num">{fmt(s.demand)} {s.unit}</td><td class="num">{fmt(s.capacity)} {s.unit}</td><td class="num">{fmt(c.ratio)}</td></tr>
          {/each}
        </tbody>
      </table>
      {#if active.checks.length > 12}<button class="jf-link" onclick={() => (every = !every)} data-testid="joint-fe-every">{every ? t('jointFe.fewer') : tp('jointFe.every', { n: active.checks.length })}</button>{/if}
      <p class="jf-n" data-testid="joint-fe-size">{tp('jointFe.size', { elements: active.analysis.size.elements, equations: active.analysis.size.equations, seconds: fmt(fresh?.seconds ?? 0) })}</p>
    {/if}
  {/if}
</section>

<style>
  .jf { border: 1px solid var(--st-hair); border-radius: 4px; padding: 6px 8px; margin: 6px 0; font-size: 0.72rem; }
  .jf.embedded { margin: 0; }
  .jf-head h4 { margin: 0; font-size: 0.74rem; font-weight: 600; color: var(--st-text); }
  .jf-head p { margin: 2px 0 6px; color: var(--st-text-2); }
  .jf-row { display: flex; gap: 6px; align-items: flex-end; flex-wrap: wrap; margin-bottom: 6px; }
  label { display: flex; flex-direction: column; gap: 2px; color: var(--st-text-2); font-size: 0.66rem; }
  label.jf-check { flex-direction: row; align-items: center; }
  select { font: inherit; font-size: 0.72rem; padding: 1px 4px; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 3px; color: var(--st-text); }
  .jf-btn { font: inherit; font-size: 0.7rem; padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-3); color: var(--st-text); cursor: pointer; }
  .jf-run { border-color: var(--st-accent); }
  .jf-btn:focus-visible, select:focus-visible, .jf-link:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }
  .jf-progress, .jf-note, .jf-n { color: var(--st-text-2); }
  .jf-running { margin: 0 0 6px; }
  .jf-note, .jf-n { margin: 4px 0 0; }
  .jf-why { color: var(--st-warn); margin: 4px 0 0; }
  .jf-verdict { margin: 0 0 6px; font-weight: 600; color: var(--st-text); }
  .jf-limit { margin: -4px 0 6px; color: var(--st-text-2); }
  .jf-verdict[data-state='bad'], .jf-verdict[data-state='short'] { color: var(--st-danger); }
  .jf-t { border-collapse: collapse; width: 100%; margin-top: 6px; font-variant-numeric: tabular-nums; }
  .jf-t th, .jf-t td { padding: 1px 4px; border-top: 1px solid var(--st-hair); text-align: left; font-weight: 400; }
  .jf-t .num { text-align: right; }
  .jf-t tr.bad td { color: var(--st-danger); }
  .jf-t tr.level td { color: var(--st-text-3); }
  .jf-link { font: inherit; font-size: 0.68rem; margin-top: 4px; padding: 0; border: 0; background: none; color: var(--st-text-2); text-decoration: underline; cursor: pointer; }
</style>
