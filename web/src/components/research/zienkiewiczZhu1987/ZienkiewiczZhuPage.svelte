<script lang="ts">
  import { onMount } from 'svelte';
  import { holdPrerender } from '../../../lib/prerender-hold';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { zienkiewiczZhu1987Strings } from './strings';
  import { BEAM_MESHES, CHOSEN, editorModel, estimate, GRADES, L_MESHES, lShape, cantilever, native, PROBLEMS, type Estimate, type Problem } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/zienkiewicz-zhu-1987/VALIDATION.json';

  const t = $derived(zienkiewiczZhu1987Strings());
  const shared = $derived(rs());
  const EXPORT_MAX = 16;

  let problem = $state<Problem>('corner');
  let meshKey = $state('8');
  let gradeKey = $state('1');
  let live = $state.raw<Estimate | null>(null);
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const meshes = $derived(problem === 'beam' ? BEAM_MESHES : L_MESHES);
  const n = $derived(Number(meshKey));
  const grade = $derived(problem === 'beam' ? 1 : Number(gradeKey));
  const mesh = $derived(problem === 'beam' ? cantilever(n) : lShape(n, grade));
  const row = $derived(native(problem, n, grade));
  const liveEstimated = $derived(live ? live.eta / row.stressNorm : null);
  const values = $derived(live ? live.local.map((v) => (v === null ? 0 : Math.log10(Math.max(v, 1e-3)))) : null);
  const top = $derived(values ? Math.max(...values, 1) : 1);
  const meshLabel = (m: number) => (problem === 'beam' ? `${5 * m} × ${m}` : `${3 * m * m}`);
  const eta = (r: { estimated: number; stressNorm: number }) => r.estimated * r.stressNorm;
  const chosenAt = $derived(problem === 'corner' ? GRADES.reduce((best, g) => (eta(native('corner', n, g)) < eta(native('corner', n, best)) ? g : best), GRADES[0]) : 1);
  const series = $derived.by(() => {
    const line = (name: string, color: string, g: number, key: 'true' | 'estimated') => ({
      name, color, markers: true,
      points: meshes.map((m) => { const r = native(problem, m, g); return [Math.log10(r.elements), r[key]] as [number, number]; }),
    });
    if (problem === 'beam') return [line(t.trueError, 'var(--rs-plot-ref)', 1, 'true'), line(t.estimatedError, 'var(--rs-plot-ours)', 1, 'estimated')];
    return [
      line(`${t.uniform} · ${t.trueShort}`, 'var(--rs-plot-ref)', 1, 'true'),
      line(`${t.uniform} · ${t.estimatedShort}`, 'var(--rs-plot-ours)', 1, 'estimated'),
      line(`g = ${CHOSEN} · ${t.trueShort}`, 'var(--st-success, #2f855a)', CHOSEN, 'true'),
      line(`g = ${CHOSEN} · ${t.estimatedShort}`, 'var(--st-warning, #b7791f)', CHOSEN, 'estimated'),
    ];
  });
  const passed = validation.checks.filter((x) => x.passed).length;

  async function recompute() {
    const id = ++run;
    busy = true;
    failed = false;
    live = null;
    try {
      const out = await estimate(mesh);
      if (id === run) live = out;
    } catch {
      if (id === run) failed = true;
    } finally {
      if (id === run) busy = false;
    }
  }

  function changeProblem() {
    if (!meshes.some((m) => m === n)) meshKey = String(meshes[1]);
    recompute();
  }

  function setParams(p: Record<string, number | string | boolean>) {
    if (typeof p.problem === 'string' && PROBLEMS.some((x) => x === p.problem)) problem = p.problem as Problem;
    if (typeof p.grade === 'number' && GRADES.includes(p.grade)) gradeKey = String(p.grade);
    changeProblem();
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel(Math.min(n, EXPORT_MAX), grade, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="zienkiewicz-zhu-1987" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/zienkiewicz-zhu-1987"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ problem: 'beam' }}>{t.problems.beam}</ExperimentLink> · <ExperimentLink params={{ problem: 'corner', grade: 1 }}>{t.problems.corner}</ExperimentLink></p>
    <h2>{t.findingTitle}</h2><p>{t.findingText} <ExperimentLink params={{ problem: 'corner', grade: CHOSEN }}>{t.seeGraded}</ExperimentLink></p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="zz1987" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : shared.liveSource}</p>
      <StabileoViewer plane="plan" editorButton={false} xy={mesh.xy} cells={mesh.cells} cellSize={4} perCell values={values ?? mesh.cells.filter((_, k) => k % 4 === 0).map(() => 0)} displayMode={values ? 'field' : 'geometry'}
        range={{ min: Math.min(0, ...(values ?? [0])), max: top }} colourMap="sequential" lineWidth={1} title={t.field} unit="" showMesh={mesh.cells.length / 4 <= 800}
        view={problem === 'beam' ? [-0.3, -3, 17.5, 3] : [-1.05, -1.05, 1.95, 1.05]}
        height="clamp(12rem, 30dvh, 17rem)" ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.problem} options={PROBLEMS.map((p) => ({ id: p, label: t.problems[p] }))} bind:value={problem} onchange={changeProblem} /></div>
        <div class="row"><Segmented label={problem === 'beam' ? t.mesh : t.elements} options={meshes.map((m) => ({ id: String(m), label: meshLabel(m) }))} bind:value={meshKey} onchange={recompute} /></div>
        {#if problem === 'corner'}<div class="row"><Segmented label={t.grading} options={GRADES.map((g) => ({ id: String(g), label: `g = ${g}` }))} bind:value={gradeKey} onchange={recompute} /></div><p class="hint">{t.gradingHint}</p>{/if}
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <dl class="readout" data-testid="readout" aria-busy={busy}>
          <dt>{t.estimatedError}</dt><dd>{liveEstimated === null ? '…' : `${num(100 * liveEstimated, { dp: 2 })} %`}</dd>
          <dt>{t.trueError}</dt><dd>{num(100 * row.true, { dp: 2 })} %</dd>
          <dt>{t.effectivity}</dt><dd>{liveEstimated === null ? '…' : num(liveEstimated / row.true, { dp: 3 })}</dd>
        </dl>
        <p class="hint">{t.readoutNote}</p>
      </section>
      {#if problem === 'corner'}
        <section>
          <h3>{t.gradesTitle}</h3>
          <div class="rs-table-scroll"><table class="rows" data-testid="grades">
            <thead><tr><th>{t.grading}</th><th>{t.estimatedShort}</th><th>{t.trueShort}</th></tr></thead>
            <tbody>{#each GRADES as g (g)}{@const r = native('corner', n, g)}<tr class:on={g === chosenAt}><td>g = {g}</td><td>{num(100 * r.estimated, { dp: 2 })} %</td><td>{num(100 * r.true, { dp: 2 })} %</td></tr>{/each}</tbody>
          </table></div>
          <p class="hint">{t.gradesHint}</p>
        </section>
      {/if}
      <section>
        <h3>{t.chartTitle}</h3>
        <p class="hint">{problem === 'beam' ? t.chartHintBeam : t.chartHintCorner}</p>
        <LineChart {series} xLabel={t.elementsAxis} yLabel={t.errorAxis} height={200} log xFrom={1} />
      </section>
      {#if problem === 'corner'}
        <section>
          <h3>{t.exportTitle}</h3>
          <p class="hint">{t.exportNote}</p>
          <button class="primary" onclick={openEditor}>{t.open}</button>
          {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
        </section>
      {/if}
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .zz1987 { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { margin: 0.35rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button.primary { font-weight: 600; border-color: var(--fg); }
  .readout { display: grid; grid-template-columns: auto 1fr; gap: 0.25rem 1rem; margin: 0; }
  .readout dt { color: var(--fg-2); }
  .readout dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
  .rows, .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .rows th, .rows td, .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .rows td:first-child, .rows th:first-child, .checks td:first-child, .checks th:first-child { text-align: left; }
  .rows tr.on td { font-weight: 700; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
