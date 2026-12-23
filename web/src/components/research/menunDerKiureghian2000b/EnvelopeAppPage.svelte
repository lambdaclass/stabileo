<script lang="ts">
  import { onMount } from 'svelte';
  import { holdPrerender } from '../../../lib/prerender-hold';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Chart from '../spectra/Chart.svelte';
  import { num } from '../shell/format';
  import { ellipse } from '../spectra/multicomponent';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { openInEditor } from '../shell/editor-link';
  import { menunDerKiureghian2000bStrings } from './strings';
  import {
    benchmark, columnStiffness, corners, covariance, editorModel, engine, gravityAxial, meanSpectra, modes, native, records,
    section, sphere, supportPoint, timeHistory, utilisation, type Modes, type SectionCheck, type Vec3,
  } from './case';
  import validation from '../../../../../research/benchmarks/menun-der-kiureghian-2000b/VALIDATION.json';

  const t = $derived(menunDerKiureghian2000bStrings());
  const shared = $derived(rs());
  const COUNT = benchmark.records.count;

  type Setup = { m: Modes; x: number[][]; gravity: number; k: number[][]; util: { envelope: number; thirty: number; rectangle: number } };
  type Trace = { forces: Vec3[]; util: number; peakStep: number; shape: { ux: number; uy: number; uz: number }[] };

  let setup = $state.raw<Setup | null>(null);
  let trace = $state.raw<Trace | null>(null);
  let record = $state(1);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;
  let wasm: Awaited<ReturnType<typeof engine>> | null = null;
  let sec: SectionCheck | null = null;
  let recs: ReturnType<typeof records> = [];

  const nodes = Object.values(benchmark.solver.nodes);
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const project = (x: number, y: number, z: number) => [x + 0.45 * y, z + 0.3 * y];
  const xy = nodes.flatMap((n) => project(n.x, n.y, n.z));
  const cells = Object.values(benchmark.solver.elements).flatMap((e) => [index.get(e.nodeI)!, index.get(e.nodeJ)!]);
  const scale = $derived(trace ? 3 / Math.max(1e-9, ...trace.shape.map((d) => Math.hypot(d.ux, d.uy))) : 0);
  const displacement = $derived(trace ? trace.shape.flatMap((d) => project(d.ux * scale, d.uy * scale, d.uz * scale)) : null);
  const values = $derived(trace ? trace.shape.map((d) => Math.hypot(d.ux, d.uy) * 1000) : nodes.map(() => 0));

  const box = (a: number, b: number) => [[-a, -b], [a, -b], [a, b], [-a, b], [-a, -b]] as [number, number][];
  const moments = $derived(setup ? [[setup.x[1][1], setup.x[1][2]], [setup.x[2][1], setup.x[2][2]]] : null);
  const series = $derived(setup && moments ? [
    ...(trace ? [{ points: trace.forces.filter((_, i) => i % 2 === 0).map((f) => [f[1], f[2]] as [number, number]), label: t.traceSeries, tone: 'muted' as const }] : []),
    { points: ellipse(moments), label: t.envelopeSeries, tone: 'accent' as const },
    { points: box(Math.sqrt(moments[0][0]), Math.sqrt(moments[1][1])), label: t.boxSeries, tone: 'warn' as const, dashed: true },
  ] : []);
  const passed = validation.checks.filter((c) => c.passed).length;
  const kN = (v: number) => `${num(v, { dp: 0 })}`;

  let ready: Promise<void> | null = null;
  let disposed = false;

  async function prepare() {
    wasm = await engine();
    recs = records();
    const m = modes(wasm);
    await new Promise((r) => setTimeout(r, 0));
    const sd = meanSpectra(m, recs);
    const x = covariance(m, sd);
    const gravity = gravityAxial(wasm);
    const made = await section();
    if (disposed) { made.free(); return; }
    sec = made;
    const single = (d: number) => { const c = covariance(m, sd, [d]); return [0, 1, 2].map((a) => Math.sqrt(c[a][a])) as Vec3; };
    const [px, py] = [single(0), single(1)];
    const max = (pts: Vec3[]) => pts.reduce((s, p) => Math.max(s, utilisation(sec!, gravity, p)), 0);
    const util = {
      envelope: max(sphere(12).map((u) => supportPoint(x, u))),
      thirty: max([...corners(px.map((v, a) => v + 0.3 * py[a]) as Vec3), ...corners(px.map((v, a) => 0.3 * v + py[a]) as Vec3)]),
      rectangle: max(corners([0, 1, 2].map((a) => Math.sqrt(x[a][a])) as Vec3)),
    };
    setup = { m, x, gravity, k: columnStiffness(wasm), util };
  }

  async function show(n: number) {
    const id = ++run;
    failed = false;
    trace = null;
    try {
      if (!setup) await (ready ??= prepare().catch((e) => { ready = null; throw e; }));
      if (id !== run || !setup) return;
      await new Promise((r) => setTimeout(r, 20));
      if (id !== run) return;
      const out = timeHistory(wasm!, setup!.k, recs[n - 1]);
      let [util, peakStep] = [0, 0];
      out.forces.forEach((f, i) => { const u = utilisation(sec!, setup!.gravity, f); if (u > util) { util = u; peakStep = i; } });
      if (id !== run) return;
      trace = { forces: out.forces, util, peakStep, shape: nodes.map((p) => { const h = out.histories.get(p.id); return h ? { ux: h.ux[peakStep], uy: h.uy[peakStep], uz: h.uz[peakStep] } : { ux: 0, uy: 0, uz: 0 }; }) };
    } catch {
      if (id === run) failed = true;
    }
  }

  function step(delta: number) {
    record = ((record - 1 + delta + COUNT) % COUNT) + 1;
    show(record);
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel(`${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(show(record)); return () => { run += 1; disposed = true; sec?.free(); sec = null; }; });
</script>

<ExperimentShell paperId="menun-der-kiureghian-2000b" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/menun-der-kiureghian-2000b"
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
    <div class="envelope-app" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : trace ? shared.liveSource : t.busy}</p>
      <StabileoViewer plane="elevation" editorButton={false} {xy} {cells} cellSize={2} {values} {displacement} deformScale={1}
        displayMode={trace ? 'field' : 'geometry'} range={{ min: 0, max: Math.max(1e-6, ...values) }} colourMap="sequential" title={t.field} unit="mm"
        height="clamp(12rem, 30dvh, 18rem)" ariaLabel={t.alt} />
      <section>
        <div class="row">
          <span>{t.record}</span>
          <button onclick={() => step(-1)} aria-label={t.previous}>‹</button>
          <output data-testid="record">{record} / {COUNT}</output>
          <button onclick={() => step(1)} aria-label={t.next}>›</button>
        </div>
        <p class="hint">{t.recordHint}</p>
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        {#if series.length}<Chart testid="envelope-chart" equal xLabel={t.myAxis} yLabel={t.mzAxis} series={series} />{:else}<div class="chart-slot"></div>{/if}
        <p class="hint">{t.chartHint}</p>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{t.periods}</dt><dd>{setup ? setup.m.period.slice(0, 3).map((p) => num(p, { dp: 2 })).join(' · ') + ' s' : '…'}</dd>
          <dt>{t.gravity}</dt><dd>{setup ? `${kN(-setup.gravity)} kN` : '…'}</dd>
          <dt>{t.extents}</dt><dd>{setup ? [0, 1, 2].map((a) => kN(Math.sqrt(setup!.x[a][a]))).join(' · ') : '…'}</dd>
          <dt>{t.meanPeaks}</dt><dd>{native.meanPeaks.map(kN).join(' · ')}</dd>
          <dt>{t.utilEnvelope}</dt><dd>{setup ? num(setup.util.envelope, { dp: 3 }) : '…'}</dd>
          <dt>{t.utilThirty}</dt><dd>{setup ? num(setup.util.thirty, { dp: 3 }) : '…'}</dd>
          <dt>{t.utilRectangle}</dt><dd>{setup ? num(setup.util.rectangle, { dp: 3 }) : '…'}</dd>
          <dt>{t.utilRecord}</dt><dd>{trace ? num(trace.util, { dp: 3 }) : '…'}</dd>
          <dt>{t.utilMean}</dt><dd>{num(native.design.timeHistoryMean, { dp: 3 })}</dd>
        </dl>
        <p class="hint">{t.readoutNote}</p>
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
        <button class="primary" onclick={openEditor}>{t.open}</button>
        {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .envelope-app { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; align-items: center; gap: 0.5rem; margin: 0.35rem 0; }
  .row button { min-width: 44px; min-height: 44px; font-size: 1.1rem; }
  .row output { min-width: 4.5rem; text-align: center; font-variant-numeric: tabular-nums; font-weight: 600; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button.primary { font-weight: 600; border-color: var(--fg); min-height: 44px; }
  .readout { display: grid; grid-template-columns: auto 1fr; gap: 0.25rem 1rem; margin: 0; }
  .readout dt { color: var(--fg-2); }
  .readout dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
  .chart-slot { height: 220px; }
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
