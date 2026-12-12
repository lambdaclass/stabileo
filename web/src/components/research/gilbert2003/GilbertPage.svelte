<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { gilbert2003Strings } from './strings';
  import { fullVolume, LIVE_DIVISIONS, memberAdding, nativeRuns, threePoint, type Added } from './case';
  import { editorModel, layout } from '../michell1904/case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/gilbert-2003/VALIDATION.json';

  const t = $derived(gilbert2003Strings());
  const shared = $derived(rs());

  let divisionsKey = $state('6');
  let result = $state.raw<Added | null>(null);
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const divisions = $derived(Number(divisionsKey));
  const problem = $derived(threePoint(divisions));
  const full = $derived(fullVolume(divisions));
  const members = $derived(result ? layout(problem, result.forces) : []);
  const xy = $derived(problem.g.nodes.flat());
  const cells = $derived(members.flatMap(({ bar }) => [bar[0], bar[1]]));
  const values = $derived(members.map(({ n }) => n));
  const peak = $derived(values.length ? Math.max(...values.map(Math.abs)) : 1);
  const series = $derived([
    { name: t.potential, color: 'var(--rs-plot-ref)', markers: true, points: nativeRuns.map((r) => [r.divisionsPerUnit, r.potentialBars] as [number, number]) },
    { name: t.finalLp, color: 'var(--rs-plot-ours)', markers: true, points: nativeRuns.map((r) => [r.divisionsPerUnit, r.activeBars] as [number, number]) },
  ]);
  const passed = validation.checks.filter((c) => c.passed).length;

  function recompute() {
    const id = ++run;
    busy = true;
    failed = false;
    result = null;
    setTimeout(() => {
      if (id !== run) return;
      const out = memberAdding(problem, divisions);
      if (id !== run) return;
      busy = false;
      if (out) result = out;
      else failed = true;
    }, 30);
  }

  async function openEditor() {
    if (!result) return;
    exportFailed = false;
    try {
      await openInEditor(editorModel(problem, result.forces, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { recompute(); });
</script>

<ExperimentShell paperId="gilbert-2003" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/gilbert-2003"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams: () => {}, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText}</p>
    <h2>{t.findingTitle}</h2><p>{t.findingText}</p>
    <h2>{t.engineTitle}</h2><p>{t.engineText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="gilbert" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : busy ? t.busy : shared.liveSource}</p>
      <StabileoViewer plane="elevation" editorButton={false} {xy} cells={cells.length ? cells : [problem.left, problem.load, problem.load, problem.right]} cellSize={2} perCell values={values.length ? values : [0, 0]} displayMode={values.length ? 'field' : 'geometry'}
        range={{ min: -peak, max: peak }} colourMap="diverging" lineWidth={2.5} title={t.field} unit=""
        height="clamp(13rem, 32dvh, 18rem)" ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.grid} options={LIVE_DIVISIONS.map((d) => ({ id: String(d), label: `1/${d}` }))} bind:value={divisionsKey} onchange={recompute} /></div>
        <p class="hint">{t.gridHint.replace('{n}', problem.g.bars.length.toLocaleString(publicI18n.locale))}</p>
      </section>
      <section>
        <h3>{t.roundsTitle}</h3>
        <div class="rs-table-scroll"><table class="rows" data-testid="rounds">
          <thead><tr><th>{t.round}</th><th>{t.barsInLp}</th><th>{t.volume}</th><th>{t.worstStrain}</th></tr></thead>
          <tbody>{#each result?.rounds ?? [] as r, i (i)}<tr><td>{i + 1}</td><td>{r.bars}</td><td>{num(r.volume, { dp: 6 })}</td><td>{num(r.worst, { dp: 4 })}</td></tr>{/each}</tbody>
        </table></div>
        <dl class="readout" data-testid="readout">
          <dt>{t.share}</dt><dd>{result ? `${num((100 * result.active.length) / problem.g.bars.length, { dp: 2 })} %` : '…'}</dd>
          <dt>{t.fullVolume}</dt><dd>{full === null ? '—' : num(full, { dp: 6 })}</dd>
        </dl>
        <p class="hint">{t.roundsHint}</p>
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <p class="hint">{t.chartHint}</p>
        <LineChart {series} xLabel={t.divisionsAxis} yLabel={t.barsAxis} height={190} log xFrom={0} />
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
        <button class="primary" onclick={openEditor} disabled={!result}>{t.open}</button>
        {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .gilbert { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { margin: 0.35rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button.primary { font-weight: 600; border-color: var(--fg); }
  .readout { display: grid; grid-template-columns: auto 1fr; gap: 0.25rem 1rem; margin: 0.5rem 0 0; }
  .readout dt { color: var(--fg-2); }
  .readout dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
  .rows, .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .rows th, .rows td, .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .rows td:first-child, .rows th:first-child, .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
