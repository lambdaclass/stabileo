<script lang="ts">
  import { onMount } from 'svelte';
  import { holdPrerender } from '../../../lib/prerender-hold';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { strogatz2005Strings } from './strings';
  import { benchmark, bridgeMode, criticalFormula, crowdFor, CROWDS, editorModel, full, native, reduced, type Bridge, type Trace } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/strogatz-2005/VALIDATION.json';

  const t = $derived(strogatz2005Strings());
  const shared = $derived(rs());

  let crowdKey = $state('1.1');
  let bridge = $state.raw<Bridge | null>(null);
  let traces = $state.raw<{ reduced: Trace; full: Trace } | null>(null);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const ratio = $derived(Number(crowdKey));
  const crowd = $derived(bridge ? crowdFor(bridge) : null);
  const nc = $derived(crowd ? criticalFormula(crowd) : null);
  const walkers = $derived(nc ? Math.round(ratio * native.critical.exact) : 0);
  const deck = benchmark.bridge;
  const xy = Array.from({ length: deck.elements + 1 }, (_, k) => [(deck.span * k) / deck.elements, 0]).flat();
  const cells = Array.from({ length: deck.elements }, (_, k) => [k, k + 1]).flat();
  const sway = $derived(bridge && traces ? bridge.shape.map((s) => Math.abs(s) * traces!.reduced.peak * 1000) : null);
  const series = $derived(traces ? [
    { name: t.reducedLine, color: 'var(--rs-plot-ours)', markers: false, points: traces.reduced.t.map((x, i) => [x, traces!.reduced.y[i] * 1000] as [number, number]) },
    { name: t.fullLine, color: 'var(--rs-plot-ref)', markers: false, points: traces.full.t.map((x, i) => [x, traces!.full.y[i] * 1000] as [number, number]) },
  ] : []);
  const passed = validation.checks.filter((c) => c.passed).length;

  async function recompute() {
    const id = ++run;
    failed = false;
    traces = null;
    try {
      const b = bridge ?? (await bridgeMode());
      if (id !== run) return;
      bridge = b;
      await new Promise((r) => setTimeout(r, 20));
      const c = crowdFor(b);
      const count = Math.round(ratio * native.critical.exact);
      const out = { reduced: reduced(c, count), full: full(c, count) };
      if (id === run) traces = out;
    } catch {
      if (id === run) failed = true;
    }
  }

  async function openEditor() {
    if (!traces || !crowd) return;
    exportFailed = false;
    try {
      await openInEditor(editorModel((walkers * crowd.f * traces.reduced.order) / 1000, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="strogatz-2005" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/strogatz-2005"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams: () => {}, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText}</p>
    <h2>{t.findingTitle}</h2><p>{t.findingText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="strogatz" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : traces ? shared.liveSource : t.busy}</p>
      <StabileoViewer plane="plan" editorButton={false} {xy} {cells} cellSize={2} values={sway ?? xy.filter((_, k) => k % 2 === 0).map(() => 0)}
        displacement={sway ? sway.flatMap((v) => [0, v / 1000]) : null} deformScale={150}
        displayMode={sway ? 'field' : 'geometry'} range={{ min: 0, max: Math.max(1e-6, ...(sway ?? [1e-6]).map(Math.abs)) }} colourMap="sequential" lineWidth={4} title={t.field} unit="mm"
        height="clamp(10rem, 24dvh, 14rem)" view={[-4, -14, 124, 14]} ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.crowd} options={CROWDS.map((r) => ({ id: String(r), label: `${r} N_c` }))} bind:value={crowdKey} onchange={recompute} /></div>
        <p class="hint">{t.crowdHint}</p>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{t.frequency}</dt><dd>{bridge ? `${num(bridge.frequency, { dp: 4 })} Hz` : '…'}</dd>
          <dt>{t.modalMass}</dt><dd>{bridge ? `${num(bridge.modalMass / 1000, { dp: 2 })} t` : '…'}</dd>
          <dt>{t.critical}</dt><dd>{nc ? num(nc, { dp: 1 }) : '…'}</dd>
          <dt>{t.walkers}</dt><dd>{nc ? walkers : '…'}</dd>
          <dt>{t.sway}</dt><dd>{traces ? `${num(traces.reduced.peak * 1000, { dp: 2 })} / ${num(traces.full.peak * 1000, { dp: 2 })} mm` : '…'}</dd>
          <dt>{t.order}</dt><dd>{traces ? `${num(traces.reduced.order, { dp: 2 })} / ${num(traces.full.order, { dp: 2 })}` : '…'}</dd>
        </dl>
        <p class="hint">{t.readoutNote}</p>
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <p class="hint">{t.chartHint}</p>
        <LineChart {series} xLabel={t.timeAxis} yLabel={t.swayAxis} height={200} xFrom={0} />
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
        <button class="primary" onclick={openEditor} disabled={!traces}>{t.open}</button>
        {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .strogatz { min-width: 0; font-size: 0.9rem; }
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
