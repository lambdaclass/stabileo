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
  import { schek1974Strings } from './strings';
  import { bows, cableForce, CELLS, EDGE_DENSITIES, editorModel, findForm, hyparZ, MEMBRANE, PROBLEMS, problemNet, project, type Problem } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/schek-1974/VALIDATION.json';

  const t = $derived(schek1974Strings());
  const shared = $derived(rs());

  let problem = $state<Problem>('edges');
  let cellsKey = $state('8');
  let qEdgeKey = $state('5');
  let form = $state.raw<[number, number, number][] | null>(null);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const n = $derived(Number(cellsKey));
  const qEdge = $derived(Number(qEdgeKey));
  const theNet = $derived(problemNet(problem, n, qEdge));
  const plan = $derived(theNet.fixed.map((_, k) => [(k % (n + 1)) / n, Math.floor(k / (n + 1)) / n, 0] as [number, number, number]));
  const shown = $derived(form ?? plan);
  const xy = $derived(shown.flatMap((p) => project(p)));
  const cells = $derived(theNet.edges.flatMap(([a, b]) => [a, b]));
  const forces = $derived(form ? cableForce(theNet, form) : null);
  const top = $derived(forces ? Math.max(...forces, 1e-12) : 1);
  const centre = $derived((n / 2) * (n + 1) + n / 2);
  const readout = $derived.by(() => {
    if (!form) return null;
    if (problem === 'hypar') return { label: t.hyparError, value: sci(Math.max(...form.map((p) => Math.abs(p[2] - hyparZ(p[0], p[1]))))) };
    if (problem === 'membrane') return { label: t.sag, value: `${num(-form[centre][2], { sig: 5 })} (${t.membraneValue} ${num(MEMBRANE, { sig: 5 })})` };
    return { label: t.bow, value: num(form[n / 2][1], { sig: 4 }) };
  });
  const series = $derived([{ name: t.bow, color: 'var(--rs-plot-ours)', markers: true, points: EDGE_DENSITIES.map((q, i) => [q, bows[i]] as [number, number]) }]);
  const sci = (v: number) => {
    if (v === 0) return '0';
    let e = Math.floor(Math.log10(Math.abs(v)));
    if (Math.abs(Number((v / 10 ** e).toFixed(1))) >= 10) e += 1;
    return `${num(v / 10 ** e, { dp: 1 })} × 10${String(e).replace('-', '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])}`;
  };
  const passed = validation.checks.filter((c) => c.passed).length;

  async function recompute() {
    const id = ++run;
    form = null;
    failed = false;
    try {
      const x = await findForm(theNet);
      if (id === run) form = x;
    } catch {
      if (id === run) failed = true;
    }
  }

  function setParams(p: Record<string, number | string | boolean>) {
    if (typeof p.problem === 'string' && PROBLEMS.some((x) => x === p.problem)) problem = p.problem as Problem;
    if (typeof p.qEdge === 'number' && EDGE_DENSITIES.includes(p.qEdge)) qEdgeKey = String(p.qEdge);
    recompute();
  }

  async function openEditor() {
    if (!form) return;
    exportFailed = false;
    try {
      await openInEditor(editorModel(theNet, form, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="schek-1974" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/schek-1974"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ problem: 'hypar' }}>{t.problems.hypar}</ExperimentLink> · <ExperimentLink params={{ problem: 'membrane' }}>{t.problems.membrane}</ExperimentLink> · <ExperimentLink params={{ problem: 'edges', qEdge: 1 }}>{t.slackEdges}</ExperimentLink></p>
    <h2>{t.findingTitle}</h2><p>{t.findingText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="schek" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : shared.liveSource}</p>
      <StabileoViewer plane="plan" editorButton={false} {xy} {cells} cellSize={2} perCell values={forces ?? theNet.edges.map(() => 0)} displayMode={forces ? 'field' : 'geometry'}
        range={{ min: 0, max: top }} colourMap="sequential" lineWidth={2} title={t.field} unit=""
        height="clamp(13rem, 34dvh, 19rem)" ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.problem} options={PROBLEMS.map((p) => ({ id: p, label: t.problems[p] }))} bind:value={problem} onchange={recompute} /></div>
        <div class="row"><Segmented label={t.cells} options={CELLS.map((c) => ({ id: String(c), label: `${c} × ${c}` }))} bind:value={cellsKey} onchange={recompute} /></div>
        {#if problem === 'edges'}<div class="row"><Segmented label={t.edgeDensity} options={EDGE_DENSITIES.map((q) => ({ id: String(q), label: `${q} q` }))} bind:value={qEdgeKey} onchange={recompute} /></div>{/if}
        <p class="hint">{t.hints[problem]}</p>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{readout?.label ?? '…'}</dt><dd>{readout?.value ?? '…'}</dd>
        </dl>
      </section>
      {#if problem === 'edges'}
        <section>
          <h3>{t.chartTitle}</h3>
          <p class="hint">{t.chartHint}</p>
          <LineChart {series} xLabel={t.edgeAxis} yLabel={t.bowAxis} height={190} xFrom={0} />
        </section>
      {/if}
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
        <button class="primary" onclick={openEditor} disabled={!form}>{t.open}</button>
        {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .schek { min-width: 0; font-size: 0.9rem; }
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
