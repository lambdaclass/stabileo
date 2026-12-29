<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { michell1904Strings } from './strings';
  import { editorModel, EXACT, layout, LIVE_DIVISIONS, nativeRuns, optimise, threePoint, vertex, type Optimum } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/michell-1904/VALIDATION.json';

  const t = $derived(michell1904Strings());
  const shared = $derived(rs());

  let divisionsKey = $state('4');
  let optimum = $state.raw<Optimum | null>(null);
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const problem = $derived(threePoint(Number(divisionsKey)));
  const members = $derived(optimum && optimum.forces.length === problem.g.bars.length ? layout(problem, optimum.forces) : []);
  const xy = $derived(problem.g.nodes.flat());
  const cells = $derived(members.flatMap(({ bar }) => [bar[0], bar[1]]));
  const values = $derived(members.map(({ n }) => n));
  const peak = $derived(values.length ? Math.max(...values.map(Math.abs)) : 1);
  const series = $derived([
    { name: t.groundStructure, color: 'var(--rs-plot-ours)', markers: true, points: nativeRuns.map((r) => [r.divisionsPerUnit, r.volume] as [number, number]) },
    { name: t.michellValue, color: 'var(--rs-plot-ref)', markers: false, points: [[2, EXACT], [16, EXACT]] as [number, number][] },
  ]);
  const passed = validation.checks.filter((c) => c.passed).length;

  function recompute() {
    const id = ++run;
    busy = true;
    failed = false;
    optimum = null;
    setTimeout(() => {
      if (id !== run) return;
      let out: ReturnType<typeof optimise> = null;
      try { out = optimise(problem); } catch { out = null; }
      if (id !== run) return;
      busy = false;
      if (out) optimum = out;
      else failed = true;
    }, 30);
  }

  async function openEditor() {
    if (!optimum) return;
    exportFailed = false;
    try {
      await openInEditor(editorModel(problem, optimum.forces, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { recompute(); });
</script>

<ExperimentShell paperId="michell-1904" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/michell-1904"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams: () => {}, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText}</p>
    <h2>{t.findingTitle}</h2><p>{t.findingText.replace('{m}', String(vertex.members))}</p>
    <h2>{t.engineTitle}</h2><p>{t.engineText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="michell" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : busy ? t.busy : shared.liveSource}</p>
      <StabileoViewer plane="elevation" editorButton={false} {xy} cells={cells.length ? cells : [problem.left, problem.load, problem.load, problem.right]} cellSize={2} perCell values={values.length ? values : [0, 0]} displayMode={values.length ? 'field' : 'geometry'}
        range={{ min: -peak, max: peak }} colourMap="diverging" lineWidth={2.5} title={t.field} unit=""
        height="clamp(13rem, 34dvh, 19rem)" ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.grid} options={LIVE_DIVISIONS.map((d) => ({ id: String(d), label: `1/${d}` }))} bind:value={divisionsKey} onchange={recompute} /></div>
        <p class="hint">{t.gridHint.replace('{n}', String(problem.g.bars.length))}</p>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{t.volume}</dt><dd>{optimum ? num(optimum.volume, { dp: 6 }) : '…'}</dd>
          <dt>{t.excess}</dt><dd>{optimum ? `${num(100 * (optimum.volume / EXACT - 1), { dp: 3 })} %` : '…'}</dd>
          <dt>{t.strain}</dt><dd>{optimum ? num(optimum.strainMax, { dp: 6 }) : '…'}</dd>
          <dt>{t.members}</dt><dd>{optimum ? members.length : '…'}</dd>
        </dl>
        <p class="hint">{t.readoutNote}</p>
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <p class="hint">{t.chartHint}</p>
        <LineChart {series} xLabel={t.divisionsAxis} yLabel={t.volumeAxis} height={190} xFrom={0} />
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
        <button class="primary" onclick={openEditor} disabled={!optimum}>{t.open}</button>
        {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .michell { min-width: 0; font-size: 0.9rem; }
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
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
